// Shared types used by both the server and the browser clients.

export type GameplayFormat = 'teams' | 'individual' | 'coop' | 'quick' | 'mixed';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type DifficultyPref = Difficulty | 'mixed';
export type PhysicalLevel = 'none' | 'low' | 'medium' | 'high';
export type ScoringMode = 'native' | 'championship';

export type PlayMode = 'controller' | 'all-playing';
export type PhysicalPref = 'all' | 'low' | 'medium';

export const TEAM_COLORS = [
  // The original eight colours stay first so existing defaults do not change.
  '#EC4899',
  '#06B6D4',
  '#A3E635',
  '#F59E0B',
  '#8B5CF6',
  '#FB7185',
  '#2DD4BF',
  '#60A5FA',
  '#EF4444',
  '#F97316',
  '#FACC15',
  '#22C55E',
  '#14B8A6',
  '#3B82F6',
  '#6366F1',
  '#D946EF',
  '#FB923C',
  '#FDE047',
  '#84CC16',
  '#10B981',
  '#0EA5E9',
  '#A855F7',
  '#F43F5E',
  '#DB2777',
  '#FCA5A5',
  '#FDBA74',
  '#FDE68A',
  '#BEF264',
  '#86EFAC',
  '#5EEAD4',
  '#7DD3FC',
  '#93C5FD',
  '#C4B5FD',
  '#F0ABFC',
  '#F9A8D4',
  '#A7F3D0',
  '#99F6E4',
  '#FED7AA',
  '#CBD5E1',
  '#D6D3D1',
];

// Distinct icons give colour-blind players a second way to tell teams apart.
// The original ten stay first so existing defaults do not change.
export const TEAM_ICONS = [
  '★',
  '◆',
  '▲',
  '●',
  '■',
  '♥',
  '♣',
  '✦',
  '☀',
  '☾',
  '☆',
  '◇',
  '△',
  '○',
  '□',
  '▼',
  '◈',
  '♠',
  '♡',
  '⚡',
  '☁',
  '☂',
  '❄',
  '☘',
  '✿',
  '✈',
  '⚓',
  '⚑',
  '⚙',
  '☯',
  '♛',
  '♫',
  '✂',
  '✉',
  '∞',
  '✔',
  '⬢',
  '✚',
  '☺',
  '⚽',
  '🏆',
  '💎',
  '💰',
  '👑',
  '⚔',
  '🛡',
  '🔑',
  '🔒',
  '🎁',
  '📦',
  '🧪',
  '💣',
  '🧲',
  '🎲',
  '🗺',
  '🧭',
  '🎯',
  '🏅',
  '📣',
  '🎒',
  '📚',
  '🛒',
  '💬',
  '⏱',
  '💡',
  '🔮',
  '🚀',
  '🤖',
  '👾',
  '👻',
  '🦄',
  '🦖',
  '🔥',
  '🌈',
  '🎈',
  '🌍',
  '🐱',
  '🐶',
  '🦊',
  '🐼',
  '🐸',
  '🐙',
  '🐝',
  '🐬',
  '🦁',
  '🐧',
  '🦋',
  '🐰',
  '🍕',
  '🍩',
  '🍎',
  '🍌',
  '🍓',
  '🍒',
  '🍉',
  '🍔',
  '🍦',
  '🎂',
  '🍭',
  '🥕',
];

/** Curated game-style icons shown first for one-tap selection. */
export const TEAM_QUICK_ICONS = [
  '★',
  '♥',
  '⚡',
  '🏆',
  '💎',
  '👑',
  '🚀',
  '🤖',
  '🦄',
  '🦊',
  '🐱',
  '🐶',
  '🍕',
  '🎲',
  '🎯',
  '🔥',
];

export const DEFAULT_TEAM_NAMES = [
  'Team Legends',
  'The Brainiacs',
  'Quiz Wizards',
  'The Underdogs',
  'Neon Knights',
  'The Puzzlers',
  'Midnight Owls',
  'The Champions',
];

export interface Team {
  id: string;
  name: string;
  color: string;
  icon: string;
  playerIds: string[];
  active: boolean;
  order: number;
  totalScore: number;
  championshipScore: number;
}

export type PlayerKind = 'adult' | 'child';
export type ChildAgeGroup = '5-7' | '8-10' | '11-13';

/** Child age bands, youngest first. */
export const CHILD_AGE_GROUPS: ChildAgeGroup[] = ['5-7', '8-10', '11-13'];

export const CHILD_AGE_GROUP_INFO: Record<ChildAgeGroup, { label: string; short: string; hint: string }> = {
  '5-7': { label: 'Ages 5–7', short: '5–7', hint: 'Little kids' },
  '8-10': { label: 'Ages 8–10', short: '8–10', hint: 'Kids' },
  '11-13': { label: 'Ages 11–13', short: '11–13', hint: 'Tweens' },
};

export function isChildAgeGroup(value: unknown): value is ChildAgeGroup {
  return value === '5-7' || value === '8-10' || value === '11-13';
}

export interface Player {
  id: string;
  name: string;
  teamId: string | null;
  /** Adults are the default. Child players get questions and prompts tailored to their age group. */
  kind: PlayerKind;
  ageGroup?: ChildAgeGroup | null;
  /** Personal bonus points awarded by the host (e.g. best answer or star player). */
  points: number;
}

export type ScoreEventKind = 'award' | 'deduct' | 'correction' | 'undo' | 'championship' | 'player_award' | 'player_deduct';

export interface ScoreEvent {
  id: string;
  seq: number;
  teamId: string;
  playerId?: string;
  delta: number;
  kind: ScoreEventKind;
  reason: string;
  gameId?: string;
  gameInstanceId?: string;
  gameName?: string;
  createdAt: number;
  undone: boolean;
  undoOf?: string;
}

export interface SessionSettings {
  difficulty: DifficultyPref;
  familyFriendly: boolean;
  scoringMode: ScoringMode;
  playMode: PlayMode;
  defaultTimerSeconds: number;
  rounds: number;
  physical: PhysicalPref;
  teamOrder: 'rotate' | 'random';
}

export const DEFAULT_SETTINGS: SessionSettings = {
  difficulty: 'mixed',
  familyFriendly: true,
  scoringMode: 'championship',
  playMode: 'controller',
  defaultTimerSeconds: 30,
  rounds: 6,
  physical: 'all',
  teamOrder: 'rotate',
};

export interface TimerState {
  status: 'idle' | 'running' | 'paused' | 'expired';
  durationMs: number;
  startedAt?: number;
  endsAt?: number;
  remainingMs?: number;
  label?: string;
}

export interface PrivateTarget {
  kind: 'team' | 'player' | 'host';
  id?: string;
}

export interface PrivateReveal {
  id: string;
  target: PrivateTarget;
  title: string;
  prompt: string;
  note?: string;
  active: boolean;
  createdAt: number;
}

export interface GameResult {
  placement: string[]; // ordered team ids, best first (ties share a position)
  winnerTeamIds: string[];
  roundPoints: Record<string, number>;
  championshipPoints: Record<string, number>;
}

export interface GameHistoryEntry {
  instanceId: string;
  gameId: string;
  gameName: string;
  icon: string;
  startedAt: number;
  completedAt: number;
  result: GameResult;
}

export interface NightPlanStage {
  gameId: string;
  minutes: number;
  rounds: number;
}

export interface NightPlan {
  id: string;
  title: string;
  minutes: number;
  stages: NightPlanStage[];
  currentStage: number; // index into stages
  startedAt: number;
}

// ---------------------------------------------------------------------------
// Game views (allowlisted projections built by the server, per role)
// ---------------------------------------------------------------------------

export type GameViewKind =
  | 'choice-quiz'
  | 'charade'
  | 'telephone'
  | 'blankety'
  | 'five-second'
  | 'categories'
  | 'final-showdown';

export interface PlayerAnswerSummary {
  playerId: string;
  playerName: string;
  teamId: string | null;
  answer: string;
  correct: boolean;
}

export interface ChoiceQuizView {
  kind: 'choice-quiz';
  title: string;
  intro: { rules: string[]; scoring: string; formatsNote?: string } | null;
  instructions?: string[];
  formats?: { id: string; label: string }[];
  poolSize?: number;
  poolExhausted?: boolean;
  format?: string;
  formatLabel?: string;
  formatKind?: 'choice' | 'clues' | 'closest';
  category?: string;
  difficulty?: Difficulty;
  prompt?: string;
  /** Public picture or sound clue for the current question. */
  media?: { type: 'image' | 'audio'; url: string; alt?: string } | null;
  choices?: string[];
  clues?: string[]; // only clues revealed so far
  totalClues?: number;
  revealed: boolean;
  skipped?: boolean;
  correctAnswer?: string | null;
  explanation?: string | null;
  numericAnswer?: number | null;
  unit?: string | null;
  guesses?: { teamId: string; value: number }[];
  submittedTeamIds?: string[];
  closestTeamIds?: string[] | null;
  cluesRevealed?: number;
  pointsForWhoAmI?: number | null;
  scored?: boolean;
  verdict?: 'correct' | 'wrong' | null;
  awarded?: number;
  awardedTeamId?: string | null;
  awardedPlayerId?: string | null;
  awardedPlayerName?: string | null;
  playMode?: PlayMode;
  awaitingAssignment?: boolean;
  pointsAvailable?: number;
  pointsSchedule?: number[];
  autoScore?: boolean;
  note?: string;
  /** Number of joined players who sent an answer from their phone. */
  answeredPlayerCount?: number;
  /** The player's own choice, sent only to that player's phone. */
  myAnswer?: string | null;
  /** True while the player's phone may send an answer for this question. */
  canAnswer?: boolean;
  /** Host-only answer list, shown after the answer is revealed. */
  playerAnswers?: PlayerAnswerSummary[];
}

export interface ChoiceQuizControllerView extends ChoiceQuizView {
  secret: {
    correctAnswer: string;
    explanation: string;
    numericAnswer?: number;
    unit?: string;
    allClues?: string[];
  };
  teamAnswer?: string | null;
}

export type CharadeVariant = 'reverse-charades' | 'sound-effects-charades' | 'human-sculptures' | 'christmas-charades';

export interface CharadeView {
  kind: 'charade';
  gameTitle: string;
  variant: CharadeVariant;
  stage: 'intro' | 'handoff' | 'acting' | 'prep' | 'guess' | 'result';
  teamId?: string;
  teamName?: string;
  message?: string;
  correctCount?: number;
  revealedPrompt?: string | null;
  points?: number;
  correct?: boolean;
  guessedByTeamId?: string | null;
  variation?: string;
  instructions?: string[];
  poolExhausted?: boolean;
}

export interface CharadeControllerView extends CharadeView {
  prompt: string | null; // full prompt for host only
  promptStatus: 'waiting' | 'open' | 'hidden' | 'running' | 'done';
  canOpenPrompt: boolean;
  playMode?: PlayMode;
  promptOnController?: boolean;
  promptSentToTeam?: boolean;
  guesserName?: string | null;
  guesserPlayerId?: string | null;
  guessedByTeamId?: string | null;
  note?: string;
}

export interface TelephoneView {
  kind: 'telephone';
  stage: 'intro' | 'handoff' | 'acting' | 'final-guess' | 'result';
  players: { name: string }[];
  actorIndex: number; // index of the acting player
  totalActors?: number;
  actorName?: string;
  receiverName?: string;
  finalPlayerName?: string;
  originalPrompt?: string | null;
  finalGuess?: string | null;
  correct?: boolean | null;
  points?: number;
  message?: string;
  instructions?: string[];
  note?: string;
}

export interface TelephoneControllerView extends TelephoneView {
  prompt?: string | null; // only shown in result; live prompt is delivered via privateReveal
  firstPlayerId?: string;
  canNext: boolean;
  promptOpen?: boolean;
  promptOnController?: boolean;
  canStartActing?: boolean;
  playMode?: PlayMode;
  scored?: boolean;
}

export type BlanketyMode = 'majority' | 'panel' | 'verified';

export interface BlanketyRevealedAnswer {
  teamId: string;
  text: string;
  matchedWith?: string[];
  points?: number;
}

export interface BlanketyView {
  kind: 'blankety';
  mode: BlanketyMode;
  stage: 'intro' | 'handoff' | 'submitting' | 'challenger' | 'revealed';
  instructions?: string[];
  poolExhausted?: boolean;
  statement?: string | null;
  submittedTeamIds?: string[];
  panelTeamId?: string;
  challengerTeamId?: string;
  revealedAnswers?: BlanketyRevealedAnswer[];
  survey?: {
    answers: { text: string; percent?: number; points?: number }[];
    source: string;
    year?: number;
    sampleSize?: number;
  } | null;
  pointsByTeam?: Record<string, number>;
  skipped?: boolean;
  message?: string;
  note?: string;
}

export interface BlanketyControllerView extends BlanketyView {
  answersSoFar?: { teamId: string; text: string }[];
  expectedTeamId?: string | null;
  canReveal?: boolean;
  allTeamIds?: string[];
}

export interface FiveSecondView {
  kind: 'five-second';
  title: string;
  stage: 'ready' | 'reading' | 'playing' | 'result';
  teamId?: string;
  teamName?: string;
  prompt?: string | null;
  success?: boolean | null;
  points?: number;
  message?: string;
  instructions?: string[];
  poolExhausted?: boolean;
}

export interface FiveSecondControllerView extends FiveSecondView {
  judged?: boolean;
}

export interface CategoriesView {
  kind: 'categories';
  title: string;
  stage: 'ready' | 'playing' | 'result';
  teamId?: string;
  teamName?: string;
  category?: string | null;
  count?: number;
  points?: number;
  message?: string;
  instructions?: string[];
  poolExhausted?: boolean;
}

export interface CategoriesControllerView extends CategoriesView {
  upcomingCategory?: string;
}

export interface FinalShowdownView {
  kind: 'final-showdown';
  stage: 'intro' | 'wagering' | 'question' | 'revealed';
  category?: string;
  prompt?: string;
  choices?: string[];
  revealed: boolean;
  correctAnswer?: string | null;
  explanation?: string | null;
  lockedWagerTeamIds?: string[];
  judgments?: Record<string, boolean>;
  pointsByTeam?: Record<string, number>;
  wagers?: Record<string, number>;
  note?: string;
  message?: string;
  instructions?: string[];
  poolExhausted?: boolean;
  answeredPlayerCount?: number;
  myAnswer?: string | null;
  canAnswer?: boolean;
  playerAnswers?: PlayerAnswerSummary[];
}

export interface FinalShowdownControllerView extends FinalShowdownView {
  wagers: Record<string, number>;
  secret: { correctAnswer: string; explanation: string };
  allWagersSet?: boolean;
}

export type PublicGameView =
  | ChoiceQuizView
  | CharadeView
  | TelephoneView
  | BlanketyView
  | FiveSecondView
  | CategoriesView
  | FinalShowdownView;

export type ControllerGameView =
  | ChoiceQuizControllerView
  | CharadeControllerView
  | TelephoneControllerView
  | BlanketyControllerView
  | FiveSecondControllerView
  | CategoriesControllerView
  | FinalShowdownControllerView;

// ---------------------------------------------------------------------------
// Role-specific state sent over the wire
// ---------------------------------------------------------------------------

export interface PublicTeam {
  id: string;
  name: string;
  color: string;
  icon: string;
  totalScore: number;
  championshipScore: number;
  roundScore: number;
  active: boolean;
  position: number;
  playerNames: string[];
}

/** Public, TV-safe leaderboard row for one player. */
export interface PublicPlayer {
  id: string;
  name: string;
  teamId: string | null;
  teamName: string | null;
  teamColor: string | null;
  teamIcon: string | null;
  kind: PlayerKind;
  points: number;
  position: number;
}

export interface PublicGameEnvelope {
  gameId: string;
  name: string;
  icon: string;
  phase: string;
  round: number;
  totalRounds: number;
  activeTeamId: string | null;
  timer: TimerState;
  view: PublicGameView;
  result?: GameResult;
}

export interface PublicState {
  role: 'public';
  serverNow: number;
  revision: number;
  sessionId: string;
  name: string;
  status: SessionStatus;
  format: GameplayFormat;
  scoringMode: ScoringMode;
  playMode: PlayMode;
  teams: PublicTeam[];
  players: PublicPlayer[];
  game: PublicGameEnvelope | null;
  gameHistory: { gameId: string; gameName: string; icon: string; winnerTeamIds: string[] }[];
  champion: { teamIds: string[]; decidedBy: ScoringMode } | null;
  plan: { title: string; currentStage: number; totalStages: number; nextGameName?: string } | null;
  usedContentCount: number;
}

export type SessionStatus = 'setup' | 'ready' | 'playing' | 'ended';

export interface ControllerState {
  role: 'controller';
  serverNow: number;
  revision: number;
  session: {
    id: string;
    code: string;
    pairCode: string;
    name: string;
    status: SessionStatus;
    format: GameplayFormat;
    teams: Team[];
    players: Player[];
    settings: SessionSettings;
    scoreEvents: ScoreEvent[];
    gameHistory: GameHistoryEntry[];
    usedContentIds: string[];
    plan: NightPlan | null;
    createdAt: number;
    champion: { teamIds: string[]; decidedBy: ScoringMode } | null;
    recovery: { code: string; expiresAt: number } | null;
  };
  game: {
    gameId: string;
    name: string;
    icon: string;
    phase: string;
    round: number;
    totalRounds: number;
    activeTeamId: string | null;
    timer: TimerState;
    view: ControllerGameView;
    result?: GameResult;
    instanceId: string;
    startedAt: number;
  } | null;
  privateReveal: PrivateReveal | null;
  presence: { displays: number; players: number };
}

export interface PlayerState {
  role: 'player';
  serverNow: number;
  revision: number;
  sessionId: string;
  sessionName: string;
  playerId: string;
  playerName: string;
  team: { id: string; name: string; color: string; icon: string } | null;
  teams: PublicTeam[];
  players: PublicPlayer[];
  points: number;
  game: {
    name: string;
    phase: string;
    round: number;
    totalRounds: number;
    activeTeamName?: string;
    playMode?: PlayMode;
    timer?: TimerState;
    view?: PublicGameView;
  } | null;
  status: SessionStatus;
  scoringMode: ScoringMode;
  playMode: PlayMode;
  champion: { teamIds: string[]; decidedBy: ScoringMode } | null;
}

export type RoleState = ControllerState | PublicState | PlayerState;

// Actions the controller can send
export interface GameAction {
  type: string;
  [key: string]: unknown;
}

/** Actions a joined player can send from their own phone (never host actions). */
export type PlayerAction = { type: 'submit_choice'; choice: string };

export type Action =
  | { type: 'rename_session'; name: string }
  | { type: 'set_format'; format: GameplayFormat }
  | { type: 'update_settings'; settings: Partial<SessionSettings> }
  | { type: 'add_team'; name?: string; color?: string; icon?: string }
  | { type: 'update_team'; teamId: string; name?: string; color?: string; icon?: string }
  | { type: 'delete_team'; teamId: string }
  | { type: 'move_team'; teamId: string; direction: 'up' | 'down' }
  | { type: 'add_player'; name: string; teamId?: string | null; kind?: PlayerKind; ageGroup?: ChildAgeGroup | null }
  | { type: 'update_player'; playerId: string; name?: string; teamId?: string | null; kind?: PlayerKind; ageGroup?: ChildAgeGroup | null }
  | { type: 'remove_player'; playerId: string }
  | { type: 'award_score'; teamId: string; delta: number; reason?: string }
  | { type: 'award_player_score'; playerId: string; delta: number; reason?: string }
  | { type: 'undo_score' }
  | { type: 'reset_scores' }
  | { type: 'reset_content' }
  | { type: 'start_game'; gameId: string; config?: Record<string, unknown> }
  | { type: 'abort_game' }
  | { type: 'end_session' }
  | { type: 'reopen_session' }
  | { type: 'create_recovery' }
  | { type: 'start_plan'; minutes: number; random?: boolean }
  | { type: 'plan_advance' }
  | { type: 'cancel_plan' }
  | { type: 'leave_plan' }
  | { type: 'game'; action: GameAction };

export interface ContentItem {
  id: string;
  gameType: string;
  category: string;
  difficulty: Difficulty;
  prompt: string;
  format?: string;
  choices?: string[];
  correctAnswer?: string;
  acceptedAnswers?: string[];
  clues?: string[];
  numericAnswer?: number;
  unit?: string;
  explanation?: string;
  timeLimit?: number;
  tags?: string[];
  ageRating?: 'family' | 'teen';
  familyFriendly?: boolean;
  /** Child age bands this item is written for. Items without this field are general (adult) content. */
  ageGroups?: ChildAgeGroup[];
  variation?: string;
  survey?: {
    answers: { text: string; accepted?: string[]; percent?: number; points?: number }[];
    source: string;
    year?: number;
    sampleSize?: number;
  };
  source?: string;
  version?: number;
  licence?: string;
  media?: { type: 'image' | 'audio'; url: string; alt?: string };
}

export interface GameMeta {
  id: string;
  name: string;
  tagline: string;
  description: string;
  category: string;
  minPlayers: number;
  maxPlayers?: number;
  supportsTeams: boolean;
  supportsIndividual: boolean;
  supportsTV: boolean;
  durationMinutes: [number, number];
  difficulty: 'easy' | 'medium' | 'hard';
  physicalLevel: PhysicalLevel;
  icon: string;
  accent: string; // hex
  howToPlay: string[];
  scoring: string;
  contentTypes: string[];
  contentLabel: string;
  familyFriendly: boolean;
  requiresTV?: boolean;
}

export const FORMAT_INFO: Record<GameplayFormat, { label: string; short: string; description: string; icon: string }> = {
  teams: {
    label: 'Team Night',
    short: 'Teams',
    description: 'Classic teams compete for the championship.',
    icon: '👥',
  },
  individual: {
    label: 'Individual Competition',
    short: 'Solo',
    description: 'Every player competes for themselves.',
    icon: '🏆',
  },
  coop: {
    label: 'Cooperative Games',
    short: 'Co-op',
    description: 'Work together and chase a shared high score.',
    icon: '🤝',
  },
  quick: {
    label: 'Quick Party Games',
    short: 'Quick',
    description: 'Fast rounds for a short, punchy night.',
    icon: '⚡',
  },
  mixed: {
    label: 'Mixed Game Night',
    short: 'Mixed',
    description: 'A bit of everything, all in one night.',
    icon: '🎲',
  },
};

export const SCORING_MODE_INFO: Record<ScoringMode, { label: string; description: string }> = {
  championship: {
    label: 'Championship points',
    description: 'Each game awards 10 / 7 / 5 / 3 / 2 / 1 to the top places, so no single game takes over the night.',
  },
  native: {
    label: 'Native points',
    description: 'Every point scored in a game is added to the overall total.',
  },
};

export const PLAY_MODE_INFO: Record<PlayMode, { label: string; short: string; description: string }> = {
  controller: {
    label: 'Controller',
    short: 'Controller',
    description: 'One quizmaster phone runs the game. Joined players can pick an answer on their phone for choice questions. Answers stay hidden on the TV and player phones until you reveal them. Only the team that was asked can get the points. Tap that team (or one of its players) when they got it right. Use the Points panel to correct scores.',
  },
  'all-playing': {
    label: 'TV + scoreboard',
    short: 'TV + scoreboard',
    description: 'Questions and prompts show on the TV or shared screen when available. Joined players pick answers on their phones for choice questions. Quiz answers show automatically when the timer ends. The host phone runs the game and assigns points.',
  },
};

export function normaliseAnswer(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(a|an|the)\s+/, '');
}

export const CHAMPIONSHIP_TABLE = [10, 7, 5, 3, 2, 1];

export function championshipPointsFor(position: number): number {
  return position < CHAMPIONSHIP_TABLE.length ? CHAMPIONSHIP_TABLE[position] : 1;
}
