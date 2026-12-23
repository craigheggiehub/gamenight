import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { GameLibraryEntry, GameLibraryResponse } from '../../shared/protocol';
import {
  CHILD_AGE_GROUPS,
  CHILD_AGE_GROUP_INFO,
  DEFAULT_TEAM_NAMES,
  FORMAT_INFO,
  PLAY_MODE_INFO,
  TEAM_COLORS,
  TEAM_ICONS,
  isChildAgeGroup,
  type ChildAgeGroup,
  type GameplayFormat,
  type PlayMode,
  type Player,
  type PlayerKind,
} from '../../shared/types';
import { createSession, fetchGames, fetchServerHealth } from '../lib/api';
import { useControllerSocket } from '../lib/socket';
import { saveCreds, type ControllerCreds } from '../lib/storage';
import { Aurora, Button, Card, LoadingScreen, Modal, Segmented, TeamDot, cn } from '../components/ui';
import { QrCode, displayUrl, joinUrl, prettyAddress } from '../components/QrCode';
import { TvCastCard } from '../components/TvCast';
import { ShareLinks } from '../components/ShareLinks';
import { GameLibrary } from '../host/Library';
import { FormatIcon, Icon } from '../components/Icon';
import { TeamColourPicker, TeamIconPicker } from '../components/TeamCustomization';
import { SiteNav } from '../components/SiteNav';

const STEPS = ['Format', 'Teams', 'Players', 'Connect TV', 'Select Game'];
const FORMATS: GameplayFormat[] = ['teams', 'individual', 'coop', 'quick', 'mixed'];
const EMPTY_PLAYER_DRAFT: { name: string; kind: PlayerKind; ageGroup: ChildAgeGroup } = { name: '', kind: 'adult', ageGroup: '8-10' };

export function SetupPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [format, setFormat] = useState<GameplayFormat>('teams');
  const [playMode, setPlayMode] = useState<PlayMode>('controller');
  const [name, setName] = useState('');
  const [creds, setCreds] = useState<ControllerCreds | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newTeam, setNewTeam] = useState('');
  const [playerDraft, setPlayerDraft] = useState<Record<string, { name: string; kind: PlayerKind; ageGroup: ChildAgeGroup }>>({});
  const [editingTeam, setEditingTeam] = useState<{ id: string; name: string; color: string; icon: string } | null>(null);
  const [editingPlayer, setEditingPlayer] = useState<{
    playerId: string;
    name: string;
    kind: PlayerKind;
    ageGroup: ChildAgeGroup;
    teamId: string;
  } | null>(null);
  const [games, setGames] = useState<GameLibraryEntry[]>([]);
  const [categories, setCategories] = useState<Record<string, string[]>>({});
  const [recoveryCopied, setRecoveryCopied] = useState(false);
  const [storageWarning, setStorageWarning] = useState(false);
  const sock = useControllerSocket(creds);
  const { state, status, error: sockError } = sock;

  useEffect(() => {
    fetchGames()
      .then((res: GameLibraryResponse) => {
        setGames(res.games);
        setCategories(res.categories ?? {});
      })
      .catch(() => undefined);
    fetchServerHealth()
      .then((health) => setStorageWarning(health.persistentStorage === false))
      .catch(() => undefined);
  }, []);

  const begin = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await createSession(format, name.trim() || undefined, playMode);
      const next: ControllerCreds = { sessionId: res.sessionId, controllerKey: res.controllerKey, code: res.code };
      saveCreds(next);
      setCreds(next);
      setStep(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the session.');
    } finally {
      setBusy(false);
    }
  };

  const act = async (action: Parameters<typeof sock.send>[0]) => {
    const res = await sock.send(action);
    if (!res.ok && res.error) setError(res.error);
    else setError(null);
    return res;
  };

  if (creds && status === 'error') {
    return (
      <main className="relative mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-center gap-4 px-5">
        <Aurora />
        <Card className="text-center">
          <div className="mx-auto mb-2 flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-300/30 bg-amber-400/10 text-amber-200" aria-hidden="true">
            <Icon name="warning" className="h-7 w-7" />
          </div>
          <h1 className="mt-2 text-xl font-extrabold">We lost the new session</h1>
          <p className="mt-1 text-sm text-white/65">{sockError}</p>
          <Button className="mt-4" onClick={() => setStep(0)}>
            Start again
          </Button>
        </Card>
      </main>
    );
  }

  const teams = state ? [...state.session.teams].sort((a, b) => a.order - b.order) : [];
  const totalPlayers = state?.session.players.length ?? 0;
  const recoveryCode = state?.session.recovery?.code ?? null;

  const childBand = CHILD_AGE_GROUPS.find((g) => state?.session.players.some((p) => p.kind === 'child' && p.ageGroup === g)) ?? null;
  const draftFor = (teamId: string) => playerDraft[teamId] ?? EMPTY_PLAYER_DRAFT;
  const updateDraft = (teamId: string, patch: Partial<{ name: string; kind: PlayerKind; ageGroup: ChildAgeGroup }>) => {
    setPlayerDraft((d) => ({ ...d, [teamId]: { ...(d[teamId] ?? EMPTY_PLAYER_DRAFT), ...patch } }));
  };

  const addPlayer = async (teamId: string) => {
    const draft = draftFor(teamId);
    const clean = draft.name.trim();
    if (!clean) return;
    const res = await act({
      type: 'add_player',
      name: clean,
      teamId,
      kind: draft.kind,
      ageGroup: draft.kind === 'child' ? draft.ageGroup : null,
    });
    if (res.ok) updateDraft(teamId, { name: '' });
  };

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

  const saveTeam = async () => {
    if (!editingTeam) return;
    const clean = editingTeam.name.trim();
    if (!clean) return;
    const res = await act({
      type: 'update_team',
      teamId: editingTeam.id,
      name: clean,
      color: editingTeam.color,
      icon: editingTeam.icon,
    });
    if (res.ok) setEditingTeam(null);
  };

  const copyRecovery = async () => {
    if (!recoveryCode) return;
    try {
      await navigator.clipboard.writeText(recoveryCode);
      setRecoveryCopied(true);
      window.setTimeout(() => setRecoveryCopied(false), 2000);
    } catch {
      setError('Could not copy the recovery code automatically. Write it down from the screen instead.');
    }
  };

  return (
    <main className="relative mx-auto flex min-h-dvh w-full max-w-xl flex-col px-5 pt-5 pb-10">
      <Aurora />
      <header className="glass mb-3 flex items-center justify-between gap-2 rounded-2xl p-2">
        <Link to="/" className="btn btn-ghost btn-sm">
          <Icon name="arrowLeft" className="h-4 w-4" /> Home
        </Link>
        <span className="eyebrow text-right text-[0.6rem] tracking-[0.18em]">
          Step {step + 1} of {STEPS.length} · {STEPS[step]}
        </span>
      </header>
      <SiteNav className="mb-3" />
      <div className="mb-5 flex gap-1.5 rounded-full border border-white/10 bg-black/25 p-1.5" aria-hidden="true">
        {STEPS.map((s, i) => (
          <span
            key={s}
            className={cn(
              'h-1.5 flex-1 rounded-full transition-colors',
              i < step ? 'bg-amber-300/70' : i === step ? 'bg-gradient-to-r from-amber-300 via-pink-400 to-cyan-400 shadow-[0_0_12px_rgba(251,191,36,0.5)]' : 'bg-white/10',
            )}
          />
        ))}
      </div>

      {storageWarning && (
        <div role="status" className="mb-4 flex items-start gap-2 rounded-2xl border border-amber-300/35 bg-amber-400/12 px-4 py-3 text-sm text-amber-100">
          <Icon name="warning" className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
          <span><b className="font-extrabold">Demo storage:</b> this server can lose sessions and scores if it restarts, redeploys or sleeps. For a full game night, use a server with persistent storage.</span>
        </div>
      )}

      {recoveryCode && (
        <div className="mb-4 rounded-2xl border border-amber-300/30 bg-amber-400/10 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[0.68rem] font-extrabold tracking-[0.18em] text-amber-200 uppercase">
                <Icon name="key" className="h-3.5 w-3.5" /> Host recovery code
              </div>
              <div className="font-mono text-2xl font-black tracking-[0.16em] text-white">{recoveryCode}</div>
            </div>
            <Button variant="secondary" size="sm" onClick={() => void copyRecovery()}>
              {recoveryCopied ? 'Copied' : 'Copy code'}
            </Button>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-white/65">
            Keep this safe. Enter it on another phone at Home → Recover host to move host control. It is valid for the night (24 hours) and works once.
          </p>
        </div>
      )}

      {error && (
        <div role="alert" className="mb-4 rounded-2xl border border-red-400/35 bg-red-500/15 px-4 py-3 text-sm font-semibold text-red-100">
          {error}
        </div>
      )}

      {/* STEP 0: FORMAT */}
      {step === 0 && (
        <div className="anim-rise space-y-4">
          <div>
            <span className="eyebrow"><Icon name="sparkles" className="h-3.5 w-3.5" /> Set the stage</span>
            <h1 className="heading-xl mt-2">What kind of night is it?</h1>
            <p className="mt-2 text-sm leading-relaxed text-white/60">You can switch format, games and teams at any time. Nothing is locked in.</p>
          </div>
          <div className="grid gap-2.5">
            {FORMATS.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFormat(f)}
                aria-pressed={format === f}
                className={cn(
                  'flex items-center gap-3 rounded-2xl border-2 p-3.5 text-left transition-all',
                  format === f
                    ? 'border-amber-300/60 bg-gradient-to-r from-amber-400/12 via-pink-500/10 to-violet-500/10 shadow-lg shadow-amber-500/10'
                    : 'border-white/10 bg-white/4 hover:border-white/20 hover:bg-white/8',
                )}
              >
                <span className={cn('flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border shadow-inner', format === f ? 'border-amber-200/40 bg-gradient-to-br from-amber-300/30 via-pink-500/25 to-violet-500/20 text-amber-50' : 'border-white/12 bg-white/6 text-amber-100')} aria-hidden="true">
                  <FormatIcon icon={FORMAT_INFO[f].icon} className="h-6 w-6" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-extrabold">{FORMAT_INFO[f].label}</span>
                  <span className="block text-sm leading-snug text-white/55">{FORMAT_INFO[f].description}</span>
                </span>
                <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 text-xs font-black', format === f ? 'border-amber-200 bg-gradient-to-br from-amber-200 to-amber-400 text-amber-950' : 'border-white/25')}>
                  {format === f ? <Icon name="check" className="h-3.5 w-3.5" strokeWidth={2.8} /> : ''}
                </span>
              </button>
            ))}
          </div>
          <div>
            <div className="mb-1.5 text-[0.68rem] font-extrabold tracking-[0.16em] text-white/55 uppercase">Play mode</div>
            <div className="grid grid-cols-2 gap-2.5">
              {(['controller', 'all-playing'] as PlayMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPlayMode(m)}
                  aria-pressed={playMode === m}
                  className={cn(
                    'rounded-2xl border-2 p-3 text-left transition-all',
                    playMode === m
                      ? 'border-cyan-300/60 bg-gradient-to-br from-cyan-400/12 via-violet-500/10 to-pink-500/10 shadow-lg shadow-cyan-500/10'
                      : 'border-white/10 bg-white/4 hover:border-white/20 hover:bg-white/8',
                  )}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="block font-extrabold">{PLAY_MODE_INFO[m].label}</span>
                    <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2', playMode === m ? 'border-cyan-200 bg-cyan-300 text-slate-950' : 'border-white/25')}>
                      {playMode === m ? <Icon name="check" className="h-3 w-3" strokeWidth={2.8} /> : ''}
                    </span>
                  </span>
                  <span className="mt-1 block text-xs leading-snug font-semibold text-white/55">
                    {m === 'controller' ? 'Players pick answers on their phone. Answers stay hidden until the host reveals them.' : 'Players pick answers on their phone. Quiz answers show when time ends.'}
                  </span>
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-white/55">{PLAY_MODE_INFO[playMode].description}</p>
          </div>
          <label className="block">
            <span className="mb-1.5 block text-[0.68rem] font-extrabold tracking-[0.16em] text-white/55 uppercase">Session name (optional)</span>
            <input className="input" placeholder="e.g. Saturday Night at ours" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
          </label>
          <Button size="xl" onClick={begin} disabled={busy}>
            {busy ? 'Creating your session…' : <><Icon name="play" className="h-5 w-5" /> Create Session <Icon name="arrowRight" className="h-5 w-5" /></>}
          </Button>
          <p className="text-center text-xs leading-relaxed text-white/45">No account, no email, no download. Your session lives on the Game Night server and this phone holds a private host key.</p>
        </div>
      )}

      {/* STEPS 1+ need the controller socket */}
      {step >= 1 && !state && <LoadingScreen label="Opening your session…" />}

      {step === 1 && state && (
        <div className="anim-rise space-y-4">
          <div>
            <span className="eyebrow"><Icon name="users" className="h-3.5 w-3.5" /> Build the line-up</span>
            <h1 className="heading-xl mt-2">Create your teams</h1>
            <p className="mt-2 text-sm leading-relaxed text-white/60">Add as many as you like. Four is a classic quiz night. Tap a team to change its name, colour or icon; use the arrows to reorder.</p>
          </div>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const clean = newTeam.trim();
              if (!clean) return;
              void act({ type: 'add_team', name: clean, color: TEAM_COLORS[teams.length % TEAM_COLORS.length], icon: TEAM_ICONS[teams.length % TEAM_ICONS.length] }).then((r) => {
                if (r.ok) setNewTeam('');
              });
            }}
          >
            <input className="input" placeholder="New team name" value={newTeam} onChange={(e) => setNewTeam(e.target.value)} maxLength={28} aria-label="New team name" />
            <Button type="submit" disabled={!newTeam.trim()}>
              + Add
            </Button>
          </form>

          {teams.length === 0 && (
            <Card className="space-y-2 text-center">
              <p className="text-sm text-white/65">Want a fast start? Add four ready-named teams and edit them later.</p>
              <Button
                variant="secondary"
                onClick={async () => {
                  for (let i = 0; i < 4; i++) {
                    await act({ type: 'add_team', name: DEFAULT_TEAM_NAMES[i], color: TEAM_COLORS[i], icon: TEAM_ICONS[i] });
                  }
                }}
              >
                <Icon name="sparkles" className="h-4 w-4 text-amber-200" /> Add 4 sample teams
              </Button>
            </Card>
          )}

          <div className="space-y-2">
            {teams.map((t, index) => (
              <div key={t.id} className="glass anim-pop flex items-center gap-2 rounded-2xl p-3">
                <TeamDot color={t.color} icon={t.icon} size="lg" />
                <button
                  type="button"
                  onClick={() => setEditingTeam({ id: t.id, name: t.name, color: t.color, icon: t.icon })}
                  aria-label={`Edit ${t.name}`}
                  title="Tap to edit team"
                  className="flex min-w-0 flex-1 items-center gap-1.5 text-left hover:text-amber-200"
                >
                  <span className="truncate text-lg font-extrabold">{t.name}</span>
                  <Icon name="pencil" className="h-3.5 w-3.5 shrink-0 text-white/35" />
                </button>
                <button
                  type="button"
                  aria-label={`Move ${t.name} up`}
                  disabled={index === 0}
                  onClick={() => void act({ type: 'move_team', teamId: t.id, direction: 'up' })}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white/80 disabled:opacity-25"
                >
                  <Icon name="arrowUp" className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label={`Move ${t.name} down`}
                  disabled={index === teams.length - 1}
                  onClick={() => void act({ type: 'move_team', teamId: t.id, direction: 'down' })}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white/80 disabled:opacity-25"
                >
                  <Icon name="arrowDown" className="h-4 w-4" />
                </button>
                <button type="button" aria-label={`Remove ${t.name}`} onClick={() => void act({ type: 'delete_team', teamId: t.id })} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-500/15 font-black text-red-200">
                  <Icon name="x" className="h-4 w-4" strokeWidth={2.4} />
                </button>
              </div>
            ))}
          </div>

          <Button size="xl" onClick={() => setStep(2)}>
            {teams.length === 0 ? <>Next: Players (add teams later) <Icon name="arrowRight" className="h-5 w-5" /></> : <>Next: Players <Icon name="arrowRight" className="h-5 w-5" /></>}
          </Button>
        </div>
      )}

      {step === 2 && state && (
        <div className="anim-rise space-y-4">
          <div>
            <span className="eyebrow"><Icon name="user" className="h-3.5 w-3.5" /> Meet the players</span>
            <h1 className="heading-xl mt-2">Add players</h1>
            <p className="mt-2 text-sm leading-relaxed text-white/60">Choose Adult or Child when you add each player. Tap a player to edit their name, team or type. Child players get age-tailored questions and prompts.</p>
          </div>
          {teams.length === 0 && (
            <Card className="text-sm text-white/65">
              No teams yet. You can add players and teams from the host panel — or go back and create teams now.
            </Card>
          )}
          {teams.map((t) => (
            <Card key={t.id} className="space-y-2">
              <div className="flex items-center gap-2">
                <TeamDot color={t.color} icon={t.icon} size="sm" />
                <span className="font-extrabold">{t.name}</span>
                <span className="ml-auto text-xs font-bold text-white/45">{t.playerIds.length} player{t.playerIds.length === 1 ? '' : 's'}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {t.playerIds.map((pid) => {
                  const p = state.session.players.find((x) => x.id === pid);
                  if (!p) return null;
                  return (
                    <span key={pid} className="flex items-center gap-1 rounded-full border border-white/15 bg-white/8 py-1 pr-1 pl-3 text-sm font-bold">
                      <button
                        type="button"
                        onClick={() => openPlayerEditor(p)}
                        aria-label={`Edit ${p.name} (${p.kind === 'child' ? `child, ages ${p.ageGroup}` : 'adult'})`}
                        title="Tap to edit player"
                        className="max-w-[8rem] truncate text-left hover:text-amber-200"
                      >
                        {p.name}
                      </button>
                      {p.kind === 'child' ? (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-400/20 px-1.5 py-0.5 text-[0.62rem] font-black text-amber-100"><Icon name="child" className="h-3 w-3" /> {p.ageGroup}</span>
                      ) : (
                        <span className="text-[0.6rem] font-bold tracking-wide text-white/35 uppercase">Adult</span>
                      )}
                      <button type="button" aria-label={`Remove ${p.name}`} onClick={() => void act({ type: 'remove_player', playerId: pid })} className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-xs">
                        ×
                      </button>
                    </span>
                  );
                })}
              </div>
              <form
                className="mt-2 space-y-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void addPlayer(t.id);
                }}
              >
                <div className="flex gap-2">
                  <input
                    className="input min-w-0 flex-1"
                    placeholder={`Add player to ${t.name}`}
                    value={draftFor(t.id).name}
                    onChange={(e) => updateDraft(t.id, { name: e.target.value })}
                    maxLength={24}
                    aria-label={`New player for ${t.name}`}
                  />
                  <Button type="submit" variant="secondary" disabled={!draftFor(t.id).name.trim()}>
                    + Add
                  </Button>
                </div>
                <label className="flex flex-wrap items-center gap-2 text-xs font-bold text-white/50">
                  New player is
                  <select
                    className="input w-auto py-1.5 text-sm font-bold"
                    value={draftFor(t.id).kind === 'child' ? `child:${draftFor(t.id).ageGroup}` : 'adult'}
                    onChange={(e) => {
                      const value = e.target.value;
                      if (value === 'adult') updateDraft(t.id, { kind: 'adult' });
                      else updateDraft(t.id, { kind: 'child', ageGroup: value.split(':')[1] as ChildAgeGroup });
                    }}
                    aria-label={`New player type for ${t.name}`}
                  >
                    <option value="adult">Adult</option>
                    {CHILD_AGE_GROUPS.map((g) => (
                      <option key={g} value={`child:${g}`}>
                        Child · {CHILD_AGE_GROUP_INFO[g].label}
                      </option>
                    ))}
                  </select>
                </label>
              </form>
            </Card>
          ))}

          {childBand && (
            <p className="rounded-2xl border border-amber-300/30 bg-amber-400/10 px-3 py-2 text-xs font-semibold text-amber-100">
              <span className="inline-flex items-start gap-1.5"><Icon name="child" className="mt-0.5 h-4 w-4 shrink-0" /> <span>Child-tailored content is on: games will use questions and prompts for {CHILD_AGE_GROUP_INFO[childBand].label} (the youngest child in the session).</span></span>
            </p>
          )}

          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" size="lg" onClick={() => setStep(1)}>
              <Icon name="arrowLeft" className="h-4 w-4" /> Teams
            </Button>
            <Button size="lg" onClick={() => setStep(3)}>
              {totalPlayers === 0 ? <>Skip for now <Icon name="arrowRight" className="h-4 w-4" /></> : <>Next: Connect TV <Icon name="arrowRight" className="h-4 w-4" /></>}
            </Button>
          </div>
        </div>
      )}

      {step === 3 && state && (
        <div className="anim-rise space-y-4">
          <div>
            <span className="eyebrow"><Icon name="tv" className="h-3.5 w-3.5" /> The big screen</span>
            <h1 className="heading-xl mt-2">Connect your TV</h1>
            <p className="mt-2 text-sm leading-relaxed text-white/60">Open Game Night in the browser on your smart TV, streaming stick, console or laptop, then enter these codes. Totally optional — Game Night works on the phone alone.</p>
          </div>
          <Card className="stage-card relative overflow-hidden text-center">
            <div className="pointer-events-none absolute -top-20 -right-10 h-48 w-48 rounded-full bg-cyan-400/25 blur-3xl" aria-hidden="true" />
            <div className="text-xs font-extrabold tracking-[0.24em] text-white/55 uppercase">Session code</div>
            <div className="mt-1 font-mono text-6xl font-black tracking-[0.16em]">{state.session.code}</div>
            <div className="mt-2 text-sm text-white/65">
              Pair code <span className="font-mono text-2xl font-extrabold tracking-[0.2em] text-pink-300">{state.session.pairCode}</span>
            </div>
            <div className="mt-4 flex flex-col items-center gap-3 sm:flex-row">
              <QrCode text={displayUrl(state.session.code, state.session.pairCode)} size={150} className="mx-auto shrink-0" />
              <div className="min-w-0 flex-1 space-y-2 text-left">
                <p className="text-sm text-white/70">Or type this address into the TV browser:</p>
                <div className="rounded-xl border border-white/10 bg-black/40 p-2.5 font-mono text-xs break-all text-cyan-200">{displayUrl(state.session.code, state.session.pairCode)}</div>
                <div
                  className={cn(
                    'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-extrabold',
                    state.presence.displays > 0 ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200' : 'border-amber-300/35 bg-amber-400/10 text-amber-100',
                  )}
                  role="status"
                >
                  <span className={cn('h-2 w-2 rounded-full', state.presence.displays > 0 ? 'bg-emerald-400' : 'bg-amber-300 anim-pulse-soft')} />
                  {state.presence.displays > 0 ? 'TV connected' : 'Waiting for the TV…'}
                </div>
              </div>
            </div>
          </Card>
          <TvCastCard code={state.session.code} pairCode={state.session.pairCode} tvConnected={state.presence.displays > 0} />
          <Card>
            <div className="flex flex-col items-center gap-3 text-center sm:flex-row sm:text-left">
              <QrCode text={joinUrl(state.session.code)} size={104} alt="QR code for players to join this session" className="shrink-0" />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-extrabold tracking-[0.2em] text-pink-200 uppercase">
                  <Icon name="phone" className="h-3.5 w-3.5" /> Players join on their phone
                </div>
                <div className="mt-1 text-sm font-bold text-white/80">The TV shows this QR code, or players type the short link:</div>
                <div className="mt-1 rounded-xl border border-white/10 bg-black/40 p-2 font-mono text-xs break-all text-cyan-200">{prettyAddress(joinUrl(state.session.code))}</div>
                <div className="mt-1 text-xs text-white/55">Session code <b className="font-mono text-white">{state.session.code}</b></div>
                <ShareLinks code={state.session.code} className="mt-2" />
              </div>
            </div>
          </Card>
          <Button size="xl" variant={state.presence.displays > 0 ? 'success' : 'primary'} onClick={() => setStep(4)}>
            {state.presence.displays > 0 ? <>TV connected — Continue <Icon name="arrowRight" className="h-5 w-5" /></> : <>Continue without a TV <Icon name="arrowRight" className="h-5 w-5" /></>}
          </Button>
        </div>
      )}

      {step === 4 && state && (
        <div className="anim-rise space-y-3">
          <div>
            <span className="eyebrow"><Icon name="gamepad" className="h-3.5 w-3.5" /> Showtime</span>
            <h1 className="heading-xl mt-2">Pick your first game</h1>
            <p className="mt-2 text-sm leading-relaxed text-white/60">Everything is ready. Choose a game below, or open the host panel to fine-tune teams, scores and settings first.</p>
          </div>
          <Button
            size="xl"
            variant="secondary"
            onClick={() => navigate('/host')}
          >
            Go to Host Panel (lobby, teams, settings) <Icon name="arrowRight" className="h-5 w-5" />
          </Button>
          <GameLibrary
            games={games}
            categories={categories}
            teams={teams}
            players={state.session.players}
            settings={state.session.settings}
            onStart={async (gameId, config) => {
              const res = await sock.send({ type: 'start_game', gameId, config });
              if (!res.ok) {
                setError(res.error ?? 'Could not start that game.');
                return false;
              }
              navigate('/host');
              return true;
            }}
          />
        </div>
      )}

      <Modal
        open={!!editingTeam}
        onClose={() => setEditingTeam(null)}
        title="Edit team"
        subtitle="Change the team name, colour or icon."
        footer={
          editingTeam ? (
            <div className="flex gap-2">
              <Button className="flex-1" onClick={() => void saveTeam()} disabled={!editingTeam.name.trim()}>
                Save team
              </Button>
              <Button variant="ghost" onClick={() => setEditingTeam(null)}>
                Cancel
              </Button>
            </div>
          ) : undefined
        }
      >
        {editingTeam && (
          <div className="space-y-4">
            <label className="block">
              <span className="mb-1 block text-xs font-bold tracking-wide text-white/60 uppercase">Team name</span>
              <input
                className="input"
                value={editingTeam.name}
                onChange={(e) => setEditingTeam((t) => (t ? { ...t, name: e.target.value } : t))}
                maxLength={28}
                aria-label="Team name"
              />
            </label>
            <TeamColourPicker
              teamName={editingTeam.name || 'this team'}
              color={editingTeam.color}
              onChange={(color) => setEditingTeam((t) => (t ? { ...t, color } : t))}
            />
            <TeamIconPicker icon={editingTeam.icon} onChange={(icon) => setEditingTeam((t) => (t ? { ...t, icon } : t))} />
          </div>
        )}
      </Modal>

      <Modal
        open={!!editingPlayer}
        onClose={() => setEditingPlayer(null)}
        title="Edit player"
        subtitle="Adults are the default. Change to Child to tailor questions and prompts for their age group."
        footer={
          editingPlayer ? (
            <div className="flex gap-2">
              <Button className="flex-1" onClick={() => void savePlayer()} disabled={!editingPlayer.name.trim()}>
                Save player
              </Button>
              <Button variant="ghost" onClick={() => setEditingPlayer(null)}>
                Cancel
              </Button>
            </div>
          ) : undefined
        }
      >
        {editingPlayer && (
          <div className="space-y-4">
            <label className="block">
              <span className="mb-1 block text-xs font-bold tracking-wide text-white/60 uppercase">Name</span>
              <input
                className="input"
                value={editingPlayer.name}
                onChange={(e) => setEditingPlayer((p) => (p ? { ...p, name: e.target.value } : p))}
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
                onChange={(v) =>
                  setEditingPlayer((p) =>
                    p
                      ? {
                          ...p,
                          kind: v as PlayerKind,
                          ageGroup: v === 'child' && !isChildAgeGroup(p.ageGroup) ? '8-10' : p.ageGroup,
                        }
                      : p,
                  )
                }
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
                      onClick={() => setEditingPlayer((p) => (p ? { ...p, ageGroup: g } : p))}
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
                onChange={(e) => setEditingPlayer((p) => (p ? { ...p, teamId: e.target.value } : p))}
                aria-label="Player team"
              >
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
      </Modal>
    </main>
  );
}
