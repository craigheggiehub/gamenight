import { useState } from 'react';
import type { GameLibraryEntry } from '../../shared/protocol';
import type { ControllerState, GameAction } from '../../shared/types';
import type { AckResult } from '../lib/socket';
import { Button, Modal } from '../components/ui';
import { GameIcon } from '../components/Icon';
import type { ActFn } from './Lobby';
import { HostTimer, type RunFn } from './gameplay/shared';
import { QuizControls } from './gameplay/QuizControls';
import { CharadeControls } from './gameplay/CharadeControls';
import { TelephoneControls } from './gameplay/TelephoneControls';
import { BlanketyControls } from './gameplay/BlanketyControls';
import { FiveSecondControls, CategoriesControls } from './gameplay/QuickfireControls';
import { FinalShowdownControls } from './gameplay/FinalShowdownControls';
import { GameCompletePanel } from './gameplay/GameCompletePanel';

export interface GamePlayProps {
  state: ControllerState;
  offset: number;
  meta?: GameLibraryEntry;
  act: ActFn;
  gact: (action: GameAction) => Promise<AckResult>;
  onToast: (msg: string) => void;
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
          </div>
        </div>
        <span className="w-[4.8rem] shrink-0" aria-hidden="true" />
      </div>

      {!completed && <HostTimer timer={game.timer} offset={offset} run={run} readOnly={game.phase === 'reading'} />}

      {completed ? (
        <GameCompletePanel state={state} game={game} meta={meta} act={act} onToast={onToast} />
      ) : view.kind === 'choice-quiz' ? (
        <QuizControls state={state} game={game} view={view} meta={meta} run={run} />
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
