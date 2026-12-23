import { useEffect, useRef, useState } from 'react';
import type { TimerState } from '../../shared/types';

export interface Countdown {
  /** Milliseconds left, clamped at zero. */
  remainingMs: number;
  /** Whole seconds left, rounded up (so 0 means expired). */
  seconds: number;
  /** 0..1 fraction of the timer still left. */
  progress: number;
  /** True when a running timer has reached its deadline according to this device's clock. */
  expired: boolean;
  running: boolean;
}

/**
 * Renders a server-authoritative timer locally.
 * The server stores absolute deadlines (endsAt in server time). Clients compare that
 * deadline against their own clock corrected by the server offset, so refreshes,
 * backgrounding and reconnects never add time.
 */
export function useCountdown(timer: TimerState | undefined | null, offset: number): Countdown {
  const compute = (): Countdown => {
    if (!timer || timer.status === 'idle') {
      return { remainingMs: 0, seconds: 0, progress: 0, expired: false, running: false };
    }
    const durationMs = Math.max(1, timer.durationMs);
    if (timer.status === 'paused') {
      const remainingMs = Math.max(0, timer.remainingMs ?? 0);
      return {
        remainingMs,
        seconds: Math.ceil(remainingMs / 1000),
        progress: Math.min(1, remainingMs / durationMs),
        expired: false,
        running: false,
      };
    }
    const endsAt = timer.endsAt ?? 0;
    const remainingMs = Math.max(0, endsAt - (Date.now() + offset));
    return {
      remainingMs,
      seconds: Math.ceil(remainingMs / 1000),
      progress: Math.min(1, remainingMs / durationMs),
      expired: remainingMs <= 0,
      running: true,
    };
  };

  const [snap, setSnap] = useState<Countdown>(compute);
  const timerKey = timer ? `${timer.status}:${timer.endsAt ?? ''}:${timer.remainingMs ?? ''}:${timer.durationMs}` : 'none';
  const computeRef = useRef(compute);
  computeRef.current = compute;

  useEffect(() => {
    setSnap(computeRef.current());
    const active = timer && timer.status === 'running';
    if (!active) return;
    const id = window.setInterval(() => setSnap(computeRef.current()), 100);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timerKey, offset]);

  return snap;
}

/** Formats seconds as m:ss. */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.ceil(totalSeconds));
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${String(sec).padStart(2, '0')}`;
}
