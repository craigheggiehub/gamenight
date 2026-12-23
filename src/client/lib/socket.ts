import { useCallback, useEffect, useRef, useState } from 'react';
import type { ServerMessage } from '../../shared/protocol';
import type {
  Action,
  ControllerState,
  GameAction,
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

// ---------------------------------------------------------------------------
// Controller socket (host phone)
// ---------------------------------------------------------------------------
export function useControllerSocket(creds: ControllerCreds | null) {
  const [state, setState] = useState<ControllerState | null>(null);
  const [status, setStatus] = useState<ConnStatus>(creds ? 'connecting' : 'idle');
  const [error, setError] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const wsRef = useRef<WebSocket | null>(null);
  const pendingRef = useRef(new Map<string, (r: AckResult) => void>());

  const rejectPending = useCallback((message: string) => {
    for (const [, resolve] of pendingRef.current) resolve({ ok: false, error: message });
    pendingRef.current.clear();
  }, []);

  const sessionId = creds?.sessionId ?? null;
  const controllerKey = creds?.controllerKey ?? null;

  useEffect(() => {
    if (!sessionId || !controllerKey) {
      setState(null);
      setStatus('idle');
      return;
    }
    let cancelled = false;
    let fatal = false;
    let retry = 0;
    let retryTimer: number | undefined;
    setState(null);
    setError(null);
    setStatus('connecting');

    const connect = () => {
      if (cancelled) return;
      let ws: WebSocket;
      try {
        ws = new WebSocket(wsUrl());
      } catch {
        setStatus('reconnecting');
        retryTimer = window.setTimeout(connect, backoffDelay(retry++));
        return;
      }
      wsRef.current = ws;
      ws.onopen = () => {
        safeSend(ws, { type: 'auth', role: 'controller', sessionId, controllerKey });
      };
      ws.onmessage = (event) => {
        let msg: ServerMessage;
        try {
          msg = JSON.parse(String(event.data)) as ServerMessage;
        } catch {
          return;
        }
        if (msg.type === 'auth_ok') {
          retry = 0;
          setStatus('connected');
          setError(null);
        } else if (msg.type === 'auth_error') {
          fatal = true;
          setStatus('error');
          setError(msg.message || 'This controller is no longer valid for the session.');
          setState(null);
          rejectPending(msg.message || 'This controller is no longer valid for the session.');
          ws.close();
        } else if (msg.type === 'state') {
          if (msg.state.role === 'controller') {
            setState(msg.state);
            setOffset(msg.serverNow - Date.now());
          }
        } else if (msg.type === 'ack') {
          const resolve = pendingRef.current.get(msg.actionId);
          if (resolve) {
            pendingRef.current.delete(msg.actionId);
            resolve({ ok: msg.ok, error: msg.error, code: msg.code });
          }
        }
      };
      ws.onclose = () => {
        if (wsRef.current === ws) wsRef.current = null;
        if (cancelled || fatal) return;
        rejectPending('The connection was lost. Reconnecting…');
        setStatus('reconnecting');
        retryTimer = window.setTimeout(connect, backoffDelay(retry++));
      };
      ws.onerror = () => {
        /* onclose handles retry */
      };
    };
    connect();

    return () => {
      cancelled = true;
      if (retryTimer) window.clearTimeout(retryTimer);
      const ws = wsRef.current;
      wsRef.current = null;
      if (ws) {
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
      rejectPending('The connection was closed.');
    };
  }, [sessionId, controllerKey, rejectPending]);

  const send = useCallback((action: Action): Promise<AckResult> => {
    return new Promise<AckResult>((resolve) => {
      const actionId = crypto.randomUUID();
      const sent = safeSend(wsRef.current, { type: 'action', actionId, action });
      if (!sent) {
        resolve({ ok: false, error: 'Not connected to the game server yet. Wait a moment and try again.' });
        return;
      }
      pendingRef.current.set(actionId, resolve);
      window.setTimeout(() => {
        const pending = pendingRef.current.get(actionId);
        if (pending) {
          pendingRef.current.delete(actionId);
          pending({ ok: false, error: 'The server did not answer in time. Please try again.' });
        }
      }, 8000);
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
    let cancelled = false;
    let fatal = false;
    let retry = 0;
    let retryTimer: number | undefined;
    const saved = loadDisplayCreds();
    // Only reuse a saved display token for the same session code. A TV that opens a
    // new display link (or a new session on the same tab) must pair fresh.
    tokenRef.current = saved?.displayToken && saved.code === code ? saved.displayToken : null;
    setError(null);
    setStatus('connecting');

    const connect = () => {
      if (cancelled) return;
      let ws: WebSocket;
      try {
        ws = new WebSocket(wsUrl());
      } catch {
        setStatus('reconnecting');
        retryTimer = window.setTimeout(connect, backoffDelay(retry++));
        return;
      }
      wsRef.current = ws;
      ws.onopen = () => {
        if (tokenRef.current) {
          safeSend(ws, { type: 'auth', role: 'display', displayToken: tokenRef.current });
        } else {
          safeSend(ws, { type: 'auth', role: 'display', sessionCode: code, pairCode: pair });
        }
      };
      ws.onmessage = (event) => {
        let msg: ServerMessage;
        try {
          msg = JSON.parse(String(event.data)) as ServerMessage;
        } catch {
          return;
        }
        if (msg.type === 'auth_ok') {
          retry = 0;
          if (msg.displayToken) {
            tokenRef.current = msg.displayToken;
            saveDisplayCreds({ sessionId: msg.sessionId, displayToken: msg.displayToken, code: code ?? undefined });
          }
          setStatus('connected');
          setError(null);
        } else if (msg.type === 'auth_error') {
          fatal = true;
          // A stale token (for example after the session was reset) falls back to pairing once.
          if (tokenRef.current && msg.code !== 'bad_request') {
            tokenRef.current = null;
            try {
              ws.close();
            } catch {
              /* ignore */
            }
            fatal = false;
            retryTimer = window.setTimeout(connect, 200);
            return;
          }
          setStatus('error');
          setError(msg.message || 'Could not connect to that session.');
          setState(null);
          ws.close();
        } else if (msg.type === 'state') {
          if (msg.state.role === 'public') {
            setState(msg.state);
            setOffset(msg.serverNow - Date.now());
          }
        }
      };
      ws.onclose = () => {
        if (wsRef.current === ws) wsRef.current = null;
        if (cancelled || fatal) return;
        setStatus('reconnecting');
        retryTimer = window.setTimeout(connect, backoffDelay(retry++));
      };
      ws.onerror = () => {
        /* onclose handles retry */
      };
    };
    connect();

    return () => {
      cancelled = true;
      if (retryTimer) window.clearTimeout(retryTimer);
      const ws = wsRef.current;
      wsRef.current = null;
      if (ws) {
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
    };
  }, [hasAuth, code, pair]);

  return { state, status, error, offset, connected: status === 'connected' };
}

// ---------------------------------------------------------------------------
// Player device socket (optional joined phone)
// ---------------------------------------------------------------------------
export function usePlayerSocket(creds: PlayerCreds | null) {
  const [state, setState] = useState<PlayerState | null>(null);
  const [reveal, setReveal] = useState<PrivateReveal | null>(null);
  const [status, setStatus] = useState<ConnStatus>(creds ? 'connecting' : 'idle');
  const [error, setError] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const wsRef = useRef<WebSocket | null>(null);

  const sessionId = creds?.sessionId ?? null;
  const playerId = creds?.playerId ?? null;
  const playerToken = creds?.playerToken ?? null;

  useEffect(() => {
    if (!sessionId || !playerId || !playerToken) {
      setState(null);
      setStatus('idle');
      return;
    }
    let cancelled = false;
    let fatal = false;
    let retry = 0;
    let retryTimer: number | undefined;
    setState(null);
    setReveal(null);
    setError(null);
    setStatus('connecting');

    const connect = () => {
      if (cancelled) return;
      let ws: WebSocket;
      try {
        ws = new WebSocket(wsUrl());
      } catch {
        setStatus('reconnecting');
        retryTimer = window.setTimeout(connect, backoffDelay(retry++));
        return;
      }
      wsRef.current = ws;
      ws.onopen = () => {
        safeSend(ws, { type: 'auth', role: 'player', sessionId, playerId, playerToken });
      };
      ws.onmessage = (event) => {
        let msg: ServerMessage;
        try {
          msg = JSON.parse(String(event.data)) as ServerMessage;
        } catch {
          return;
        }
        if (msg.type === 'auth_ok') {
          retry = 0;
          setStatus('connected');
          setError(null);
        } else if (msg.type === 'auth_error') {
          fatal = true;
          setStatus('error');
          setError(msg.message || 'You are no longer part of this session.');
          setState(null);
          setReveal(null);
          ws.close();
        } else if (msg.type === 'state') {
          if (msg.state.role === 'player') {
            setState(msg.state);
            setOffset(msg.serverNow - Date.now());
          }
        } else if (msg.type === 'private') {
          setReveal(msg.reveal);
        } else if (msg.type === 'private_clear') {
          setReveal((current) => (current && current.id === msg.revealId ? null : current));
        }
      };
      ws.onclose = () => {
        if (wsRef.current === ws) wsRef.current = null;
        if (cancelled || fatal) return;
        setStatus('reconnecting');
        retryTimer = window.setTimeout(connect, backoffDelay(retry++));
      };
      ws.onerror = () => {
        /* onclose handles retry */
      };
    };
    connect();

    return () => {
      cancelled = true;
      if (retryTimer) window.clearTimeout(retryTimer);
      const ws = wsRef.current;
      wsRef.current = null;
      if (ws) {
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
    };
  }, [sessionId, playerId, playerToken]);

  return { state, reveal, status, error, offset, setReveal };
}
