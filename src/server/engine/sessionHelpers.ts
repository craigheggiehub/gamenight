import type { GameAction, SessionSettings, Team } from '../../shared/types';
import { newId } from '../security';
import { GameError, type GameInstance, type InternalSession } from './types';

export const MAX_TEAMS = 16;
export const MAX_PLAYERS = 60;
export const RECOVERY_TTL_MS = 24 * 60 * 60 * 1000;
export const DEFAULT_SESSION_TTL_MS = 24 * 60 * 60 * 1000;
export const PHYSICAL_RANK: Record<string, number> = { none: 0, low: 1, medium: 2, high: 3 };

export function hexColor(value: unknown): string | null {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value) ? value.toUpperCase() : null;
}

export function newGameInstance(gameId: string, index: number, now: number): GameInstance {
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

/** Applies a validated settings patch. Throws GameError before changing the session. */
export function applySettingsPatch(current: SessionSettings, patch: Partial<SessionSettings>): SessionSettings {
  const next: SessionSettings = { ...current };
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
  return next;
}

/** Pause, resume or extend the active game timer. Mutates only the timer on the instance. */
export function applyTimerAction(inst: GameInstance, act: GameAction, now: number): void {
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

export function computeChampion(session: InternalSession): { teamIds: string[]; decidedBy: 'native' | 'championship' } {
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
