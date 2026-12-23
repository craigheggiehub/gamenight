import type { GameLibraryEntry } from '../../../shared/protocol';
import { PLAY_MODE_INFO } from '../../../shared/types';
import type { CharadeControllerView, ControllerState } from '../../../shared/types';
import { Button, Card, cn } from '../../components/ui';
import { Icon, TeamGlyph } from '../../components/Icon';
import { IntroCard, NextButton, TeamPill, type ActiveGame, type RunFn } from './shared';

export function CharadeControls({ state, game, view, meta, run }: { state: ControllerState; game: ActiveGame; view: CharadeControllerView; meta?: GameLibraryEntry; run: RunFn }) {
  const isLast = game.round >= game.totalRounds;
  if (view.stage === 'intro' || game.phase === 'intro') {
    return <IntroCard meta={meta} icon={meta?.icon} instructions={view.instructions} onStart={() => void run({ type: 'start' })} />;
  }
  const variant = view.variant;
  const isSculpture = variant === 'human-sculptures';
  const isGuessingVariant = variant === 'reverse-charades' || variant === 'christmas-charades';
  const team = state.session.teams.find((t) => t.id === view.teamId);
  const teamPlayers = (team?.playerIds ?? []).map((pid) => state.session.players.find((p) => p.id === pid)).filter(Boolean) as { id: string; name: string }[];
  const otherTeams = state.session.teams.filter((t) => t.active && t.id !== view.teamId).sort((a, b) => a.order - b.order);
  const promptHidden = view.promptStatus === 'hidden';
  const allPlaying = state.session.settings.playMode === 'all-playing';
  const promptSentToTeam = !!view.promptSentToTeam;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <TeamPill state={state} teamId={view.teamId} />
        <span className={cn('rounded-full px-3 py-1 text-xs font-extrabold uppercase', allPlaying ? 'bg-emerald-400/15 text-emerald-100' : 'bg-violet-400/15 text-violet-100')}>{PLAY_MODE_INFO[state.session.settings.playMode].short}</span>
        {view.variation && <span className="rounded-full bg-amber-400/15 px-3 py-1 text-xs font-extrabold text-amber-100">Variation: {view.variation}</span>}
      </div>

      {view.stage === 'handoff' && !promptHidden && !promptSentToTeam && (
        <Card className="space-y-3">
          <h3 className="flex items-center gap-2 text-xl font-black"><Icon name="eyeOff" className="h-5 w-5 text-amber-200" /> {allPlaying ? 'Send the secret prompt' : 'Show the secret prompt'}</h3>
          <p className="text-sm text-white/65">
            {allPlaying
              ? `The secret prompt goes only to ${team?.name ?? 'the acting team'}'s joined phones. Each player must have joined the session on their own phone. The TV and other teams never see it.`
              : isGuessingVariant
                ? 'Pass the phone to the acting team only. Choose the guesser first, and make sure they look away.'
                : variant === 'sound-effects-charades'
                  ? 'Pass the phone to the sound performer. No words, no gestures — sound effects only.'
                  : 'Pass the phone to the sculpting team. They will get sculpting time, then the other teams guess.'}
          </p>
          {isGuessingVariant && (
            <div>
              <div className="mb-1.5 text-xs font-extrabold tracking-wide text-white/55 uppercase">Who is guessing?</div>
              {teamPlayers.length === 0 ? (
                <p className="text-sm text-white/50">This team has no player names. {allPlaying ? 'No team phone can receive the prompt — use “Show on this phone instead” below.' : 'Just tell one player to look away.'}</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {teamPlayers.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={view.guesserPlayerId === p.id}
                      onClick={() => void run({ type: 'set_guesser', playerId: p.id })}
                      className={cn(
                        'min-h-[2.75rem] rounded-xl border px-3 py-1.5 text-sm font-bold',
                        view.guesserPlayerId === p.id ? 'border-cyan-300 bg-cyan-400/20 text-white' : 'border-white/15 bg-white/5 text-white/70',
                      )}
                    >
                      {p.name}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => void run({ type: 'set_guesser', playerId: null })}
                    className={cn('min-h-[2.75rem] rounded-xl border px-3 py-1.5 text-sm font-bold', !view.guesserPlayerId ? 'border-cyan-300 bg-cyan-400/20 text-white' : 'border-white/15 bg-white/5 text-white/70')}
                  >
                    Not listed
                  </button>
                </div>
              )}
              {view.guesserName && <p className="mt-2 text-sm text-white/60">Guesser: <span className="font-bold text-white">{view.guesserName}</span> — they must not see the prompt.</p>}
            </div>
          )}
          <Button size="xl" disabled={!view.canOpenPrompt || (allPlaying && teamPlayers.length === 0)} onClick={() => void run({ type: 'open_prompt' })}>
            <Icon name="eye" className="h-5 w-5" /> {allPlaying ? 'Send Prompt to Team Phones' : `Open Private Prompt for ${team?.name ?? 'the team'}`}
          </Button>
          {allPlaying && (
            <>
              <p className="text-xs text-white/45">Each team phone will ask the player to tap “Tap to Reveal”.</p>
              <Button variant="secondary" size="lg" className="w-full" disabled={!view.canOpenPrompt} onClick={() => void run({ type: 'open_prompt', onController: true })}>
                <Icon name="eyeOff" className="h-4 w-4" /> No team phone? Show on this phone instead
              </Button>
            </>
          )}
          {!view.canOpenPrompt && <p className="text-sm font-semibold text-amber-200">Prompt is already open on this phone.</p>}
        </Card>
      )}

      {view.stage === 'handoff' && promptSentToTeam && (
        <Card className="space-y-3">
          <h3 className="flex items-center gap-2 text-xl font-black"><Icon name="check" className="h-5 w-5 text-emerald-300" /> Prompt sent to team phones</h3>
          <p className="text-sm text-white/65">
            Only {team?.name ?? 'the acting team'} can see the prompt on their phones after tapping “Tap to Reveal”. The TV stays clean. Start the timer when the team is ready.
          </p>
          <Button size="xl" variant="success" onClick={() => void run({ type: 'begin_turn' })}>
            <Icon name="play" className="h-5 w-5" /> {isSculpture ? 'Start Sculpting Timer' : 'Start Timer & Begin Turn'}
          </Button>
        </Card>
      )}

      {view.stage === 'handoff' && promptHidden && (
        <Card className="space-y-3">
          <h3 className="text-xl font-black">Prompt hidden. Return the phone to the host.</h3>
          <p className="text-sm text-white/65">Only start when the phone is back in your hand and the team is ready.</p>
          <Button size="xl" variant="success" onClick={() => void run({ type: 'begin_turn' })}>
            <Icon name="play" className="h-5 w-5" /> {isSculpture ? 'Start Sculpting Timer' : 'Start Timer & Begin Turn'}
          </Button>
        </Card>
      )}

      {view.stage === 'acting' && (
        <Card className="space-y-3 text-center">
          <div className="text-xs font-extrabold tracking-[0.2em] text-white/55 uppercase">Correct guesses</div>
          <div className="text-7xl font-black text-emerald-300 tabular-nums">{view.correctCount ?? 0}</div>
          <div className="grid grid-cols-2 gap-2">
            <Button size="big" variant="success" onClick={() => void run({ type: 'correct' })}>
              +1 Correct
            </Button>
            <Button size="big" variant="secondary" onClick={() => void run({ type: 'undo_correct' })}>
              −1 Undo
            </Button>
          </div>
          <Button size="xl" variant="cyan" onClick={() => void run({ type: 'finish' })}>
            End Turn & Reveal
          </Button>
          <p className="text-xs text-white/45">{allPlaying ? 'The prompt stays only on the acting team’s phones while the turn runs. The TV never shows it.' : 'The TV never shows the prompt while the turn is running.'}</p>
        </Card>
      )}

      {view.stage === 'prep' && (
        <Card className="space-y-3 text-center">
          <h3 className="flex items-center justify-center gap-2 text-2xl font-black"><Icon name="statue" className="h-6 w-6 text-amber-200" /> Sculpting time</h3>
          <p className="text-sm text-white/65">The TV shows the countdown. Start guessing when the sculpture is frozen.</p>
          <Button size="xl" variant="success" onClick={() => void run({ type: 'end_prep' })}>
            <Icon name="theatre" className="h-5 w-5" /> Freeze & Start Guessing
          </Button>
        </Card>
      )}

      {view.stage === 'guess' && (
        <Card className="space-y-3">
          <h3 className="text-xl font-black">Which team guessed it?</h3>
          <p className="text-sm text-white/60">The first team to say the answer wins the guess. Nobody right? Pick “Nobody”.</p>
          <div className="grid gap-2">
            {otherTeams.map((t) => (
              <Button key={t.id} size="xl" variant="success" onClick={() => void run({ type: 'finish_guess', guesserTeamId: t.id })}>
                <TeamGlyph icon={t.icon} className="h-5 w-5" /> {t.name} guessed it
              </Button>
            ))}
            <Button size="xl" variant="secondary" onClick={() => void run({ type: 'finish_guess', guesserTeamId: null })}>
              Nobody guessed it
            </Button>
          </div>
        </Card>
      )}

      {view.stage === 'result' && (
        <Card className="space-y-3">
          <div className="text-xs font-extrabold tracking-[0.2em] text-white/55 uppercase">The prompt was</div>
          <div className="text-2xl font-black">{view.revealedPrompt}</div>
          <div className={cn('rounded-2xl border px-4 py-3 text-center text-lg font-black', view.correct ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200' : 'border-white/15 bg-white/5 text-white/65')}>
            {view.correct ? <span className="inline-flex items-center gap-1.5"><Icon name="check" className="h-5 w-5" strokeWidth={2.6} /> +{view.points ?? 0} points for {team?.name ?? 'the team'}</span> : 'No points this turn'}
            {view.correct && isSculpture && view.guessedByTeamId && (
              <div className="mt-1 text-sm font-bold text-white/70">
                +1 also goes to {state.session.teams.find((t) => t.id === view.guessedByTeamId)?.name ?? 'the guessing team'}
              </div>
            )}
          </div>
          <NextButton isLast={isLast} label="Next Turn" onClick={() => void run({ type: 'next' })} />
        </Card>
      )}
    </div>
  );
}
