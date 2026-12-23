import {
  CHAMPIONSHIP_TABLE,
  DEFAULT_SETTINGS,
  DEFAULT_TEAM_NAMES,
  TEAM_COLORS,
  TEAM_ICONS,
  championshipPointsFor,
  isChildAgeGroup,
  type Action,
  type ChildAgeGroup,
  type ContentItem,
  type PlayerKind,
  type ControllerState,
  type ControllerGameView,
  type GameAction,
  type GameHistoryEntry,
  type GameplayFormat,
  type GameResult,
  type Player,
  type PlayerState,
  type PlayMode,
  type PrivateTarget,
  type PublicGameView,
  type PublicPlayer,
  type PublicState,
  type PublicTeam,
  type ScoreEvent,
  type ScoreEventKind,
  type SessionSettings,
  type SessionStatus,
  type Team,
} from '../../shared/types';
import { GAME_CATALOG, GAME_MAP, buildNightPlan } from '../../shared/gameCatalog';
import type { ContentStore } from '../content';
import type { Store } from '../db';
import { cleanText, newId, newToken, pairCode as makePairCode, recoveryCode as makeRecoveryCode, safeEqual, sessionCode as makeSessionCode, sha256 } from '../security';
import { GAME_MODULES } from '../games';
import { childAgeBand, planTurns, roundPointsFor } from '../games/helpers';
import { GameError, type GameInstance, type GameRuntime, type InternalSession, type ViewRuntime } from './types';

const MAX_TEAMS = 16;
const MAX_PLAYERS = 60;
const PHYSICAL_RANK: Record<string, number> = { none: 0, low: 1, medium: 2, high: 3 };

export interface ActionResult {
  ok: true;
  duplicate?: boolean;
}

export interface EngineOptions {
  store: Store;
  content: ContentStore;
  now?: () => number;
  rng?: () => number;
}

function hexColor(value: unknown): string | null {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value) ? value.toUpperCase() : null;
}

function newGameInstance(gameId: string, index: number, now: number): GameInstance {
  return {
    id: newId('game'),
    gameId,
    index,
    phase: 'intro',
    round: 0,
    totalRounds: 1,
    activeTeamId: null,
    timer: { status: 'idle', durationMs: 0 },
    state: {},
    config: {},
    startedAt: now,
  };
}

export class SessionEngine {
  readonly store: Store;
  readonly content: ContentStore;
  private now: () => number;
  private rng: () => number;
  private sessions = new Map<string, InternalSession>();
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  onChange: ((session: InternalSession) => void) | null = null;

  constructor(opts: EngineOptions) {
    this.store = opts.store;
    this.content = opts.content;
    this.now = opts.now ?? (() => Date.now());
    this.rng = opts.rng ?? Math.random;
  }

  // ------------------------------------------------------------------
  // Session lookup & creation
  // ------------------------------------------------------------------

  private cache(session: InternalSession): InternalSession {
    // Older saved sessions have players without a type: adults are the default.
    for (const p of session.players) {
      if (p.kind !== 'adult' && p.kind !== 'child') p.kind = 'adult';
      if (p.kind === 'adult') p.ageGroup = null;
      else if (!isChildAgeGroup(p.ageGroup)) p.ageGroup = '8-10';
      if (typeof p.points !== 'number' || !Number.isFinite(p.points)) p.points = 0;
    }
    if (session.settings.playMode !== 'controller' && session.settings.playMode !== 'all-playing') {
      session.settings.playMode = 'controller';
    }
    this.sessions.set(session.id, session);
    this.armTimer(session);
    return session;
  }

  get(sessionId: string): InternalSession | null {
    if (!sessionId) return null;
    const cached = this.sessions.get(sessionId);
    if (cached) return cached;
    const loaded = this.store.loadSession(sessionId);
    return loaded ? this.cache(loaded) : null;
  }

  getByCode(code: string): InternalSession | null {
    const norm = code.trim().toUpperCase();
    if (!norm) return null;
    for (const s of this.sessions.values()) if (s.code === norm) return s;
    const loaded = this.store.loadSessionByCode(norm);
    return loaded ? this.cache(loaded) : null;
  }

  createSession(opts: { format?: GameplayFormat; name?: string; playMode?: PlayMode } = {}): { session: InternalSession; controllerKey: string } {
    const now = this.now();
    const formats: GameplayFormat[] = ['teams', 'individual', 'coop', 'quick', 'mixed'];
    const format: GameplayFormat = opts.format && formats.includes(opts.format) ? opts.format : 'teams';
    const playMode: PlayMode = opts.playMode === 'all-playing' ? 'all-playing' : 'controller';
    let code = makeSessionCode();
    let guard = 0;
    while (this.store.loadSessionByCode(code) && guard++ < 50) code = makeSessionCode();
    let pc = makePairCode();
    const id = newId('ses');
    const controllerKey = newToken();
    const name = cleanText(opts.name, 40) || 'Game Night';
    const session: InternalSession = {
      id,
      code,
      pairCode: pc,
      controllerKeyHash: sha256(controllerKey),
      name,
      format,
      status: 'setup',
      teams: [],
      players: [],
      settings: { ...DEFAULT_SETTINGS, playMode },
      scoreEvents: [],
      nextScoreSeq: 1,
      usedContentIds: [],
      gameHistory: [],
      game: null,
      gameCounters: {},
      plan: null,
      privateReveal: null,
      recovery: null,
      champion: null,
      recentActionIds: [],
      revision: 0,
      createdAt: now,
      updatedAt: now,
    };
    this.sessions.set(id, session);
    this.store.saveSession(session);
    this.store.appendEvent(id, 0, 'SESSION_CREATED', 'controller', { format }, now);
    return { session, controllerKey };
  }

  verifyController(sessionId: string, key: string): InternalSession | null {
    if (typeof key !== 'string' || key.length < 16) return null;
    const session = this.get(sessionId);
    if (!session) return null;
    return safeEqual(sha256(key), session.controllerKeyHash) ? session : null;
  }

  recoverController(codeInput: string): { session: InternalSession; controllerKey: string } | null {
    const code = cleanText(codeInput, 20).toUpperCase();
    if (!code) return null;
    const now = this.now();
    const ids = new Set<string>([...this.store.listSessionIds(), ...this.sessions.keys()]);
    for (const id of ids) {
      const session = this.get(id);
      if (!session?.recovery) continue;
      if (session.recovery.expiresAt < now) continue;
      if (!safeEqual(code, session.recovery.code)) continue;
      const controllerKey = newToken();
      const draft = structuredClone(this.get(id)!);
      draft.controllerKeyHash = sha256(controllerKey);
      draft.recovery = null;
      this.commit(draft, now, 'CONTROLLER_RECOVERED', 'controller', {});
      return { session: draft, controllerKey };
    }
    return null;
  }

  joinPlayer(codeInput: string, nameInput: string, teamId: string, kindInput?: unknown, ageGroupInput?: unknown): { session: InternalSession; player: Player } {
    const session = this.getByCode(codeInput);
    if (!session) throw new GameError('No session found with that code.', 'not_found');
    if (session.status === 'ended') throw new GameError('This session has ended.', 'session_ended');
    const now = this.now();
    const draft = structuredClone(session);
    const player = this.addPlayer(draft, nameInput, teamId, kindInput, ageGroupInput);
    this.finalizeDraft(draft);
    this.commit(draft, now, 'PLAYER_JOINED', 'player', { playerId: player.id });
    return { session: draft, player };
  }

  /** Removes a player from a session (used when the player taps Leave). */
  leavePlayer(sessionId: string, playerId: string): void {
    const current = this.get(sessionId);
    if (!current) throw new GameError('Session not found.', 'not_found');
    if (!current.players.some((p) => p.id === playerId)) return;
    const now = this.now();
    const draft = structuredClone(current);
    draft.players = draft.players.filter((p) => p.id !== playerId);
    for (const t of draft.teams) t.playerIds = t.playerIds.filter((id) => id !== playerId);
    if (draft.privateReveal?.target.kind === 'player' && draft.privateReveal.target.id === playerId) {
      draft.privateReveal = null;
    }
    draft.revision = current.revision;
    this.finalizeDraft(draft);
    this.commit(draft, now, 'PLAYER_LEFT', 'player', { playerId });
  }

  // ------------------------------------------------------------------
  // Action processing (server-authoritative)
  // ------------------------------------------------------------------

  applyAction(sessionId: string, action: Action, actorRole = 'controller', actionId?: string): ActionResult {
    const current = this.get(sessionId);
    if (!current) throw new GameError('Session not found.', 'not_found');
    if (actorRole !== 'controller') throw new GameError('Only the host controller can do that.', 'forbidden');
    if (actionId && current.recentActionIds.includes(actionId)) return { ok: true, duplicate: true };
    const now = this.now();

    // A due timer always expires before a new action is validated (no late answers, no extra time).
    if (this.expireTimerIfDue(current, now)) {
      this.finalizeDraft(current);
      this.commit(current, now, 'TIMER_EXPIRED', 'system', {});
    }
    const session = this.get(sessionId)!;
    if (actionId && session.recentActionIds.includes(actionId)) return { ok: true, duplicate: true };

    const draft = structuredClone(session);
    this.applyActionToDraft(draft, action, now);
    if (actionId) {
      draft.recentActionIds.push(actionId);
      if (draft.recentActionIds.length > 400) draft.recentActionIds.splice(0, draft.recentActionIds.length - 400);
    }
    draft.revision = session.revision;
    this.finalizeDraft(draft);
    const type = action.type === 'game' ? `GAME_${action.action?.type ?? 'action'}` : action.type;
    this.commit(draft, now, type, actorRole, {});
    return { ok: true };
  }

  private finalizeDraft(draft: InternalSession): void {
    this.recomputeScores(draft);
    this.normalizeStatus(draft);
    if (draft.privateReveal && draft.game?.completedAt) draft.privateReveal = null;
  }

  private recomputeScores(session: InternalSession): void {
    for (const team of session.teams) {
      team.totalScore = 0;
      team.championshipScore = 0;
    }
    for (const player of session.players) player.points = 0;
    const byId = new Map(session.teams.map((t) => [t.id, t]));
    const playersById = new Map(session.players.map((p) => [p.id, p]));
    for (const e of session.scoreEvents) {
      // Personal player points only touch the player leaderboard, never the team totals.
      if (e.playerId) {
        const player = playersById.get(e.playerId);
        if (player) player.points += e.delta;
        continue;
      }
      const team = byId.get(e.teamId);
      if (!team) continue;
      if (e.kind === 'championship') team.championshipScore += e.delta;
      else team.totalScore += e.delta;
    }
  }

  private normalizeStatus(session: InternalSession): void {
    if (session.status === 'ended') return;
    if (session.game && !session.game.completedAt) session.status = 'playing';
    else if (session.teams.length > 0) session.status = 'ready';
    else session.status = 'setup';
  }

  private commit(session: InternalSession, now: number, type: string, role: string, payload: unknown): void {
    session.revision += 1;
    session.updatedAt = now;
    this.sessions.set(session.id, session);
    this.store.saveSession(session);
    this.store.appendEvent(session.id, session.revision, type, role, payload, now);
    this.armTimer(session);
    try {
      this.onChange?.(session);
    } catch (err) {
      console.error('[engine] onChange listener failed', err);
    }
  }

  // ------------------------------------------------------------------
  // Scoring helpers
  // ------------------------------------------------------------------

  private addScoreEvent(
    session: InternalSession,
    e: {
      teamId: string;
      playerId?: string;
      delta: number;
      kind: ScoreEventKind;
      reason: string;
      now: number;
      gameId?: string;
      gameInstanceId?: string;
      gameName?: string;
      undoOf?: string;
    },
  ): ScoreEvent {
    const event: ScoreEvent = {
      id: newId('sc'),
      seq: session.nextScoreSeq++,
      teamId: e.teamId,
      playerId: e.playerId,
      delta: e.delta,
      kind: e.kind,
      reason: e.reason.slice(0, 100),
      gameId: e.gameId,
      gameInstanceId: e.gameInstanceId,
      gameName: e.gameName,
      createdAt: e.now,
      undone: false,
      undoOf: e.undoOf,
    };
    session.scoreEvents.push(event);
    return event;
  }

  // ------------------------------------------------------------------
  // Teams and players
  // ------------------------------------------------------------------

  private addTeam(session: InternalSession, opts: { name?: string; color?: string; icon?: string }): Team {
    if (session.teams.length >= MAX_TEAMS) throw new GameError(`A session can have up to ${MAX_TEAMS} teams.`);
    const idx = session.teams.length;
    const name = cleanText(opts.name, 30) || DEFAULT_TEAM_NAMES[idx % DEFAULT_TEAM_NAMES.length];
    if (session.teams.some((t) => t.name.toLowerCase() === name.toLowerCase())) {
      throw new GameError('A team with that name already exists.');
    }
    const team: Team = {
      id: newId('team'),
      name,
      color: hexColor(opts.color) ?? TEAM_COLORS[idx % TEAM_COLORS.length],
      icon: cleanText(opts.icon, 2) || TEAM_ICONS[idx % TEAM_ICONS.length],
      playerIds: [],
      active: true,
      order: idx,
      totalScore: 0,
      championshipScore: 0,
    };
    session.teams.push(team);
    return team;
  }

  private addPlayer(session: InternalSession, nameInput: string, teamIdInput?: string | null, kindInput?: unknown, ageGroupInput?: unknown): Player {
    if (session.players.length >= MAX_PLAYERS) throw new GameError(`A session can have up to ${MAX_PLAYERS} players.`);
    const name = cleanText(nameInput, 24);
    if (!name) throw new GameError('Enter a player name.');
    if (session.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
      throw new GameError('A player with that name already exists.');
    }
    let teamId: string | null = null;
    if (teamIdInput) {
      const team = session.teams.find((t) => t.id === teamIdInput);
      if (!team) throw new GameError('That team does not exist.');
      teamId = team.id;
    }
    if (kindInput !== undefined && kindInput !== 'adult' && kindInput !== 'child') {
      throw new GameError('Player type must be adult or child.');
    }
    const kind: PlayerKind = kindInput === 'child' ? 'child' : 'adult';
    let ageGroup: ChildAgeGroup | null = null;
    if (kind === 'child') {
      if (ageGroupInput === undefined || ageGroupInput === null || ageGroupInput === '') ageGroup = '8-10';
      else if (isChildAgeGroup(ageGroupInput)) ageGroup = ageGroupInput;
      else throw new GameError('Choose a child age group: 5–7, 8–10 or 11–13.');
    }
    const player: Player = { id: newId('pl'), name, teamId, kind, ageGroup, points: 0 };
    session.players.push(player);
    if (teamId) session.teams.find((t) => t.id === teamId)!.playerIds.push(player.id);
    return player;
  }

  private renumberTeams(session: InternalSession): void {
    [...session.teams].sort((a, b) => a.order - b.order).forEach((t, i) => (t.order = i));
  }

  // ------------------------------------------------------------------
  // Game lifecycle
  // ------------------------------------------------------------------

  private startGameInternal(session: InternalSession, gameId: string, config: Record<string, unknown>, now: number): void {
    const mod = GAME_MODULES[gameId];
    if (!mod) throw new GameError('That game is not available.', 'not_found');
    session.game = null;
    session.privateReveal = null;
    const index = (session.gameCounters[gameId] ?? 0) + 1;
    session.gameCounters[gameId] = index;
    const inst = newGameInstance(gameId, index, now);
    session.game = inst;
    const rt = this.makeRuntime(session, now);
    // module.start may throw: the caller works on a draft, so the action is rejected atomically.
    mod.start(rt, config ?? {});
    this.normalizeStatus(session);
  }

  private abortGame(session: InternalSession): void {
    session.game = null;
    session.privateReveal = null;
  }

  private completeGame(session: InternalSession, now: number): void {
    const inst = session.game;
    if (!inst || inst.completedAt) return;
    const mod = GAME_MODULES[inst.gameId];
    const meta = mod.meta;
    inst.completedAt = now;
    inst.phase = 'game_complete';
    inst.timer = { status: 'idle', durationMs: 0 };
    session.privateReveal = null;

    const roundPoints = roundPointsFor(session, inst.id);
    const eligible = session.teams.filter((t) => t.active).sort((a, b) => a.order - b.order);
    const ordered = [...eligible].sort((a, b) => (roundPoints[b.id] ?? 0) - (roundPoints[a.id] ?? 0) || a.order - b.order);
    const sortedScores = eligible.map((t) => roundPoints[t.id] ?? 0).sort((a, b) => b - a);
    const championshipPoints: Record<string, number> = {};
    for (const t of ordered) {
      const score = roundPoints[t.id] ?? 0;
      const pos = Math.max(0, sortedScores.indexOf(score));
      const cp = championshipPointsFor(pos);
      championshipPoints[t.id] = cp;
      if (cp > 0) {
        this.addScoreEvent(session, {
          teamId: t.id,
          delta: cp,
          kind: 'championship',
          reason: `Championship: ${meta.name}`,
          gameId: inst.gameId,
          gameInstanceId: inst.id,
          gameName: meta.name,
          now,
        });
      }
    }
    const winnerTeamIds = sortedScores.length > 0 ? ordered.filter((t) => (roundPoints[t.id] ?? 0) === sortedScores[0]).map((t) => t.id) : [];
    const result: GameResult = {
      placement: ordered.map((t) => t.id),
      winnerTeamIds,
      roundPoints,
      championshipPoints,
    };
    inst.result = result;
    const entry: GameHistoryEntry = {
      instanceId: inst.id,
      gameId: inst.gameId,
      gameName: meta.name,
      icon: meta.icon,
      startedAt: inst.startedAt,
      completedAt: now,
      result,
    };
    session.gameHistory.push(entry);
    if (
      session.plan &&
      session.plan.currentStage < session.plan.stages.length &&
      session.plan.stages[session.plan.currentStage].gameId === inst.gameId
    ) {
      session.plan.currentStage += 1;
    }
  }

  private computeChampion(session: InternalSession): { teamIds: string[]; decidedBy: 'native' | 'championship' } {
    const teams = session.teams;
    const mode = session.settings.scoringMode;
    if (teams.length === 0) return { teamIds: [], decidedBy: mode };
    const metric = (t: Team) => (mode === 'championship' ? t.championshipScore : t.totalScore);
    const best = Math.max(...teams.map(metric));
    let candidates = teams.filter((t) => metric(t) === best);
    // In championship mode, the native score breaks a tie on championship points.
    if (mode === 'championship' && candidates.length > 1) {
      const bestTotal = Math.max(...candidates.map((t) => t.totalScore));
      candidates = candidates.filter((t) => t.totalScore === bestTotal);
    }
    return { teamIds: candidates.map((t) => t.id), decidedBy: mode };
  }

  // ------------------------------------------------------------------
  // Runtime given to game modules
  // ------------------------------------------------------------------

  private makeRuntime(session: InternalSession, now: number): GameRuntime {
    const engine = this;
    const instance = session.game as GameInstance;
    if (!instance) throw new GameError('No game is running.');
    let privateCounter = 0;
    // Pick unused content. When a child player is in the session, items written for the
    // youngest child's age group are preferred; general family-friendly items are the fallback.
    const pickFromPool = (pool: ContentItem[]): { item: ContentItem; exhausted: boolean } | null => {
      if (pool.length === 0) return null;
      const band = childAgeBand(session);
      let preferred = pool;
      if (band) {
        const tailored = pool.filter((i) => Array.isArray(i.ageGroups) && i.ageGroups.includes(band));
        if (tailored.length > 0) preferred = tailored;
      }
      const used = new Set(session.usedContentIds);
      const unused = preferred.filter((i) => !used.has(i.id));
      const candidates = unused.length > 0 ? unused : preferred;
      const item = candidates[Math.floor(engine.rng() * candidates.length)];
      session.usedContentIds.push(item.id);
      return { item, exhausted: unused.length === 0 };
    };
    const runtime: GameRuntime = {
      session,
      instance,
      content: this.content,
      now,
      rng: this.rng,
      get config() {
        return instance.config;
      },
      pickItem(gameType, predicate) {
        const pool = engine.content.byType(gameType).filter((i) => (predicate ? predicate(i) : true));
        return pickFromPool(pool);
      },
      pickItemAny(gameTypes, predicate) {
        const pool = gameTypes.flatMap((t) => engine.content.byType(t)).filter((i) => (predicate ? predicate(i) : true));
        return pickFromPool(pool);
      },
      award(teamId, delta, reason) {
        if (!session.teams.some((t) => t.id === teamId)) return;
        engine.addScoreEvent(session, {
          teamId,
          delta,
          kind: delta >= 0 ? 'award' : 'deduct',
          reason,
          now,
          gameId: instance.gameId,
          gameInstanceId: instance.id,
          gameName: GAME_MAP[instance.gameId]?.name,
        });
      },
      awardPlayer(playerId, delta, reason) {
        const player = session.players.find((p) => p.id === playerId);
        if (!player) return;
        engine.addScoreEvent(session, {
          teamId: player.teamId ?? '',
          playerId: player.id,
          delta,
          kind: delta >= 0 ? 'player_award' : 'player_deduct',
          reason,
          now,
          gameId: instance.gameId,
          gameInstanceId: instance.id,
          gameName: GAME_MAP[instance.gameId]?.name,
        });
      },
      startTimer(ms, label) {
        instance.timer = { status: 'running', durationMs: ms, startedAt: now, endsAt: now + ms, label };
      },
      stopTimer() {
        instance.timer = { status: 'idle', durationMs: instance.timer.durationMs, label: instance.timer.label };
      },
      showPrivate(target: PrivateTarget, title: string, prompt: string, note?: string) {
        session.privateReveal = {
          id: `reveal_${++privateCounter}_${Math.floor(engine.rng() * 1e9).toString(36)}`,
          target,
          title,
          prompt,
          note,
          active: true,
          createdAt: now,
        };
      },
      hidePrivate() {
        session.privateReveal = null;
      },
      completeGame() {
        engine.completeGame(session, now);
      },
      planTurns(rounds) {
        return planTurns(session.teams, rounds, engine.rng, session.settings.teamOrder);
      },
      team(id) {
        return session.teams.find((t) => t.id === id);
      },
      activeTeams() {
        return session.teams.filter((t) => t.active).sort((a, b) => a.order - b.order);
      },
    };
    return runtime;
  }

  // ------------------------------------------------------------------
  // Action dispatch
  // ------------------------------------------------------------------

  private applyActionToDraft(session: InternalSession, action: Action, now: number): void {
    if (!action || typeof action !== 'object' || typeof (action as any).type !== 'string') {
      throw new GameError('Invalid action.');
    }
    if (session.status === 'ended' && action.type !== 'reopen_session') {
      throw new GameError('This session has ended. Reopen it to keep playing.', 'session_ended');
    }

    switch (action.type) {
      case 'rename_session': {
        const name = cleanText(action.name, 40);
        if (!name) throw new GameError('Session name cannot be empty.');
        session.name = name;
        return;
      }
      case 'set_format': {
        const formats: GameplayFormat[] = ['teams', 'individual', 'coop', 'quick', 'mixed'];
        if (!formats.includes(action.format)) throw new GameError('Unknown gameplay format.');
        session.format = action.format;
        return;
      }
      case 'update_settings': {
        const patch = action.settings ?? {};
        const next: SessionSettings = { ...session.settings };
        if (patch.difficulty !== undefined) {
          if (!['easy', 'medium', 'hard', 'mixed'].includes(patch.difficulty)) throw new GameError('Invalid difficulty.');
          next.difficulty = patch.difficulty;
        }
        if (patch.familyFriendly !== undefined) next.familyFriendly = !!patch.familyFriendly;
        if (patch.scoringMode !== undefined) {
          if (!['native', 'championship'].includes(patch.scoringMode)) throw new GameError('Invalid scoring mode.');
          next.scoringMode = patch.scoringMode;
        }
        if (patch.playMode !== undefined) {
          if (!['controller', 'all-playing'].includes(patch.playMode)) throw new GameError('Invalid play mode.');
          next.playMode = patch.playMode;
        }
        if (patch.defaultTimerSeconds !== undefined) {
          const n = Number(patch.defaultTimerSeconds);
          if (!Number.isFinite(n)) throw new GameError('Invalid timer length.');
          next.defaultTimerSeconds = Math.min(180, Math.max(5, Math.round(n)));
        }
        if (patch.rounds !== undefined) {
          const n = Number(patch.rounds);
          if (!Number.isFinite(n)) throw new GameError('Invalid number of rounds.');
          next.rounds = Math.min(20, Math.max(1, Math.round(n)));
        }
        if (patch.physical !== undefined) {
          if (!['all', 'low', 'medium'].includes(patch.physical)) throw new GameError('Invalid physical activity preference.');
          next.physical = patch.physical;
        }
        if (patch.teamOrder !== undefined) {
          if (!['rotate', 'random'].includes(patch.teamOrder)) throw new GameError('Invalid team rotation setting.');
          next.teamOrder = patch.teamOrder;
        }
        session.settings = next;
        return;
      }
      case 'add_team': {
        this.addTeam(session, { name: action.name, color: action.color, icon: action.icon });
        return;
      }
      case 'update_team': {
        const team = session.teams.find((t) => t.id === action.teamId);
        if (!team) throw new GameError('Team not found.');
        if (action.name !== undefined) {
          const name = cleanText(action.name, 30);
          if (!name) throw new GameError('Team name cannot be empty.');
          if (session.teams.some((t) => t.id !== team.id && t.name.toLowerCase() === name.toLowerCase())) {
            throw new GameError('A team with that name already exists.');
          }
          team.name = name;
        }
        if (action.color !== undefined) {
          const color = hexColor(action.color);
          if (!color) throw new GameError('Choose a valid team colour.');
          team.color = color;
        }
        if (action.icon !== undefined) {
          const icon = cleanText(action.icon, 2);
          if (!icon) throw new GameError('Choose a team icon.');
          team.icon = icon;
        }
        return;
      }
      case 'delete_team': {
        const team = session.teams.find((t) => t.id === action.teamId);
        if (!team) throw new GameError('Team not found.');
        if (session.game) {
          // Removing a team mid-game returns to the lobby. Scores already earned stay in history.
          session.game = null;
          session.privateReveal = null;
        }
        for (const pid of team.playerIds) {
          const p = session.players.find((x) => x.id === pid);
          if (p) p.teamId = null;
        }
        session.teams = session.teams.filter((t) => t.id !== team.id);
        this.renumberTeams(session);
        if (session.teams.length === 0) session.plan = null;
        return;
      }
      case 'move_team': {
        const sorted = [...session.teams].sort((a, b) => a.order - b.order);
        const idx = sorted.findIndex((t) => t.id === action.teamId);
        if (idx === -1) throw new GameError('Team not found.');
        const swapWith = action.direction === 'up' ? idx - 1 : idx + 1;
        if (swapWith < 0 || swapWith >= sorted.length) return;
        [sorted[idx], sorted[swapWith]] = [sorted[swapWith], sorted[idx]];
        sorted.forEach((t, i) => (t.order = i));
        session.teams = sorted;
        return;
      }
      case 'add_player': {
        this.addPlayer(session, action.name, action.teamId ?? null, action.kind, action.ageGroup);
        return;
      }
      case 'update_player': {
        const player = session.players.find((p) => p.id === action.playerId);
        if (!player) throw new GameError('Player not found.');
        if (action.name !== undefined) {
          const name = cleanText(action.name, 24);
          if (!name) throw new GameError('Player name cannot be empty.');
          if (session.players.some((p) => p.id !== player.id && p.name.toLowerCase() === name.toLowerCase())) {
            throw new GameError('A player with that name already exists.');
          }
          player.name = name;
        }
        if ('teamId' in action && action.teamId !== undefined) {
          const nextTeamId = action.teamId ?? null;
          if (nextTeamId !== null && !session.teams.some((t) => t.id === nextTeamId)) throw new GameError('That team does not exist.');
          if (nextTeamId !== player.teamId) {
            for (const t of session.teams) t.playerIds = t.playerIds.filter((id) => id !== player.id);
            if (nextTeamId) session.teams.find((t) => t.id === nextTeamId)!.playerIds.push(player.id);
            player.teamId = nextTeamId;
          }
        }
        if (action.kind !== undefined || action.ageGroup !== undefined) {
          const nextKind = action.kind ?? (action.ageGroup !== undefined ? 'child' : player.kind ?? 'adult');
          if (nextKind !== 'adult' && nextKind !== 'child') throw new GameError('Player type must be adult or child.');
          if (nextKind === 'adult') {
            player.kind = 'adult';
            player.ageGroup = null;
          } else {
            const nextAge = action.ageGroup !== undefined && action.ageGroup !== null ? action.ageGroup : isChildAgeGroup(player.ageGroup) ? player.ageGroup : '8-10';
            if (!isChildAgeGroup(nextAge)) throw new GameError('Choose a child age group: 5–7, 8–10 or 11–13.');
            player.kind = 'child';
            player.ageGroup = nextAge;
          }
        }
        return;
      }
      case 'remove_player': {
        const player = session.players.find((p) => p.id === action.playerId);
        if (!player) throw new GameError('Player not found.');
        session.players = session.players.filter((p) => p.id !== player.id);
        for (const t of session.teams) t.playerIds = t.playerIds.filter((id) => id !== player.id);
        if (session.privateReveal?.target.kind === 'player' && session.privateReveal.target.id === player.id) {
          session.privateReveal = null;
        }
        return;
      }
      case 'award_score': {
        const team = session.teams.find((t) => t.id === action.teamId);
        if (!team) throw new GameError('Team not found.');
        const delta = Number(action.delta);
        if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 1000) {
          throw new GameError('Enter whole points between -1000 and 1000.');
        }
        const inGame = session.game && !session.game.completedAt ? session.game : null;
        this.addScoreEvent(session, {
          teamId: team.id,
          delta,
          kind: delta > 0 ? 'award' : 'deduct',
          reason: cleanText(action.reason, 80) || (delta > 0 ? 'Host award' : 'Host deduction'),
          now,
          gameId: inGame?.gameId,
          gameInstanceId: inGame?.id,
          gameName: inGame ? GAME_MAP[inGame.gameId]?.name : undefined,
        });
        return;
      }
      case 'award_player_score': {
        const player = session.players.find((p) => p.id === action.playerId);
        if (!player) throw new GameError('Player not found.');
        const delta = Number(action.delta);
        if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 1000) {
          throw new GameError('Enter whole points between -1000 and 1000.');
        }
        const inGame = session.game && !session.game.completedAt ? session.game : null;
        this.addScoreEvent(session, {
          teamId: player.teamId ?? '',
          playerId: player.id,
          delta,
          kind: delta > 0 ? 'player_award' : 'player_deduct',
          reason: cleanText(action.reason, 80) || (delta > 0 ? 'Player bonus' : 'Player deduction'),
          now,
          gameId: inGame?.gameId,
          gameInstanceId: inGame?.id,
          gameName: inGame ? GAME_MAP[inGame.gameId]?.name : undefined,
        });
        return;
      }
      case 'undo_score': {
        const last = [...session.scoreEvents]
          .reverse()
          .find((e) => !e.undone && (e.kind === 'award' || e.kind === 'deduct' || e.kind === 'correction' || e.kind === 'player_award' || e.kind === 'player_deduct'));
        if (!last) throw new GameError('There is no score change to undo.');
        last.undone = true;
        this.addScoreEvent(session, {
          teamId: last.teamId,
          playerId: last.playerId,
          delta: -last.delta,
          kind: 'undo',
          reason: `Undo: ${last.reason}`,
          now,
          gameId: last.gameId,
          gameInstanceId: last.gameInstanceId,
          gameName: last.gameName,
          undoOf: last.id,
        });
        return;
      }
      case 'reset_scores': {
        session.scoreEvents = [];
        session.nextScoreSeq = 1;
        session.gameHistory = [];
        session.champion = null;
        session.game = null;
        session.privateReveal = null;
        for (const t of session.teams) {
          t.totalScore = 0;
          t.championshipScore = 0;
        }
        for (const p of session.players) p.points = 0;
        if (session.plan) session.plan = { ...session.plan, currentStage: 0 };
        return;
      }
      case 'reset_content': {
        session.usedContentIds = [];
        return;
      }
      case 'start_game': {
        const gameId = String(action.gameId ?? '');
        if (!GAME_MODULES[gameId]) throw new GameError('That game is not available.', 'not_found');
        if (session.game && !session.game.completedAt) {
          // Switching games mid-game leaves the old game (scores already earned persist).
          session.game = null;
          session.privateReveal = null;
        }
        if (session.plan) {
          const expected = session.plan.stages[session.plan.currentStage]?.gameId;
          if (expected !== gameId) session.plan = null;
        }
        const config = action.config && typeof action.config === 'object' ? (action.config as Record<string, unknown>) : {};
        this.startGameInternal(session, gameId, config, now);
        return;
      }
      case 'abort_game': {
        if (!session.game) throw new GameError('There is no game to leave.');
        this.abortGame(session);
        return;
      }
      case 'end_session': {
        session.game = null;
        session.privateReveal = null;
        session.plan = null;
        session.champion = this.computeChampion(session);
        session.status = 'ended';
        return;
      }
      case 'reopen_session': {
        session.status = session.teams.length > 0 ? 'ready' : 'setup';
        session.champion = null;
        return;
      }
      case 'create_recovery': {
        session.recovery = { code: makeRecoveryCode(), expiresAt: now + 10 * 60 * 1000 };
        return;
      }
      case 'start_plan': {
        const minutes = Number(action.minutes);
        if (!Number.isFinite(minutes) || minutes < 10 || minutes > 240) throw new GameError('Choose a playlist length between 10 and 240 minutes.');
        if (session.game && !session.game.completedAt) throw new GameError('Finish or leave the current game before starting a playlist.');
        session.game = null;
        session.privateReveal = null;
        const teams = session.teams.filter((t) => t.active);
        if (teams.length === 0) throw new GameError('Add at least one team before starting a playlist.');
        const maxPhysical = session.settings.physical === 'all' ? 3 : session.settings.physical === 'low' ? 1 : 2;
        const eligible = GAME_CATALOG.filter((g) => {
          if (!GAME_MODULES[g.id] || !g.supportsTeams) return false;
          if (session.settings.familyFriendly && !g.familyFriendly) return false;
          return PHYSICAL_RANK[g.physicalLevel] <= maxPhysical;
        }).map((g) => g.id);
        const built = buildNightPlan(Math.round(minutes), eligible, teams.length, action.random === true, this.rng);
        if (built.stages.length === 0) throw new GameError('No games match your current preferences, so a playlist cannot be built.');
        session.plan = {
          id: newId('plan'),
          title: built.title,
          minutes: built.totalMinutes,
          stages: built.stages.map((s) => ({ gameId: s.gameId, minutes: s.minutes, rounds: s.rounds })),
          currentStage: 0,
          startedAt: now,
        };
        const first = session.plan.stages[0];
        const mod = GAME_MODULES[first.gameId];
        this.startGameInternal(session, first.gameId, mod.planConfig(session, first.rounds), now);
        return;
      }
      case 'plan_advance': {
        const plan = session.plan;
        if (!plan) throw new GameError('There is no playlist running.');
        if (session.game && !session.game.completedAt) throw new GameError('Finish or leave the current game first.');
        if (plan.currentStage >= plan.stages.length) throw new GameError('The playlist is complete.');
        const stage = plan.stages[plan.currentStage];
        const mod = GAME_MODULES[stage.gameId];
        if (!mod) throw new GameError('The next game in the playlist is not available.');
        this.startGameInternal(session, stage.gameId, mod.planConfig(session, stage.rounds), now);
        return;
      }
      case 'cancel_plan':
      case 'leave_plan': {
        session.plan = null;
        return;
      }
      case 'game': {
        const inst = session.game;
        if (!inst) throw new GameError('No game is running.');
        if (inst.completedAt) throw new GameError('This game has finished.');
        const act = action.action as GameAction;
        if (!act || typeof act !== 'object' || typeof act.type !== 'string') throw new GameError('Invalid game action.');
        if (act.type === 'pause_timer' || act.type === 'resume_timer' || act.type === 'extend_timer') {
          this.applyTimerAction(inst, act, now);
          return;
        }
        const mod = GAME_MODULES[inst.gameId];
        if (!mod) throw new GameError('Game module missing.');
        const rt = this.makeRuntime(session, now);
        mod.action(rt, act);
        return;
      }
      default:
        throw new GameError('Unknown action.');
    }
  }

  private applyTimerAction(inst: GameInstance, act: GameAction, now: number): void {
    const t = inst.timer;
    if (act.type === 'pause_timer') {
      if (t.status !== 'running' || !t.endsAt) throw new GameError('No timer is running.');
      inst.timer = {
        status: 'paused',
        durationMs: t.durationMs,
        startedAt: t.startedAt,
        remainingMs: Math.max(0, t.endsAt - now),
        label: t.label,
      };
      return;
    }
    if (act.type === 'resume_timer') {
      if (t.status !== 'paused') throw new GameError('The timer is not paused.');
      inst.timer = {
        status: 'running',
        durationMs: t.durationMs,
        startedAt: now,
        endsAt: now + Math.max(0, t.remainingMs ?? 0),
        label: t.label,
      };
      return;
    }
    if (act.type === 'extend_timer') {
      const seconds = Number(act.seconds);
      if (!Number.isInteger(seconds) || seconds < 1 || seconds > 300) throw new GameError('Extend by 1 to 300 seconds.');
      if (t.status === 'running' && t.endsAt) {
        inst.timer = { ...t, endsAt: t.endsAt + seconds * 1000, durationMs: t.durationMs + seconds * 1000 };
      } else if (t.status === 'paused') {
        inst.timer = { ...t, remainingMs: (t.remainingMs ?? 0) + seconds * 1000, durationMs: t.durationMs + seconds * 1000 };
      } else {
        throw new GameError('The timer is not running.');
      }
    }
  }

  // ------------------------------------------------------------------
  // Timers (server-authoritative)
  // ------------------------------------------------------------------

  private armTimer(session: InternalSession): void {
    const existing = this.timers.get(session.id);
    if (existing) clearTimeout(existing);
    this.timers.delete(session.id);
    const t = session.game && !session.game.completedAt ? session.game.timer : null;
    if (!t || t.status !== 'running' || !t.endsAt) return;
    const delay = Math.max(0, t.endsAt - this.now()) + 5;
    const handle = setTimeout(() => {
      this.timers.delete(session.id);
      this.handleTimerDue(session.id);
    }, Math.min(delay, 2_147_483_000));
    if (typeof (handle as any).unref === 'function') (handle as any).unref();
    this.timers.set(session.id, handle);
  }

  private handleTimerDue(sessionId: string): void {
    const current = this.get(sessionId);
    if (!current) return;
    const now = this.now();
    const draft = structuredClone(current);
    if (!this.expireTimerIfDue(draft, now)) {
      this.armTimer(current);
      return;
    }
    draft.revision = current.revision;
    this.finalizeDraft(draft);
    this.commit(draft, now, 'TIMER_EXPIRED', 'system', {});
  }

  private expireTimerIfDue(session: InternalSession, now: number): boolean {
    const inst = session.game;
    if (!inst || inst.completedAt) return false;
    const t = inst.timer;
    if (t.status !== 'running' || !t.endsAt || now < t.endsAt) return false;
    inst.timer = { ...t, status: 'expired', remainingMs: 0 };
    const mod = GAME_MODULES[inst.gameId];
    if (mod) {
      try {
        mod.onTimerExpired(this.makeRuntime(session, now));
      } catch (err) {
        console.error('[engine] onTimerExpired failed', err);
      }
    }
    return true;
  }

  dispose(): void {
    for (const handle of this.timers.values()) clearTimeout(handle);
    this.timers.clear();
  }

  // ------------------------------------------------------------------
  // Role-aware state projections
  // ------------------------------------------------------------------

  private rankedTeams(session: InternalSession): { team: Team; position: number }[] {
    const mode = session.settings.scoringMode;
    // Championship mode ranks by championship points, with the native score as a tie-breaker.
    const key = (t: Team): [number, number] => (mode === 'championship' ? [t.championshipScore, t.totalScore] : [t.totalScore, 0]);
    const sorted = [...session.teams].sort((a, b) => key(b)[0] - key(a)[0] || key(b)[1] - key(a)[1] || a.order - b.order);
    // Standard competition ranking: 1, 1, 3, 4 for tied scores.
    return sorted.map((team) => {
      const k = key(team).join('|');
      const position = sorted.findIndex((t) => key(t).join('|') === k) + 1;
      return { team, position };
    });
  }

  private publicTeams(session: InternalSession): PublicTeam[] {
    const rp = session.game ? roundPointsFor(session, session.game.id) : {};
    return this.rankedTeams(session).map(({ team, position }) => ({
      id: team.id,
      name: team.name,
      color: team.color,
      icon: team.icon,
      totalScore: team.totalScore,
      championshipScore: team.championshipScore,
      roundScore: rp[team.id] ?? 0,
      active: session.game?.activeTeamId === team.id,
      position,
      playerNames: team.playerIds.map((id) => session.players.find((p) => p.id === id)?.name).filter((n): n is string => !!n),
    }));
  }

  /** Player leaderboard ranked by personal bonus points (ties share a place). */
  publicPlayers(session: InternalSession): PublicPlayer[] {
    const ranked = [...session.players].sort((a, b) => (b.points ?? 0) - (a.points ?? 0) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
    return ranked.map((player) => {
      const team = session.teams.find((t) => t.id === player.teamId) ?? null;
      return {
        id: player.id,
        name: player.name,
        teamId: team?.id ?? null,
        teamName: team?.name ?? null,
        teamColor: team?.color ?? null,
        teamIcon: team?.icon ?? null,
        kind: player.kind,
        points: player.points ?? 0,
        position: ranked.findIndex((p) => (p.points ?? 0) === (player.points ?? 0)) + 1,
      };
    });
  }

  buildPublicState(session: InternalSession, now: number = this.now()): PublicState {
    const game = session.game;
    const mod = game ? GAME_MODULES[game.gameId] : undefined;
    let gameEnvelope: PublicState['game'] = null;
    if (game && mod) {
      const rt: ViewRuntime = { session, instance: game, content: this.content };
      const view: PublicGameView = mod.publicView(rt);
      gameEnvelope = {
        gameId: game.gameId,
        name: mod.meta.name,
        icon: mod.meta.icon,
        phase: game.phase,
        round: game.round,
        totalRounds: game.totalRounds,
        activeTeamId: game.activeTeamId,
        timer: game.timer,
        view,
        result: game.result,
      };
    }
    const nextStage = session.plan && session.plan.currentStage < session.plan.stages.length ? session.plan.stages[session.plan.currentStage] : null;
    return {
      role: 'public',
      serverNow: now,
      revision: session.revision,
      sessionId: session.id,
      name: session.name,
      status: session.status,
      format: session.format,
      scoringMode: session.settings.scoringMode,
      playMode: session.settings.playMode,
      teams: this.publicTeams(session),
      players: this.publicPlayers(session),
      game: gameEnvelope,
      gameHistory: session.gameHistory.map((h) => ({ gameId: h.gameId, gameName: h.gameName, icon: h.icon, winnerTeamIds: h.result.winnerTeamIds })),
      champion: session.champion,
      plan: session.plan
        ? {
            title: session.plan.title,
            currentStage: Math.min(session.plan.currentStage, session.plan.stages.length),
            totalStages: session.plan.stages.length,
            nextGameName: nextStage ? GAME_MAP[nextStage.gameId]?.name : undefined,
          }
        : null,
      usedContentCount: session.usedContentIds.length,
    };
  }

  buildControllerState(session: InternalSession, now: number = this.now(), presence = { displays: 0, players: 0 }): ControllerState {
    const game = session.game;
    const mod = game ? GAME_MODULES[game.gameId] : undefined;
    let gameEnvelope: ControllerState['game'] = null;
    if (game && mod) {
      const rt: ViewRuntime = { session, instance: game, content: this.content };
      const view: ControllerGameView = mod.controllerView(rt);
      gameEnvelope = {
        gameId: game.gameId,
        name: mod.meta.name,
        icon: mod.meta.icon,
        phase: game.phase,
        round: game.round,
        totalRounds: game.totalRounds,
        activeTeamId: game.activeTeamId,
        timer: game.timer,
        view,
        result: game.result,
        instanceId: game.id,
        startedAt: game.startedAt,
      };
    }
    const recoverActive = session.recovery && session.recovery.expiresAt > now ? session.recovery : null;
    return {
      role: 'controller',
      serverNow: now,
      revision: session.revision,
      session: {
        id: session.id,
        code: session.code,
        pairCode: session.pairCode,
        name: session.name,
        status: session.status,
        format: session.format,
        teams: structuredClone([...session.teams].sort((a, b) => a.order - b.order)),
        players: structuredClone(session.players),
        settings: { ...session.settings },
        scoreEvents: structuredClone(session.scoreEvents.slice(-200)),
        gameHistory: structuredClone(session.gameHistory),
        usedContentIds: [...session.usedContentIds],
        plan: session.plan ? structuredClone(session.plan) : null,
        createdAt: session.createdAt,
        champion: session.champion,
        recovery: recoverActive ? { ...recoverActive } : null,
      },
      game: gameEnvelope,
      privateReveal: session.privateReveal && session.privateReveal.active ? structuredClone(session.privateReveal) : null,
      presence,
    };
  }

  buildPlayerState(session: InternalSession, playerId: string, now: number = this.now()): PlayerState | null {
    const player = session.players.find((p) => p.id === playerId);
    if (!player) return null;
    const team = session.teams.find((t) => t.id === player.teamId) ?? null;
    const mod = session.game ? GAME_MODULES[session.game.gameId] : undefined;
    const activeTeam = session.game?.activeTeamId ? session.teams.find((t) => t.id === session.game!.activeTeamId) : undefined;
    const playerGameView =
      session.game && mod && session.settings.playMode === 'all-playing'
        ? mod.publicView({ session, instance: session.game, content: this.content })
        : undefined;
    return {
      role: 'player',
      serverNow: now,
      revision: session.revision,
      sessionId: session.id,
      sessionName: session.name,
      playerId: player.id,
      playerName: player.name,
      team: team ? { id: team.id, name: team.name, color: team.color, icon: team.icon } : null,
      teams: this.publicTeams(session),
      players: this.publicPlayers(session),
      points: player.points ?? 0,
      game:
        session.game && mod
          ? {
              name: mod.meta.name,
              phase: session.game.phase,
              round: session.game.round,
              totalRounds: session.game.totalRounds,
              activeTeamName: activeTeam?.name,
              playMode: session.settings.playMode,
              timer: session.game.timer,
              view: playerGameView,
            }
          : null,
      status: session.status,
      scoringMode: session.settings.scoringMode,
      playMode: session.settings.playMode,
      champion: session.champion,
    };
  }

  /** Checks whether a private reveal is addressed to a given player device. */
  static revealMatchesPlayer(reveal: { target: PrivateTarget } | null, player: { id: string; teamId: string | null }): boolean {
    if (!reveal) return false;
    if (reveal.target.kind === 'host') return false;
    if (reveal.target.kind === 'player') return reveal.target.id === player.id;
    if (reveal.target.kind === 'team') return !!player.teamId && reveal.target.id === player.teamId;
    return false;
  }
}

export { CHAMPIONSHIP_TABLE, GameError };
