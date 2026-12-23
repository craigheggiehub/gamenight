import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import type { PublicSessionInfo } from '../../shared/protocol';
import { CHILD_AGE_GROUPS, CHILD_AGE_GROUP_INFO, type ChildAgeGroup, type PlayerKind } from '../../shared/types';
import { fetchPublicSession, joinSession } from '../lib/api';
import { usePlayerSocket } from '../lib/socket';
import { clearPlayerCreds, loadPlayerCreds, savePlayerCreds, type PlayerCreds } from '../lib/storage';
import { Aurora, Button, Card, LoadingScreen, TeamDot, cn } from '../components/ui';

// ---------------------------------------------------------------------------
// Joined player device view (strictly restricted: no host controls, no secrets
// unless the server targets this player with a private reveal)
// ---------------------------------------------------------------------------
function PlayerHome({ creds, onLeave }: { creds: PlayerCreds; onLeave: () => void }) {
  const { state, reveal, status, error, setReveal } = usePlayerSocket(creds);
  const [showSecret, setShowSecret] = useState(false);

  useEffect(() => {
    setShowSecret(false);
  }, [reveal?.id]);

  // Hide a private prompt when the app goes to the background.
  useEffect(() => {
    const onVis = () => {
      if (document.hidden) setShowSecret(false);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  if (status === 'error') {
    return (
      <main className="relative mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-4 px-5">
        <Aurora />
        <Card className="text-center">
          <div className="text-4xl" aria-hidden="true">
            👋
          </div>
          <h1 className="mt-2 text-xl font-extrabold">You are no longer in this session</h1>
          <p className="mt-1 text-sm text-white/65">{error}</p>
          <Button className="mt-4" onClick={onLeave}>
            Join another session
          </Button>
        </Card>
      </main>
    );
  }

  if (!state) return <LoadingScreen label={status === 'reconnecting' ? 'Reconnecting…' : 'Joining the session…'} />;

  const championIds = state.champion?.teamIds ?? [];
  const teams = [...state.teams].sort((a, b) => a.position - b.position);
  const myTeam = state.team ? teams.find((t) => t.id === state.team!.id) : undefined;
  const myScore = myTeam ? (state.scoringMode === 'championship' ? myTeam.championshipScore : myTeam.totalScore) : 0;

  return (
    <main className="relative mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-4 pt-5 pb-8">
      <Aurora />
      <header className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[0.68rem] font-extrabold tracking-[0.22em] text-white/50 uppercase">Player phone</div>
          <div className="truncate text-xl font-black">{state.playerName}</div>
        </div>
        <Button variant="ghost" size="sm" onClick={onLeave}>
          Leave
        </Button>
      </header>

      <Card className="flex items-center gap-3">
        {state.team ? (
          <>
            <TeamDot color={state.team.color} icon={state.team.icon} size="lg" />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-white/50">Playing for</div>
              <div className="truncate text-lg font-extrabold">{state.team.name}</div>
            </div>
            <div className="shrink-0 text-right">
              <div className="text-[0.65rem] font-extrabold tracking-wide text-white/45 uppercase">{state.scoringMode === 'championship' ? '🏆 Score' : 'Points'}</div>
              <div className="text-2xl font-black tabular-nums">{myScore}</div>
            </div>
          </>
        ) : (
          <div className="text-sm text-white/65">You are not on a team. You can still take part when the host passes the phone to you.</div>
        )}
      </Card>
      {state.team && (
        <p className="text-center text-xs text-white/45">Points are added to your team live when the host awards them. Keep this page open for private prompts.</p>
      )}

      {state.status === 'ended' ? (
        <Card className="text-center">
          <div className="text-4xl" aria-hidden="true">
            🏆
          </div>
          <div className="mt-1 text-xs font-extrabold tracking-[0.22em] text-amber-200 uppercase">Night over</div>
          <div className="mt-1 text-2xl font-black">
            {championIds.length > 0 ? teams.filter((t) => championIds.includes(t.id)).map((t) => t.name).join(' & ') : 'No champion'} win{championIds.length === 1 ? 's' : ''}!
          </div>
        </Card>
      ) : state.game ? (
        <Card>
          <div className="text-xs font-extrabold tracking-[0.22em] text-white/50 uppercase">Now playing</div>
          <div className="mt-1 text-xl font-extrabold">{state.game.name}</div>
          <div className="mt-1 text-sm text-white/60">
            {state.game.phase === 'game_complete' ? 'Game finished — waiting for the host.' : `Round ${Math.max(1, state.game.round)} of ${state.game.totalRounds}`}
            {state.game.activeTeamName ? ` · ${state.game.activeTeamName} is up` : ''}
          </div>
        </Card>
      ) : (
        <Card className="text-sm text-white/65">The host is setting things up. Keep this page open — your private prompts will appear here when it is your turn.</Card>
      )}

      <div>
        <h2 className="mb-2 text-xs font-extrabold tracking-[0.22em] text-white/50 uppercase">Scoreboard</h2>
        <div className="space-y-1.5">
          {teams.map((t) => (
            <div key={t.id} className={cn('flex items-center gap-2 rounded-2xl border px-3 py-2', championIds.includes(t.id) ? 'border-amber-300/50 bg-amber-400/10' : 'border-white/10 bg-white/4')}>
              <span className="w-5 text-center text-sm font-black text-white/45">{t.position}</span>
              <TeamDot color={t.color} icon={t.icon} size="sm" />
              <span className="min-w-0 flex-1 truncate font-extrabold">{t.name}</span>
              <span className="font-black tabular-nums">{state.scoringMode === 'championship' ? t.championshipScore : t.totalScore}</span>
            </div>
          ))}
        </div>
      </div>

      <p className="mt-auto text-center text-xs text-white/40">This is the player view. Host controls live only on the host phone.</p>

      {/* Private reveal targeted at this player */}
      {reveal && (
        <div className="fixed inset-0 z-50 flex flex-col bg-[#070B1C] px-5 py-6" role="dialog" aria-modal="true" aria-label="Private prompt">
          <div className="mx-auto flex min-h-full w-full max-w-md flex-col">
            <div className="text-center">
              <span className="rounded-full border border-amber-300/40 bg-amber-400/15 px-3 py-1 text-[0.68rem] font-extrabold tracking-[0.2em] text-amber-100 uppercase">🔒 Just for you</span>
            </div>
            {!showSecret ? (
              <div className="flex flex-1 flex-col justify-center gap-5 text-center">
                <div className="text-6xl" aria-hidden="true">
                  🤫
                </div>
                <h1 className="text-3xl font-black">You have a secret prompt</h1>
                <p className="text-white/65">Make sure nobody who should not see it is looking at your screen.</p>
                <Button size="big" onClick={() => setShowSecret(true)}>
                  Tap to Reveal 👀
                </Button>
              </div>
            ) : (
              <div className="flex flex-1 flex-col justify-center gap-4">
                <div className="text-center text-xs font-extrabold tracking-[0.22em] text-cyan-200 uppercase">{reveal.title}</div>
                <div className="glass rounded-[2rem] border-2 border-pink-400/40 p-6 text-center text-3xl leading-snug font-black break-words">{reveal.prompt}</div>
                {reveal.note && <p className="rounded-2xl border border-white/10 bg-white/5 p-3 text-center text-sm text-white/70">{reveal.note}</p>}
                <Button size="big" variant="cyan" onClick={() => setShowSecret(false)}>
                  🙈 Hide Prompt
                </Button>
              </div>
            )}
            <Button
              variant="ghost"
              size="sm"
              className="mt-4"
              onClick={() => {
                setShowSecret(false);
                setReveal(null);
              }}
            >
              Dismiss
            </Button>
          </div>
        </div>
      )}
    </main>
  );
}

// ---------------------------------------------------------------------------
// Join form
// ---------------------------------------------------------------------------
export function JoinPage() {
  const [searchParams] = useSearchParams();
  const params = useParams<{ code?: string }>();
  const routeCode = (params.code ?? searchParams.get('code') ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  const [creds, setCreds] = useState<PlayerCreds | null>(() => loadPlayerCreds());
  const [code, setCode] = useState(routeCode);
  const [info, setInfo] = useState<PublicSessionInfo | null>(null);
  const [name, setName] = useState('');
  const [teamId, setTeamId] = useState('');
  const [kind, setKind] = useState<PlayerKind>('adult');
  const [ageGroup, setAgeGroup] = useState<ChildAgeGroup>('8-10');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  const find = async () => {
    const clean = code.trim().toUpperCase();
    if (clean.length < 4) {
      setError('Enter the 6-character session code from the host phone.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const found = await fetchPublicSession(clean);
      if (!found || !found.exists) {
        setError('No session found with that code. Check the code on the host phone.');
        setInfo(null);
      } else {
        setInfo(found);
        setTeamId(found.teams && found.teams.length > 0 ? '' : '');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not look up that session.');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    // Auto-look-up when arriving from a join link with a code.
    if (routeCode && !creds) void find();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const join = async () => {
    if (!info) return;
    if (!name.trim()) {
      setError('Enter your name so the host knows who you are.');
      return;
    }
    if ((info.teams?.length ?? 0) > 0 && !teamId) {
      setError('Pick a team to join.');
      return;
    }
    setError(null);
    setJoining(true);
    try {
      const res = await joinSession(code.trim().toUpperCase(), name.trim(), teamId, kind, kind === 'child' ? ageGroup : null);
      const next: PlayerCreds = { sessionId: res.sessionId, playerId: res.playerId, playerToken: res.playerToken, name: res.playerName };
      savePlayerCreds(next);
      setCreds(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join the session.');
    } finally {
      setJoining(false);
    }
  };

  if (creds) {
    return (
      <PlayerHome
        creds={creds}
        onLeave={() => {
          clearPlayerCreds();
          setCreds(null);
          setInfo(null);
        }}
      />
    );
  }

  return (
    <main className="relative mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-5 pt-6 pb-10">
      <Aurora />
      <header className="text-center">
        <Link to="/" className="text-xs font-extrabold tracking-[0.3em] text-white/45 uppercase">
          🎙️ GAME NIGHT
        </Link>
        <h1 className="mt-2 text-3xl font-black">Join the game</h1>
        <p className="mt-1 text-sm text-white/60">Your phone becomes your team's private screen. The action stays on the TV and the host's phone.</p>
      </header>
      {error && (
        <div role="alert" className="rounded-2xl border border-red-400/35 bg-red-500/15 px-4 py-3 text-sm font-semibold text-red-100">
          {error}
        </div>
      )}

      <Card className="space-y-3">
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void find();
          }}
        >
          <label className="min-w-0 flex-1">
            <span className="mb-1 block text-xs font-bold tracking-wide text-white/60 uppercase">Session code</span>
            <input className="input input-code" placeholder="ABC123" value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))} autoCapitalize="characters" autoComplete="off" aria-label="Session code" />
          </label>
          <Button type="submit" size="lg" disabled={busy}>
            {busy ? '…' : 'Find'}
          </Button>
        </form>

        {info && (
          <div className="anim-rise space-y-3 border-t border-white/10 pt-3">
            <div>
              <div className="text-xs font-extrabold tracking-[0.2em] text-white/50 uppercase">You are joining</div>
              <div className="text-xl font-black">{info.name}</div>
            </div>
            <label className="block">
              <span className="mb-1 block text-xs font-bold tracking-wide text-white/60 uppercase">Your name</span>
              <input className="input" placeholder="e.g. Sarah" value={name} onChange={(e) => setName(e.target.value)} maxLength={24} autoComplete="given-name" />
            </label>
            <div>
              <div className="mb-1.5 text-xs font-bold tracking-wide text-white/60 uppercase">Player type</div>
              <div className="grid grid-cols-2 gap-2" role="group" aria-label="Player type">
                {([
                  { value: 'adult', label: '🧑 Adult' },
                  { value: 'child', label: '🧒 Child' },
                ] as { value: PlayerKind; label: string }[]).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={kind === opt.value}
                    onClick={() => setKind(opt.value)}
                    className={cn(
                      'min-h-11 rounded-xl border-2 px-3 py-2 text-sm font-extrabold',
                      kind === opt.value ? 'border-amber-300/70 bg-amber-400/15 text-amber-100' : 'border-white/10 bg-white/4 text-white/70',
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {kind === 'child' && (
                <div className="anim-rise mt-2 rounded-2xl border border-amber-300/25 bg-amber-400/8 p-3">
                  <div className="mb-1.5 text-xs font-bold tracking-wide text-amber-100/80 uppercase">Age group</div>
                  <div className="grid grid-cols-3 gap-2" role="group" aria-label="Child age group">
                    {CHILD_AGE_GROUPS.map((g) => (
                      <button
                        key={g}
                        type="button"
                        aria-pressed={ageGroup === g}
                        onClick={() => setAgeGroup(g)}
                        className={cn(
                          'rounded-xl border-2 px-2 py-2 text-center',
                          ageGroup === g ? 'border-amber-300 bg-amber-400/20 text-white' : 'border-white/10 bg-black/20 text-white/70',
                        )}
                      >
                        <span className="block text-sm font-black">{CHILD_AGE_GROUP_INFO[g].label}</span>
                        <span className="block text-[0.65rem] font-bold text-white/50">{CHILD_AGE_GROUP_INFO[g].hint}</span>
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-xs text-amber-100/70">Questions and prompts will be chosen for this age group.</p>
                </div>
              )}
            </div>
            {(info.teams?.length ?? 0) > 0 ? (
              <div>
                <div className="mb-1.5 text-xs font-bold tracking-wide text-white/60 uppercase">Pick your team</div>
                <div className="grid gap-2">
                  {info.teams!.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      aria-pressed={teamId === t.id}
                      onClick={() => setTeamId(t.id)}
                      className={cn('flex items-center gap-3 rounded-2xl border-2 px-3 py-2.5 text-left', teamId === t.id ? 'border-pink-400/70 bg-pink-500/10' : 'border-white/10 bg-white/4')}
                    >
                      <TeamDot color={t.color} icon={t.icon} />
                      <span className="min-w-0 flex-1 truncate font-extrabold">{t.name}</span>
                      <span className="text-xs font-bold text-white/45">{t.playerCount} joined</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-sm text-white/60">The host has not created teams yet. You can still join and the host can assign you to a team.</p>
            )}
            <Button size="xl" onClick={join} disabled={joining}>
              {joining ? 'Joining…' : 'Join Game Night →'}
            </Button>
          </div>
        )}
      </Card>
      <div className="mx-auto flex flex-wrap items-center justify-center gap-2">
        <Link to="/" className="btn btn-ghost btn-sm">
          ← Front page
        </Link>
        <Link to="/info" className="btn btn-ghost btn-sm">
          ℹ️ Info
        </Link>
      </div>
    </main>
  );
}
