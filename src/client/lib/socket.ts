import { useCallback, useEffect, useRef, useState } from 'react';
import type { ServerMessage } from '../../shared/protocol';
import type {
  Action,
  ControllerState,
  GameAction,
  PlayerAction,
  PlayerState,
  PrivateReveal,
  PublicState,
} from '../../shared/types';
import { loadDisplayCreds, saveDisplayCreds, type ControllerCreds, type PlayerCreds } from './storage';

export type ConnStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'error';

export interface AckResult {
  ok: boolean;
  error?: string;
  code?: string;
}

function wsUrl(): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

function backoffDelay(attempt: number): number {
  return Math.min(5000, 500 * Math.pow(2, Math.min(attempt, 4)));
}

function safeSend(ws: WebSocket | null, data: unknown): boolean {
  if (!ws || ws.readyState !== WebSocket.OPEN) return false;
  try {
    ws.send(JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

interface PendingActionEntry {
  payload: { type: 'action'; actionId: string; action: Action };
  resolve: (result: AckResult) => void;
  resendTimer: number;
  timeoutTimer: number;
}

function detachSocket(ws: WebSocket | null): void {
  if (!ws) return;
  ws.onclose = null;
  ws.onmessage = null;
  ws.onopen = null;
  ws.onerror = null;
  try {
    ws.close();
  } catch {
    /* ignore */
  }
}

interface SocketLoopControl {
  /** Reset the reconnect backoff after a successful auth. */
  resetBackoff(): void;
  /** Drop the current socket and reconnect shortly (used for stale display tokens). */
  retryNow(delayMs?: number): void;
  /** Stop all retries and close this socket (auth failure or moved controller). */
  fatalClose(ws: WebSocket): void;
}

interface SocketLoopHandlers {
  onOpen(ws: WebSocket): void;
  onMessage(msg: ServerMessage, ws: WebSocket, control: SocketLoopControl): void;
  onDisconnect?(): void;
  onReconnecting?(): void;
}

/**
 * Shared connect/reconnect/auth/message lifecycle for all realtime hooks.
 * Parses server frames, retries with capped backoff, and owns cleanup.
 */
function startSocketLoop(wsRef: { current: WebSocket | null }, handlers: SocketLoopHandlers): () => void {
  let cancelled = false;
  let fatal = false;
  let retry = 0;
  let retryTimer: number | undefined;

  const connect = () => {
    if (cancelled) return;
    let ws: WebSocket;
    try {
      ws = new WebSocket(wsUrl());
    } catch {
      handlers.onReconnecting?.();
      retryTimer = window.setTimeout(connect, backoffDelay(retry++));
      return;
    }
    wsRef.current = ws;
    ws.onopen = () => {
      handlers.onOpen(ws);
    };
    ws.onmessage = (event) => {
      let msg: ServerMessage;
      try {
        msg = JSON.parse(String(event.data)) as ServerMessage;
      } catch {
        return;
      }
      handlers.onMessage(msg, ws, control);
    };
    ws.onclose = () => {
      handlers.onDisconnect?.();
      if (wsRef.current === ws) wsRef.current = null;
      if (cancelled || fatal) return;
      handlers.onReconnecting?.();
      retryTimer = window.setTimeout(connect, backoffDelay(retry++));
    };
    ws.onerror = () => {
      /* onclose handles retry */
    };
  };

  const control: SocketLoopControl = {
    resetBackoff() {
      retry = 0;
    },
    retryNow(delayMs = 200) {
      if (cancelled) return;
      if (retryTimer) window.clearTimeout(retryTimer);
      const old = wsRef.current;
      wsRef.current = null;
      detachSocket(old);
      retryTimer = window.setTimeout(connect, delayMs);
    },
    fatalClose(ws) {
      fatal = true;
      if (wsRef.current === ws) wsRef.current = null;
      detachSocket(ws);
    },
  };

  connect();

  return () => {
    cancelled = true;
    if (retryTimer) window.clearTimeout(retryTimer);
    const ws = wsRef.current;
    wsRef.current = null;
    detachSocket(ws);
  };
}

// ---------------------------------------------------------------------------
// Controller socket (host phone)
// ---------------------------------------------------------------------------
export function useControllerSocket(creds: ControllerCreds | null) {
  const [state, setState] = useState<ControllerState | null>(null);
  const [status, setStatus] = useState<ConnStatus>(creds ? 'connecting' : 'idle');
  const [error, setError] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const wsRef = useRef<WebSocket | null>(null);
  const authedRef = useRef(false);
  const pendingRef = useRef(new Map<string, PendingActionEntry>());

  const rejectPending = useCallback((message: string) => {
    for (const pending of pendingRef.current.values()) {
      window.clearTimeout(pending.resendTimer);
      window.clearTimeout(pending.timeoutTimer);
      pending.resolve({ ok: false, error: message });
    }
    pendingRef.current.clear();
  }, []);

  const sendPending = useCallback(() => {
    for (const pending of pendingRef.current.values()) safeSend(wsRef.current, pending.payload);
  }, []);

  const sessionId = creds?.sessionId ?? null;
  const controllerKey = creds?.controllerKey ?? null;

  useEffect(() => {
    if (!sessionId || !controllerKey) {
      setState(null);
      setStatus('idle');
      return;
    }
    authedRef.current = false;
    setState(null);
    setError(null);
    setStatus('connecting');

    const stop = startSocketLoop(wsRef, {
      onOpen: (ws) => {
        safeSend(ws, { type: 'auth', role: 'controller', sessionId, controllerKey });
      },
      onDisconnect: () => {
        authedRef.current = false;
      },
      onReconnecting: () => {
        // Keep pending actions queued. They are re-sent with the same actionId
        // after reconnect so a lost reply cannot cause duplicate scoring.
        setStatus('reconnecting');
      },
      onMessage: (msg, ws, control) => {
        if (msg.type === 'auth_ok') {
          control.resetBackoff();
          authedRef.current = true;
          setStatus('connected');
          setError(null);
          // Re-send any unacknowledged actions with their original actionId so the
          // server can deduplicate them instead of scoring twice.
          sendPending();
        } else if (msg.type === 'auth_error') {
          authedRef.current = false;
          const message = msg.message || 'This controller is no longer valid for the session.';
          setStatus('error');
          setError(message);
          setState(null);
          rejectPending(message);
          control.fatalClose(ws);
        } else if (msg.type === 'state') {
          if (msg.state.role === 'controller') {
            setState(msg.state);
            setOffset(msg.serverNow - Date.now());
          }
        } else if (msg.type === 'ack') {
          const pending = pendingRef.current.get(msg.actionId);
          if (pending) {
            window.clearTimeout(pending.resendTimer);
            window.clearTimeout(pending.timeoutTimer);
            pendingRef.current.delete(msg.actionId);
            pending.resolve({ ok: msg.ok, error: msg.error, code: msg.code });
          }
        }
      },
    });

    return () => {
      authedRef.current = false;
      stop();
      rejectPending('The connection was closed.');
    };
  }, [sessionId, controllerKey, rejectPending, sendPending]);

  const send = useCallback((action: Action): Promise<AckResult> => {
    return new Promise<AckResult>((resolve) => {
      const actionId = crypto.randomUUID();
      const payload = { type: 'action' as const, actionId, action };
      const pending: PendingActionEntry = {
        payload,
        resolve,
        resendTimer: window.setTimeout(() => {
          const current = pendingRef.current.get(actionId);
          if (current && authedRef.current) safeSend(wsRef.current, current.payload);
        }, 5000),
        timeoutTimer: window.setTimeout(() => {
          const current = pendingRef.current.get(actionId);
          if (!current) return;
          window.clearTimeout(current.resendTimer);
          pendingRef.current.delete(actionId);
          current.resolve({ ok: false, error: 'The server did not answer in time. Please try again.' });
        }, 20000),
      };
      pendingRef.current.set(actionId, pending);
      if (authedRef.current) safeSend(wsRef.current, payload);
    });
  }, []);

  const sendGame = useCallback((action: GameAction) => send({ type: 'game', action } as Action), [send]);

  return { state, status, error, offset, send, sendGame };
}

// ---------------------------------------------------------------------------
// Public display socket (TV browser)
// ---------------------------------------------------------------------------
export interface DisplayAuth {
  code?: string;
  pair?: string;
}

export function useDisplaySocket(auth: DisplayAuth | null) {
  const [state, setState] = useState<PublicState | null>(null);
  const [status, setStatus] = useState<ConnStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const tokenRef = useRef<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  const code = auth?.code?.toUpperCase() ?? null;
  const pair = auth?.pair ?? null;
  const hasAuth = Boolean(code && pair);

  useEffect(() => {
    if (!hasAuth) {
      setStatus('idle');
      return;
    }
    const saved = loadDisplayCreds();
    // Only reuse a saved display token for the same session code. A TV that opens a
    // new display link (or a new session on the same tab) must pair fresh.
    tokenRef.current = saved?.displayToken && saved.code === code ? saved.displayToken : null;
    setError(null);
    setStatus('connecting');

    const stop = startSocketLoop(wsRef, {
      onOpen: (ws) => {
        if (tokenRef.current) {
          safeSend(ws, { type: 'auth', role: 'display', displayToken: tokenRef.current });
        } else {
          safeSend(ws, { type: 'auth', role: 'display', sessionCode: code, pairCode: pair });
        }
      },
      onReconnecting: () => setStatus('reconnecting'),
      onMessage: (msg, ws, control) => {
        if (msg.type === 'auth_ok') {
          control.resetBackoff();
          if (msg.displayToken) {
            tokenRef.current = msg.displayToken;
            saveDisplayCreds({ sessionId: msg.sessionId, displayToken: msg.displayToken, code: code ?? undefined });
          }
          setStatus('connected');
          setError(null);
        } else if (msg.type === 'auth_error') {
          // A stale token (for example after the session was reset) falls back to pairing once.
          if (tokenRef.current && msg.code !== 'bad_request') {
            tokenRef.current = null;
            control.retryNow(200);
            return;
          }
          setStatus('error');
          setError(msg.message || 'Could not connect to that session.');
          setState(null);
          control.fatalClose(ws);
        } else if (msg.type === 'state') {
          if (msg.state.role === 'public') {
            setState(msg.state);
            setOffset(msg.serverNow - Date.now());
          }
        }
      },
    });

    return stop;
  }, [hasAuth, code, pair]);

  return { state, status, error, offset, connected: status === 'connected' };
}

// ---------------------------------------------------------------------------
// Player device socket (optional joined phone)
// ---------------------------------------------------------------------------
interface PendingPlayerAction {
  payload: { type: 'player_action'; actionId: string; action: PlayerAction };
  resolve: (result: AckResult) => void;
  resendTimer: number;
  timeoutTimer: number;
}

export function usePlayerSocket(creds: PlayerCreds | null) {
  const [state, setState] = useState<PlayerState | null>(null);
  const [reveal, setReveal] = useState<PrivateReveal | null>(null);
  const [status, setStatus] = useState<ConnStatus>(creds ? 'connecting' : 'idle');
  const [error, setError] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const wsRef = useRef<WebSocket | null>(null);
  const pendingRef = useRef(new Map<string, PendingPlayerAction>());
  const authedRef = useRef(false);

  const sessionId = creds?.sessionId ?? null;
  const playerId = creds?.playerId ?? null;
  const playerToken = creds?.playerToken ?? null;

  const rejectPending = useCallback((message: string) => {
    for (const pending of pendingRef.current.values()) {
      window.clearTimeout(pending.resendTimer);
      window.clearTimeout(pending.timeoutTimer);
      pending.resolve({ ok: false, error: message });
    }
    pendingRef.current.clear();
  }, []);

  useEffect(() => {
    if (!sessionId || !playerId || !playerToken) {
      setState(null);
      setStatus('idle');
      return;
    }
    authedRef.current = false;
    setState(null);
    setReveal(null);
    setError(null);
    setStatus('connecting');

    const stop = startSocketLoop(wsRef, {
      onOpen: (ws) => {
        safeSend(ws, { type: 'auth', role: 'player', sessionId, playerId, playerToken });
      },
      onDisconnect: () => {
        authedRef.current = false;
      },
      onReconnecting: () => setStatus('reconnecting'),
      onMessage: (msg, ws, control) => {
        if (msg.type === 'auth_ok') {
          control.resetBackoff();
          authedRef.current = true;
          setStatus('connected');
          setError(null);
          for (const pending of pendingRef.current.values()) safeSend(ws, pending.payload);
        } else if (msg.type === 'auth_error') {
          authedRef.current = false;
          setStatus('error');
          setError(msg.message || 'You are no longer part of this session.');
          setState(null);
          setReveal(null);
          rejectPending(msg.message || 'You are no longer part of this session.');
          control.fatalClose(ws);
        } else if (msg.type === 'state') {
          if (msg.state.role === 'player') {
            setState(msg.state);
            setOffset(msg.serverNow - Date.now());
          }
        } else if (msg.type === 'private') {
          setReveal(msg.reveal);
        } else if (msg.type === 'private_clear') {
          setReveal((current) => (current && current.id === msg.revealId ? null : current));
        } else if (msg.type === 'ack') {
          const pending = pendingRef.current.get(msg.actionId);
          if (pending) {
            window.clearTimeout(pending.resendTimer);
            window.clearTimeout(pending.timeoutTimer);
            pendingRef.current.delete(msg.actionId);
            pending.resolve({ ok: msg.ok, error: msg.error, code: msg.code });
          }
        }
      },
    });

    return () => {
      authedRef.current = false;
      stop();
      rejectPending('The connection was closed.');
    };
  }, [sessionId, playerId, playerToken, rejectPending]);

  const sendGame = useCallback((action: PlayerAction): Promise<AckResult> => {
    return new Promise<AckResult>((resolve) => {
      const actionId = crypto.randomUUID();
      const payload = { type: 'player_action' as const, actionId, action };
      const pending: PendingPlayerAction = {
        payload,
        resolve,
        resendTimer: window.setTimeout(() => {
          const current = pendingRef.current.get(actionId);
          if (current && authedRef.current) safeSend(wsRef.current, current.payload);
        }, 5000),
        timeoutTimer: window.setTimeout(() => {
          const current = pendingRef.current.get(actionId);
          if (!current) return;
          window.clearTimeout(current.resendTimer);
          pendingRef.current.delete(actionId);
          current.resolve({ ok: false, error: 'The server did not answer in time. Please try again.' });
        }, 20000),
      };
      pendingRef.current.set(actionId, pending);
      if (authedRef.current) safeSend(wsRef.current, payload);
    });
  }, []);

  return { state, reveal, status, error, offset, sendGame };
}
