import { useEffect, useState } from 'react';
import type { GameLibraryEntry } from '../../../shared/protocol';
import type { ControllerState, FinalShowdownControllerView } from '../../../shared/types';
import { Button, Card, TeamDot, cn } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { IntroCard, NextButton, type ActiveGame, type RunFn } from './shared';

export function FinalShowdownControls({ state, game, view, meta, run }: { state: ControllerState; game: ActiveGame; view: FinalShowdownControllerView; meta?: GameLibraryEntry; run: RunFn }) {
  const teams = [...state.session.teams].filter((t) => t.active).sort((a, b) => a.order - b.order);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const maxWagerFor = (teamId: string) => Math.max(10, state.session.teams.find((t) => t.id === teamId)?.totalScore ?? 0);

  useEffect(() => {
    setDrafts({});
  }, [game.round, game.instanceId, view.stage]);

  if (view.stage === 'intro' || game.phase === 'intro') {
    return <IntroCard meta={meta} icon="trophy" instructions={view.instructions} onStart={() => void run({ type: 'start' })} />;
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
          {(view.answeredPlayerCount ?? 0) > 0 && (
            <p className="rounded-xl border border-cyan-300/25 bg-cyan-400/10 px-3 py-2 text-xs font-bold text-cyan-100">
              {view.answeredPlayerCount} player answer{view.answeredPlayerCount === 1 ? '' : 's'} in from joined phones.
            </p>
          )}
          <div className="grid gap-2">
            {(view.choices ?? []).map((c, i) => (
              <div key={c} className="flex items-center gap-3 rounded-2xl border-2 border-white/12 bg-white/5 px-4 py-2.5 text-lg font-bold">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-sm font-black text-white/70">{String.fromCharCode(65 + i)}</span>
                <span className="min-w-0 flex-1">{c}</span>
              </div>
            ))}
          </div>
          <p className="text-center text-xs font-semibold text-white/50">Joined players can pick an answer on their phone until the timer ends or you reveal.</p>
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
          {(view.playerAnswers ?? []).length > 0 && (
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
