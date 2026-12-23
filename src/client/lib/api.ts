import type {
  CreateSessionResponse,
  GameLibraryResponse,
  JoinResponse,
  PublicSessionInfo,
  RecoverResponse,
} from '../../shared/protocol';
import type { GameplayFormat, PlayMode } from '../../shared/types';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) },
    });
  } catch {
    throw new ApiError('Could not reach the Game Night server. Check your connection and try again.', 0);
  }
  let data: any = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) {
    const hint =
      response.status === 404 && !data
        ? ' This web link has no Game Night server. Open the deployed server link, or run the app locally.'
        : '';
    throw new ApiError(`${data?.error || `Request failed (${response.status})`}${hint}`, response.status);
  }
  return data as T;
}

export function createSession(format: GameplayFormat, name?: string, playMode?: PlayMode): Promise<CreateSessionResponse & { pairCode: string }> {
  return request('/api/sessions', { method: 'POST', body: JSON.stringify({ format, name, playMode }) });
}

export function recoverSession(code: string): Promise<RecoverResponse> {
  return request('/api/sessions/recover', { method: 'POST', body: JSON.stringify({ code }) });
}

export async function fetchPublicSession(code: string): Promise<PublicSessionInfo | null> {
  try {
    return await request<PublicSessionInfo>(`/api/sessions/code/${encodeURIComponent(code.trim().toUpperCase())}`);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return { exists: false };
    throw err;
  }
}

export function joinSession(code: string, name: string, teamId: string, kind: 'adult' | 'child' = 'adult', ageGroup?: string | null): Promise<JoinResponse> {
  return request('/api/sessions/join', { method: 'POST', body: JSON.stringify({ code, name, teamId, kind, ageGroup: kind === 'child' ? ageGroup : null }) });
}

export function leaveSession(sessionId: string, playerId: string, playerToken: string): Promise<{ ok: boolean }> {
  return request('/api/sessions/leave', { method: 'POST', body: JSON.stringify({ sessionId, playerId, playerToken }) });
}

export function fetchGames(): Promise<GameLibraryResponse> {
  return request('/api/games');
}

export interface ServerHealth {
  ok: boolean;
  name: string;
  time: number;
  persistentStorage?: boolean;
  commit?: string | null;
}

export function fetchServerHealth(): Promise<ServerHealth> {
  return request('/api/health');
}
