import { useState } from 'react';
import {
  CHILD_AGE_GROUPS,
  CHILD_AGE_GROUP_INFO,
  DEFAULT_TEAM_NAMES,
  TEAM_COLORS,
  TEAM_ICONS,
  isChildAgeGroup,
  type ChildAgeGroup,
  type ControllerState,
  type Player,
  type PlayerKind,
} from '../../../shared/types';
import { Button, Card, EmptyState, Modal, SectionTitle, Segmented, TeamDot, cn } from '../../components/ui';
import { Icon, TeamGlyph } from '../../components/Icon';
import type { ActFn } from './shared';

// ---------------------------------------------------------------------------
// Teams & players tab
// ---------------------------------------------------------------------------
export function TeamsTab({ state, act }: { state: ControllerState; act: ActFn }) {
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
        <EmptyState icon="trophy" title="No teams yet" text="Create your own, or start with four classic teams and rename them later.">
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
                <button type="button" aria-label={`Move ${team.name} up`} disabled={index === 0} onClick={() => act({ type: 'move_team', teamId: team.id, direction: 'up' })} className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 font-black disabled:opacity-25">
                  <Icon name="arrowUp" className="h-4 w-4" />
                </button>
                <button type="button" aria-label={`Move ${team.name} down`} disabled={index === teams.length - 1} onClick={() => act({ type: 'move_team', teamId: team.id, direction: 'down' })} className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 font-black disabled:opacity-25">
                  <Icon name="arrowDown" className="h-4 w-4" />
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
                  {confirmDelete === team.id ? 'Sure?' : <Icon name="x" className="mx-auto h-4 w-4" strokeWidth={2.4} />}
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
                    'flex h-9 w-9 items-center justify-center rounded-xl font-black',
                    team.icon === ic ? 'bg-white text-[#0B1026] shadow-md' : 'bg-white/8 text-white/70 hover:bg-white/14',
                  )}
                >
                  <TeamGlyph icon={ic} />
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
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-400/20 px-1.5 py-0.5 text-[0.62rem] font-black text-amber-100"><Icon name="child" className="h-3 w-3" /> {p.ageGroup}</span>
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
                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-amber-400/20 px-1.5 py-0.5 text-[0.62rem] font-black text-amber-100"><Icon name="child" className="h-3 w-3" /> {p.ageGroup}</span>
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
                <button type="button" aria-label={`Delete ${p.name}`} onClick={() => act({ type: 'remove_player', playerId: p.id })} className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-500/15 font-black text-red-200">
                  <Icon name="x" className="h-4 w-4" strokeWidth={2.4} />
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
          <span className="inline-flex items-start gap-1.5"><Icon name="child" className="mt-0.5 h-4 w-4 shrink-0" /> <span>Child-tailored content is on: games will use questions and prompts for {CHILD_AGE_GROUP_INFO[childBand].label} (the youngest child in the session).</span></span>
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
                  { value: 'adult', label: 'Adult', icon: <Icon name="user" className="h-4 w-4" /> },
                  { value: 'child', label: 'Child', icon: <Icon name="child" className="h-4 w-4" /> },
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
