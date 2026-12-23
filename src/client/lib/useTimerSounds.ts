import { useEffect, useRef } from 'react';
import type { TimerState } from '../../shared/types';
import type { Countdown } from './useCountdown';
import { sound } from './sound';

/**
 * Plays countdown cues on any device that shows a timer:
 * a warning beep at 10 seconds, a tick each second for the last five,
 * a sharper tick for the last three, then the time-up buzzer.
 * The buzzer plays when a running timer expires (by the server or by the local clock),
 * not when a page is opened on a timer that had already expired.
 * Sounds are never the only signal: the visible timer and colours always change too.
 */
export function useTimerSounds(timer: TimerState | undefined | null, cd: Countdown, enabled = true): void {
  const lastTickRef = useRef<number | null>(null);
  const warnedRef = useRef(false);
  const chimedRef = useRef<string | null>(null);
  const keyRef = useRef<string>('none');
  const statusRef = useRef<string | undefined>(timer?.status);
  const key = timer ? `${timer.status}:${timer.endsAt ?? ''}:${timer.remainingMs ?? ''}:${timer.durationMs}` : 'none';
  // A countdown keeps its deadline when the server changes status from running to expired.
  // Track that deadline so the time-up sound plays once, not twice.
  const deadlineKey = timer?.endsAt ? `endsAt:${timer.endsAt}` : key;

  useEffect(() => {
    if (!enabled) {
      // Reading-time timers are visual only. Reset the sound state so the answer timer starts with a clean cue.
      keyRef.current = key;
      statusRef.current = undefined;
      lastTickRef.current = null;
      warnedRef.current = false;
      return;
    }
    if (keyRef.current !== key) {
      keyRef.current = key;
      lastTickRef.current = null;
      warnedRef.current = false;
    }
    const prevStatus = statusRef.current;
    const status = timer?.status;
    statusRef.current = status;
    if (!timer) return;

    if (status === 'expired' || (status === 'running' && cd.expired)) {
      const wasRunning = prevStatus === 'running' || status === 'running';
      if (wasRunning && chimedRef.current !== deadlineKey) {
        chimedRef.current = deadlineKey;
        sound.play('timeup');
      }
      return;
    }
    if (status !== 'running') return;

    // Short rising cue when a fresh countdown starts (not when resuming from pause).
    if (prevStatus !== 'running' && prevStatus !== 'paused') sound.play('go');

    if (!warnedRef.current && cd.seconds <= 10 && cd.seconds > 5) {
      warnedRef.current = true;
      sound.play('warn');
    }
    if (cd.seconds <= 5 && cd.seconds > 0 && lastTickRef.current !== cd.seconds) {
      lastTickRef.current = cd.seconds;
      sound.play(cd.seconds <= 3 ? 'tickUrgent' : 'tick');
    }
  }, [enabled, key, deadlineKey, timer, timer?.status, cd.seconds, cd.expired]);
}
