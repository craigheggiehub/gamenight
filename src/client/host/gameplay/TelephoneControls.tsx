import { useEffect, useState } from 'react';
import type { GameLibraryEntry } from '../../../shared/protocol';
import type { ControllerState, TelephoneControllerView } from '../../../shared/types';
import { Button, Card, cn } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { IntroCard, NextButton, type ActiveGame, type RunFn } from './shared';

export function TelephoneControls({ state, game, view, meta, run }: { state: ControllerState; game: ActiveGame; view: TelephoneControllerView; meta?: GameLibraryEntry; run: RunFn }) {
  const isLast = game.round >= game.totalRounds;
  const [guess, setGuess] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setGuess('');
  }, [game.round, game.instanceId]);

  if (view.stage === 'intro' || game.phase === 'intro') {
    return <IntroCard meta={meta} icon="📞" instructions={view.instructions} onStart={() => void run({ type: 'start' })} />;
  }
  const last = view.players[view.players.length - 1];
  const first = view.players[0];
  const allPlaying = state.session.settings.playMode === 'all-playing';
  const promptOnThisPhone = !!view.promptOnController;

  return (
    <div className="space-y-3">
      {view.stage === 'handoff' && allPlaying && (
        <Card className="space-y-3">
          <h3 className="flex items-center gap-2 text-xl font-black"><Icon name="phoneHandset" className="h-5 w-5 text-amber-200" /> {view.promptOpen && !promptOnThisPhone ? `${first?.name ?? 'Player 1'}, check your phone` : `${first?.name ?? 'Player 1'}, get ready on your phone`}</h3>
          <p className="text-sm text-white/65">
            Only {first?.name ?? 'the first player'} sees the secret prompt, on their own phone. They must have joined the session on that phone. They will act it out for {view.players[1]?.name ?? 'the next player'} without words. The TV keeps the chain hidden.
          </p>
          {!view.promptOpen && (
            <>
              <Button size="xl" onClick={() => void run({ type: 'open_prompt' })}>
                <Icon name="eye" className="h-5 w-5" /> Send Secret Prompt to {first?.name ?? 'Player 1'}'s Phone
              </Button>
              <Button variant="secondary" size="lg" className="w-full" onClick={() => void run({ type: 'open_prompt', onController: true })}>
                <Icon name="eyeOff" className="h-4 w-4" /> No phone? Show on this phone instead
              </Button>
            </>
          )}
          {view.promptOpen && !promptOnThisPhone && view.canStartActing && (
            <>
              <p className="text-xs text-white/45">The TV shows who is acting. Start acting when {first?.name ?? 'the first player'} has read the prompt.</p>
              <Button size="xl" variant="success" onClick={() => void run({ type: 'begin_acting' })}>
                <Icon name="play" className="h-5 w-5" /> Start Acting
              </Button>
            </>
          )}
          {view.promptOpen && promptOnThisPhone && (
            <p className="text-sm font-semibold text-amber-200">Hide the prompt on this phone to start acting.</p>
          )}
        </Card>
      )}

      {view.stage === 'handoff' && !allPlaying && (
        <Card className="space-y-3">
          <h3 className="flex items-center gap-2 text-xl font-black"><Icon name="phoneHandset" className="h-5 w-5 text-amber-200" /> Pass the phone to {first?.name ?? 'the first player'}</h3>
          <p className="text-sm text-white/65">
            Only {first?.name ?? 'they'} should see the secret prompt. They will act it out for {view.players[1]?.name ?? 'the next player'} without words. The TV keeps the chain hidden.
          </p>
          <Button size="xl" disabled={view.promptOpen} onClick={() => void run({ type: 'open_prompt' })}>
            <Icon name="eye" className="h-5 w-5" /> Show Secret Prompt to {first?.name ?? 'Player 1'}
          </Button>
        </Card>
      )}

      {view.stage === 'acting' && (
        <Card className="space-y-3 text-center">
          <div className="text-xs font-extrabold tracking-[0.2em] text-white/55 uppercase">
            Actor {view.actorIndex + 1} of {view.totalActors}
          </div>
          <h3 className="text-2xl font-black">
            {view.actorName} <span className="text-white/50">acts for</span> {view.receiverName}
          </h3>
          <div className="flex flex-wrap justify-center gap-1.5 text-xs font-bold">
            {view.players.map((p, i) => (
              <span
                key={`${p.name}-${i}`}
                className={cn(
                  'rounded-full px-2.5 py-1',
                  i === view.actorIndex ? 'bg-cyan-400/25 text-white' : i === view.actorIndex + 1 ? 'bg-pink-500/25 text-white' : i < view.actorIndex ? 'bg-white/10 text-white/50' : 'bg-white/5 text-white/35',
                )}
              >
                {p.name}
              </span>
            ))}
          </div>
          <Button size="xl" variant="cyan" onClick={() => void run({ type: 'next_actor' })}>
            {view.actorIndex + 1 >= (view.totalActors ?? 0) ? <>Last actor done <Icon name="arrowRight" className="h-4 w-4" /> Final Guess</> : <>Next: {view.receiverName} acts <Icon name="arrowRight" className="h-4 w-4" /></>}
          </Button>
        </Card>
      )}

      {view.stage === 'final-guess' && (
        <Card className="space-y-3">
          <h3 className="flex items-center justify-center gap-2 text-center text-2xl font-black"><Icon name="mic" className="h-6 w-6 text-amber-200" /> {last?.name ?? 'Final player'}, what was the original prompt?</h3>
          <p className="text-center text-sm text-white/60">They guess out loud. Type what they said (optional), then reveal.</p>
          <input className="input" placeholder="What did they guess? (optional)" value={guess} onChange={(e) => setGuess(e.target.value)} maxLength={80} aria-label="Final guess" />
          <Button
            size="xl"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await run({ type: 'finish_guess', guess: guess.trim() || 'No guess given' });
              setBusy(false);
            }}
          >
            <Icon name="sparkles" className="h-5 w-5" /> Reveal the Original Prompt
          </Button>
        </Card>
      )}

      {view.stage === 'result' && (
        <Card className="space-y-3">
          <div>
            <div className="text-xs font-extrabold tracking-[0.2em] text-white/55 uppercase">Original prompt</div>
            <div className="mt-1 text-2xl font-black">{view.originalPrompt}</div>
          </div>
          <div>
            <div className="text-xs font-extrabold tracking-[0.2em] text-white/55 uppercase">{last?.name ?? 'Final player'} guessed</div>
            <div className="mt-1 text-lg font-bold text-white/80">“{view.finalGuess || 'No guess'}”</div>
          </div>
          {view.scored ? (
            <div className={cn('rounded-2xl border px-4 py-3 text-center text-lg font-black', view.correct ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200' : 'border-white/15 bg-white/5 text-white/65')}>
              {view.correct ? <span className="inline-flex items-center gap-1.5"><Icon name="check" className="h-5 w-5" strokeWidth={2.6} /> Correct! +{view.points ?? 0} points</span> : <span className="inline-flex items-center gap-1.5"><Icon name="x" className="h-5 w-5" strokeWidth={2.6} /> Not quite — no points</span>}
            </div>
          ) : (
            <div>
              <div className="mb-2 text-xs font-extrabold tracking-[0.2em] text-white/55 uppercase">Was the final guess right?</div>
              <div className="grid grid-cols-2 gap-2">
                <Button size="xl" variant="success" onClick={() => void run({ type: 'verdict', correct: true })}>
                  <Icon name="check" className="h-5 w-5" strokeWidth={2.6} /> Correct (+5)
                </Button>
                <Button size="xl" variant="secondary" onClick={() => void run({ type: 'verdict', correct: false })}>
                  <Icon name="x" className="h-5 w-5" strokeWidth={2.6} /> Wrong
                </Button>
              </div>
            </div>
          )}
          {view.note && <p className="text-sm font-semibold text-amber-200">{view.note}</p>}
          {view.canNext && <NextButton isLast={isLast} label="Next Chain" onClick={() => void run({ type: 'next' })} />}
        </Card>
      )}
    </div>
  );
}
