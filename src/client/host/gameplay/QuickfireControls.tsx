import { useState } from 'react';
import type { GameLibraryEntry } from '../../../shared/protocol';
import type { CategoriesControllerView, ControllerState, FiveSecondControllerView } from '../../../shared/types';
import { Button, Card, cn } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { IntroCard, NextButton, TeamPill, type ActiveGame, type RunFn } from './shared';

export function FiveSecondControls({ state, game, view, meta, run }: { state: ControllerState; game: ActiveGame; view: FiveSecondControllerView; meta?: GameLibraryEntry; run: RunFn }) {
  const isLast = game.round >= game.totalRounds;
  const [busy, setBusy] = useState(false);
  if (game.phase === 'intro' || !view.teamId) {
    return <IntroCard meta={meta} icon={meta?.icon} instructions={view.instructions} onStart={() => void run({ type: 'start' })} />;
  }
  const judge = async (success: boolean) => {
    setBusy(true);
    await run({ type: 'judge', success });
    setBusy(false);
  };
  const judged = view.judged === true || view.success === true || view.success === false;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <TeamPill state={state} teamId={view.teamId} />
      </div>
      {view.stage === 'ready' && (
        <Card className="space-y-3 text-center">
          <div className="text-xs font-extrabold tracking-[0.2em] text-white/55 uppercase">Category (not shown on TV yet)</div>
          <div className="text-2xl font-black">{view.prompt}</div>
          <p className="text-sm text-white/60">
            Tap start to show it on the TV. You get 2 seconds to read it out (3 seconds with kids), then the 5-second timer starts.
          </p>
          <Button size="big" onClick={() => void run({ type: 'begin' })}>
            <Icon name="play" className="h-5 w-5" /> Show Category
          </Button>
        </Card>
      )}
      {view.stage === 'reading' && (
        <Card className="space-y-3 text-center">
          <div className="text-xs font-extrabold tracking-[0.2em] text-white/55 uppercase">Read it out loud</div>
          <div className="text-2xl font-black">{view.prompt}</div>
          <div className="anim-pulse-soft inline-flex items-center justify-center gap-1.5 text-lg font-black text-amber-200"><Icon name="timer" className="h-5 w-5" /> 5 seconds starts automatically…</div>
        </Card>
      )}
      {view.stage === 'playing' && (
        <Card className="space-y-3 text-center">
          <div className="text-xs font-extrabold tracking-[0.2em] text-white/55 uppercase">Category</div>
          <div className="text-2xl font-black">{view.prompt}</div>
          <div className="anim-pulse-soft inline-flex items-center justify-center gap-1.5 text-lg font-black text-amber-200"><Icon name="timer" className="h-5 w-5" /> 5 seconds running…</div>
          <Button size="big" variant="success" disabled={busy} onClick={() => judge(true)}>
            <Icon name="check" className="h-5 w-5" strokeWidth={2.6} /> Three answers! +2
          </Button>
          <Button size="lg" variant="secondary" className="w-full" disabled={busy} onClick={() => judge(false)}>
            <Icon name="x" className="h-5 w-5" strokeWidth={2.6} /> Didn't make it
          </Button>
        </Card>
      )}
      {view.stage === 'result' && (
        <Card className="space-y-3 text-center">
          <div className="text-xs font-extrabold tracking-[0.2em] text-white/55 uppercase">Category</div>
          <div className="text-xl font-black">{view.prompt}</div>
          {judged ? (
            <div className={cn('rounded-2xl border px-4 py-3 text-lg font-black', view.success ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200' : 'border-white/15 bg-white/5 text-white/65')}>
              {view.success ? <span className="inline-flex items-center gap-1.5"><Icon name="check" className="h-5 w-5" strokeWidth={2.6} /> Three answers! +{view.points ?? 2} points</span> : <span className="inline-flex items-center gap-1.5"><Icon name="x" className="h-5 w-5" strokeWidth={2.6} /> Time's up — no points</span>}
            </div>
          ) : (
            <div>
              <div className="mb-2 text-xs font-extrabold tracking-[0.2em] text-white/55 uppercase">Did they name three answers in time?</div>
              <div className="grid grid-cols-2 gap-2">
                <Button size="xl" variant="success" disabled={busy} onClick={() => judge(true)}>
                  <Icon name="check" className="h-5 w-5" strokeWidth={2.6} /> Yes (+2)
                </Button>
                <Button size="xl" variant="secondary" disabled={busy} onClick={() => judge(false)}>
                  <Icon name="x" className="h-5 w-5" strokeWidth={2.6} /> No
                </Button>
              </div>
            </div>
          )}
          <NextButton isLast={isLast} label="Next Team" onClick={() => void run({ type: 'next' })} disabled={!judged} />
        </Card>
      )}
    </div>
  );
}

export function CategoriesControls({ state, game, view, meta, run }: { state: ControllerState; game: ActiveGame; view: CategoriesControllerView; meta?: GameLibraryEntry; run: RunFn }) {
  const isLast = game.round >= game.totalRounds;
  if (game.phase === 'intro' || !view.teamId) {
    return <IntroCard meta={meta} icon={meta?.icon} instructions={view.instructions} onStart={() => void run({ type: 'start' })} />;
  }
  return (
    <div className="space-y-3">
      <TeamPill state={state} teamId={view.teamId} />
      {view.stage === 'ready' && (
        <Card className="space-y-3 text-center">
          <div className="text-xs font-extrabold tracking-[0.2em] text-white/55 uppercase">Category (hidden from TV until you start)</div>
          <div className="text-2xl font-black">{view.upcomingCategory ?? view.category}</div>
          <p className="text-sm text-white/60">Tap +1 for every valid answer. One point each. The timer runs the turn.</p>
          <Button size="big" onClick={() => void run({ type: 'begin' })}>
            <Icon name="play" className="h-5 w-5" /> Start Timer
          </Button>
        </Card>
      )}
      {view.stage === 'playing' && (
        <Card className="space-y-3 text-center">
          <div className="text-sm font-extrabold tracking-wide text-cyan-200 uppercase">{view.category}</div>
          <div className="text-7xl font-black text-emerald-300 tabular-nums">{view.count ?? 0}</div>
          <div className="grid grid-cols-2 gap-2">
            <Button size="big" variant="success" onClick={() => void run({ type: 'add_point' })}>
              +1 Answer
            </Button>
            <Button size="big" variant="secondary" onClick={() => void run({ type: 'remove_point' })}>
              −1 Undo
            </Button>
          </div>
          <Button size="xl" variant="cyan" onClick={() => void run({ type: 'finish' })}>
            End Turn
          </Button>
        </Card>
      )}
      {view.stage === 'result' && (
        <Card className="space-y-3 text-center">
          <div className="text-sm font-extrabold tracking-wide text-cyan-200 uppercase">{view.category}</div>
          <div className={cn('rounded-2xl border px-4 py-3 text-lg font-black', (view.points ?? 0) > 0 ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200' : 'border-white/15 bg-white/5 text-white/65')}>
            {(view.count ?? 0) > 0 ? <span className="inline-flex items-center gap-1.5"><Icon name="check" className="h-5 w-5" strokeWidth={2.6} /> {view.count} answers · +{view.points ?? 0} points</span> : 'No valid answers — no points'}
          </div>
          <NextButton isLast={isLast} label="Next Team" onClick={() => void run({ type: 'next' })} />
        </Card>
      )}
    </div>
  );
}
