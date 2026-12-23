import type { GameLibraryEntry } from '../../../shared/protocol';
import type { ControllerState, GameAction, TimerState } from '../../../shared/types';
import type { AckResult } from '../../lib/socket';
import { formatClock, useCountdown } from '../../lib/useCountdown';
import { useTimerSounds } from '../../lib/useTimerSounds';
import { Button, Card, TeamDot, cn } from '../../components/ui';
import { GameIcon, Icon } from '../../components/Icon';

export type ActiveGame = NonNullable<ControllerState['game']>;
export type RunFn = (action: GameAction) => Promise<AckResult>;

export function TeamPill({ state, teamId }: { state: ControllerState; teamId?: string | null }) {
  const team = state.session.teams.find((t) => t.id === teamId);
  if (!team) return null;
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/8 py-1 pr-3 pl-1.5 text-sm font-extrabold">
      <TeamDot color={team.color} icon={team.icon} size="sm" />
      {team.name}
    </span>
  );
}

export function HostTimer({ timer, offset, run, readOnly = false }: { timer: TimerState; offset: number; run: RunFn; readOnly?: boolean }) {
  const cd = useCountdown(timer, offset);
  useTimerSounds(timer, cd, !readOnly);
  if (!timer || timer.status === 'idle') return null;
  const running = timer.status === 'running';
  const paused = timer.status === 'paused';
  const urgent = running && cd.seconds <= 5;
  return (
    <div className="glass sticky top-2 z-20 mb-3 rounded-2xl px-3 py-2">
      <div className="flex items-center gap-3">
        <div className={cn('min-w-[4.4rem] text-center font-mono text-3xl font-black tabular-nums', urgent ? 'text-rose-300' : paused ? 'text-amber-200' : 'text-white')}>
          {paused ? <Icon name="pause" className="mx-auto h-7 w-7 text-amber-200" /> : formatClock(cd.seconds)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-xs font-bold text-white/60">
            {timer.label ?? 'Timer'}
            {paused ? ' · paused' : cd.expired ? ' · time is up' : ''}
          </div>
          <div className="timer-bar mt-1">
            <div className={cn('timer-bar-fill', urgent ? 'danger' : cd.progress < 0.34 ? 'warn' : '')} style={{ width: `${Math.round(cd.progress * 100)}%` }} />
          </div>
        </div>
        {!readOnly && (running || paused) && (
          <div className="flex shrink-0 gap-1.5">
            <Button size="sm" variant="secondary" aria-label={running ? 'Pause timer' : 'Resume timer'} onClick={() => run(running ? { type: 'pause_timer' } : { type: 'resume_timer' })}>
              {running ? <Icon name="pause" className="h-4 w-4" /> : <Icon name="play" className="h-4 w-4" />}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => run({ type: 'extend_timer', seconds: 15 })}>
              +15s
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

export function IntroCard({ meta, instructions, scoring, onStart, icon }: { meta?: GameLibraryEntry; instructions?: string[]; scoring?: string; onStart: () => void; icon?: string }) {
  const steps = instructions && instructions.length > 0 ? instructions : meta?.howToPlay ?? [];
  return (
    <Card className="anim-rise relative overflow-hidden">
      <div className="pointer-events-none absolute -top-16 -right-10 h-44 w-44 rounded-full bg-pink-500/25 blur-3xl" aria-hidden="true" />
      <div className="flex items-center gap-3">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/15 bg-gradient-to-br from-pink-500/30 via-violet-600/25 to-cyan-500/20 text-amber-100 shadow-lg shadow-violet-900/30" aria-hidden="true">
          <GameIcon icon={icon ?? meta?.icon} className="h-8 w-8" />
        </div>
        <div>
          <div className="text-xs font-extrabold tracking-[0.2em] text-white/55 uppercase">Get ready</div>
          <h2 className="text-2xl font-black">{meta?.name}</h2>
        </div>
      </div>
      <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm text-white/80">
        {steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      {(scoring || meta?.scoring) && (
        <p className="mt-3 rounded-2xl border border-white/10 bg-black/25 p-3 text-sm text-white/70">
          <span className="font-bold text-white">Points: </span>
          {scoring ?? meta?.scoring}
        </p>
      )}
      <Button size="xl" className="mt-4" onClick={onStart}>
        <Icon name="play" className="h-5 w-5" /> Start {meta?.name ?? 'Game'}
      </Button>
    </Card>
  );
}

export function NextButton({ isLast, label, onClick, disabled }: { isLast: boolean; label?: string; onClick: () => void; disabled?: boolean }) {
  return (
    <Button size="xl" variant="cyan" className="mt-3" onClick={onClick} disabled={disabled}>
      {isLast ? <><Icon name="flag" className="h-5 w-5" /> Finish Game</> : <>{label ?? 'Next'} <Icon name="arrowRight" className="h-5 w-5" /></>}
    </Button>
  );
}
