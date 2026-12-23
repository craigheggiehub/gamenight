import { CHILD_AGE_GROUPS, type ChildAgeGroup, type ContentItem, type Team } from '../../shared/types';
import type { InternalSession } from '../engine/types';

export function readInt(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

export function readStringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out = value.filter((v): v is string => typeof v === 'string' && v.trim().length > 0).map((v) => v.trim());
  return out.length > 0 ? out : undefined;
}

export function shuffle<T>(input: T[], rng: () => number): T[] {
  const arr = [...input];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Fair turn planning. "rotate" follows team order from a random starting team
 * (so the same team is not always first). "random" shuffles each full cycle
 * and never repeats a team across a cycle boundary.
 */
export function planTurns(teams: Team[], rounds: number, rng: () => number, mode: 'rotate' | 'random'): string[] {
  const ids = teams
    .filter((t) => t.active)
    .sort((a, b) => a.order - b.order)
    .map((t) => t.id);
  if (ids.length === 0 || rounds <= 0) return [];
  const out: string[] = [];
  if (mode === 'random') {
    while (out.length < rounds) {
      const cycle = shuffle(ids, rng);
      if (out.length > 0 && cycle.length > 1 && cycle[0] === out[out.length - 1]) {
        cycle.push(cycle.shift() as string);
      }
      out.push(...cycle);
    }
    return out.slice(0, rounds);
  }
  const start = Math.floor(rng() * ids.length) % ids.length;
  for (let i = 0; i < rounds; i++) out.push(ids[(start + i) % ids.length]);
  return out;
}

/** The youngest child age group in the session, or null when everyone is an adult. */
export function childAgeBand(session: InternalSession): ChildAgeGroup | null {
  const bands = session.players
    .filter((p) => p.kind === 'child' && !!p.ageGroup && CHILD_AGE_GROUPS.includes(p.ageGroup))
    .map((p) => p.ageGroup as ChildAgeGroup);
  if (bands.length === 0) return null;
  return CHILD_AGE_GROUPS.find((band) => bands.includes(band)) ?? null;
}

export function defaultContentFilter(session: InternalSession): (item: ContentItem) => boolean {
  const pref = session.settings.difficulty;
  const family = session.settings.familyFriendly;
  const band = childAgeBand(session);
  return (item) => {
    if (family && (item.familyFriendly === false || item.ageRating === 'teen')) return false;
    const childItem = Array.isArray(item.ageGroups) && item.ageGroups.length > 0;
    if (band) {
      // Child-tailored mode: only this age group's child items are eligible. Other age groups are hidden.
      // The picker prefers these child items; general family-friendly items stay as a fallback.
      if (childItem && !item.ageGroups!.includes(band)) return false;
      return true;
    }
    // Child-only items never appear in an adult-only session.
    if (childItem) return false;
    if (pref !== 'mixed' && item.difficulty !== pref) return false;
    return true;
  };
}

export function timerIdle() {
  return { status: 'idle' as const, durationMs: 0 };
}

export function roundPointsFor(session: InternalSession, instanceId: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const t of session.teams) out[t.id] = 0;
  for (const e of session.scoreEvents) {
    if (e.kind === 'championship') continue;
    if (e.gameInstanceId !== instanceId) continue;
    out[e.teamId] = (out[e.teamId] ?? 0) + e.delta;
  }
  return out;
}
