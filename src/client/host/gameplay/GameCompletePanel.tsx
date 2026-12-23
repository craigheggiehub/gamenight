import { useState } from 'react';
import type { GameLibraryEntry } from '../../../shared/protocol';
import type { ControllerState } from '../../../shared/types';
import { Button, Card, TeamDot, cn } from '../../components/ui';
import { Icon } from '../../components/Icon';
import type { ActFn } from '../Lobby';
import type { ActiveGame } from './shared';

export function GameCompletePanel({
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
