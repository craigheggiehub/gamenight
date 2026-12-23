import { useEffect, useState } from 'react';
import type { GameLibraryEntry } from '../../shared/protocol';
import {
  CHILD_AGE_GROUPS,
  CHILD_AGE_GROUP_INFO,
  DEFAULT_TEAM_NAMES,
  FORMAT_INFO,
  SCORING_MODE_INFO,
  TEAM_COLORS,
  TEAM_ICONS,
  isChildAgeGroup,
  type Action,
  type ChildAgeGroup,
  type ControllerState,
  type DifficultyPref,
  type GameplayFormat,
  type PhysicalPref,
  type Player,
  type PlayerKind,
  type ScoringMode,
  type Team,
} from '../../shared/types';
import type { AckResult } from '../lib/socket';
import { Button, Card, EmptyState, Field, Modal, SectionTitle, Segmented, Stepper, TeamDot, Toggle, cn } from '../components/ui';
import { QrCode, displayUrl, joinUrl, prettyAddress } from '../components/QrCode';
import { TvCastCard } from '../components/TvCast';
import { ShareLinks } from '../components/ShareLinks';
import { ScoreSheet } from './ScoreSheet';
import { GameLibrary } from './Library';

export type LobbyTab = 'scoreboard' | 'teams' | 'games' | 'night';

export interface ActFn {
  (action: Action): Promise<AckResult>;
}

const DIFFICULTY_OPTIONS: { value: DifficultyPref; label: string }[] = [
  { value: 'easy', label: 'Easy' },
  { value: 'medium', label: 'Medium' },
  { value: 'hard', label: 'Hard' },
  { value: 'mixed', label: 'Mixed' },
];

const FORMATS: GameplayFormat[] = ['teams', 'individual', 'coop', 'quick', 'mixed'];

export function rankTeams<T extends { id: string; totalScore: number; championshipScore: number }>(teams: T[], mode: ScoringMode): T[] {
  return [...teams].sort((a, b) => {
    if (mode === 'championship' && b.championshipScore !== a.championshipScore) return b.championshipScore - a.championshipScore;
    if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
    return a.id.localeCompare(b.id);
  });
}

// ---------------------------------------------------------------------------
// Confirm dialog (used for destructive / irreversible actions)
// ---------------------------------------------------------------------------
export function ConfirmModal({
  open,
  title,
  text,
  confirmLabel,
  danger,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  text: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" size="lg" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            size="lg"
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            {confirmLabel}
          </Button>
        </div>
      }
    >
      <p className="text-white/80">{text}</p>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Scoreboard tab
// ---------------------------------------------------------------------------
function ScoreboardTab({
  state,
  tvConnected,
  act,
  onOpenGames,
  onToast,
}: {
  state: ControllerState;
  tvConnected: boolean;
  act: ActFn;
  onOpenGames: () => void;
  onToast: (msg: string) => void;
}) {
  const { session } = state;
  const [sheet, setSheet] = useState<{ open: boolean; teamId: string | null }>({ open: false, teamId: null });
  const [showHistory, setShowHistory] = useState(false);
  const ranked = rankTeams(session.teams, session.settings.scoringMode);
  const dv = displayUrl(session.code, session.pairCode);
  const ju = joinUrl(session.code);
  const lastUndoable = session.scoreEvents.filter((e) => !e.undone && e.kind !== 'undo' && e.kind !== 'championship').slice(-1)[0] ?? null;

  const copy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onToast(`${label} copied.`);
    } catch {
      onToast('Could not copy automatically. Copy it from the box instead.');
    }
  };

  return (
    <div className="space-y-4">
      <Card className="relative overflow-hidden">
        <div className="pointer-events-none absolute -top-16 -right-12 h-44 w-44 rounded-full bg-pink-500/25 blur-3xl" aria-hidden="true" />
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-extrabold tracking-[0.22em] text-white/55 uppercase">Session code</div>
            <div className="mt-1 font-mono text-4xl font-black tracking-[0.18em] text-white">{session.code}</div>
            <div className="mt-1 text-sm text-white/65">
              Pair code <span className="font-mono text-lg font-extrabold tracking-widest text-pink-300">{session.pairCode}</span>
            </div>
          </div>
          <div className="text-right">
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-extrabold',
                tvConnected ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200' : 'border-white/15 bg-white/5 text-white/60',
              )}
            >
              <span className={cn('h-2 w-2 rounded-full', tvConnected ? 'bg-emerald-400' : 'bg-white/40')} />
              {tvConnected ? 'TV connected' : 'TV not connected'}
            </span>
            {state.presence.players > 0 && (
              <div className="mt-1 text-xs font-bold text-cyan-200">{state.presence.players} player phone{state.presence.players === 1 ? '' : 's'}</div>
            )}
          </div>
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <div className="rounded-2xl border border-pink-300/25 bg-black/25 p-3">
            <div className="mb-2 text-xs font-extrabold tracking-[0.18em] text-pink-200 uppercase">📱 Players join here</div>
            <div className="flex items-center gap-3">
              <QrCode text={ju} size={96} alt="QR code for players to join this session" className="shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="font-mono text-sm font-extrabold break-all text-white">{prettyAddress(ju)}</div>
                <p className="mt-1 text-xs text-white/60">Scan on a phone or type the short link. Session code {session.code}.</p>
                <ShareLinks code={session.code} className="mt-2" />
              </div>
            </div>
          </div>
          <div className="rounded-2xl border border-cyan-300/25 bg-black/25 p-3">
            <div className="mb-2 text-xs font-extrabold tracking-[0.18em] text-cyan-200 uppercase">📺 TV display</div>
            <div className="flex items-center gap-3">
              <QrCode text={dv} size={96} alt="QR code for the TV display link" className="shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="font-mono text-sm font-extrabold break-all text-white">{prettyAddress(dv)}</div>
                <p className="mt-1 text-xs text-white/60">Type this into a TV browser, or use the safe cast button below.</p>
                <Button variant="secondary" size="sm" className="mt-2" onClick={() => copy(dv, 'Display link')}>
                  Copy TV link
                </Button>
              </div>
            </div>
          </div>
        </div>
        <div className="mt-3">
          <TvCastCard code={session.code} pairCode={session.pairCode} tvConnected={tvConnected} onToast={onToast} />
        </div>
        <p className="mt-3 text-xs text-white/45">
          Playing without a TV? Read questions aloud or open the display on another device when you need it.
        </p>
      </Card>

      <Button size="lg" variant="secondary" className="w-full" onClick={() => setSheet({ open: true, teamId: null })}>
        ⚡ Award points to a team
      </Button>

      <div>
        <SectionTitle
          right={
            lastUndoable ? (
              <Button variant="ghost" size="sm" onClick={() => act({ type: 'undo_score' })}>
                ↶ Undo last
              </Button>
            ) : undefined
          }
        >
          {session.settings.scoringMode === 'championship' ? 'Scoreboard · championship' : 'Scoreboard · native points'}
        </SectionTitle>

        {ranked.length === 0 ? (
          <EmptyState icon="👥" title="No teams yet" text="Add two or more teams: tap the Teams tab below. Four teams make a classic quiz night.">
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {DEFAULT_TEAM_NAMES.slice(0, 4).map((name, i) => (
                <Button key={name} variant="secondary" size="sm" onClick={() => act({ type: 'add_team', name, color: TEAM_COLORS[i % TEAM_COLORS.length], icon: TEAM_ICONS[i % TEAM_ICONS.length] })}>
                  + {name}
                </Button>
              ))}
            </div>
          </EmptyState>
        ) : (
          <div className="space-y-2">
            {ranked.map((team, i) => {
              const rivals = ranked.filter((t) => t.id !== team.id);
              const gap =
                session.settings.scoringMode === 'championship'
                  ? rivals.length > 0 && team.championshipScore === rivals[0].championshipScore
                    ? 'tied at the top'
                    : i === 0
                      ? 'leads the night'
                      : `${Math.max(0, ranked[0].championshipScore - team.championshipScore)} pts behind`
                  : i === 0
                    ? 'leads the night'
                    : `${Math.max(0, ranked[0].totalScore - team.totalScore)} pts behind`;
              return (
                <button
                  key={team.id}
                  type="button"
                  onClick={() => setSheet({ open: true, teamId: team.id })}
                  className="glass flex w-full items-center gap-3 rounded-2xl p-3 text-left transition-transform active:scale-[0.985]"
                >
                  <span className="w-7 text-center text-lg font-black text-white/50">{i + 1}</span>
                  <TeamDot color={team.color} icon={team.icon} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-extrabold">{team.name}</span>
                    <span className="block truncate text-xs text-white/50">{gap}</span>
                    <span className="block truncate text-[0.68rem] text-white/40">
                      {team.playerIds.length > 0
                        ? team.playerIds
                            .map((pid) => session.players.find((p) => p.id === pid)?.name)
                            .filter(Boolean)
                            .join(', ')
                        : 'No players listed'}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-2xl font-black tabular-nums">{session.settings.scoringMode === 'championship' ? team.championshipScore : team.totalScore}</span>
                    <span className="block text-[0.62rem] font-bold tracking-wide text-white/45 uppercase">
                      {session.settings.scoringMode === 'championship' ? `${team.totalScore} native` : 'points'}
                    </span>
                  </span>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-lg font-black text-emerald-300" aria-hidden="true">
                    +
                  </span>
                </button>
              );
            })}
            <p className="pt-1 text-center text-xs text-white/40">Tap a team to award or remove points.</p>
          </div>
        )}
      </div>

      {session.teams.length > 0 && (
        <Button size="xl" onClick={onOpenGames}>
          🎮 Choose a game
        </Button>
      )}

      {session.scoreEvents.length > 0 && (
        <Card>
          <button type="button" className="flex w-full items-center justify-between text-left" onClick={() => setShowHistory((v) => !v)} aria-expanded={showHistory}>
            <span className="text-xs font-extrabold tracking-[0.2em] text-white/55 uppercase">Score history ({session.scoreEvents.length})</span>
            <span className="text-white/50">{showHistory ? '▲' : '▼'}</span>
          </button>
          {showHistory && (
            <ul className="thin-scroll mt-3 max-h-64 space-y-1.5 overflow-y-auto text-sm">
              {[...session.scoreEvents]
                .reverse()
                .slice(0, 60)
                .map((ev) => {
                  const t = session.teams.find((x) => x.id === ev.teamId);
                  return (
                    <li key={ev.id} className={cn('flex items-center justify-between gap-2 rounded-xl bg-white/5 px-3 py-2', ev.undone && 'opacity-45 line-through')}>
                      <span className="min-w-0">
                        <span className="font-bold">{t?.name ?? 'Unknown team'}</span>
                        <span className="text-white/55"> · {ev.gameName ?? ev.reason}</span>
                        {ev.gameName && ev.reason && ev.reason !== ev.gameName && <span className="text-white/40"> ({ev.reason})</span>}
                      </span>
                      <span className={cn('shrink-0 font-black tabular-nums', ev.delta >= 0 ? 'text-emerald-300' : 'text-rose-300')}>
                        {ev.delta > 0 ? '+' : ''}
                        {ev.delta}
                      </span>
                    </li>
                  );
                })}
            </ul>
          )}
        </Card>
      )}

      <ScoreSheet
        open={sheet.open}
        teams={session.teams}
        scoringMode={session.settings.scoringMode}
        initialTeamId={sheet.teamId}
        recentEvents={session.scoreEvents}
        players={session.players}
        onClose={() => setSheet({ open: false, teamId: null })}
        act={act}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Teams & players tab
// ---------------------------------------------------------------------------
function TeamsTab({ state, act }: { state: ControllerState; act: ActFn }) {
  const { session } = state;
  const [newTeam, setNewTeam] = useState('');
  const [playerDraft, setPlayerDraft] = useState<Record<string, string>>({});
  const [unassignedDraft, setUnassignedDraft] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [editingPlayer, setEditingPlayer] = useState<{
    playerId: string;
    name: string;
    kind: PlayerKind;
    ageGroup: ChildAgeGroup;
    teamId: string;
  } | null>(null);

  const teams = [...session.teams].sort((a, b) => a.order - b.order);
  const childBand = CHILD_AGE_GROUPS.find((g) => session.players.some((p) => p.kind === 'child' && p.ageGroup === g)) ?? null;

  const openPlayerEditor = (p: Player) => {
    setEditingPlayer({
      playerId: p.id,
      name: p.name,
      kind: p.kind === 'child' ? 'child' : 'adult',
      ageGroup: isChildAgeGroup(p.ageGroup) ? p.ageGroup : '8-10',
      teamId: p.teamId ?? '',
    });
  };

  const savePlayer = async () => {
    if (!editingPlayer) return;
    const clean = editingPlayer.name.trim();
    if (!clean) return;
    const res = await act({
      type: 'update_player',
      playerId: editingPlayer.playerId,
      name: clean,
      teamId: editingPlayer.teamId || null,
      kind: editingPlayer.kind,
      ageGroup: editingPlayer.kind === 'child' ? editingPlayer.ageGroup : null,
    });
    if (res.ok) setEditingPlayer(null);
  };
  const nextColor = TEAM_COLORS[teams.length % TEAM_COLORS.length];
  const nextIcon = TEAM_ICONS[teams.length % TEAM_ICONS.length];

  const addTeam = async (name: string) => {
    const clean = name.trim();
    if (!clean) return;
    const res = await act({ type: 'add_team', name: clean, color: nextColor, icon: nextIcon });
    if (res.ok) setNewTeam('');
  };

  const addPlayer = async (teamId: string | null, name: string) => {
    const clean = name.trim();
    if (!clean) return;
    const res = await act({ type: 'add_player', name: clean, teamId });
    if (res.ok) {
      if (teamId) setPlayerDraft((d) => ({ ...d, [teamId]: '' }));
      else setUnassignedDraft('');
    }
  };

  const unassigned = session.players.filter((p) => !p.teamId);

  return (
    <div className="space-y-4">
      <Card>
        <SectionTitle>Add a team</SectionTitle>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void addTeam(newTeam);
          }}
        >
          <input className="input" placeholder="e.g. The Underdogs" value={newTeam} onChange={(e) => setNewTeam(e.target.value)} maxLength={28} aria-label="New team name" />
          <Button type="submit" disabled={!newTeam.trim()}>
            + Add
          </Button>
        </form>
        <p className="mt-2 text-xs text-white/45">You can add as many teams as you like. Each new team gets a colour and an icon so it is easy to tell them apart.</p>
      </Card>

      {teams.length === 0 && (
        <EmptyState icon="🏆" title="No teams yet" text="Create your own, or start with four classic teams and rename them later.">
          {DEFAULT_TEAM_NAMES.slice(0, 4).map((name, i) => (
            <Button key={name} variant="secondary" size="sm" onClick={() => addTeam(name)}>
              + {name} ({TEAM_COLORS[i]})
            </Button>
          ))}
        </EmptyState>
      )}

      {teams.map((team, index) => (
        <Card key={team.id} className="space-y-3">
          <div className="flex items-center gap-2">
            <TeamDot color={team.color} icon={team.icon} size="lg" />
            {renaming?.id === team.id ? (
              <form
                className="flex min-w-0 flex-1 gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = renaming.name.trim();
                  if (clean) void act({ type: 'update_team', teamId: team.id, name: clean });
                  setRenaming(null);
                }}
              >
                <input className="input" value={renaming.name} onChange={(e) => setRenaming({ id: team.id, name: e.target.value })} maxLength={28} autoFocus aria-label="Team name" />
                <Button type="submit" size="sm">
                  Save
                </Button>
              </form>
            ) : (
              <>
                <button
                  type="button"
                  className="min-w-0 flex-1 truncate text-left text-lg font-extrabold"
                  onClick={() => setRenaming({ id: team.id, name: team.name })}
                  title="Tap to rename"
                >
                  {team.name}
                </button>
                <button type="button" aria-label={`Move ${team.name} up`} disabled={index === 0} onClick={() => act({ type: 'move_team', teamId: team.id, direction: 'up' })} className="h-10 w-10 rounded-xl bg-white/10 font-black disabled:opacity-25">
                  ↑
                </button>
                <button type="button" aria-label={`Move ${team.name} down`} disabled={index === teams.length - 1} onClick={() => act({ type: 'move_team', teamId: team.id, direction: 'down' })} className="h-10 w-10 rounded-xl bg-white/10 font-black disabled:opacity-25">
                  ↓
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${team.name}`}
                  onClick={() => {
                    if (confirmDelete === team.id) {
                      setConfirmDelete(null);
                      void act({ type: 'delete_team', teamId: team.id });
                    } else {
                      setConfirmDelete(team.id);
                      window.setTimeout(() => setConfirmDelete((cur) => (cur === team.id ? null : cur)), 3000);
                    }
                  }}
                  className={cn(
                    'h-10 min-w-10 rounded-xl px-2 text-sm font-black',
                    confirmDelete === team.id ? 'bg-red-500 text-white' : 'bg-red-500/15 text-red-200',
                  )}
                >
                  {confirmDelete === team.id ? 'Sure?' : '✕'}
                </button>
              </>
            )}
          </div>

          <div>
            <div className="mb-1.5 text-[0.68rem] font-extrabold tracking-[0.2em] text-white/45 uppercase">Colour</div>
            <div className="flex flex-wrap gap-2">
              {TEAM_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Colour ${c}`}
                  aria-pressed={team.color === c}
                  onClick={() => act({ type: 'update_team', teamId: team.id, color: c })}
                  className={cn('h-9 w-9 rounded-full border-2 transition-transform', team.color === c ? 'scale-110 border-white' : 'border-transparent opacity-80')}
                  style={{ background: c }}
                />
              ))}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {TEAM_ICONS.map((ic) => (
                <button
                  key={ic}
                  type="button"
                  aria-label={`Icon ${ic}`}
                  aria-pressed={team.icon === ic}
                  onClick={() => act({ type: 'update_team', teamId: team.id, icon: ic })}
                  className={cn(
                    'flex h-9 w-9 items-center justify-center rounded-xl text-lg font-black',
                    team.icon === ic ? 'bg-white text-[#0B1026]' : 'bg-white/8 text-white/70',
                  )}
                >
                  {ic}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-[0.68rem] font-extrabold tracking-[0.2em] text-white/45 uppercase">Players ({team.playerIds.length})</div>
            <div className="flex flex-wrap gap-1.5">
              {team.playerIds.map((pid) => {
                const p = session.players.find((x) => x.id === pid);
                if (!p) return null;
                return (
                  <span key={pid} className="flex items-center gap-1 rounded-full border border-white/15 bg-white/8 py-1 pr-1 pl-3 text-sm font-bold">
                    <button
                      type="button"
                      onClick={() => openPlayerEditor(p)}
                      aria-label={`Edit ${p.name} (${p.kind === 'child' ? `child, ages ${p.ageGroup}` : 'adult'})`}
                      title="Tap to edit player"
                      className="max-w-[9rem] truncate text-left hover:text-amber-200"
                    >
                      {p.name}
                    </button>
                    {p.kind === 'child' ? (
                      <span className="rounded-full bg-amber-400/20 px-1.5 py-0.5 text-[0.62rem] font-black text-amber-100">🧒 {p.ageGroup}</span>
                    ) : (
                      <span className="text-[0.6rem] font-bold tracking-wide text-white/35 uppercase">Adult</span>
                    )}
                    <button
                      type="button"
                      aria-label={`Remove ${p.name} from ${team.name}`}
                      onClick={() => act({ type: 'update_player', playerId: pid, teamId: null })}
                      className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-xs text-white/70 hover:bg-white/20"
                    >
                      ×
                    </button>
                  </span>
                );
              })}
            </div>
            <form
              className="mt-2 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void addPlayer(team.id, playerDraft[team.id] ?? '');
              }}
            >
              <input
                className="input"
                placeholder={`Add player to ${team.name}`}
                value={playerDraft[team.id] ?? ''}
                onChange={(e) => setPlayerDraft((d) => ({ ...d, [team.id]: e.target.value }))}
                maxLength={24}
                aria-label={`New player for ${team.name}`}
              />
              <Button type="submit" variant="secondary" disabled={!(playerDraft[team.id] ?? '').trim()}>
                + Add
              </Button>
            </form>
          </div>
        </Card>
      ))}

      <Card>
        <SectionTitle>Unassigned players ({unassigned.length})</SectionTitle>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void addPlayer(null, unassignedDraft);
          }}
        >
          <input className="input" placeholder="Player without a team yet" value={unassignedDraft} onChange={(e) => setUnassignedDraft(e.target.value)} maxLength={24} aria-label="New unassigned player" />
          <Button type="submit" variant="secondary" disabled={!unassignedDraft.trim()}>
            + Add
          </Button>
        </form>
        {unassigned.length > 0 && (
          <div className="mt-3 space-y-1.5">
            {unassigned.map((p: Player) => (
              <div key={p.id} className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/25 px-3 py-2">
                <button
                  type="button"
                  onClick={() => openPlayerEditor(p)}
                  aria-label={`Edit ${p.name} (${p.kind === 'child' ? `child, ages ${p.ageGroup}` : 'adult'})`}
                  title="Tap to edit player"
                  className="min-w-0 flex-1 truncate text-left font-bold hover:text-amber-200"
                >
                  {p.name}
                </button>
                {p.kind === 'child' ? (
                  <span className="shrink-0 rounded-full bg-amber-400/20 px-1.5 py-0.5 text-[0.62rem] font-black text-amber-100">🧒 {p.ageGroup}</span>
                ) : (
                  <span className="shrink-0 text-[0.6rem] font-bold tracking-wide text-white/35 uppercase">Adult</span>
                )}
                <select
                  className="input w-36 py-1.5 text-sm"
                  value=""
                  aria-label={`Assign ${p.name} to a team`}
                  onChange={(e) => {
                    if (e.target.value) void act({ type: 'update_player', playerId: p.id, teamId: e.target.value });
                  }}
                >
                  <option value="">Assign to…</option>
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
                <button type="button" aria-label={`Delete ${p.name}`} onClick={() => act({ type: 'remove_player', playerId: p.id })} className="h-9 w-9 rounded-lg bg-red-500/15 font-black text-red-200">
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}
        <p className="mt-2 text-xs text-white/45">Player names are optional: games that only need teams work without them. Telephone Charades needs at least three players.</p>
        <p className="mt-2 text-xs text-white/45">New players are Adults by default. Tap a player to change them to a Child and choose an age group (5–7, 8–10 or 11–13).</p>
      </Card>

      {childBand && (
        <p className="rounded-2xl border border-amber-300/30 bg-amber-400/10 px-3 py-2 text-xs font-semibold text-amber-100">
          🧒 Child-tailored content is on: games will use questions and prompts for {CHILD_AGE_GROUP_INFO[childBand].label} (the youngest child in the session).
        </p>
      )}

      <Modal open={!!editingPlayer} onClose={() => setEditingPlayer(null)} title="Edit player" subtitle="Adults are the default. Change to Child to tailor questions and prompts for their age group.">
        {editingPlayer && (
          <div className="space-y-4">
            <label className="block">
              <span className="mb-1 block text-xs font-bold tracking-wide text-white/60 uppercase">Name</span>
              <input
                className="input"
                value={editingPlayer.name}
                onChange={(e) => setEditingPlayer({ ...editingPlayer, name: e.target.value })}
                maxLength={24}
                aria-label="Player name"
              />
            </label>
            <div>
              <div className="mb-1.5 text-xs font-bold tracking-wide text-white/60 uppercase">Player type</div>
              <Segmented
                options={[
                  { value: 'adult', label: '🧑 Adult' },
                  { value: 'child', label: '🧒 Child' },
                ]}
                value={editingPlayer.kind}
                onChange={(v) => setEditingPlayer({ ...editingPlayer, kind: v as PlayerKind, ageGroup: v === 'child' && !isChildAgeGroup(editingPlayer.ageGroup) ? '8-10' : editingPlayer.ageGroup })}
              />
            </div>
            {editingPlayer.kind === 'child' && (
              <div className="anim-rise rounded-2xl border border-amber-300/25 bg-amber-400/8 p-3">
                <div className="mb-1.5 text-xs font-bold tracking-wide text-amber-100/80 uppercase">Age group</div>
                <div className="grid grid-cols-3 gap-2" role="group" aria-label="Child age group">
                  {CHILD_AGE_GROUPS.map((g) => (
                    <button
                      key={g}
                      type="button"
                      aria-pressed={editingPlayer.ageGroup === g}
                      onClick={() => setEditingPlayer({ ...editingPlayer, ageGroup: g })}
                      className={cn(
                        'rounded-xl border-2 px-2 py-2 text-center',
                        editingPlayer.ageGroup === g ? 'border-amber-300 bg-amber-400/20 text-white' : 'border-white/10 bg-black/20 text-white/70',
                      )}
                    >
                      <span className="block text-sm font-black">{CHILD_AGE_GROUP_INFO[g].label}</span>
                      <span className="block text-[0.65rem] font-bold text-white/50">{CHILD_AGE_GROUP_INFO[g].hint}</span>
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-xs text-amber-100/70">Questions and prompts will match ages {CHILD_AGE_GROUP_INFO[editingPlayer.ageGroup].short}.</p>
              </div>
            )}
            <label className="block">
              <span className="mb-1 block text-xs font-bold tracking-wide text-white/60 uppercase">Team</span>
              <select
                className="input"
                value={editingPlayer.teamId}
                onChange={(e) => setEditingPlayer({ ...editingPlayer, teamId: e.target.value })}
                aria-label="Player team"
              >
                <option value="">No team (unassigned)</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex gap-2">
              <Button className="flex-1" onClick={() => void savePlayer()} disabled={!editingPlayer.name.trim()}>
                Save player
              </Button>
              <Button variant="ghost" onClick={() => setEditingPlayer(null)}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Smart Night + settings tab
// ---------------------------------------------------------------------------
function NightTab({
  state,
  act,
  onToast,
}: {
  state: ControllerState;
  act: ActFn;
  onToast: (msg: string) => void;
}) {
  const { session } = state;
  const s = session.settings;
  const [minutes, setMinutes] = useState<number>(60);
  const [random, setRandom] = useState(false);
  const [nameDraft, setNameDraft] = useState(session.name);
  const [confirm, setConfirm] = useState<'reset_scores' | 'reset_content' | 'end' | null>(null);
  const [building, setBuilding] = useState(false);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    setNameDraft(session.name);
  }, [session.name]);
  useEffect(() => {
    if (!session.recovery) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [session.recovery]);

  const setSettings = (patch: Partial<typeof s>) => act({ type: 'update_settings', settings: patch });

  const buildNight = async () => {
    setBuilding(true);
    const res = await act({ type: 'start_plan', minutes, random });
    setBuilding(false);
    if (res.ok) onToast('Smart Game Night is ready. First game starting…');
  };

  const recoveryLeft = session.recovery ? Math.max(0, Math.floor((session.recovery.expiresAt - (now + 0)) / 1000)) : 0;

  return (
    <div className="space-y-4">
      <Card className="relative overflow-hidden">
        <div className="pointer-events-none absolute -top-14 -left-10 h-40 w-40 rounded-full bg-violet-500/30 blur-3xl" aria-hidden="true" />
        <SectionTitle>✨ Smart Game Night</SectionTitle>
        <p className="text-sm text-white/70">Let Game Night plan the whole evening: a balanced mix of games, introductions, transitions and a Final Showdown, with your teams and scores carried through.</p>
        <div className="mt-3">
          <div className="mb-1.5 text-xs font-extrabold tracking-wide text-white/55 uppercase">How long is your night?</div>
          <Segmented
            options={[
              { value: '30', label: '30 min' },
              { value: '45', label: '45 min' },
              { value: '60', label: '60 min' },
              { value: '90', label: '90 min' },
            ]}
            value={String(minutes)}
            onChange={(v) => setMinutes(Number(v))}
          />
        </div>
        <div className="mt-2">
          <Toggle label="Surprise order" description="Shuffle the middle games. Quiz Night still opens and Final Showdown still closes." checked={random} onChange={setRandom} />
        </div>
        <Button size="xl" className="mt-2" onClick={buildNight} disabled={building || session.teams.length === 0}>
          {building ? 'Building your night…' : `🎲 Surprise Me: ${minutes} Minutes`}
        </Button>
        {session.teams.length === 0 && <p className="mt-2 text-sm font-semibold text-amber-200">Add at least one team first.</p>}
      </Card>

      <Card>
        <SectionTitle>Session</SectionTitle>
        <div className="space-y-3">
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (nameDraft.trim()) void act({ type: 'rename_session', name: nameDraft.trim() });
            }}
          >
            <input className="input" value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} maxLength={40} aria-label="Session name" />
            <Button type="submit" variant="secondary" disabled={!nameDraft.trim() || nameDraft.trim() === session.name}>
              Save
            </Button>
          </form>
          <div>
            <div className="mb-1.5 text-xs font-extrabold tracking-wide text-white/55 uppercase">Gameplay format</div>
            <Segmented
              options={FORMATS.map((f) => ({ value: f, label: FORMAT_INFO[f].short }))}
              value={session.format}
              onChange={(v) => act({ type: 'set_format', format: v })}
            />
            <p className="mt-1.5 text-xs text-white/50">{FORMAT_INFO[session.format].description}</p>
          </div>
        </div>
      </Card>

      <Card>
        <SectionTitle>Gameplay</SectionTitle>
        <div className="space-y-3">
          <div>
            <div className="mb-1.5 text-xs font-extrabold tracking-wide text-white/55 uppercase">Scoring mode</div>
            <Segmented
              options={[
                { value: 'championship', label: 'Championship' },
                { value: 'native', label: 'Native points' },
              ]}
              value={s.scoringMode}
              onChange={(v) => setSettings({ scoringMode: v as ScoringMode })}
            />
            <p className="mt-1.5 text-xs text-white/50">{SCORING_MODE_INFO[s.scoringMode].description}</p>
          </div>
          <div>
            <div className="mb-1.5 text-xs font-extrabold tracking-wide text-white/55 uppercase">Difficulty (new games start with this)</div>
            <Segmented options={DIFFICULTY_OPTIONS} value={s.difficulty} onChange={(v) => setSettings({ difficulty: v })} />
          </div>
          <Toggle label="Family-friendly content" description="Only show content marked suitable for all ages." checked={s.familyFriendly} onChange={(v) => setSettings({ familyFriendly: v })} />
          <div>
            <div className="mb-1.5 text-xs font-extrabold tracking-wide text-white/55 uppercase">Physical activity</div>
            <Segmented
              options={[
                { value: 'all', label: 'Everything' },
                { value: 'low', label: 'Gentle only' },
              ]}
              value={s.physical}
              onChange={(v) => setSettings({ physical: v as PhysicalPref })}
            />
            <p className="mt-1.5 text-xs text-white/50">Gentle hides active physical games like Sound Effects Charades from the library.</p>
          </div>
          <div>
            <div className="mb-1.5 text-xs font-extrabold tracking-wide text-white/55 uppercase">Turn order</div>
            <Segmented
              options={[
                { value: 'rotate', label: 'Strict rotation' },
                { value: 'random', label: 'Random each round' },
              ]}
              value={s.teamOrder}
              onChange={(v) => setSettings({ teamOrder: v as 'rotate' | 'random' })}
            />
            <p className="mt-1.5 text-xs text-white/50">Rotation never favours a team: every team gets the same number of turns, and nobody gets the last turn twice in a row.</p>
          </div>
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="font-bold">Default timer</div>
              <div className="text-xs text-white/50">Used for new games and question timers.</div>
            </div>
            <Stepper value={s.defaultTimerSeconds} min={5} max={180} step={5} suffix="s" onChange={(v) => setSettings({ defaultTimerSeconds: v })} />
          </div>
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="font-bold">Default rounds</div>
              <div className="text-xs text-white/50">Used when you open a game.</div>
            </div>
            <Stepper value={s.rounds} min={1} max={20} onChange={(v) => setSettings({ rounds: v })} />
          </div>
        </div>
      </Card>

      <Card>
        <SectionTitle>Host recovery & session data</SectionTitle>
        <div className="space-y-3">
          <div className="rounded-2xl border border-white/10 bg-black/25 p-3">
            <div className="font-bold">Move host control to another phone</div>
            <p className="mt-1 text-xs text-white/55">
              Create a one-time recovery code, then enter it on the new phone (Home → Recover Host). This phone loses host control immediately. The public session code alone can never take over as host.
            </p>
            {session.recovery ? (
              <div className="mt-3 rounded-xl border border-amber-300/30 bg-amber-400/10 p-3 text-center">
                <div className="text-xs font-bold tracking-widest text-amber-200 uppercase">Recovery code</div>
                <div className="mt-1 font-mono text-3xl font-black tracking-[0.18em] text-white">{session.recovery.code}</div>
                <div className="mt-1 text-xs text-white/60">
                  {recoveryLeft > 0 ? `Valid for ${Math.ceil(recoveryLeft / 60)} more min` : 'Expired — create a new one'} · single use
                </div>
                <Button variant="secondary" size="sm" className="mt-2" onClick={() => act({ type: 'create_recovery' })}>
                  Create a new code
                </Button>
              </div>
            ) : (
              <Button variant="secondary" className="mt-2" onClick={() => act({ type: 'create_recovery' })}>
                🔑 Create recovery code
              </Button>
            )}
          </div>
          <p className="text-xs text-white/50">
            {session.usedContentIds.length} content item{session.usedContentIds.length === 1 ? '' : 's'} served this session. Questions repeat only after a pool runs out.
          </p>
          <div className="grid gap-2">
            <Button
              variant="secondary"
              onClick={() => act({ type: 'reset_content' })}
            >
              Reset unused questions
            </Button>
            <Button variant="secondary" onClick={() => setConfirm('reset_scores')}>
              Reset scores & game history…
            </Button>
            <Button variant="secondary" onClick={() => setConfirm('end')}>
              End the night…
            </Button>
          </div>
        </div>
      </Card>

      <ConfirmModal
        open={confirm === 'reset_scores'}
        title="Reset scores?"
        text="This sets every team back to 0, clears the score history and game history, and cannot be undone."
        confirmLabel="Reset scores"
        danger
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          void act({ type: 'reset_scores' });
          onToast('Scores and game history were reset.');
        }}
      />
      <ConfirmModal
        open={confirm === 'end'}
        title="End the night?"
        text="This crowns tonight's champion on the TV and closes the session for players. You can reopen it from the host panel if you change your mind."
        confirmLabel="End the night"
        onClose={() => setConfirm(null)}
        onConfirm={() => act({ type: 'end_session' })}
      />
    </div>
  );
}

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
      {tab === 'games' && (
        <GameLibrary
          games={games}
          categories={categories}
          teams={state.session.teams}
          players={state.session.players}
          settings={state.session.settings}
          planActive={!!state.session.plan}
          onStart={onStartGame}
        />
      )}
      {tab === 'night' && <NightTab state={state} act={act} onToast={onToast} />}

      <nav className="glass-strong sticky bottom-3 z-30 mt-5 grid grid-cols-4 gap-1 rounded-2xl p-1.5" aria-label="Host sections">
        {(
          [
            { id: 'scoreboard', label: 'Scores', icon: '🏆' },
            { id: 'teams', label: 'Teams', icon: '👥' },
            { id: 'games', label: 'Games', icon: '🎮' },
            { id: 'night', label: 'Night', icon: '✨' },
          ] as { id: LobbyTab; label: string; icon: string }[]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            aria-current={tab === t.id ? 'page' : undefined}
            className={cn(
              'flex min-h-[3.2rem] flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-extrabold transition-colors',
              tab === t.id ? 'bg-gradient-to-r from-pink-500 to-violet-500 text-white shadow-lg shadow-pink-500/25' : 'text-white/60 hover:bg-white/8',
            )}
          >
            <span className="text-lg leading-none" aria-hidden="true">
              {t.icon}
            </span>
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
