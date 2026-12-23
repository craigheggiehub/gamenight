import { useEffect, useState } from 'react';
import type { Action, ControllerState, Player, ScoringMode, Team } from '../../shared/types';
import type { AckResult } from '../lib/socket';
import { Button, EmptyState, Modal, TeamDot, cn } from '../components/ui';

type ActFn = (action: Action) => Promise<AckResult>;

const QUICK_AMOUNTS = [1, 2, 3, 5, 10, 25];

/**
 * Fast manual scoring for the host ("quiz master" mode).
 * Pick give/take and an amount, then tap a big team tile with its colour,
 * icon, name and joined players. Points go straight to the score history.
 */
export function ScoreSheet({
  open,
  teams,
  scoringMode,
  initialTeamId,
  recentEvents,
  players = [],
  onClose,
  act,
}: {
  open: boolean;
  teams: Team[];
  scoringMode: ScoringMode;
  initialTeamId?: string | null;
  recentEvents?: ControllerState['session']['scoreEvents'];
  players?: Player[];
  onClose: () => void;
  act: ActFn;
}) {
  const [give, setGive] = useState(true);
  const [amount, setAmount] = useState(1);
  const [custom, setCustom] = useState('');
  const [reason, setReason] = useState('');
  const [busyTeam, setBusyTeam] = useState<string | null>(null);
  const [last, setLast] = useState<{ teamId: string; delta: number } | null>(null);
  const [highlight, setHighlight] = useState<string | null>(initialTeamId ?? null);

  useEffect(() => {
    if (open) {
      setGive(true);
      setAmount(1);
      setCustom('');
      setReason('');
      setBusyTeam(null);
      setLast(null);
      setHighlight(initialTeamId ?? null);
    }
  }, [open, initialTeamId]);

  const parsedCustom = Number(custom);
  const unit = custom.trim() !== '' ? (Number.isFinite(parsedCustom) && parsedCustom > 0 ? Math.abs(Math.round(parsedCustom)) : NaN) : amount;
  const validUnit = Number.isFinite(unit) && unit > 0;

  const undoable = (recentEvents ?? []).filter((e) => !e.undone && e.kind !== 'undo' && e.kind !== 'championship').slice(-1)[0] ?? null;

  const playerNames = (team: Team) =>
    team.playerIds
      .map((pid) => players.find((p) => p.id === pid)?.name)
      .filter(Boolean)
      .join(', ');

  const award = async (team: Team, delta: number) => {
    if (busyTeam || !Number.isFinite(delta) || delta === 0) return;
    setBusyTeam(team.id);
    setHighlight(team.id);
    const res = await act({
      type: 'award_score',
      teamId: team.id,
      delta: Math.round(delta),
      reason: reason.trim() || (delta > 0 ? 'Host award' : 'Host deduction'),
    });
    setBusyTeam(null);
    if (res.ok) setLast({ teamId: team.id, delta: Math.round(delta) });
  };

  const lastTeam = last ? teams.find((t) => t.id === last.teamId) : null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Award points"
      subtitle="Tap a team to give or take points. Every change is saved in the history and shown on the TV."
    >
      {teams.length === 0 ? (
        <EmptyState icon="👥" title="No teams yet" text="Add teams first, then come back to award points." />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Give or take points">
            <button
              type="button"
              aria-pressed={give}
              onClick={() => setGive(true)}
              className={cn(
                'min-h-[3rem] rounded-2xl border-2 px-3 text-base font-extrabold transition-colors',
                give ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-50' : 'border-white/10 bg-white/4 text-white/65',
              )}
            >
              ＋ Give points
            </button>
            <button
              type="button"
              aria-pressed={!give}
              onClick={() => setGive(false)}
              className={cn(
                'min-h-[3rem] rounded-2xl border-2 px-3 text-base font-extrabold transition-colors',
                !give ? 'border-rose-400/70 bg-rose-500/20 text-rose-50' : 'border-white/10 bg-white/4 text-white/65',
              )}
            >
              － Take points
            </button>
          </div>

          <div>
            <div className="mb-1.5 text-xs font-extrabold tracking-[0.2em] text-white/55 uppercase">Points for each tap</div>
            {scoringMode === 'championship' && (
              <p className="mb-2 rounded-xl border border-amber-300/25 bg-amber-400/10 px-3 py-2 text-[0.72rem] leading-snug text-amber-100/85">
                Manual points count as native points (they break ties). Championship points come from finished games. To rank the night by manual
                points, switch scoring to Native points in Night → Gameplay.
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
              {validUnit ? `Tap a team to ${give ? 'add' : 'remove'} ${unit} point${unit === 1 ? '' : 's'}` : 'Enter a point amount above'}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {teams.map((t) => {
                const names = playerNames(t);
                return (
                  <button
                    key={t.id}
                    type="button"
                    disabled={!validUnit || busyTeam !== null}
                    onClick={() => void award(t, give ? unit : -unit)}
                    aria-label={`${give ? 'Give' : 'Take'} ${validUnit ? unit : ''} points ${give ? 'to' : 'from'} ${t.name}`}
                    className={cn(
                      'relative flex min-h-[4.6rem] items-center gap-3 overflow-hidden rounded-2xl border-2 p-3 text-left transition-all active:scale-[0.97] disabled:opacity-55',
                      highlight === t.id && 'ring-2 ring-white/70',
                    )}
                    style={{ borderColor: `${t.color}aa`, background: `linear-gradient(135deg, ${t.color}38, ${t.color}10)` }}
                  >
                    <TeamDot color={t.color} icon={t.icon} size="lg" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-lg leading-tight font-black">{t.name}</span>
                      <span className="block truncate text-xs font-bold text-white/65">{names || 'Team'}</span>
                      <span className="mt-0.5 block text-sm font-black tabular-nums">
                        {t.totalScore} pts
                        {scoringMode === 'championship' && <span className="ml-1.5 text-xs font-bold text-amber-200">🏆 {t.championshipScore} champ</span>}
                      </span>
                    </span>
                    <span
                      className={cn(
                        'shrink-0 rounded-xl px-2.5 py-1.5 text-base font-black tabular-nums',
                        give ? 'bg-emerald-500/30 text-emerald-50' : 'bg-rose-500/30 text-rose-50',
                      )}
                    >
                      {busyTeam === t.id ? '…' : `${give ? '+' : '−'}${validUnit ? unit : '?'}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <label className="block">
            <span className="mb-1 block text-xs font-bold tracking-wide text-white/60 uppercase">Reason (optional)</span>
            <input
              className="input"
              placeholder="e.g. Quiz question 4, bonus round…"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={60}
            />
          </label>

          {last && lastTeam && (
            <div className="anim-rise flex items-center gap-2 rounded-2xl border border-emerald-400/35 bg-emerald-500/12 px-3 py-2 text-sm font-bold text-emerald-100" role="status">
              <TeamDot color={lastTeam.color} icon={lastTeam.icon} size="sm" />
              <span className="min-w-0 flex-1 truncate">
                {last.delta > 0 ? '+' : ''}
                {last.delta} to {lastTeam.name}
              </span>
            </div>
          )}

          {undoable && (
            <Button
              variant="secondary"
              size="lg"
              className="w-full"
              disabled={busyTeam !== null}
              onClick={async () => {
                setBusyTeam('undo');
                const res = await act({ type: 'undo_score' });
                setBusyTeam(null);
                if (res.ok) setLast(null);
              }}
            >
              ↶ Undo last change ({undoable.gameName ?? undoable.reason}: {undoable.delta > 0 ? '+' : ''}
              {undoable.delta} on {teams.find((t) => t.id === undoable.teamId)?.name ?? 'team'})
            </Button>
          )}
        </div>
      )}
    </Modal>
  );
}
