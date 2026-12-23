import type { GameLibraryEntry } from '../../shared/protocol';
import type { ControllerState } from '../../shared/types';
import { cn } from '../components/ui';
import { Icon, type IconName } from '../components/Icon';
import { ScoreboardTab } from './lobby/ScoreboardTab';
import { TeamsTab } from './lobby/TeamsTab';
import { GamesTab } from './lobby/GamesTab';
import { NightTab } from './lobby/NightTab';
import { ConfirmModal, rankTeams, type ActFn } from './lobby/shared';

export type LobbyTab = 'scoreboard' | 'teams' | 'games' | 'night';

export { ConfirmModal, rankTeams };
export type { ActFn };

// ---------------------------------------------------------------------------
// Lobby shell
// ---------------------------------------------------------------------------
export function Lobby({
  state,
  games,
  categories,
  tab,
  setTab,
  tvConnected,
  act,
  onStartGame,
  onToast,
}: {
  state: ControllerState;
  games: GameLibraryEntry[];
  categories: Record<string, string[]>;
  tab: LobbyTab;
  setTab: (t: LobbyTab) => void;
  tvConnected: boolean;
  act: ActFn;
  onStartGame: (gameId: string, config: Record<string, unknown>) => Promise<boolean>;
  onToast: (msg: string) => void;
}) {
  return (
    <div>
      {tab === 'scoreboard' && <ScoreboardTab state={state} tvConnected={tvConnected} act={act} onOpenGames={() => setTab('games')} onToast={onToast} />}
      {tab === 'teams' && <TeamsTab state={state} act={act} />}
      {tab === 'games' && <GamesTab state={state} games={games} categories={categories} onStartGame={onStartGame} />}
      {tab === 'night' && <NightTab state={state} act={act} onToast={onToast} />}

      <nav className="glass-strong sticky bottom-3 z-30 mt-5 grid grid-cols-4 gap-1 rounded-[1.4rem] p-1.5" aria-label="Host sections">
        {(
          [
            { id: 'scoreboard', label: 'Scores', icon: 'trophy' },
            { id: 'teams', label: 'Teams', icon: 'users' },
            { id: 'games', label: 'Games', icon: 'gamepad' },
            { id: 'night', label: 'Night', icon: 'sparkles' },
          ] as { id: LobbyTab; label: string; icon: IconName }[]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            aria-current={tab === t.id ? 'page' : undefined}
            className={cn(
              'flex min-h-[3.2rem] flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-extrabold transition-colors',
              tab === t.id ? 'bg-gradient-to-br from-pink-500 via-violet-500 to-cyan-500 text-white shadow-lg shadow-pink-500/30 ring-1 ring-white/25 ring-inset' : 'text-white/60 hover:bg-white/8',
            )}
          >
            <Icon name={t.icon} className="h-5 w-5" aria-hidden="true" />
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
