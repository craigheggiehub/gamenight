import { useEffect, useState } from 'react';
import type { GameLibraryEntry } from '../../shared/protocol';
import { PLAY_MODE_INFO } from '../../shared/types';
import type {
  BlanketyControllerView,
  CategoriesControllerView,
  CharadeControllerView,
  ChoiceQuizControllerView,
  ControllerState,
  FinalShowdownControllerView,
  FiveSecondControllerView,
  GameAction,
  TelephoneControllerView,
  TimerState,
} from '../../shared/types';
import type { AckResult } from '../lib/socket';
import { formatClock, useCountdown } from '../lib/useCountdown';
import { useTimerSounds } from '../lib/useTimerSounds';
import { Button, Card, Modal, TeamDot, cn } from '../components/ui';
import { GameIcon, Icon, TeamGlyph } from '../components/Icon';
import type { ActFn } from './Lobby';

type ActiveGame = NonNullable<ControllerState['game']>;
type RunFn = (action: GameAction) => Promise<AckResult>;

export interface GamePlayProps {
  state: ControllerState;
  offset: number;
  meta?: GameLibraryEntry;
  act: ActFn;
  gact: (action: GameAction) => Promise<AckResult>;
  onToast: (msg: string) => void;
}

// ---------------------------------------------------------------------------
// Shared bits
// ---------------------------------------------------------------------------
function TeamPill({ state, teamId }: { state: ControllerState; teamId?: string | null }) {
  const team = state.session.teams.find((t) => t.id === teamId);
  if (!team) return null;
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/8 py-1 pr-3 pl-1.5 text-sm font-extrabold">
      <TeamDot color={team.color} icon={team.icon} size="sm" />
      {team.name}
    </span>
  );
}

function HostTimer({ timer, offset, run }: { timer: TimerState; offset: number; run: RunFn }) {
  const cd = useCountdown(timer, offset);
  useTimerSounds(timer, cd);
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
        {(running || paused) && (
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

function IntroCard({ meta, instructions, scoring, onStart, icon }: { meta?: GameLibraryEntry; instructions?: string[]; scoring?: string; onStart: () => void; icon?: string }) {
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

function NextButton({ isLast, label, onClick, disabled }: { isLast: boolean; label?: string; onClick: () => void; disabled?: boolean }) {
  return (
    <Button size="xl" variant="cyan" className="mt-3" onClick={onClick} disabled={disabled}>
      {isLast ? <><Icon name="flag" className="h-5 w-5" /> Finish Game</> : <>{label ?? 'Next'} <Icon name="arrowRight" className="h-5 w-5" /></>}
    </Button>
  );
}

// ---------------------------------------------------------------------------
// 1. Quiz Night & pick-one quiz formats
// ---------------------------------------------------------------------------
function QuizControls({ state, game, view, run }: { state: ControllerState; game: ActiveGame; view: ChoiceQuizControllerView; run: RunFn }) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const teams = [...state.session.teams].sort((a, b) => a.order - b.order);
  const players = state.session.players;
  const playMode = state.session.settings.playMode;
  const allPlaying = playMode === 'all-playing';
  const isLast = game.round >= game.totalRounds;

  useEffect(() => {
    // Reset drafts when a new question appears.
    setDrafts({});
  }, [game.round, game.instanceId]);

  if (game.phase === 'intro' || view.intro) {
    if (game.phase === 'intro') {
      return (
        <IntroCard
          meta={undefined}
          icon="🧠"
          instructions={[...(view.intro?.rules ?? []), ...(view.intro?.formatsNote ? [view.intro.formatsNote] : [])]}
          scoring={view.intro?.scoring}
          onStart={() => void run({ type: 'start' })}
        />
      );
    }
  }

  const revealed = !!view.revealed;
  const formatKind = view.formatKind ?? 'choice';
  const answerText = view.correctAnswer ?? view.secret?.correctAnswer ?? '';
  const explanation = view.explanation ?? view.secret?.explanation ?? '';
  const allClues = view.secret?.allClues ?? view.clues ?? [];
  const cluesShown = view.clues?.length ?? 0;
  const answerChoiceIndex = formatKind === 'choice' && view.choices ? view.choices.findIndex((choice) => choice === answerText) : -1;
  const answerDisplay = answerChoiceIndex >= 0 ? `${String.fromCharCode(65 + answerChoiceIndex)}. ${answerText}` : answerText;
  const awardedTeam = view.awardedTeamId ? teams.find((t) => t.id === view.awardedTeamId) : null;
  const awardedPlayerName = view.awardedPlayerName ?? (view.awardedPlayerId ? players.find((p) => p.id === view.awardedPlayerId)?.name ?? null : null);
  const pointsAvailable = view.pointsAvailable ?? 0;

  const submitClosest = async (teamId: string) => {
    const raw = drafts[teamId];
    if (raw === undefined || raw.trim() === '') return;
    const value = Number(raw);
    if (!Number.isFinite(value)) return;
    setBusy(true);
    await run({ type: 'submit_guess', teamId, value });
    setBusy(false);
  };

  const lockAndReveal = async () => {
    setBusy(true);
    for (const t of teams) {
      const raw = drafts[t.id];
      if (raw === undefined || raw.trim() === '') continue;
      const value = Number(raw);
      if (!Number.isFinite(value)) continue;
      const already = (view.guesses ?? []).find((g) => g.teamId === t.id);
      if (already && already.value === value) continue;
      const res = await run({ type: 'submit_guess', teamId: t.id, value });
      if (!res.ok) {
        setBusy(false);
        return;
      }
    }
    await run({ type: 'lock_guesses' });
    setBusy(false);
  };

  const hasUnsaved = teams.some((t) => {
    const raw = drafts[t.id];
    if (raw === undefined || raw.trim() === '') return false;
    const already = (view.guesses ?? []).find((g) => g.teamId === t.id);
    return !already || already.value !== Number(raw);
  });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="rounded-full bg-cyan-400/15 px-3 py-1 text-xs font-extrabold text-cyan-100 uppercase">{view.formatLabel ?? 'Question'}</span>
        <span className={cn('rounded-full px-3 py-1 text-xs font-extrabold uppercase', allPlaying ? 'bg-emerald-400/15 text-emerald-100' : 'bg-violet-400/15 text-violet-100')}>{PLAY_MODE_INFO[playMode].short}</span>
        {view.category && <span className="rounded-full bg-white/8 px-3 py-1 text-xs font-bold text-white/70">{view.category}</span>}
        <span className="ml-auto">
          <TeamPill state={state} teamId={game.activeTeamId} />
        </span>
      </div>

      {view.prompt && <h2 className="text-2xl leading-snug font-extrabold">{view.prompt}</h2>}
      {view.note && !revealed && <p className="text-sm text-white/55">{view.note}</p>}

      {/* WHO AM I clues */}
      {formatKind === 'clues' && (
        <div className="space-y-1.5">
          {allClues.map((clue, i) => {
            const visible = i < cluesShown || revealed;
            return (
              <div
                key={i}
                className={cn(
                  'flex items-start gap-2 rounded-2xl border px-3 py-2 text-sm',
                  visible ? 'border-white/15 bg-white/8 text-white' : 'border-dashed border-white/10 text-white/30',
                )}
              >
                <span className="font-black text-cyan-300">{i + 1}</span>
                <span>{visible ? clue : 'Clue hidden'}</span>
              </div>
            );
          })}
          {!revealed && (
            <Button variant="secondary" size="lg" className="w-full" disabled={cluesShown >= allClues.length} onClick={() => run({ type: 'next_clue' })}>
              <Icon name="eye" className="h-4 w-4" /> Next Clue ({cluesShown}/{allClues.length}) — fewer clues score more
            </Button>
          )}
        </div>
      )}

      {/* CHOICE formats — host reference list while the answer is still hidden. */}
      {formatKind === 'choice' && view.choices && !revealed && (
        <>
          {!revealed && <p className="text-sm font-semibold text-white/55">{allPlaying ? 'Read the question aloud. The answer stays hidden everywhere until the timer ends or you reveal it.' : 'Ask the question. The answer stays hidden on the TV until you pick who got it right.'}</p>}
          <div className="grid gap-2">
            {view.choices.map((choice, i) => {
              // All Playing hides the answer on every screen, including the host phone, until reveal.
              const showCorrect = revealed || !allPlaying;
              const isCorrect = showCorrect && choice === view.secret?.correctAnswer;
              const isTeamAnswer = view.teamAnswer === choice;
              return (
                <div
                  key={choice}
                  className={cn(
                    'flex min-h-[3.4rem] w-full items-center gap-3 rounded-2xl border-2 px-4 py-2.5 text-left text-lg font-bold',
                    revealed
                      ? isCorrect
                        ? 'border-emerald-400 bg-emerald-500/20 text-white'
                        : isTeamAnswer
                          ? 'border-rose-400 bg-rose-500/15 text-white/85'
                          : 'border-white/8 bg-white/4 text-white/40'
                      : isCorrect
                        ? 'border-cyan-300/70 bg-cyan-400/10 text-white'
                        : 'border-white/12 bg-white/5 text-white',
                  )}
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-sm font-black text-white/70">{String.fromCharCode(65 + i)}</span>
                  <span className="min-w-0 flex-1">{choice}</span>
                  {revealed ? (
                    isCorrect ? <span className="inline-flex shrink-0 items-center gap-1 text-sm font-black text-emerald-300"><Icon name="check" className="h-4 w-4" strokeWidth={2.6} /> Correct</span> : isTeamAnswer ? <span className="inline-flex shrink-0 items-center gap-1 text-sm font-black text-rose-300"><Icon name="x" className="h-4 w-4" strokeWidth={2.6} /> Team's answer</span> : null
                  ) : isCorrect ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-cyan-400/20 px-2 py-0.5 text-[0.65rem] font-black text-cyan-100"><Icon name="check" className="h-3 w-3" strokeWidth={2.8} /> ANSWER</span>
                  ) : null}
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* CLOSEST ANSWER */}
      {formatKind === 'closest' && (
        <div className="space-y-2">
          {!revealed && (
            <>
              <p className="text-sm font-semibold text-white/55">Type each team's number, then lock in the guesses.</p>
              {teams.map((t) => {
                const g = (view.guesses ?? []).find((x) => x.teamId === t.id);
                const value = drafts[t.id] ?? (g ? String(g.value) : '');
                return (
                  <div key={t.id} className="flex items-center gap-2 rounded-2xl border border-white/10 bg-black/25 px-3 py-2">
                    <TeamDot color={t.color} icon={t.icon} size="sm" />
                    <span className="min-w-0 flex-1 truncate font-bold">{t.name}</span>
                    <input
                      className="input w-28 text-center"
                      type="number"
                      inputMode="decimal"
                      placeholder="Guess"
                      value={value}
                      onChange={(e) => setDrafts((d) => ({ ...d, [t.id]: e.target.value }))}
                      aria-label={`${t.name} guess`}
                    />
                    <Button size="sm" variant="secondary" onClick={() => submitClosest(t.id)} disabled={busy || value.trim() === '' || (g !== undefined && g.value === Number(value))}>
                      {g ? <><Icon name="check" className="h-3.5 w-3.5" strokeWidth={2.6} /> Saved</> : 'Set'}
                    </Button>
                  </div>
                );
              })}
              <Button size="xl" onClick={() => (hasUnsaved ? lockAndReveal() : run({ type: 'lock_guesses' }))} disabled={busy || ((view.submittedTeamIds ?? []).length === 0 && !hasUnsaved)}>
                <Icon name="lock" className="h-4 w-4" /> Save Guesses & Reveal Answer
              </Button>
              <Button variant="ghost" size="lg" className="w-full" onClick={() => run({ type: 'reveal', skip: true })} disabled={busy}>
                Skip scoring & reveal answer
              </Button>
            </>
          )}
          {revealed && (
            <div className="space-y-2">
              <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/15 p-4 text-center">
                <div className="text-xs font-extrabold tracking-[0.2em] text-emerald-200 uppercase">The answer</div>
                <div className="mt-1 text-4xl font-black tabular-nums">
                  {view.numericAnswer ?? view.secret?.numericAnswer} <span className="text-xl font-bold text-white/70">{view.unit ?? view.secret?.unit ?? ''}</span>
                </div>
              </div>
              {[...(view.guesses ?? [])]
                .sort((a, b) => Math.abs(a.value - Number(view.numericAnswer)) - Math.abs(b.value - Number(view.numericAnswer)))
                .map((g) => {
                  const t = teams.find((x) => x.id === g.teamId);
                  const closest = (view.closestTeamIds ?? []).includes(g.teamId);
                  return (
                    <div key={g.teamId} className={cn('flex items-center gap-2 rounded-xl border px-3 py-2', closest ? 'border-emerald-400/50 bg-emerald-500/10' : 'border-white/10 bg-white/4')}>
                      <TeamDot color={t?.color ?? '#888'} icon={t?.icon} size="sm" />
                      <span className="min-w-0 flex-1 truncate font-bold">{t?.name ?? 'Team'}</span>
                      <span className="font-black tabular-nums">{g.value}</span>
                      <span className="w-24 text-right text-xs text-white/50">off by {Math.abs(g.value - Number(view.numericAnswer))}</span>
                      {closest && <span className="text-sm font-black text-emerald-300">CLOSEST</span>}
                    </div>
                  );
                })}
              {!view.scored && !view.skipped && (view.closestTeamIds ?? []).length > 0 && (
                <Button size="xl" variant="success" onClick={() => run({ type: 'award_closest' })}>
                  <Icon name="trophy" className="h-5 w-5" /> Award points to the closest {view.closestTeamIds && view.closestTeamIds.length > 1 ? 'teams' : 'team'}
                </Button>
              )}
              {view.scored && <p className="text-center text-sm font-bold text-emerald-300">Points awarded.</p>}
              {view.skipped && <p className="text-center text-sm font-bold text-white/55">Skipped — no points awarded.</p>}
            </div>
          )}
        </div>
      )}

      {!revealed && formatKind !== 'closest' && allPlaying && (
        <Button size="lg" className="w-full" onClick={() => run({ type: 'reveal' })}>
          <Icon name="eye" className="h-4 w-4" /> Reveal Answer Now
        </Button>
      )}

      {/* Revealed answer for choice and clues: show it before the winner buttons. */}
      {revealed && formatKind !== 'closest' && (
        <div className="space-y-3">
          <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/15 p-4">
            <div className="text-xs font-extrabold tracking-[0.2em] text-emerald-200 uppercase">Correct answer</div>
            <div className="mt-1 text-2xl font-black">{answerDisplay}</div>
          </div>
          {explanation && (
            <div className="rounded-2xl border border-white/10 bg-black/25 p-3 text-sm text-white/75">
              <span className="font-bold text-white">Why: </span>
              {explanation}
            </div>
          )}
        </div>
      )}

      {/* Winner buttons: controller mode awards straight from the question; all playing assigns after reveal. */}
      {formatKind !== 'closest' && (allPlaying ? revealed : true) && (
        <Card className="space-y-3">
          {!view.scored && !view.skipped ? (
            <>
              <div>
                <h3 className="text-xl font-black">Who got it right?</h3>
                <p className="mt-1 text-sm text-white/60">
                  {!revealed
                    ? 'Tap a team or one player. The answer appears on every screen and their points are added.'
                    : 'Tap a team or one player to give them the points. Not right? Choose “No one got it right”.'}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {teams.map((t) => (
                  <Button key={t.id} size="xl" variant="success" onClick={() => void run({ type: 'award_team', teamId: t.id })}>
                    <TeamGlyph icon={t.icon} className="h-5 w-5" /> {t.name} +{pointsAvailable}
                  </Button>
                ))}
              </div>
              {players.length > 0 && (
                <details className="rounded-2xl border border-white/10 bg-black/25 p-3">
                  <summary className="cursor-pointer text-sm font-extrabold text-white/75">Award one player instead</summary>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {players.map((p) => (
                      <Button key={p.id} size="lg" variant="secondary" onClick={() => void run({ type: 'award_player', playerId: p.id })}>
                        <span className="truncate">{p.name}</span>
                      </Button>
                    ))}
                  </div>
                </details>
              )}
              <Button variant="secondary" size="lg" className="w-full" onClick={() => void run(revealed ? { type: 'no_answer' } : { type: 'reveal', skip: true })}>
                <Icon name="x" className="h-4 w-4" /> No one got it right
              </Button>
            </>
          ) : view.scored && view.verdict === 'correct' ? (
            <div className="rounded-2xl border border-emerald-400/50 bg-emerald-500/15 px-4 py-3 text-center text-lg font-black text-emerald-200">
              <span className="inline-flex items-center gap-1.5"><Icon name="check" className="h-5 w-5" strokeWidth={2.6} /> {awardedPlayerName ?? awardedTeam?.name ?? 'Winner'} +{view.awarded ?? 0} points</span>
            </div>
          ) : view.scored && view.verdict === 'wrong' ? (
            <div className="rounded-2xl border border-rose-400/40 bg-rose-500/10 px-4 py-3 text-center text-lg font-black text-rose-200">Wrong — no points</div>
          ) : (
            <p className="text-center text-sm font-bold text-white/55">No one got it right — no points this turn.</p>
          )}
        </Card>
      )}

      {view.poolExhausted && <p className="text-xs text-amber-200/80">Every question in this pool has now been served. Used questions may repeat from now on.</p>}

      {revealed && (
        <>
          {formatKind === 'closest'
            ? !view.scored && !view.skipped && (view.closestTeamIds ?? []).length > 0
              ? null
              : <NextButton isLast={isLast} label="Next Question" onClick={() => run({ type: 'next' })} />
            : view.scored || view.skipped
              ? <NextButton isLast={isLast} label="Next Question" onClick={() => run({ type: 'next' })} />
              : null}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. Charades family (Reverse, Sound Effects, Human Sculptures)
// ---------------------------------------------------------------------------
function CharadeControls({ state, game, view, meta, run }: { state: ControllerState; game: ActiveGame; view: CharadeControllerView; meta?: GameLibraryEntry; run: RunFn }) {
  const isLast = game.round >= game.totalRounds;
  if (view.stage === 'intro' || game.phase === 'intro') {
    return <IntroCard meta={meta} icon={meta?.icon} instructions={view.instructions} onStart={() => void run({ type: 'start' })} />;
  }
  const variant = view.variant;
  const isSculpture = variant === 'human-sculptures';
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
              : variant === 'reverse-charades'
                ? 'Pass the phone to the acting team only. Choose the guesser first, and make sure they look away.'
                : variant === 'sound-effects-charades'
                  ? 'Pass the phone to the sound performer. No words, no gestures — sound effects only.'
                  : 'Pass the phone to the sculpting team. They will get sculpting time, then the other teams guess.'}
          </p>
          {variant === 'reverse-charades' && (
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

// ---------------------------------------------------------------------------
// 3. Telephone Charades
// ---------------------------------------------------------------------------
function TelephoneControls({ state, game, view, meta, run }: { state: ControllerState; game: ActiveGame; view: TelephoneControllerView; meta?: GameLibraryEntry; run: RunFn }) {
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

// ---------------------------------------------------------------------------
// 4. Blankety Blank
// ---------------------------------------------------------------------------
function BlanketyControls({ state, game, view, meta, run }: { state: ControllerState; game: ActiveGame; view: BlanketyControllerView; meta?: GameLibraryEntry; run: RunFn }) {
  const isLast = game.round >= game.totalRounds;
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setDrafts({});
  }, [game.round, game.instanceId, view.stage]);

  if (view.stage === 'intro' || game.phase === 'intro') {
    return <IntroCard meta={meta} icon="📝" instructions={view.instructions} onStart={() => void run({ type: 'start' })} />;
  }

  const teams = [...state.session.teams].sort((a, b) => a.order - b.order);
  const allTeamIds = view.allTeamIds ?? teams.map((t) => t.id);
  const answers = view.answersSoFar ?? [];

  const submit = async (teamId: string) => {
    const text = (drafts[teamId] ?? '').trim();
    if (!text) return;
    setBusy(true);
    await run({ type: 'submit_answer', teamId, text });
    setBusy(false);
  };

  const modeText =
    view.mode === 'majority'
      ? 'Every team writes one answer. Each team then gets 1 point for every other team that wrote the same answer.'
      : view.mode === 'panel'
        ? 'Two teams play this turn: the panel team types a secret answer, then the challenger tries to guess it.'
        : 'Answers are scored against imported survey data. The source is shown with the answers.';

  return (
    <div className="space-y-3">
      {view.mode === 'panel' && (
        <div className="flex flex-wrap gap-1.5">
          <span className="rounded-full bg-violet-500/25 px-3 py-1 text-xs font-extrabold text-violet-100">Panel: {state.session.teams.find((t) => t.id === view.panelTeamId)?.name ?? '—'}</span>
          <span className="rounded-full bg-cyan-500/20 px-3 py-1 text-xs font-extrabold text-cyan-100">Challenger: {state.session.teams.find((t) => t.id === view.challengerTeamId)?.name ?? '—'}</span>
        </div>
      )}

      <div className="rounded-2xl border border-white/12 bg-black/30 p-4">
        <div className="text-xs font-extrabold tracking-[0.2em] text-white/50 uppercase">Fill in the blank</div>
        <p className="mt-1 text-xl leading-snug font-extrabold">{view.statement}</p>
      </div>
      <p className="text-sm text-white/60">{modeText}</p>
      <details className="rounded-2xl border border-white/10 bg-white/4 px-3 py-2 text-sm text-white/70">
        <summary className="flex cursor-pointer items-center gap-1.5 font-extrabold text-white/85"><Icon name="info" className="h-4 w-4 text-cyan-200" /> How points work this round</summary>
        {view.mode === 'majority' ? (
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>Each team gets 1 point for every OTHER team that writes the same answer.</li>
            <li>Capitals, spacing and punctuation are ignored when answers are compared.</li>
            <li>Example: 3 teams write “pizza” and 1 writes “pasta”. The 3 pizza teams get 2 points each; pasta gets 0.</li>
          </ul>
        ) : view.mode === 'panel' ? (
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>The panel team types a secret answer. Other teams cannot see it.</li>
            <li>The challenger team tries to guess the panel’s exact answer.</li>
            <li>Match: challenger +2 points. No match: panel +1 point.</li>
          </ul>
        ) : (
          <p className="mt-2">Points follow the imported survey answers. The survey source appears with the answers on the TV.</p>
        )}
      </details>

      {view.stage !== 'revealed' && (
        <>
          <div className="flex items-center justify-between gap-2 text-xs font-bold text-white/50">
            <span>
              {answers.length} of {allTeamIds.length} team{allTeamIds.length === 1 ? '' : 's'} locked in
            </span>
            <span>{view.mode === 'majority' ? 'Reveal to see who matched' : view.mode === 'panel' ? 'Match = challenger +2 · No match = panel +1' : 'Verified survey'}</span>
          </div>
          <div className="space-y-2">
            {allTeamIds.map((id) => {
              const team = state.session.teams.find((t) => t.id === id);
              if (!team) return null;
              const locked = answers.find((a) => a.teamId === id);
              const expected = view.expectedTeamId === id;
              const isPanelOrChallenger = view.mode === 'panel' && id !== view.challengerTeamId && id !== view.panelTeamId;
              return (
                <div key={id} className={cn('rounded-2xl border p-3', locked ? 'border-emerald-400/35 bg-emerald-500/8' : expected ? 'border-cyan-300/50 bg-cyan-400/8' : 'border-white/10 bg-white/4')}>
                  <div className="flex items-center gap-2">
                    <TeamDot color={team.color} icon={team.icon} size="sm" />
                    <span className="min-w-0 flex-1 truncate font-extrabold">{team.name}</span>
                    {locked ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-400/20 px-2.5 py-1 text-xs font-black text-emerald-200"><Icon name="lock" className="h-3.5 w-3.5" /> Locked</span>
                    ) : expected ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-cyan-400/20 px-2.5 py-1 text-xs font-black text-cyan-100"><Icon name="pencil" className="h-3.5 w-3.5" /> Answering now</span>
                    ) : (
                      <span className="shrink-0 text-xs font-bold text-white/40">Waiting</span>
                    )}
                  </div>
                  {locked ? (
                    <div className="mt-2 rounded-xl bg-black/30 px-3 py-2 text-sm font-bold text-white/80">
                      “{locked.text}” <span className="font-medium text-white/40">(only visible here and on the TV after reveal)</span>
                    </div>
                  ) : expected ? (
                    <form
                      className="mt-2 flex gap-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void submit(id);
                      }}
                    >
                      <input
                        className="input"
                        placeholder={
                          view.stage === 'challenger'
                            ? `${team.name}: what did the panel write?`
                            : view.mode === 'panel'
                              ? `${team.name} (panel): secret answer…`
                              : `${team.name}: type their secret answer…`
                        }
                        value={drafts[id] ?? ''}
                        onChange={(e) => setDrafts((d) => ({ ...d, [id]: e.target.value }))}
                        maxLength={60}
                        aria-label={`${team.name} answer`}
                      />
                      <Button type="submit" disabled={busy || !(drafts[id] ?? '').trim()}>
                        Lock In
                      </Button>
                    </form>
                  ) : isPanelOrChallenger === false ? null : null}
                </div>
              );
            })}
          </div>
          <Button size="xl" variant="cyan" disabled={busy || !view.canReveal} onClick={() => void run({ type: 'reveal_answers' })}>
            <Icon name="play" className="h-5 w-5" /> Reveal Answers Now
          </Button>
          <p className="text-center text-xs text-white/45">
            {view.mode === 'panel'
              ? 'The challenger cannot see the panel’s answer. When both teams have locked in, the reveal happens by itself.'
              : 'The TV only shows who has locked in, never the answers. When every team has locked in, the reveal happens by itself.'}
          </p>
        </>
      )}

      {view.stage === 'revealed' && (
        <div className="space-y-2">
          {(view.revealedAnswers ?? []).map((a) => {
            const t = state.session.teams.find((x) => x.id === a.teamId);
            const matched = (a.matchedWith ?? []).length > 0;
            return (
              <div key={a.teamId} className={cn('flex items-start gap-2 rounded-2xl border p-3', (a.points ?? 0) > 0 ? 'border-emerald-400/40 bg-emerald-500/10' : 'border-white/10 bg-white/4')}>
                <TeamDot color={t?.color ?? '#888'} icon={t?.icon} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-extrabold">{t?.name ?? 'Team'}</div>
                  <div className="font-bold text-white/85">“{a.text}”</div>
                  {matched ? (
                    <div className="mt-0.5 text-xs font-bold text-emerald-300/90">
                      Matched:{' '}
                      {(a.matchedWith ?? []).map((id) => state.session.teams.find((x) => x.id === id)?.name ?? 'Team').join(', ')}
                    </div>
                  ) : (
                    view.mode !== 'verified' && <div className="mt-0.5 text-xs text-white/45">No match</div>
                  )}
                </div>
                <span className={cn('shrink-0 rounded-full px-2.5 py-1 text-sm font-black', (a.points ?? 0) > 0 ? 'bg-emerald-400/20 text-emerald-200' : 'bg-white/8 text-white/50')}>
                  +{a.points ?? 0}
                </span>
              </div>
            );
          })}
          {view.mode === 'verified' && view.survey && (
            <div className="rounded-2xl border border-amber-300/25 bg-amber-400/8 p-3 text-sm">
              <div className="mb-1 text-xs font-extrabold tracking-wide text-amber-200 uppercase">Verified survey</div>
              {view.survey.answers.map((s) => (
                <div key={s.text} className="flex justify-between gap-2 py-0.5 text-white/80">
                  <span>{s.text}</span>
                  <span className="font-bold">{s.percent !== undefined ? `${s.percent}%` : `${s.points ?? 0} pts`}</span>
                </div>
              ))}
              <div className="mt-1 text-xs text-white/50">
                Source: {view.survey.source}
                {view.survey.year ? ` (${view.survey.year})` : ''}
              </div>
            </div>
          )}
          {view.skipped && <p className="text-center text-sm font-bold text-white/55">No answers were locked in — no points awarded.</p>}
          {!view.skipped && (
            <p className="text-center text-xs text-white/45">
              {view.mode === 'majority'
                ? 'Scoring: 1 point for each other team with the same answer.'
                : view.mode === 'panel'
                  ? 'Scoring: match = challenger +2 · no match = panel +1.'
                  : 'Scoring: points follow the verified survey answers.'}
            </p>
          )}
          <NextButton isLast={isLast} label="Next Statement" onClick={() => void run({ type: 'next' })} />
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 5. Five Second Challenge
// ---------------------------------------------------------------------------
function FiveSecondControls({ state, game, view, meta, run }: { state: ControllerState; game: ActiveGame; view: FiveSecondControllerView; meta?: GameLibraryEntry; run: RunFn }) {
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
          <p className="text-sm text-white/60">Name three answers before the 5 seconds run out. No repeats, no passing.</p>
          <Button size="big" onClick={() => void run({ type: 'begin' })}>
            ▶ Start 5 Seconds
          </Button>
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

// ---------------------------------------------------------------------------
// 6. Categories
// ---------------------------------------------------------------------------
function CategoriesControls({ state, game, view, meta, run }: { state: ControllerState; game: ActiveGame; view: CategoriesControllerView; meta?: GameLibraryEntry; run: RunFn }) {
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
            ▶ Start Timer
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

// ---------------------------------------------------------------------------
// 7. Final Showdown
// ---------------------------------------------------------------------------
function FinalShowdownControls({ state, game, view, meta, run }: { state: ControllerState; game: ActiveGame; view: FinalShowdownControllerView; meta?: GameLibraryEntry; run: RunFn }) {
  const teams = [...state.session.teams].filter((t) => t.active).sort((a, b) => a.order - b.order);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const maxWagerFor = (teamId: string) => Math.max(10, state.session.teams.find((t) => t.id === teamId)?.totalScore ?? 0);

  useEffect(() => {
    setDrafts({});
  }, [game.round, game.instanceId, view.stage]);

  if (view.stage === 'intro' || game.phase === 'intro') {
    return <IntroCard meta={meta} icon="🏆" instructions={view.instructions} onStart={() => void run({ type: 'start' })} />;
  }

  const lockedIds = view.lockedWagerTeamIds ?? [];
  const guardedWager = (teamId: string, raw: string | number | undefined): number => {
    const max = maxWagerFor(teamId);
    const n = Number(raw);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(max, Math.round(n)));
  };

  const lockWagers = async () => {
    setBusy(true);
    for (const t of teams) {
      const raw = drafts[t.id];
      if (raw === undefined) continue;
      const amount = guardedWager(t.id, raw);
      if (view.wagers?.[t.id] === amount) continue;
      const res = await run({ type: 'set_wager', teamId: t.id, amount });
      if (!res.ok) {
        setBusy(false);
        return;
      }
    }
    await run({ type: 'lock_wagers' });
    setBusy(false);
  };

  const isLast = game.round >= game.totalRounds;

  return (
    <div className="space-y-3">
      {view.stage === 'wagering' && (
        <>
          <Card className="space-y-1">
            <h3 className="flex items-center gap-2 text-xl font-black"><Icon name="crown" className="h-5 w-5 text-amber-200" /> Wager round</h3>
            <p className="text-sm text-white/65">Each team risks points before seeing the question. A right answer wins the wager; a wrong answer loses it. Maximum wager is their current total, or 10 if they have less.</p>
          </Card>
          {teams.map((t) => {
            const max = maxWagerFor(t.id);
            const current = drafts[t.id] ?? String(view.wagers?.[t.id] ?? 0);
            const locked = lockedIds.includes(t.id);
            const chips = [0, 5, 10, 25].filter((n) => n <= max);
            if (!chips.includes(max)) chips.push(max);
            return (
              <div key={t.id} className={cn('rounded-2xl border p-3', locked ? 'border-emerald-400/35 bg-emerald-500/8' : 'border-white/12 bg-white/4')}>
                <div className="flex items-center gap-2">
                  <TeamDot color={t.color} icon={t.icon} size="sm" />
                  <span className="min-w-0 flex-1 truncate font-extrabold">{t.name}</span>
                  <span className="shrink-0 text-xs font-bold text-white/50">
                    {t.totalScore} pts · max {max}
                  </span>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    className="input w-24 text-center"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={max}
                    value={current}
                    onChange={(e) => setDrafts((d) => ({ ...d, [t.id]: e.target.value }))}
                    aria-label={`${t.name} wager`}
                  />
                  <div className="flex flex-1 flex-wrap gap-1.5">
                    {chips.map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setDrafts((d) => ({ ...d, [t.id]: String(n) }))}
                        className={cn('min-h-[2.5rem] rounded-xl border px-2.5 text-sm font-bold', Number(current) === n ? 'border-cyan-300 bg-cyan-400/20 text-white' : 'border-white/12 bg-white/6 text-white/70')}
                      >
                        {n === max && n !== 0 ? `All in (${max})` : n}
                      </button>
                    ))}
                  </div>
                  {locked && <span className="inline-flex shrink-0 items-center gap-1 text-xs font-black text-emerald-300"><Icon name="check" className="h-3.5 w-3.5" strokeWidth={2.6} /> Set</span>}
                </div>
              </div>
            );
          })}
          <Button size="xl" disabled={busy} onClick={lockWagers}>
            <Icon name="lock" className="h-4 w-4" /> Lock Wagers & Show the Question
          </Button>
          <p className="text-center text-xs text-white/45">The question is only loaded after all wagers are locked.</p>
        </>
      )}

      {view.stage === 'question' && (
        <Card className="space-y-3">
          {view.category && <span className="inline-block rounded-full bg-white/8 px-3 py-1 text-xs font-bold text-white/70">{view.category}</span>}
          <h2 className="text-2xl leading-snug font-extrabold">{view.prompt}</h2>
          <div className="grid gap-2">
            {(view.choices ?? []).map((c, i) => {
              const isAnswer = c === view.secret?.correctAnswer;
              return (
                <div key={c} className={cn('flex items-center gap-3 rounded-2xl border-2 px-4 py-2.5 text-lg font-bold', isAnswer ? 'border-cyan-300/70 bg-cyan-400/10' : 'border-white/12 bg-white/5')}>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-sm font-black text-white/70">{String.fromCharCode(65 + i)}</span>
                  <span className="min-w-0 flex-1">{c}</span>
                  {isAnswer && <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-cyan-400/20 px-2 py-0.5 text-[0.65rem] font-black text-cyan-100"><Icon name="check" className="h-3 w-3" strokeWidth={2.8} /> ANSWER</span>}
                </div>
              );
            })}
          </div>
          <Button size="xl" variant="cyan" onClick={() => void run({ type: 'reveal' })}>
            <Icon name="sparkles" className="h-5 w-5" /> Reveal Answer
          </Button>
        </Card>
      )}

      {view.stage === 'revealed' && (
        <Card className="space-y-3">
          <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/15 p-4">
            <div className="text-xs font-extrabold tracking-[0.2em] text-emerald-200 uppercase">Correct answer</div>
            <div className="mt-1 text-2xl font-black">{view.correctAnswer ?? view.secret.correctAnswer}</div>
          </div>
          {(view.explanation ?? view.secret.explanation) && <p className="rounded-2xl border border-white/10 bg-black/25 p-3 text-sm text-white/75">{view.explanation ?? view.secret.explanation}</p>}

          <div className="space-y-2">
            {teams.map((t) => {
              const wager = guardedWager(t.id, view.wagers?.[t.id] ?? view.secret ? (view.wagers?.[t.id] ?? 0) : 0);
              const judgment = view.judgments?.[t.id];
              const settled = judgment !== undefined;
              return (
                <div key={t.id} className={cn('rounded-2xl border p-3', settled ? (judgment ? 'border-emerald-400/40 bg-emerald-500/8' : 'border-rose-400/35 bg-rose-500/8') : 'border-white/12 bg-white/4')}>
                  <div className="flex items-center gap-2">
                    <TeamDot color={t.color} icon={t.icon} size="sm" />
                    <span className="min-w-0 flex-1 truncate font-extrabold">{t.name}</span>
                    <span className="shrink-0 text-xs font-bold text-white/55">Wager {wager}</span>
                  </div>
                  {settled ? (
                    <div className={cn('mt-2 flex items-center justify-center gap-1.5 text-center text-lg font-black', judgment ? 'text-emerald-300' : 'text-rose-300')}>
                      {judgment ? <><Icon name="check" className="h-5 w-5" strokeWidth={2.6} /> Correct · +{wager}</> : <><Icon name="x" className="h-5 w-5" strokeWidth={2.6} /> Wrong · −{wager}</>}
                    </div>
                  ) : (
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <Button variant="success" disabled={busy} onClick={() => run({ type: 'judge_team', teamId: t.id, correct: true })}>
                        <Icon name="check" className="h-5 w-5" strokeWidth={2.6} /> Correct (+{wager})
                      </Button>
                      <Button variant="secondary" disabled={busy} onClick={() => run({ type: 'judge_team', teamId: t.id, correct: false })}>
                        <Icon name="x" className="h-5 w-5" strokeWidth={2.6} /> Wrong (−{wager})
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {teams.every((t) => view.judgments?.[t.id] !== undefined) && <NextButton isLast={isLast} label="Next Question" onClick={() => void run({ type: 'next' })} />}
        </Card>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Game complete
// ---------------------------------------------------------------------------
function GameCompletePanel({
  state,
  game,
  meta,
  act,
  onToast,
}: {
  state: ControllerState;
  game: ActiveGame;
  meta?: GameLibraryEntry;
  act: ActFn;
  onToast: (msg: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const result = game.result;
  const teams = [...state.session.teams].sort((a, b) => a.order - b.order);
  const rankedByRound = result ? [...teams].sort((a, b) => (result.roundPoints[b.id] ?? 0) - (result.roundPoints[a.id] ?? 0) || a.order - b.order) : teams;
  const winners = (result?.winnerTeamIds ?? []).map((id) => state.session.teams.find((t) => t.id === id)).filter(Boolean) as ControllerState['session']['teams'];
  const plan = state.session.plan;
  const nextStage = plan && plan.currentStage < plan.stages.length ? plan.stages[plan.currentStage] : null;

  const call = async (action: Parameters<ActFn>[0]) => {
    if (busy) return;
    setBusy(true);
    const res = await act(action);
    setBusy(false);
    if (!res.ok) onToast(res.error ?? 'That did not work.');
  };

  return (
    <div className="space-y-3">
      <Card className="relative overflow-hidden text-center">
        <div className="pointer-events-none absolute -top-20 left-1/2 h-52 w-52 -translate-x-1/2 rounded-full bg-amber-400/25 blur-3xl" aria-hidden="true" />
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-[1.7rem] border border-amber-300/35 bg-gradient-to-br from-amber-400/25 via-pink-500/15 to-violet-600/20 text-amber-200 shadow-xl shadow-amber-500/15" aria-hidden="true">
          <Icon name="flag" className="h-10 w-10" strokeWidth={1.8} />
        </div>
        <div className="mt-1 text-xs font-extrabold tracking-[0.24em] text-white/55 uppercase">Game complete</div>
        <h2 className="mt-1 text-3xl font-black">{game.name}</h2>
        {winners.length > 0 ? (
          <p className="mt-2 text-lg font-extrabold text-amber-200">
            {winners.length > 1 ? 'Joint winners: ' : 'Winner: '}
            {winners.map((t) => t.name).join(' & ')}
          </p>
        ) : (
          <p className="mt-2 text-white/60">No points were scored in this game.</p>
        )}

        <div className="mt-4 space-y-1.5 text-left">
          {rankedByRound.map((t, i) => (
            <div key={t.id} className={cn('flex items-center gap-2 rounded-2xl border px-3 py-2', (result?.roundPoints[t.id] ?? 0) > 0 ? 'border-white/15 bg-white/8' : 'border-white/8 bg-white/3')}>
              <span className="w-6 text-center font-black text-white/50">{i + 1}</span>
              <TeamDot color={t.color} icon={t.icon} size="sm" />
              <span className="min-w-0 flex-1 truncate font-extrabold">{t.name}</span>
              <span className="text-right">
                <span className="block font-black tabular-nums">
                  +{result?.roundPoints[t.id] ?? 0} <span className="text-xs font-bold text-white/50">this game</span>
                </span>
                {state.session.settings.scoringMode === 'championship' && (
                  <span className="block text-[0.68rem] font-bold text-amber-200">
                    +{result?.championshipPoints[t.id] ?? 0} championship · {t.championshipScore} total
                  </span>
                )}
              </span>
            </div>
          ))}
        </div>
      </Card>

      {plan && nextStage && (
        <Card className="space-y-2">
          <div className="text-xs font-extrabold tracking-[0.2em] text-white/55 uppercase">
            {plan.title} · stage {plan.currentStage + 1} of {plan.stages.length} done
          </div>
          <div className="text-lg font-extrabold">Next up: {nextStage.gameId.replace(/-/g, ' ')}</div>
          <Button size="xl" onClick={() => call({ type: 'plan_advance' })} disabled={busy}>
            <Icon name="play" className="h-5 w-5" /> Start Next Game
          </Button>
          <Button variant="ghost" size="lg" className="w-full" onClick={() => call({ type: 'cancel_plan' })} disabled={busy}>
            Cancel the rest of the playlist
          </Button>
        </Card>
      )}

      {plan && !nextStage && (
        <Card className="space-y-2 text-center">
          <div className="flex items-center justify-center gap-2 text-lg font-extrabold"><Icon name="sparkles" className="h-5 w-5 text-amber-200" /> Playlist complete!</div>
          <p className="text-sm text-white/60">Time to crown tonight's champion on the TV.</p>
          <Button size="xl" variant="success" onClick={() => call({ type: 'end_session' })} disabled={busy}>
            <Icon name="trophy" className="h-5 w-5" /> Announce Champions & End the Night
          </Button>
        </Card>
      )}

      {!plan && (
        <div className="space-y-2">
          <Button size="xl" onClick={() => call({ type: 'start_game', gameId: game.gameId })} disabled={busy}>
            <Icon name="refresh" className="h-5 w-5" /> Play Again
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" size="lg" onClick={() => call({ type: 'abort_game' })} disabled={busy}>
              <Icon name="gamepad" className="h-4 w-4" /> Another Game
            </Button>
            <Button variant="success" size="lg" onClick={() => call({ type: 'end_session' })} disabled={busy}>
              <Icon name="trophy" className="h-4 w-4" /> End the Night
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Gameplay shell
// ---------------------------------------------------------------------------
export function GamePlay({ state, offset, meta, act, gact, onToast }: GamePlayProps) {
  const game = state.game;
  const [confirmLeave, setConfirmLeave] = useState(false);

  if (!game) return null;

  const run: RunFn = async (action) => {
    const res = await gact(action);
    if (!res.ok) onToast(res.error ?? 'That action is not possible right now.');
    return res;
  };

  const view = game.view;
  const completed = game.phase === 'game_complete' && !!game.result;
  const plan = state.session.plan;
  const showRound = ['quiz-night', 'reverse-charades', 'sound-effects-charades', 'human-sculptures', 'telephone-charades', 'blankety-blank', 'five-second-challenge', 'categories', 'odd-one-out', 'emoji-decoder', 'guess-the-year', 'fact-or-fiction', 'higher-or-lower', 'final-showdown'].includes(game.gameId);

  return (
    <div>
      <div className="glass mb-3 flex items-center gap-2 rounded-2xl px-2.5 py-2">
        <Button variant="secondary" size="sm" onClick={() => (completed ? void act({ type: 'abort_game' }) : setConfirmLeave(true))}>
          ← {completed ? 'Lobby' : 'Leave'}
        </Button>
        <div className="min-w-0 flex-1 text-center">
          <div className="truncate text-sm font-extrabold">
            <GameIcon icon={game.icon} className="h-4 w-4 text-amber-200" /> {game.name}
          </div>
          <div className="truncate text-[0.68rem] font-bold text-white/50">
            {plan ? `${plan.title} · stage ${Math.min(plan.currentStage + 1, plan.stages.length)}/${plan.stages.length}` : `Round ${Math.max(1, game.round)} of ${game.totalRounds}`}
            {!plan && showRound && game.totalRounds > 1 ? '' : ''}
          </div>
        </div>
        <span className="w-[4.8rem] shrink-0" aria-hidden="true" />
      </div>

      {!completed && <HostTimer timer={game.timer} offset={offset} run={run} />}

      {completed ? (
        <GameCompletePanel state={state} game={game} meta={meta} act={act} onToast={onToast} />
      ) : view.kind === 'choice-quiz' ? (
        <QuizControls state={state} game={game} view={view} run={run} />
      ) : view.kind === 'charade' ? (
        <CharadeControls state={state} game={game} view={view} meta={meta} run={run} />
      ) : view.kind === 'telephone' ? (
        <TelephoneControls state={state} game={game} view={view} meta={meta} run={run} />
      ) : view.kind === 'blankety' ? (
        <BlanketyControls state={state} game={game} view={view} meta={meta} run={run} />
      ) : view.kind === 'five-second' ? (
        <FiveSecondControls state={state} game={game} view={view} meta={meta} run={run} />
      ) : view.kind === 'categories' ? (
        <CategoriesControls state={state} game={game} view={view} meta={meta} run={run} />
      ) : view.kind === 'final-showdown' ? (
        <FinalShowdownControls state={state} game={game} view={view} meta={meta} run={run} />
      ) : null}

      <Modal
        open={confirmLeave}
        onClose={() => setConfirmLeave(false)}
        title="Leave this game?"
        footer={
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" size="lg" onClick={() => setConfirmLeave(false)}>
              Keep playing
            </Button>
            <Button variant="danger" size="lg" onClick={() => void act({ type: 'abort_game' })}>
              Leave game
            </Button>
          </div>
        }
      >
        <p className="text-white/80">The current game ends without counting towards the championship. Teams and scores stay exactly as they are.</p>
      </Modal>
    </div>
  );
}
