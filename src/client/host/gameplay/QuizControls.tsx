import { useEffect, useState } from 'react';
import type { GameLibraryEntry } from '../../../shared/protocol';
import { PLAY_MODE_INFO } from '../../../shared/types';
import type { ChoiceQuizControllerView, ControllerState } from '../../../shared/types';
import { Button, Card, TeamDot, cn } from '../../components/ui';
import { Icon, TeamGlyph } from '../../components/Icon';
import { IntroCard, NextButton, TeamPill, type ActiveGame, type RunFn } from './shared';

export function QuizControls({ state, game, view, meta, run }: { state: ControllerState; game: ActiveGame; view: ChoiceQuizControllerView; meta?: GameLibraryEntry; run: RunFn }) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const teams = [...state.session.teams].sort((a, b) => a.order - b.order);
  const players = state.session.players;
  const playMode = state.session.settings.playMode;
  const allPlaying = playMode === 'all-playing';
  const isLast = game.round >= game.totalRounds;
  const activeTeam = teams.find((t) => t.id === game.activeTeamId) ?? null;
  const awardTeams = activeTeam ? [activeTeam] : teams;
  const awardPlayers = activeTeam ? players.filter((p) => p.teamId === activeTeam.id) : players;

  useEffect(() => {
    // Reset drafts when a new question appears.
    setDrafts({});
  }, [game.round, game.instanceId]);

  if (game.phase === 'intro' || view.intro) {
    if (game.phase === 'intro') {
      return (
        <IntroCard
          meta={meta}
          icon={meta?.icon ?? '🧠'}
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
      {view.media?.type === 'image' && view.media.url && (
        <div className="flex justify-center overflow-hidden rounded-2xl border border-white/15 bg-black/25 p-2">
          <img src={view.media.url} alt={view.media.alt || 'Picture clue'} className="max-h-64 w-auto max-w-full rounded-xl object-contain" />
        </div>
      )}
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
          {!revealed && <p className="text-sm font-semibold text-white/55">{allPlaying ? 'Read the question aloud. Joined players can tap an answer on their phone. The answer stays hidden everywhere until the timer ends or you reveal it.' : 'Ask the question. Joined players can tap an answer on their phone. The answer stays hidden on the TV until you pick who got it right.'}</p>}
          {!revealed && (view.answeredPlayerCount ?? 0) > 0 && (
            <p className="rounded-xl border border-cyan-300/25 bg-cyan-400/10 px-3 py-2 text-xs font-bold text-cyan-100">
              {view.answeredPlayerCount} player answer{view.answeredPlayerCount === 1 ? '' : 's'} in from joined phones.
            </p>
          )}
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
          {formatKind === 'choice' && (view.playerAnswers ?? []).length > 0 && (
            <div className="rounded-2xl border border-white/10 bg-black/25 p-3">
              <div className="text-[0.65rem] font-extrabold tracking-[0.18em] text-white/55 uppercase">Phone answers</div>
              <ul className="mt-1.5 space-y-1">
                {(view.playerAnswers ?? []).map((pa) => {
                  const team = teams.find((t) => t.id === pa.teamId);
                  return (
                    <li key={pa.playerId} className="flex items-center gap-2 text-sm">
                      <Icon name={pa.correct ? 'check' : 'x'} className={cn('h-4 w-4 shrink-0', pa.correct ? 'text-emerald-300' : 'text-rose-300')} strokeWidth={2.6} />
                      <span className="min-w-0 flex-1 truncate font-bold text-white/90">{pa.playerName}{team ? <span className="font-semibold text-white/45"> · {team.name}</span> : null}</span>
                      <span className="shrink-0 text-xs font-bold text-white/60">{pa.answer}</span>
                    </li>
                  );
                })}
              </ul>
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
                <h3 className="text-xl font-black">{activeTeam ? `Did ${activeTeam.name} get it right?` : 'Who got it right?'}</h3>
                <p className="mt-1 text-sm text-white/60">
                  {activeTeam
                    ? `Points go only to ${activeTeam.name}, the team that was asked.${!revealed ? ' The answer appears on every screen and their points are added.' : ''} Not right? Choose “No one got it right”.`
                    : 'Tap a team or one player to give them the points. Not right? Choose “No one got it right”.'}
                </p>
              </div>
              <div className={cn('grid gap-2', awardTeams.length > 1 ? 'grid-cols-2' : 'grid-cols-1')}>
                {awardTeams.map((t) => (
                  <Button key={t.id} size="xl" variant="success" onClick={() => void run({ type: 'award_team', teamId: t.id })}>
                    <TeamGlyph icon={t.icon} className="h-5 w-5" /> {t.name} +{pointsAvailable}
                  </Button>
                ))}
              </div>
              {awardPlayers.length > 0 && (
                <details className="rounded-2xl border border-white/10 bg-black/25 p-3">
                  <summary className="cursor-pointer text-sm font-extrabold text-white/75">{activeTeam ? `Award a ${activeTeam.name} player instead` : 'Award one player instead'}</summary>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {awardPlayers.map((p) => (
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
