import { useState } from 'react';
import type { Player, PublicPlayer, PublicTeam, ScoringMode, Team } from '../../shared/types';
import { Icon, TeamGlyph } from './Icon';
import { TeamDot, cn } from './ui';

/** Player leaderboard row built from controller data. */
export interface PlayerRankRow {
  player: Player;
  team: Team | null;
  points: number;
  position: number;
}

/** Ranks players by personal bonus points. Ties share a position (1, 1, 3). */
export function rankPlayers(players: Player[], teams: Team[]): PlayerRankRow[] {
  const byId = new Map(teams.map((t) => [t.id, t]));
  const sorted = [...players].sort((a, b) => (b.points ?? 0) - (a.points ?? 0) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  return sorted.map((player) => ({
    player,
    team: player.teamId ? byId.get(player.teamId) ?? null : null,
    points: player.points ?? 0,
    position: sorted.findIndex((p) => (p.points ?? 0) === (player.points ?? 0)) + 1,
  }));
}

/** Gold / silver / bronze medal style for the top three places. */
export function RankBadge({ position, size = 'md', inactive = false }: { position: number; size?: 'sm' | 'md' | 'lg'; inactive?: boolean }) {
  const dim = size === 'sm' ? 'h-6 w-6 text-xs' : size === 'lg' ? 'h-9 w-9 text-base' : 'h-8 w-8 text-sm';
  if (inactive) {
    return (
      <span className={cn('inline-flex shrink-0 items-center justify-center font-black text-white/45 tabular-nums', dim)} aria-label={`Position ${position}`}>
        {position}
      </span>
    );
  }
  if (position === 1) {
    return (
      <span className={cn('inline-flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-200 via-yellow-400 to-amber-600 font-black text-amber-950 shadow-lg shadow-amber-500/25 ring-1 ring-white/40 ring-inset', dim)} aria-label="1st place">
        <Icon name="crown" className={size === 'sm' ? 'h-3.5 w-3.5' : size === 'lg' ? 'h-5 w-5' : 'h-4 w-4'} strokeWidth={2.2} />
      </span>
    );
  }
  if (position === 2) {
    return (
      <span className={cn('inline-flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-slate-100 via-slate-300 to-slate-500 font-black text-slate-900 shadow-md ring-1 ring-white/35 ring-inset', dim)} aria-label="2nd place">
        {position}
      </span>
    );
  }
  if (position === 3) {
    return (
      <span className={cn('inline-flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-orange-200 via-amber-500 to-orange-800 font-black text-orange-950 shadow-md ring-1 ring-white/30 ring-inset', dim)} aria-label="3rd place">
        {position}
      </span>
    );
  }
  return <span className={cn('inline-flex shrink-0 items-center justify-center font-black text-white/45 tabular-nums', dim)}>{position}</span>;
}

/** Small round avatar for a player, tinted with the team colour. */
export function PlayerAvatar({
  name,
  color,
  icon,
  size = 'md',
  dimmed = false,
}: {
  name: string;
  color?: string | null;
  icon?: string | null;
  size?: 'sm' | 'md' | 'lg';
  dimmed?: boolean;
}) {
  const dim = size === 'sm' ? 'h-7 w-7 text-xs' : size === 'lg' ? 'h-12 w-12 text-base' : 'h-9 w-9 text-sm';
  const bg = color ?? '#7C3AED';
  return (
    <span
      className={cn('relative inline-flex shrink-0 items-center justify-center rounded-full font-black text-white shadow-lg', dim, dimmed && 'opacity-60')}
      style={{
        background: `linear-gradient(145deg, ${bg}e6 0%, ${bg}99 100%)`,
        boxShadow: `0 4px 14px -5px ${bg}cc, inset 0 1px 0 rgba(255,255,255,0.4)`,
      }}
      aria-hidden="true"
    >
      {name.trim().charAt(0).toUpperCase() || '?'}
      {icon && (
        <span className="absolute -right-1 -bottom-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#0B1026] text-white ring-2 ring-[#0B1026]">
          <TeamGlyph icon={icon} className="h-full w-full" />
        </span>
      )}
    </span>
  );
}

/**
 * Tabbed leaderboard for the host panel: Teams and Players, ranked, with
 * optional tap actions to award points.
 */
export function PointsLeaderboard({
  teams,
  players,
  scoringMode,
  onPickTeam,
  onPickPlayer,
  highlightTeamId,
  highlightPlayerId,
  compact = false,
  defaultTab = 'teams',
  tab: controlledTab,
  onTabChange,
}: {
  teams: Team[];
  players: Player[];
  scoringMode: ScoringMode;
  onPickTeam?: (teamId: string) => void;
  onPickPlayer?: (playerId: string) => void;
  highlightTeamId?: string | null;
  highlightPlayerId?: string | null;
  compact?: boolean;
  defaultTab?: 'teams' | 'players';
  tab?: 'teams' | 'players';
  onTabChange?: (tab: 'teams' | 'players') => void;
}) {
  const [ownTab, setOwnTab] = useState<'teams' | 'players'>(defaultTab);
  const currentTab = controlledTab ?? ownTab;
  const setTab = (next: 'teams' | 'players') => {
    setOwnTab(next);
    onTabChange?.(next);
  };
  const championship = scoringMode === 'championship';
  const rankedTeams = [...teams].sort(
    (a, b) =>
      (championship ? b.championshipScore - a.championshipScore || b.totalScore - a.totalScore : b.totalScore - a.totalScore) ||
      a.order - b.order,
  );
  const rankedPlayers = rankPlayers(players, teams);

  return (
    <div>
      <div className="mb-3 grid grid-cols-2 gap-1.5 rounded-2xl border border-white/10 bg-black/25 p-1.5" role="tablist" aria-label="Leaderboard">
        {([
          { id: 'teams' as const, label: 'Teams', count: teams.length },
          { id: 'players' as const, label: 'Players', count: players.length },
        ]).map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={currentTab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              'inline-flex min-h-[2.5rem] items-center justify-center gap-2 rounded-xl px-3 text-sm font-extrabold transition-colors',
              currentTab === t.id ? 'bg-gradient-to-r from-pink-500 to-violet-500 text-white shadow-lg shadow-pink-500/20' : 'text-white/60 hover:bg-white/8',
            )}
          >
            <Icon name={t.id === 'teams' ? 'users' : 'user'} className="h-4 w-4" />
            {t.label}
            <span className={cn('rounded-full px-1.5 py-0.5 text-[0.65rem] font-black tabular-nums', currentTab === t.id ? 'bg-black/25 text-white' : 'bg-white/10 text-white/55')}>
              {t.count}
            </span>
          </button>
        ))}
      </div>

      {currentTab === 'teams' ? (
        rankedTeams.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/15 px-4 py-6 text-center text-sm text-white/55">
            No teams yet. Add teams in the Teams tab to start the leaderboard.
          </div>
        ) : (
          <ol className={cn('space-y-2', compact && 'space-y-1.5')}>
            {rankedTeams.map((team, i) => {
              const place = rankedTeams.findIndex((t) => (championship ? t.championshipScore === team.championshipScore && t.totalScore === team.totalScore : t.totalScore === team.totalScore)) + 1;
              const named = team.playerIds
                .map((pid) => players.find((p) => p.id === pid)?.name)
                .filter(Boolean)
                .join(', ');
              const score = championship ? team.championshipScore : team.totalScore;
              const content = (
                <>
                  <RankBadge position={place} size={compact ? 'sm' : 'md'} inactive={score === 0} />
                  <TeamDot color={team.color} icon={team.icon} size={compact ? 'sm' : 'md'} />
                  <span className="min-w-0 flex-1 text-left">
                    <span className="block truncate text-base leading-tight font-extrabold">{team.name}</span>
                    <span className="block truncate text-xs font-semibold text-white/50">{named || 'No players listed'}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-xl leading-none font-black tabular-nums">{score}</span>
                    <span className="mt-0.5 block text-[0.6rem] font-bold tracking-wide text-white/45 uppercase">
                      {championship ? `${team.totalScore} native` : 'points'}
                    </span>
                  </span>
                  {onPickTeam && (
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/10 text-emerald-300" aria-hidden="true">
                      <Icon name="lightning" className="h-3.5 w-3.5" />
                    </span>
                  )}
                </>
              );
              const rowClass = cn(
                'flex w-full items-center gap-2.5 rounded-2xl border p-2.5 text-left transition-all',
                place === 1 && score > 0 ? 'border-amber-300/45 bg-gradient-to-r from-amber-400/15 to-white/4' : 'border-white/10 bg-white/4',
                highlightTeamId === team.id && 'ring-2 ring-white/70',
                onPickTeam && 'active:scale-[0.985]',
              );
              const style = { borderColor: place === 1 && score > 0 ? undefined : `${team.color}55` };
              return (
                <li key={team.id}>
                  {onPickTeam ? (
                    <button type="button" onClick={() => onPickTeam(team.id)} className={rowClass} style={style}>
                      {content}
                    </button>
                  ) : (
                    <div className={rowClass} style={style}>
                      {content}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        )
      ) : rankedPlayers.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 px-4 py-6 text-center text-sm text-white/55">
          No players yet. Add players in the Teams tab. Each player can then earn personal bonus points.
        </div>
      ) : (
        <>
          <ol className={cn('space-y-2', compact && 'space-y-1.5')}>
            {rankedPlayers.map(({ player, team, points, position }) => {
              const content = (
                <>
                  <RankBadge position={position} size={compact ? 'sm' : 'md'} inactive={points === 0} />
                  <PlayerAvatar name={player.name} color={team?.color} icon={team?.icon} size={compact ? 'sm' : 'md'} />
                  <span className="min-w-0 flex-1 text-left">
                    <span className="block truncate text-base leading-tight font-extrabold">
                      {player.name}
                      {player.kind === 'child' && (
                        <span className="ml-1.5 inline-flex align-middle rounded-full bg-amber-400/20 px-1.5 py-0.5 text-[0.58rem] font-black text-amber-100">
                          {player.ageGroup}
                        </span>
                      )}
                    </span>
                    <span className="block truncate text-xs font-semibold text-white/50">{team ? team.name : 'No team yet'}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-xl leading-none font-black text-amber-200 tabular-nums">{points}</span>
                    <span className="mt-0.5 block text-[0.6rem] font-bold tracking-wide text-white/45 uppercase">bonus pts</span>
                  </span>
                  {onPickPlayer && (
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/10 text-emerald-300" aria-hidden="true">
                      <Icon name="lightning" className="h-3.5 w-3.5" />
                    </span>
                  )}
                </>
              );
              const rowClass = cn(
                'flex w-full items-center gap-2.5 rounded-2xl border p-2.5 text-left transition-all',
                position === 1 && points > 0 ? 'border-amber-300/45 bg-gradient-to-r from-amber-400/15 to-white/4' : 'border-white/10 bg-white/4',
                highlightPlayerId === player.id && 'ring-2 ring-white/70',
                onPickPlayer && 'active:scale-[0.985]',
              );
              return (
                <li key={player.id}>
                  {onPickPlayer ? (
                    <button type="button" onClick={() => onPickPlayer(player.id)} className={rowClass}>
                      {content}
                    </button>
                  ) : (
                    <div className={rowClass}>{content}</div>
                  )}
                </li>
              );
            })}
          </ol>
          <p className="mt-2 text-center text-xs text-white/40">Player bonus points are personal awards. They do not change team totals.</p>
        </>
      )}
    </div>
  );
}

/** TV-safe player leaderboard rows from public state. */
export function PublicPlayerRows({
  players,
  limit,
  className,
  rowClassName,
}: {
  players: PublicPlayer[];
  limit?: number;
  className?: string;
  rowClassName?: string;
}) {
  const shown = typeof limit === 'number' ? players.slice(0, limit) : players;
  return (
    <ol className={cn('space-y-2', className)}>
      {shown.map((p) => (
        <li
          key={p.id}
          className={cn(
            'flex items-center gap-2.5 rounded-2xl border px-3 py-2 text-left',
            p.position === 1 && p.points > 0 ? 'border-amber-300/45 bg-amber-400/12' : 'border-white/10 bg-white/5',
            rowClassName,
          )}
        >
          <RankBadge position={p.position} size="sm" inactive={p.points === 0} />
          <PlayerAvatar name={p.name} color={p.teamColor} size="sm" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-base font-extrabold">{p.name}</span>
            <span className="block truncate text-xs font-semibold text-white/50">{p.teamName ?? 'No team'}</span>
          </span>
          <span className="shrink-0 text-lg font-black text-amber-200 tabular-nums">{p.points}</span>
        </li>
      ))}
    </ol>
  );
}

/** Public team leaderboard rows from public state (sorted by position). */
export function PublicTeamRows({
  teams,
  scoringMode,
  limit,
  className,
  rowClassName,
}: {
  teams: PublicTeam[];
  scoringMode: ScoringMode;
  limit?: number;
  className?: string;
  rowClassName?: string;
}) {
  const sorted = [...teams].sort((a, b) => a.position - b.position);
  const shown = typeof limit === 'number' ? sorted.slice(0, limit) : sorted;
  const championship = scoringMode === 'championship';
  return (
    <ol className={cn('space-y-2', className)}>
      {shown.map((t) => (
        <li
          key={t.id}
          className={cn(
            'flex items-center gap-2.5 rounded-2xl border px-3 py-2 text-left',
            t.position === 1 ? 'border-amber-300/45 bg-amber-400/12' : 'border-white/10 bg-white/5',
            rowClassName,
          )}
        >
          <RankBadge position={t.position} size="sm" inactive={(championship ? t.championshipScore : t.totalScore) === 0} />
          <TeamDot color={t.color} icon={t.icon} size="sm" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-base font-extrabold">{t.name}</span>
            <span className="block truncate text-xs font-semibold text-white/50">{t.playerNames.length > 0 ? t.playerNames.join(', ') : 'Team'}</span>
          </span>
          <span className="shrink-0 text-right">
            <span className="block text-lg leading-none font-black tabular-nums">{championship ? t.championshipScore : t.totalScore}</span>
            {championship && <span className="mt-0.5 block text-[0.6rem] font-bold text-white/45 uppercase">{t.totalScore} native</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}
