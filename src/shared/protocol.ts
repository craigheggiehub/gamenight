import type {
  Action,
  ControllerState,
  GameMeta,
  PlayerAction,
  PlayerState,
  PrivateReveal,
  PublicState,
  RoleState,
} from './types';

export type ClientMessage =
  | { type: 'auth'; role: 'controller'; sessionId: string; controllerKey: string }
  | { type: 'auth'; role: 'display'; sessionCode?: string; pairCode?: string; displayToken?: string }
  | { type: 'auth'; role: 'player'; sessionId: string; playerId: string; playerToken: string }
  | { type: 'action'; actionId: string; action: Action }
  | { type: 'player_action'; actionId: string; action: PlayerAction }
  | { type: 'ping'; t: number };

export type ServerMessage =
  | { type: 'auth_ok'; role: 'controller' | 'display' | 'player'; sessionId: string; displayToken?: string; playerToken?: string }
  | { type: 'auth_error'; message: string; code?: string }
  | { type: 'state'; state: RoleState; serverNow: number }
  | { type: 'private'; reveal: PrivateReveal; serverNow: number }
  | { type: 'private_clear'; revealId: string }
  | { type: 'ack'; actionId: string; ok: boolean; error?: string; code?: string }
  | { type: 'pong'; t: number };

export interface CreateSessionResponse {
  sessionId: string;
  controllerKey: string;
  code: string;
}

export interface RecoverResponse {
  sessionId: string;
  controllerKey: string;
}

export interface PublicSessionInfo {
  exists: boolean;
  sessionId?: string;
  name?: string;
  status?: string;
  format?: string;
  teams?: { id: string; name: string; color: string; icon: string; playerCount: number }[];
}

export interface JoinResponse {
  sessionId: string;
  playerId: string;
  playerToken: string;
  playerName: string;
}

export interface GameLibraryEntry extends GameMeta {
  contentCount: number;
  verifiedSurveyCount?: number;
}

export interface GameLibraryResponse {
  games: GameLibraryEntry[];
  contentStats: Record<string, number>;
  /** Sorted categories available per game type (for the quiz category picker). */
  categories: Record<string, string[]>;
}

export type { ControllerState, PublicState, PlayerState };
