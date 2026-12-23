import { randomUUID } from 'node:crypto';
import WebSocket from 'ws';
import type { Action, ControllerState, GameAction, PlayerState, PublicState } from '../src/shared/types';

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function waitUntil(fn: () => boolean, timeout = 3000, label = 'condition'): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (fn()) return;
    await sleep(10);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

export class WsTestClient {
  messages: any[] = [];
  private ws: WebSocket;
  private opened: Promise<void>;

  constructor(url: string) {
    this.ws = new WebSocket(url);
    this.ws.on('message', (data) => {
      try {
        this.messages.push(JSON.parse(data.toString()));
      } catch {
        /* ignore malformed */
      }
    });
    this.ws.on('error', () => {
      /* surfaced through open() or message waits */
    });
    this.opened = new Promise<void>((resolve, reject) => {
      this.ws.once('open', () => resolve());
      this.ws.once('error', reject);
    });
  }

  async open(): Promise<this> {
    await this.opened;
    return this;
  }

  send(msg: unknown): void {
    this.ws.send(JSON.stringify(msg));
  }

  async waitFor(pred: (m: any) => boolean, from = 0, timeout = 4000): Promise<any> {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      for (let i = from; i < this.messages.length; i++) {
        if (pred(this.messages[i])) return this.messages[i];
      }
      await sleep(10);
    }
    const tail = this.messages
      .slice(-3)
      .map((m) => JSON.stringify(m).slice(0, 240))
      .join(' || ');
    throw new Error(`Timed out waiting for WS message. Tail: ${tail}`);
  }

  stateMessages(): any[] {
    return this.messages.filter((m) => m.type === 'state');
  }

  lastState(): any {
    const states = this.stateMessages();
    return states.length ? states[states.length - 1].state : null;
  }

  text(from = 0): string {
    return this.messages
      .slice(from)
      .map((m) => JSON.stringify(m))
      .join('\n');
  }

  close(): void {
    try {
      this.ws.close();
    } catch {
      /* noop */
    }
  }
}

export class ControllerDriver {
  state!: ControllerState;
  private constructor(public client: WsTestClient) {}

  static async connect(url: string, sessionId: string, controllerKey: string): Promise<ControllerDriver> {
    const client = await new WsTestClient(url).open();
    client.send({ type: 'auth', role: 'controller', sessionId, controllerKey });
    const res = await client.waitFor((m) => m.type === 'auth_ok' || m.type === 'auth_error');
    if (res.type === 'auth_error') {
      client.close();
      throw new Error(`Controller auth failed: ${res.message}`);
    }
    const st = await client.waitFor((m) => m.type === 'state' && m.state.role === 'controller');
    const driver = new ControllerDriver(client);
    driver.state = st.state as ControllerState;
    return driver;
  }

  /** Raw action send; updates `state` from the broadcast that precedes the ack. */
  async action(action: Action, opts: { actionId?: string } = {}): Promise<any> {
    const mark = this.client.messages.length;
    const actionId = opts.actionId ?? randomUUID();
    this.client.send({ type: 'action', actionId, action });
    const ack = await this.client.waitFor((m) => m.type === 'ack' && m.actionId === actionId, mark);
    const states = this.client.messages
      .slice(mark)
      .filter((m) => m.type === 'state' && m.state.role === 'controller');
    if (states.length) this.state = states[states.length - 1].state as ControllerState;
    return ack;
  }

  async act(action: Action, opts: { actionId?: string } = {}): Promise<any> {
    const ack = await this.action(action, opts);
    if (!ack.ok) throw new Error(`Action ${action.type} failed: ${ack.error}`);
    return ack;
  }

  async game(action: GameAction, opts: { actionId?: string } = {}): Promise<any> {
    return this.act({ type: 'game', action }, opts);
  }

  get latest(): ControllerState {
    return (this.client.lastState() as ControllerState) ?? this.state;
  }
}

export interface DisplayConnection {
  client: WsTestClient;
  displayToken: string;
  sessionId: string;
  state: PublicState;
}

export async function connectDisplay(
  url: string,
  opts: { sessionCode?: string; pairCode?: string; displayToken?: string },
): Promise<DisplayConnection> {
  const client = await new WsTestClient(url).open();
  client.send({ type: 'auth', role: 'display', ...opts });
  const res = await client.waitFor((m) => m.type === 'auth_ok' || m.type === 'auth_error');
  if (res.type === 'auth_error') {
    client.close();
    throw new Error(`Display auth failed: ${res.message}`);
  }
  const st = await client.waitFor((m) => m.type === 'state' && m.state.role === 'public');
  return { client, displayToken: res.displayToken, sessionId: res.sessionId, state: st.state as PublicState };
}

export interface PlayerConnection {
  client: WsTestClient;
  state: PlayerState;
}

export async function connectPlayer(
  url: string,
  opts: { sessionId: string; playerId: string; playerToken: string },
): Promise<PlayerConnection> {
  const client = await new WsTestClient(url).open();
  client.send({ type: 'auth', role: 'player', ...opts });
  const res = await client.waitFor((m) => m.type === 'auth_ok' || m.type === 'auth_error');
  if (res.type === 'auth_error') {
    client.close();
    throw new Error(`Player auth failed: ${res.message}`);
  }
  const st = await client.waitFor((m) => m.type === 'state' && m.state.role === 'player');
  return { client, state: st.state as PlayerState };
}

export async function postJson(url: string, body: unknown): Promise<{ status: number; body: any }> {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  let parsed: any = null;
  try {
    parsed = await res.json();
  } catch {
    parsed = null;
  }
  return { status: res.status, body: parsed };
}

export async function getJson(url: string, headers: Record<string, string> = {}): Promise<{ status: number; body: any }> {
  const res = await fetch(url, { headers });
  let parsed: any = null;
  try {
    parsed = await res.json();
  } catch {
    parsed = null;
  }
  return { status: res.status, body: parsed };
}

export async function rawAuthExpectError(url: string, msg: unknown): Promise<any> {
  const client = await new WsTestClient(url).open();
  client.send(msg);
  const res = await client.waitFor((m) => m.type === 'auth_ok' || m.type === 'auth_error' || m.type === 'ack');
  await sleep(20);
  client.close();
  return res;
}
