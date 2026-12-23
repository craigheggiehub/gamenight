import type {
  ControllerGameView,
  GameAction,
  GameHistoryEntry,
  GameMeta,
  GameResult,
  GameplayFormat,
  NightPlan,
  Player,
  PlayerAction,
  PrivateReveal,
  PrivateTarget,
  PublicGameView,
  ScoreEvent,
  SessionSettings,
  SessionStatus,
  Team,
  TimerState,
  ContentItem,
  ScoringMode,
} from '../../shared/types';
import type { ContentStore } from '../content';

export interface GameInstance {
  id: string;
  gameId: string;
  index: number;
  phase: string;
  round: number; // 1-based turn/round number; 0 before the first turn
  totalRounds: number; // total turns in this game
  activeTeamId: string | null;
  timer: TimerState;
  state: Record<string, any>; // game-specific; may contain secrets, never sent raw
  config: Record<string, any>;
  startedAt: number;
  completedAt?: number;
  result?: GameResult;
}

export interface InternalSession {
  id: string;
  code: string;
  pairCode: string;
  controllerKeyHash: string;
  name: string;
  format: GameplayFormat;
  status: SessionStatus;
  teams: Team[];
  players: Player[];
  settings: SessionSettings;
  scoreEvents: ScoreEvent[];
  nextScoreSeq: number;
  usedContentIds: string[];
  gameHistory: GameHistoryEntry[];
  game: GameInstance | null;
  gameCounters: Record<string, number>;
  plan: NightPlan | null;
  privateReveal: PrivateReveal | null;
  recovery: { code: string; expiresAt: number } | null;
  champion: { teamIds: string[]; decidedBy: ScoringMode } | null;
  recentActionIds: string[];
  revision: number;
  createdAt: number;
  updatedAt: number;
}

export class GameError extends Error {
  code: string;
  constructor(message: string, code = 'invalid_action') {
    super(message);
    this.name = 'GameError';
    this.code = code;
  }
}

export interface ViewRuntime {
  session: InternalSession;
  instance: GameInstance;
  content: ContentStore;
}

export interface GameRuntime extends ViewRuntime {
  now: number;
  rng: () => number;
  config: Record<string, any>;
  pickItem(gameType: string, predicate?: (item: ContentItem) => boolean): { item: ContentItem; exhausted: boolean } | null;
  pickItemAny(gameTypes: string[], predicate?: (item: ContentItem) => boolean): { item: ContentItem; exhausted: boolean } | null;
  award(teamId: string, delta: number, reason: string): void;
  /** Personal bonus points for one player. Does not change team totals. */
  awardPlayer(playerId: string, delta: number, reason: string): void;
  startTimer(ms: number, label?: string): void;
  stopTimer(): void;
  showPrivate(target: PrivateTarget, title: string, prompt: string, note?: string): void;
  hidePrivate(): void;
  completeGame(): void;
  planTurns(rounds: number): string[];
  team(id: string): Team | undefined;
  activeTeams(): Team[];
}

export interface GameModule {
  id: string;
  meta: GameMeta;
  /** Set up a new instance: phase, state, totalRounds, first turn (intro phase or first prompt). */
  start(rt: GameRuntime, config: Record<string, any>): void;
  /** Secret-free projection. Allowlist only: never spread raw state. */
  publicView(rt: ViewRuntime): PublicGameView;
  /** Host-only projection. May contain secrets. Sent only to authenticated controllers. */
  controllerView(rt: ViewRuntime): ControllerGameView;
  action(rt: GameRuntime, action: GameAction): void;
  /** Optional player-phone input, authenticated to one joined player. */
  playerAction?(rt: GameRuntime, player: Player, action: PlayerAction): void;
  /** Optional player-specific view; defaults to the TV-safe public view in TV + scoreboard mode. */
  playerView?(rt: ViewRuntime, player: Player): PublicGameView;
  onTimerExpired(rt: GameRuntime): void;
  defaultConfig(session: InternalSession): Record<string, any>;
  planConfig(session: InternalSession, rounds: number): Record<string, any>;
}
