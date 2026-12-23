import type { GameLibraryEntry } from '../../../shared/protocol';
import type { ControllerState } from '../../../shared/types';
import { GameLibrary } from '../Library';

// Games tab: delegates to the existing game library/config sheet.
export function GamesTab({
  state,
  games,
  categories,
  onStartGame,
}: {
  state: ControllerState;
  games: GameLibraryEntry[];
  categories: Record<string, string[]>;
  onStartGame: (gameId: string, config: Record<string, unknown>) => Promise<boolean>;
}) {
  return (
    <GameLibrary
      games={games}
      categories={categories}
      teams={state.session.teams}
      players={state.session.players}
      settings={state.session.settings}
      planActive={!!state.session.plan}
      onStart={onStartGame}
    />
  );
}
