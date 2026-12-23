import type { WebSocket, WebSocketServer } from 'ws';
import type { ClientMessage, ServerMessage } from '../shared/protocol';
import type { ControllerState, PlayerAction, PrivateReveal, PublicState, PlayerState } from '../shared/types';
import { SessionEngine } from './engine/session';
import { GameError, type InternalSession } from './engine/types';
import type { Store } from './db';
import { newId, newToken, safeEqual, sha256 } from './security';

interface Conn {
  id: string;
  ws: WebSocket;
  role: 'unknown' | 'controller' | 'display' | 'player';
  sessionId?: string;
  playerId?: string;
  deviceId?: string;
  controllerKeyHash?: string;
  lastPrivateId?: string;
}

export class RealtimeHub {
  private conns = new Set<Conn>();
  private wss: WebSocketServer | null = null;

  constructor(
    private engine: SessionEngine,
    private store: Store,
  ) {
    this.engine.onChange = (session) => this.broadcast(session.id);
  }

  attach(wss: WebSocketServer): void {
    this.wss = wss;
    wss.on('connection', (ws) => {
      const conn: Conn = { id: newId('conn'), ws, role: 'unknown' };
      this.conns.add(conn);
      ws.on('message', (data) => {
        try {
          this.handleMessage(conn, data.toString());
        } catch (err) {
          console.error('[ws] message handling failed', err);
        }
      });
      ws.on('close', () => {
        this.conns.delete(conn);
        // Presence changed: refresh public/controller presence counters.
        if (conn.sessionId) this.broadcast(conn.sessionId);
      });
      ws.on('error', () => {
        this.conns.delete(conn);
      });
    });
  }

  private send(conn: Conn, msg: ServerMessage): void {
    if (conn.ws.readyState !== 1) return;
    try {
      conn.ws.send(JSON.stringify(msg));
    } catch {
      // ignore send errors on closing sockets
    }
  }

  private rejectAuth(conn: Conn, message: string, code?: string): void {
    this.send(conn, { type: 'auth_error', message, code });
    try {
      conn.ws.close(4001, 'auth failed');
    } catch {
      /* noop */
    }
  }

  private handleMessage(conn: Conn, raw: string): void {
    let msg: ClientMessage;
    try {
      msg = JSON.parse(raw) as ClientMessage;
    } catch {
      return;
    }
    if (!msg || typeof msg !== 'object' || typeof (msg as any).type !== 'string') return;
    switch (msg.type) {
      case 'ping':
        this.send(conn, { type: 'pong', t: Number((msg as any).t) || 0 });
        return;
      case 'auth':
        this.handleAuth(conn, msg);
        return;
      case 'action':
        this.handleAction(conn, msg.actionId, msg.action);
        return;
      case 'player_action':
        this.handlePlayerAction(conn, msg.actionId, msg.action);
        return;
      default:
        return;
    }
  }

  private handleAuth(conn: Conn, msg: Extract<ClientMessage, { type: 'auth' }>): void {
    if (conn.role !== 'unknown') return; // already authenticated
    if (msg.role === 'controller') {
      const session = this.engine.verifyController(String(msg.sessionId ?? ''), String(msg.controllerKey ?? ''));
      if (!session) {
        this.rejectAuth(conn, 'This device is not the host for that session.', 'bad_controller_key');
        return;
      }
      conn.role = 'controller';
      conn.sessionId = session.id;
      conn.controllerKeyHash = session.controllerKeyHash;
      this.send(conn, { type: 'auth_ok', role: 'controller', sessionId: session.id });
      this.sendStateToConn(conn, session);
      this.broadcast(session.id, conn);
      return;
    }
    if (msg.role === 'display') {
      const now = Date.now();
      if (typeof msg.displayToken === 'string' && msg.displayToken.length > 10) {
        const device = this.store.findDeviceByToken(sha256(msg.displayToken));
        const session = device && device.role === 'display' ? this.engine.get(device.sessionId) : null;
        if (device && session) {
          conn.role = 'display';
          conn.sessionId = session.id;
          conn.deviceId = device.id;
          this.store.touchDevice(device.id, now);
          this.send(conn, { type: 'auth_ok', role: 'display', sessionId: session.id, displayToken: msg.displayToken });
          this.sendStateToConn(conn, session);
          this.broadcast(session.id, conn);
          return;
        }
      }
      const session = this.engine.getByCode(String(msg.sessionCode ?? ''));
      const pair = String(msg.pairCode ?? '').trim();
      if (!session || !pair || !safeEqual(pair, session.pairCode)) {
        this.rejectAuth(conn, 'That session code or pairing code is not correct.', 'bad_pair_code');
        return;
      }
      const token = newToken();
      const deviceId = newId('dev');
      this.store.addDevice({
        id: deviceId,
        sessionId: session.id,
        role: 'display',
        tokenHash: sha256(token),
        playerId: null,
        label: 'TV display',
        createdAt: now,
      });
      conn.role = 'display';
      conn.sessionId = session.id;
      conn.deviceId = deviceId;
      this.send(conn, { type: 'auth_ok', role: 'display', sessionId: session.id, displayToken: token });
      this.sendStateToConn(conn, session);
      this.broadcast(session.id, conn);
      return;
    }
    if (msg.role === 'player') {
      const session = this.engine.get(String(msg.sessionId ?? ''));
      const token = typeof msg.playerToken === 'string' ? msg.playerToken : '';
      const device = token ? this.store.findDeviceByToken(sha256(token)) : null;
      const player = session?.players.find((p) => p.id === msg.playerId);
      if (!session || !device || device.role !== 'player' || device.sessionId !== session.id || device.playerId !== msg.playerId || !player) {
        this.rejectAuth(conn, 'That player device is no longer valid. Join again with the session code.', 'bad_player_token');
        return;
      }
      conn.role = 'player';
      conn.sessionId = session.id;
      conn.playerId = player.id;
      conn.deviceId = device.id;
      this.store.touchDevice(device.id, Date.now());
      this.send(conn, { type: 'auth_ok', role: 'player', sessionId: session.id, playerToken: token });
      this.sendStateToConn(conn, session);
      this.broadcast(session.id, conn);
      return;
    }
    this.rejectAuth(conn, 'Unknown role.');
  }

  private handleAction(conn: Conn, actionId: unknown, action: unknown): void {
    const id = typeof actionId === 'string' ? actionId : '';
    if (conn.role !== 'controller' || !conn.sessionId) {
      if (id) this.send(conn, { type: 'ack', actionId: id, ok: false, error: 'Only the host controller can do that.', code: 'forbidden' });
      return;
    }
    const session = this.engine.get(conn.sessionId);
    if (!session) {
      this.send(conn, { type: 'ack', actionId: id, ok: false, error: 'Session not found.', code: 'not_found' });
      return;
    }
    if (conn.controllerKeyHash !== session.controllerKeyHash) {
      this.send(conn, { type: 'ack', actionId: id, ok: false, error: 'Control of this session has moved to another phone.', code: 'forbidden' });
      this.rejectAuth(conn, 'Control of this session has moved to another phone.', 'controller_moved');
      return;
    }
    if (!action || typeof action !== 'object') {
      this.send(conn, { type: 'ack', actionId: id, ok: false, error: 'Invalid action.' });
      return;
    }
    try {
      this.engine.applyAction(conn.sessionId, action as any, 'controller', id || undefined);
      this.send(conn, { type: 'ack', actionId: id, ok: true });
    } catch (err) {
      if (err instanceof GameError) {
        this.send(conn, { type: 'ack', actionId: id, ok: false, error: err.message, code: err.code });
      } else {
        console.error('[hub] action failed', err);
        this.send(conn, { type: 'ack', actionId: id, ok: false, error: 'Something went wrong. Please try again.', code: 'server_error' });
      }
    }
  }

  private handlePlayerAction(conn: Conn, actionId: unknown, action: unknown): void {
    const id = typeof actionId === 'string' ? actionId : '';
    const deny = (error: string, code?: string) => {
      if (id) this.send(conn, { type: 'ack', actionId: id, ok: false, error, code });
    };
    if (conn.role !== 'player' || !conn.sessionId || !conn.playerId) {
      deny('Only a joined player phone can send a player answer.', 'forbidden');
      return;
    }
    const session = this.engine.get(conn.sessionId);
    if (!session) {
      deny('Session not found.', 'not_found');
      return;
    }
    if (!session.players.some((p) => p.id === conn.playerId)) {
      deny('You were removed from the session.', 'player_removed');
      return;
    }
    if (!action || typeof action !== 'object' || typeof (action as any).type !== 'string') {
      deny('Invalid player action.');
      return;
    }
    try {
      this.engine.applyPlayerAction(conn.sessionId, conn.playerId, action as PlayerAction, id || undefined);
      if (id) this.send(conn, { type: 'ack', actionId: id, ok: true });
    } catch (err) {
      if (err instanceof GameError) {
        deny(err.message, err.code);
      } else {
        console.error('[hub] player action failed', err);
        deny('Something went wrong. Please try again.', 'server_error');
      }
    }
  }

  private presence(sessionId: string): { displays: number; players: number } {
    let displays = 0;
    let players = 0;
    for (const c of this.conns) {
      if (c.sessionId !== sessionId || c.ws.readyState !== 1) continue;
      if (c.role === 'display') displays++;
      else if (c.role === 'player') players++;
    }
    return { displays, players };
  }

  private sendStateToConn(conn: Conn, session: InternalSession, now: number = Date.now()): void {
    const serverNow = now;
    if (conn.role === 'controller') {
      if (conn.controllerKeyHash !== session.controllerKeyHash) {
        this.rejectAuth(conn, 'Control of this session has moved to another phone.', 'controller_moved');
        return;
      }
      const state: ControllerState = this.engine.buildControllerState(session, serverNow, this.presence(session.id));
      this.send(conn, { type: 'state', state, serverNow });
    } else if (conn.role === 'display') {
      const state: PublicState = this.engine.buildPublicState(session, serverNow);
      this.send(conn, { type: 'state', state, serverNow });
    } else if (conn.role === 'player' && conn.playerId) {
      const player = session.players.find((p) => p.id === conn.playerId);
      if (!player) {
        this.rejectAuth(conn, 'You were removed from the session.', 'player_removed');
        return;
      }
      const state: PlayerState | null = this.engine.buildPlayerState(session, conn.playerId, serverNow);
      if (!state) return;
      this.send(conn, { type: 'state', state, serverNow });
      // Private prompts go ONLY to the targeted player device (or the controller, which already has it).
      const reveal: PrivateReveal | null = session.privateReveal && session.privateReveal.active ? session.privateReveal : null;
      if (reveal && SessionEngine.revealMatchesPlayer(reveal, player)) {
        if (conn.lastPrivateId !== reveal.id) {
          this.send(conn, { type: 'private', reveal, serverNow });
          conn.lastPrivateId = reveal.id;
        }
      } else if (conn.lastPrivateId) {
        this.send(conn, { type: 'private_clear', revealId: conn.lastPrivateId });
        conn.lastPrivateId = undefined;
      }
    }
  }

  broadcast(sessionId: string, except?: Conn): void {
    const session = this.engine.get(sessionId);
    if (!session) return;
    const now = Date.now();
    for (const conn of this.conns) {
      if (conn.sessionId !== sessionId || conn === except) continue;
      if (conn.ws.readyState !== 1) continue;
      this.sendStateToConn(conn, session, now);
    }
  }

  closeAll(): void {
    for (const conn of this.conns) {
      try {
        conn.ws.close(1001, 'server shutting down');
      } catch {
        /* noop */
      }
    }
    this.conns.clear();
    this.wss?.close();
  }
}
