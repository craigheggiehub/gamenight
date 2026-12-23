import { useEffect, useState } from 'react';
import type { GameLibraryEntry } from '../../../shared/protocol';
import type { BlanketyControllerView, ControllerState } from '../../../shared/types';
import { Button, Card, TeamDot, cn } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { IntroCard, NextButton, type ActiveGame, type RunFn } from './shared';

export function BlanketyControls({ state, game, view, meta, run }: { state: ControllerState; game: ActiveGame; view: BlanketyControllerView; meta?: GameLibraryEntry; run: RunFn }) {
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
