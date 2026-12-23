import { useEffect, useState } from 'react';
import type { Action, ControllerState, Player, ScoringMode, Team } from '../../shared/types';
import type { AckResult } from '../lib/socket';
import { Button, EmptyState, Modal, TeamDot, cn } from '../components/ui';
import { Icon } from '../components/Icon';
import { PlayerAvatar, PointsLeaderboard, RankBadge, rankPlayers } from '../components/Leaderboard';

type ActFn = (action: Action) => Promise<AckResult>;

const QUICK_AMOUNTS = [1, 2, 3, 5, 10, 25];

type HubTab = 'leaderboard' | 'award';
type AwardTarget = 'teams' | 'players';

interface LastAward {
  kind: AwardTarget;
  id: string;
  name: string;
  sub?: string;
  delta: number;
}

/**
 * Points hub for the host: one place for the Teams and Players leaderboards and
 * for awarding or removing points from a team or an individual player.
 */
export function ScoreSheet({
  open,
  teams,
  scoringMode,
  initialTeamId,
  initialPlayerId,
  initialTab,
  recentEvents,
  players = [],
  onClose,
  act,
}: {
  open: boolean;
  teams: Team[];
  scoringMode: ScoringMode;
  initialTeamId?: string | null;
  initialPlayerId?: string | null;
  initialTab?: HubTab;
  recentEvents?: ControllerState['session']['scoreEvents'];
  players?: Player[];
  onClose: () => void;
  act: ActFn;
}) {
  const [tab, setTab] = useState<HubTab>('leaderboard');
  const [target, setTarget] = useState<AwardTarget>('teams');
  const [boardTab, setBoardTab] = useState<'teams' | 'players'>('teams');
  const [give, setGive] = useState(true);
  const [amount, setAmount] = useState(1);
  const [custom, setCustom] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [last, setLast] = useState<LastAward | null>(null);
  const [highlightTeamId, setHighlightTeamId] = useState<string | null>(null);
  const [highlightPlayerId, setHighlightPlayerId] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      const startTarget: AwardTarget = initialPlayerId ? 'players' : 'teams';
      setTab(initialTab ?? (initialTeamId || initialPlayerId ? 'award' : 'leaderboard'));
      setTarget(startTarget);
      setBoardTab(initialTeamId ? 'teams' : initialPlayerId ? 'players' : 'teams');
      setGive(true);
      setAmount(1);
      setCustom('');
      setReason('');
      setBusy(null);
      setLast(null);
      setHighlightTeamId(initialTeamId ?? null);
      setHighlightPlayerId(initialPlayerId ?? null);
    }
  }, [open, initialTeamId, initialPlayerId, initialTab]);

  const parsedCustom = Number(custom);
  const unit = custom.trim() !== '' ? (Number.isFinite(parsedCustom) && parsedCustom > 0 ? Math.abs(Math.round(parsedCustom)) : NaN) : amount;
  const validUnit = Number.isFinite(unit) && unit > 0;

  const undoable =
    (recentEvents ?? [])
      .filter((e) => !e.undone && e.kind !== 'undo' && e.kind !== 'championship')
      .slice(-1)[0] ?? null;

  const championship = scoringMode === 'championship';
  const rankedTeams = [...teams].sort(
    (a, b) =>
      (championship ? b.championshipScore - a.championshipScore || b.totalScore - a.totalScore : b.totalScore - a.totalScore) ||
      a.order - b.order,
  );
  const topTeam = rankedTeams[0] ?? null;
  const rankedPlayers = rankPlayers(players, teams);
  const topPlayer = rankedPlayers[0] ?? null;

  const teamName = (t: Team) =>
    t.playerIds
      .map((pid) => players.find((p) => p.id === pid)?.name)
      .filter(Boolean)
      .join(', ');

  const awardTeam = async (team: Team, delta: number) => {
    if (busy || !Number.isFinite(delta) || delta === 0) return;
    setBusy(team.id);
    setHighlightTeamId(team.id);
    const res = await act({
      type: 'award_score',
      teamId: team.id,
      delta: Math.round(delta),
      reason: reason.trim() || (delta > 0 ? 'Host award' : 'Host deduction'),
    });
    setBusy(null);
    if (res.ok) setLast({ kind: 'teams', id: team.id, name: team.name, sub: teamName(team) || 'Team', delta: Math.round(delta) });
  };

  const awardPlayer = async (player: Player, delta: number) => {
    if (busy || !Number.isFinite(delta) || delta === 0) return;
    setBusy(player.id);
    setHighlightPlayerId(player.id);
    const res = await act({
      type: 'award_player_score',
      playerId: player.id,
      delta: Math.round(delta),
      reason: reason.trim() || (delta > 0 ? 'Star player' : 'Player deduction'),
    });
    setBusy(null);
    if (res.ok) {
      const team = teams.find((t) => t.id === player.teamId);
      setLast({ kind: 'players', id: player.id, name: player.name, sub: team?.name ?? 'No team', delta: Math.round(delta) });
    }
  };

  const undoableName = undoable?.playerId
    ? players.find((p) => p.id === undoable.playerId)?.name ?? 'player'
    : teams.find((t) => t.id === undoable?.teamId)?.name ?? 'team';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Points & leaderboards"
      subtitle="See who is winning, then award or remove points for a team or a single player."
    >
      <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-2xl border border-white/10 bg-black/25 p-1.5" role="tablist" aria-label="Points hub">
        {([
          { id: 'leaderboard' as const, label: 'Leaderboard', icon: 'trophy' as const },
          { id: 'award' as const, label: 'Award points', icon: 'lightning' as const },
        ]).map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              'inline-flex min-h-[2.7rem] items-center justify-center gap-2 rounded-xl px-3 text-sm font-extrabold transition-colors',
              tab === t.id ? 'bg-gradient-to-r from-pink-500 to-violet-500 text-white shadow-lg shadow-pink-500/20' : 'text-white/60 hover:bg-white/8',
            )}
          >
            <Icon name={t.icon} className="h-4 w-4" /> {t.label}
          </button>
        ))}
      </div>

      {tab === 'leaderboard' ? (
        <div className="space-y-4">
          {topTeam && (
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="flex items-center gap-3 rounded-2xl border border-amber-300/30 bg-gradient-to-r from-amber-400/15 to-white/4 p-3">
                <RankBadge position={1} size="lg" inactive={(championship ? topTeam.championshipScore : topTeam.totalScore) === 0} />
                <TeamDot color={topTeam.color} icon={topTeam.icon} size="md" />
                <div className="min-w-0 flex-1">
                  <div className="text-[0.62rem] font-extrabold tracking-[0.18em] text-amber-200 uppercase">Team leader</div>
                  <div className="truncate text-sm font-extrabold">{topTeam.name}</div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-xl leading-none font-black tabular-nums">{championship ? topTeam.championshipScore : topTeam.totalScore}</div>
                  <div className="text-[0.58rem] font-bold text-white/45 uppercase">{championship ? 'champ pts' : 'points'}</div>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-2xl border border-white/12 bg-white/4 p-3">
                {topPlayer ? (
                  <>
                    <RankBadge position={1} size="lg" inactive={topPlayer.points === 0} />
                    <PlayerAvatar name={topPlayer.player.name} color={topPlayer.team?.color} icon={topPlayer.team?.icon} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="text-[0.62rem] font-extrabold tracking-[0.18em] text-amber-200 uppercase">Player leader</div>
                      <div className="truncate text-sm font-extrabold">{topPlayer.player.name}</div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="text-xl leading-none font-black text-amber-200 tabular-nums">{topPlayer.points}</div>
                      <div className="text-[0.58rem] font-bold text-white/45 uppercase">bonus pts</div>
                    </div>
                  </>
                ) : (
                  <div className="text-xs font-semibold text-white/50">Add players in the Teams tab to start the player leaderboard.</div>
                )}
              </div>
            </div>
          )}
          <PointsLeaderboard
            teams={teams}
            players={players}
            scoringMode={scoringMode}
            tab={boardTab}
            onTabChange={setBoardTab}
            highlightTeamId={highlightTeamId}
            highlightPlayerId={highlightPlayerId}
            onPickTeam={(teamId) => {
              setTarget('teams');
              setHighlightTeamId(teamId);
              setHighlightPlayerId(null);
              setTab('award');
            }}
            onPickPlayer={(playerId) => {
              setTarget('players');
              setHighlightPlayerId(playerId);
              setHighlightTeamId(null);
              setTab('award');
            }}
          />
          <Button size="lg" variant="secondary" className="w-full" onClick={() => setTab('award')}>
            <Icon name="lightning" className="h-4 w-4" /> Award points
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          {(topTeam || topPlayer) && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/4 px-3 py-2">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-bold text-white/65">
                {topTeam && (
                  <span className="inline-flex items-center gap-2">
                    <TeamDot color={topTeam.color} icon={topTeam.icon} size="sm" />
                    {topTeam.name} <span className="font-black text-white">{championship ? topTeam.championshipScore : topTeam.totalScore}</span>
                  </span>
                )}
                {topPlayer && (
                  <span className="inline-flex items-center gap-2">
                    <PlayerAvatar name={topPlayer.player.name} color={topPlayer.team?.color} icon={topPlayer.team?.icon} size="sm" />
                    {topPlayer.player.name} <span className="font-black text-amber-200">{topPlayer.points}</span>
                  </span>
                )}
              </div>
              <button type="button" onClick={() => setTab('leaderboard')} className="inline-flex items-center gap-1 text-xs font-extrabold text-cyan-200 hover:text-cyan-100">
                Full board <Icon name="arrowRight" className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div>
            <div className="mb-1.5 text-xs font-extrabold tracking-[0.2em] text-white/55 uppercase">Who gets the points?</div>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Award target">
              {([
                { id: 'teams' as const, label: 'Team', icon: 'users' as const, count: teams.length },
                { id: 'players' as const, label: 'Player', icon: 'user' as const, count: players.length },
              ]).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={target === opt.id}
                  onClick={() => setTarget(opt.id)}
                  className={cn(
                    'inline-flex min-h-[2.8rem] items-center justify-center gap-2 rounded-xl border-2 px-3 text-sm font-extrabold transition-colors',
                    target === opt.id ? 'border-cyan-300/70 bg-cyan-400/15 text-cyan-50' : 'border-white/10 bg-white/4 text-white/65',
                  )}
                >
                  <Icon name={opt.icon} className="h-4 w-4" /> {opt.label}s
                  <span className={cn('rounded-full px-1.5 py-0.5 text-[0.65rem] font-black tabular-nums', target === opt.id ? 'bg-cyan-400/25 text-cyan-50' : 'bg-white/10 text-white/50')}>
                    {opt.count}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Give or take points">
            <button
              type="button"
              aria-pressed={give}
              onClick={() => setGive(true)}
              className={cn(
                'inline-flex min-h-[3rem] items-center justify-center gap-1.5 rounded-2xl border-2 px-3 text-base font-extrabold transition-colors',
                give ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-50' : 'border-white/10 bg-white/4 text-white/65',
              )}
            >
              <Icon name="check" className="h-4 w-4" strokeWidth={2.6} /> Give points
            </button>
            <button
              type="button"
              aria-pressed={!give}
              onClick={() => setGive(false)}
              className={cn(
                'inline-flex min-h-[3rem] items-center justify-center gap-1.5 rounded-2xl border-2 px-3 text-base font-extrabold transition-colors',
                !give ? 'border-rose-400/70 bg-rose-500/20 text-rose-50' : 'border-white/10 bg-white/4 text-white/65',
              )}
            >
              <Icon name="x" className="h-4 w-4" strokeWidth={2.6} /> Take points
            </button>
          </div>

          <div>
            <div className="mb-1.5 text-xs font-extrabold tracking-[0.2em] text-white/55 uppercase">Points for each tap</div>
            {target === 'teams' && championship && (
              <p className="mb-2 rounded-xl border border-amber-300/25 bg-amber-400/10 px-3 py-2 text-[0.72rem] leading-snug text-amber-100/85">
                Manual team points count as native points (they break ties). Championship points come from finished games. To rank the night by manual points, switch to Native points in Night → Gameplay.
              </p>
            )}
            {target === 'players' && (
              <p className="mb-2 rounded-xl border border-cyan-300/20 bg-cyan-400/8 px-3 py-2 text-[0.72rem] leading-snug text-cyan-100/85">
                Player points are personal bonus points for things like a great answer, best actor or helping a younger player. Team scores stay unchanged.
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              {QUICK_AMOUNTS.map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={custom.trim() === '' && amount === n}
                  onClick={() => {
                    setAmount(n);
                    setCustom('');
                  }}
                  className={cn(
                    'h-12 min-w-12 rounded-xl border-2 px-3 text-lg font-black tabular-nums transition-colors',
                    custom.trim() === '' && amount === n ? 'border-white bg-white text-[#0B1026]' : 'border-white/12 bg-white/6 text-white/80',
                  )}
                >
                  {n}
                </button>
              ))}
              <input
                className="input w-24 text-center"
                type="number"
                inputMode="numeric"
                min={1}
                placeholder="Other"
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                aria-label="Other point amount"
              />
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-xs font-extrabold tracking-[0.2em] text-white/55 uppercase">
              {validUnit ? `Tap a ${target === 'teams' ? 'team' : 'player'} to ${give ? 'add' : 'remove'} ${unit} point${unit === 1 ? '' : 's'}` : 'Enter a point amount above'}
            </div>

            {target === 'teams' ? (
              teams.length === 0 ? (
                <EmptyState icon="users" title="No teams yet" text="Add teams first, then come back to award points." />
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {teams.map((t) => {
                    const names = teamName(t);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        disabled={!validUnit || busy !== null}
                        onClick={() => void awardTeam(t, give ? unit : -unit)}
                        aria-label={`${give ? 'Give' : 'Take'} ${validUnit ? unit : ''} points ${give ? 'to' : 'from'} ${t.name}`}
                        className={cn(
                          'relative flex min-h-[4.4rem] items-center gap-3 overflow-hidden rounded-2xl border-2 p-3 text-left transition-all active:scale-[0.97] disabled:opacity-55',
                          highlightTeamId === t.id && 'ring-2 ring-white/70',
                        )}
                        style={{ borderColor: `${t.color}aa`, background: `linear-gradient(135deg, ${t.color}38, ${t.color}10)` }}
                      >
                        <TeamDot color={t.color} icon={t.icon} size="lg" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-lg leading-tight font-black">{t.name}</span>
                          <span className="block truncate text-xs font-bold text-white/65">{names || 'Team'}</span>
                          <span className="mt-0.5 inline-flex items-center gap-1.5 text-sm font-black tabular-nums">
                            {t.totalScore} pts
                            {championship && (
                              <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-200">
                                <Icon name="trophy" className="h-3 w-3" /> {t.championshipScore} champ
                              </span>
                            )}
                          </span>
                        </span>
                        <span
                          className={cn(
                            'shrink-0 rounded-xl px-2.5 py-1.5 text-base font-black tabular-nums',
                            give ? 'bg-emerald-500/30 text-emerald-50' : 'bg-rose-500/30 text-rose-50',
                          )}
                        >
                          {busy === t.id ? '…' : `${give ? '+' : '−'}${validUnit ? unit : '?'}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )
            ) : players.length === 0 ? (
              <EmptyState icon="user" title="No players yet" text="Add players in the Teams tab, or ask them to join on their phone. Then you can award personal bonus points here." />
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {players.map((p) => {
                  const team = teams.find((t) => t.id === p.teamId);
                  const color = team?.color ?? '#7C3AED';
                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={!validUnit || busy !== null}
                      onClick={() => void awardPlayer(p, give ? unit : -unit)}
                      aria-label={`${give ? 'Give' : 'Take'} ${validUnit ? unit : ''} points ${give ? 'to' : 'from'} ${p.name}`}
                      className={cn(
                        'relative flex min-h-[4.4rem] items-center gap-3 overflow-hidden rounded-2xl border-2 p-3 text-left transition-all active:scale-[0.97] disabled:opacity-55',
                        highlightPlayerId === p.id && 'ring-2 ring-white/70',
                      )}
                      style={{ borderColor: `${color}aa`, background: `linear-gradient(135deg, ${color}30, ${color}0c)` }}
                    >
                      <PlayerAvatar name={p.name} color={team?.color} icon={team?.icon} size="lg" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-lg leading-tight font-black">
                          {p.name}
                          {p.kind === 'child' && (
                            <span className="ml-1.5 rounded-full bg-amber-400/20 px-1.5 py-0.5 align-middle text-[0.58rem] font-black text-amber-100">{p.ageGroup}</span>
                          )}
                        </span>
                        <span className="block truncate text-xs font-bold text-white/65">{team ? team.name : 'No team yet'}</span>
                        <span className="mt-0.5 block text-sm font-black text-amber-200 tabular-nums">{p.points} bonus pts</span>
                      </span>
                      <span
                        className={cn(
                          'shrink-0 rounded-xl px-2.5 py-1.5 text-base font-black tabular-nums',
                          give ? 'bg-emerald-500/30 text-emerald-50' : 'bg-rose-500/30 text-rose-50',
                        )}
                      >
                        {busy === p.id ? '…' : `${give ? '+' : '−'}${validUnit ? unit : '?'}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <label className="block">
            <span className="mb-1 block text-xs font-bold tracking-wide text-white/60 uppercase">Reason (optional)</span>
            <input
              className="input"
              placeholder={target === 'players' ? 'e.g. Best answer, star player…' : 'e.g. Quiz question 4, bonus round…'}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={60}
            />
          </label>

          {last && (
            <div className="anim-rise flex items-center gap-2 rounded-2xl border border-emerald-400/35 bg-emerald-500/12 px-3 py-2 text-sm font-bold text-emerald-100" role="status">
              {last.kind === 'teams' ? (
                <TeamDot color={teams.find((t) => t.id === last.id)?.color ?? '#7C3AED'} icon={teams.find((t) => t.id === last.id)?.icon} size="sm" />
              ) : (
                <PlayerAvatar name={last.name} color={teams.find((t) => t.id === players.find((p) => p.id === last.id)?.teamId)?.color} size="sm" />
              )}
              <span className="min-w-0 flex-1 truncate">
                {last.delta > 0 ? '+' : ''}
                {last.delta} to {last.name}
                {last.kind === 'players' && <span className="font-semibold text-emerald-100/70"> · personal bonus</span>}
              </span>
            </div>
          )}

          {undoable && (
            <Button
              variant="secondary"
              size="lg"
              className="w-full"
              disabled={busy !== null}
              onClick={async () => {
                setBusy('undo');
                const res = await act({ type: 'undo_score' });
                setBusy(null);
                if (res.ok) setLast(null);
              }}
            >
              <Icon name="undo" className="h-4 w-4" /> Undo last change ({undoable.gameName ?? undoable.reason}: {undoable.delta > 0 ? '+' : ''}
              {undoable.delta} on {undoableName})
            </Button>
          )}

          <p className="text-center text-xs text-white/40">Every change is saved in the history and updates the leaderboards on the host, TV and player phones.</p>
        </div>
      )}
    </Modal>
  );
}
