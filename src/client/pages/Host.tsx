import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { GameLibraryEntry, GameLibraryResponse } from '../../shared/protocol';
import {
  DEFAULT_TEAM_NAMES,
  SCORING_MODE_INFO,
  TEAM_COLORS,
  TEAM_ICONS,
  type Action,
  type ControllerState,
  type PrivateReveal,
} from '../../shared/types';
import { fetchGames, recoverSession } from '../lib/api';
import { sound } from '../lib/sound';
import { useControllerSocket, type AckResult } from '../lib/socket';
import { clearCreds, loadCreds, saveCreds, type ControllerCreds } from '../lib/storage';
import { Aurora, Button, Card, Confetti, LoadingScreen, Modal, TeamDot, cn } from '../components/ui';
import { QrCode, displayUrl, joinUrl, prettyAddress } from '../components/QrCode';
import { TvCastCard } from '../components/TvCast';
import { ShareLinks } from '../components/ShareLinks';
import { SoundButton } from '../components/SoundControls';
import { Lobby, rankTeams, type ActFn, type LobbyTab } from '../host/Lobby';
import { ScoreSheet } from '../host/ScoreSheet';
import { GamePlay } from '../host/GamePlay';
import { PlayerModeOverlay } from '../host/PlayerModeOverlay';
import { Icon } from '../components/Icon';
import { SiteNav } from '../components/SiteNav';

interface Toast {
  id: number;
  text: string;
}

let toastSeq = 0;

// ---------------------------------------------------------------------------
// Recovery form (shared by "no session" and "control moved" screens)
// ---------------------------------------------------------------------------
function RecoverForm({ onRecovered }: { onRecovered: (creds: ControllerCreds) => void }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await recoverSession(code);
      onRecovered({ sessionId: res.sessionId, controllerKey: res.controllerKey });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Recovery failed.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card className="space-y-3">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-extrabold"><Icon name="key" className="h-5 w-5 text-amber-200" /> Recover host control</h2>
        <p className="mt-1 text-sm text-white/60">Enter the 8-character recovery code from the old host phone (shown under Host recovery and on the Scoreboard tab). The session code alone cannot take over as host.</p>
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <input className="input uppercase" placeholder="ABCD-EFGH" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={9} aria-label="Recovery code" />
        <Button type="submit" disabled={busy || code.trim().length < 8}>
          {busy ? '…' : 'Recover'}
        </Button>
      </form>
      {error && (
        <p className="text-sm font-semibold text-rose-300" role="alert">
          {error}
        </p>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// End-of-night screen
// ---------------------------------------------------------------------------
function EndedScreen({ state, tvConnected, act, onNewNight }: { state: ControllerState; tvConnected: boolean; act: ActFn; onNewNight: () => void }) {
  const { session } = state;
  const championIds = session.champion?.teamIds ?? [];
  const ranked = rankTeams(
    session.teams.map((t) => ({ ...t, totalScore: t.totalScore, championshipScore: t.championshipScore })),
    session.settings.scoringMode,
  );
  const mode = session.champion?.decidedBy ?? session.settings.scoringMode;
  return (
    <div className="relative pb-10">
      <Confetti count={60} />
      <Card className="relative overflow-hidden text-center">
        <div className="pointer-events-none absolute -top-24 left-1/2 h-64 w-64 -translate-x-1/2 rounded-full bg-amber-400/30 blur-3xl" aria-hidden="true" />
        <div className="anim-pop mx-auto flex h-24 w-24 items-center justify-center rounded-[2rem] border border-amber-300/40 bg-gradient-to-br from-amber-400/30 via-pink-500/15 to-violet-600/20 text-amber-200 shadow-2xl shadow-amber-500/20" aria-hidden="true">
          <Icon name="trophy" className="h-12 w-12" strokeWidth={1.7} />
        </div>
        <div className="mt-2 text-xs font-extrabold tracking-[0.28em] text-amber-200 uppercase">Tonight's Game Night Champions</div>
        <div className="mt-2 space-y-1">
          {championIds.length === 0 && <div className="text-xl font-black text-white/70">No champion yet — no points were scored.</div>}
          {championIds.map((id) => {
            const t = session.teams.find((x) => x.id === id);
            if (!t) return null;
            return (
              <div key={id} className="anim-pop flex items-center justify-center gap-3">
                <TeamDot color={t.color} icon={t.icon} size="lg" />
                <span className="text-3xl font-black">{t.name}</span>
              </div>
            );
          })}
        </div>
        {championIds.length > 0 && (
          <p className="mt-2 text-sm text-white/60">
            Won on {mode === 'championship' ? 'championship points' : 'native points'}
            {mode === 'championship' ? ' (native total breaks ties)' : ''}.
          </p>
        )}
        <div className="mt-5 space-y-1.5 text-left">
          {ranked.map((t, i) => (
            <div key={t.id} className={cn('flex items-center gap-2 rounded-2xl border px-3 py-2', championIds.includes(t.id) ? 'border-amber-300/50 bg-amber-400/10' : 'border-white/10 bg-white/4')}>
              <span className="w-6 text-center font-black text-white/50">{i + 1}</span>
              <TeamDot color={t.color} icon={t.icon} size="sm" />
              <span className="min-w-0 flex-1 truncate font-extrabold">{t.name}</span>
              <span className="text-right font-black tabular-nums">
                {session.settings.scoringMode === 'championship' ? t.championshipScore : t.totalScore}
                <span className="ml-1 inline-flex items-center gap-1 text-xs font-bold text-white/50">{session.settings.scoringMode === 'championship' ? <><Icon name="trophy" className="h-3 w-3" /> · {t.totalScore} native</> : 'pts'}</span>
              </span>
            </div>
          ))}
        </div>
        <p className="mt-4 text-sm text-white/55">
          {tvConnected ? 'The TV is showing the champion celebration.' : 'No TV connected — read the champion aloud!'}
        </p>
      </Card>

      <div className="mt-4 grid gap-2">
        <Button size="xl" onClick={() => void act({ type: 'reopen_session' })}>
          <Icon name="undo" className="h-4 w-4" /> Reopen the night
        </Button>
        <Button size="lg" variant="secondary" onClick={onNewNight}>
          <Icon name="sparkles" className="h-4 w-4 text-amber-200" /> Start a fresh night
        </Button>
        <Link to="/" className="btn btn-ghost btn-lg">
          Home
        </Link>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Host page
// ---------------------------------------------------------------------------
export function HostPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [creds, setCreds] = useState<ControllerCreds | null>(() => loadCreds());
  const sock = useControllerSocket(creds);
  const { state, status, error, offset } = sock;
  const [tab, setTab] = useState<LobbyTab>('scoreboard');
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [games, setGames] = useState<GameLibraryEntry[]>([]);
  const [categories, setCategories] = useState<Record<string, string[]>>({});
  const [scoreSheet, setScoreSheet] = useState<{
    open: boolean;
    teamId: string | null;
    playerId: string | null;
    tab?: 'leaderboard' | 'award';
  }>({ open: false, teamId: null, playerId: null });
  const [tvOpen, setTvOpen] = useState(false);
  const [overlay, setOverlay] = useState<PrivateReveal | null>(null);
  const quickDoneRef = useRef(false);
  const sfxRef = useRef<{ phase: string | null; revealed: boolean; verdict: string | null; ended: boolean; scoreLen: number | null }>({
    phase: null,
    revealed: false,
    verdict: null,
    ended: false,
    scoreLen: null,
  });

  const toast = useCallback((text: string) => {
    const id = ++toastSeq;
    setToasts((list) => [...list.slice(-2), { id, text }]);
    window.setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), 3600);
  }, []);

  const act: ActFn = useCallback(
    async (action: Action) => {
      const res = await sock.send(action);
      if (!res.ok && res.error) toast(res.error);
      return res;
    },
    [sock, toast],
  );

  const gact = useCallback((action: Extract<Action, { type: 'game' }>['action']) => sock.sendGame(action), [sock]);

  // Load the game library (once).
  useEffect(() => {
    let cancelled = false;
    fetchGames()
      .then((res: GameLibraryResponse) => {
        if (cancelled) return;
        setGames(res.games);
        setCategories(res.categories ?? {});
      })
      .catch(() => {
        if (!cancelled) toast('Could not load the game library. Check that the server is running, then reload.');
      });
    return () => {
      cancelled = true;
    };
  }, [toast]);

  // Quick Play: seed two ready-to-play teams on first arrival.
  useEffect(() => {
    if (searchParams.get('quick') !== '1' || !state || quickDoneRef.current) return;
    quickDoneRef.current = true;
    navigate('/host', { replace: true });
    if (state.session.teams.length > 0) return;
    void (async () => {
      await act({ type: 'add_team', name: DEFAULT_TEAM_NAMES[0], color: TEAM_COLORS[0], icon: TEAM_ICONS[0] });
      await act({ type: 'add_team', name: DEFAULT_TEAM_NAMES[1], color: TEAM_COLORS[1], icon: TEAM_ICONS[1] });
      toast('Quick Play ready: two teams added. Pick a game or pair your TV.');
    })();
  }, [searchParams, state, navigate, act, toast]);

  // A private reveal (charades / telephone prompt) opens the pass-and-play overlay.
  useEffect(() => {
    const reveal = state?.privateReveal ?? null;
    if (!reveal) return;
    // All Playing prompts go to team or player phones; only host-targeted reveals open on the controller.
    if (state?.session.settings.playMode === 'all-playing' && reveal.target?.kind !== 'host') return;
    setOverlay((current) => {
      if (current && current.id === reveal.id) return current;
      sound.play('reveal');
      return reveal;
    });
  }, [state?.privateReveal]);

  // Host-side sound effects and music, in step with the TV display.
  useEffect(() => {
    if (!state) return;
    const g = state.game;
    const v = g?.view as any;
    const prev = sfxRef.current;
    const ended = state.session.status === 'ended';
    const scoreLen = state.session.scoreEvents.length;
    if (ended && !prev.ended) {
      sound.stopMusic();
      sound.play('winner');
      sound.playMusic('champion', 0.9);
    }
    if (!ended && prev.ended) sound.stopMusic();
    if (g && g.phase === 'intro' && prev.phase !== 'intro') sound.play('select');
    if (!ended) {
      if (!g || g.phase === 'intro') sound.playMusic('background');
      else sound.stopMusic();
    }
    if (g && g.phase === 'game_complete' && prev.phase !== 'game_complete') {
      sound.play('round');
      sound.stopMusic();
    }
    if (g && v?.kind === 'choice-quiz' && v.revealed && !prev.revealed) sound.play('reveal');
    if (g && v?.kind === 'choice-quiz' && v.revealed && v.verdict && v.verdict !== prev.verdict) sound.play(v.verdict === 'correct' ? 'correct' : 'wrong');
    if (prev.scoreLen !== null && scoreLen > prev.scoreLen) sound.play('score');
    sfxRef.current = {
      phase: g?.phase ?? null,
      revealed: !!v?.revealed,
      verdict: v?.verdict ?? null,
      ended,
      scoreLen,
    };
  }, [state]);

  // Stop the theme music when leaving the host page.
  useEffect(() => () => sound.stopMusic(), []);

  const startGame = useCallback(
    async (gameId: string, config: Record<string, unknown>): Promise<boolean> => {
      const res = await sock.send({ type: 'start_game', gameId, config });
      if (!res.ok) {
        toast(res.error ?? 'Could not start that game.');
        return false;
      }
      return true;
    },
    [sock, toast],
  );

  const startFresh = () => {
    clearCreds();
    setCreds(null);
    navigate('/setup');
  };

  // --- No credentials on this device ---------------------------------------
  if (!creds) {
    return (
      <main className="relative mx-auto flex min-h-dvh w-full max-w-lg flex-col gap-4 px-5 pt-8 pb-10">
        <Aurora />
        <header className="text-center">
          <h1 className="neon-title text-4xl font-black">GAME NIGHT</h1>
          <p className="mt-1 text-sm text-white/60">This device is not hosting a session yet.</p>
        </header>
        <Link to="/setup" className="btn btn-primary btn-xl">
          Start Game Night
        </Link>
        <Card className="space-y-1 text-sm text-white/65">
          <div className="font-extrabold text-white">Hosting on another phone already?</div>
          <p>Enter the recovery code shown on that phone under Host recovery or on the Scoreboard tab to move host control here.</p>
        </Card>
        <RecoverForm
          onRecovered={(c) => {
            saveCreds(c);
            setCreds(c);
          }}
        />
        <div className="mt-auto grid grid-cols-2 gap-2">
          <Link to="/display" className="btn btn-secondary btn-lg">
            <Icon name="tv" className="h-4 w-4" /> TV Display
          </Link>
          <Link to="/" className="btn btn-ghost btn-lg">
            Home
          </Link>
        </div>
      </main>
    );
  }

  // --- Credentials rejected (moved to another phone or session gone) -------
  if (status === 'error') {
    return (
      <main className="relative mx-auto flex min-h-dvh w-full max-w-lg flex-col gap-4 px-5 pt-8 pb-10">
        <Aurora />
        <header className="text-center">
          <h1 className="neon-title text-4xl font-black">GAME NIGHT</h1>
        </header>
        <Card className="border-amber-300/30 bg-amber-400/10">
          <h2 className="text-lg font-extrabold">Host control is not available on this phone</h2>
          <p className="mt-1 text-sm text-white/75">{error}</p>
          <p className="mt-2 text-sm text-white/60">If you still have the session open on another phone, copy the recovery code shown there under Host recovery or on the Scoreboard tab, then enter it below to take over.</p>
        </Card>
        <RecoverForm
          onRecovered={(c) => {
            saveCreds(c);
            setCreds(c);
          }}
        />
        <Button
          size="lg"
          variant="secondary"
          onClick={() => {
            clearCreds();
            setCreds(null);
            toast('Cleared the old host link from this device.');
          }}
        >
          Forget this session on this device
        </Button>
        <Link to="/" className="btn btn-ghost btn-lg">
          Home
        </Link>
      </main>
    );
  }

  if (!state) {
    return <LoadingScreen label={status === 'reconnecting' ? 'Reconnecting to your session…' : 'Opening your session…'} />;
  }

  const meta = state.game ? games.find((g) => g.id === state.game!.gameId) : undefined;
  const tvConnected = state.presence.displays > 0;
  const ended = state.session.status === 'ended';

  let overlayLabel = '';
  if (overlay) {
    if (overlay.target.kind === 'team') {
      const t = state.session.teams.find((x) => x.id === overlay.target.id);
      overlayLabel = t ? `Pass the phone to ${t.name}` : 'Pass the phone to the acting team';
    } else if (overlay.target.kind === 'player') {
      const p = state.session.players.find((x) => x.id === overlay.target.id);
      overlayLabel = p ? `Pass the phone to ${p.name}` : 'Pass the phone to the next player';
    } else {
      overlayLabel = 'Pass the phone to the host';
    }
  }

  return (
    <main className="relative mx-auto flex min-h-dvh w-full max-w-xl flex-col px-4 pt-3 pb-6">
      <Aurora />

      <header className="glass-strong sticky top-2 z-30 mb-3 flex items-center gap-2 rounded-2xl px-2.5 py-2">
        <Link to="/" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-gradient-to-br from-pink-500/80 via-violet-600/80 to-cyan-500/80 text-white shadow-lg shadow-violet-700/25" aria-label="Game Night home">
          <Icon name="mic" className="h-5 w-5" strokeWidth={2} />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-extrabold">{state.session.name}</div>
          <div className="flex items-center gap-2 text-[0.68rem] font-bold text-white/50">
            <span>Code {state.session.code}</span>
            <span className={cn('inline-flex items-center gap-1', tvConnected ? 'text-emerald-300' : 'text-white/40')}>
              <span className={cn('h-1.5 w-1.5 rounded-full', tvConnected ? 'bg-emerald-400' : 'bg-white/30')} />
              {tvConnected ? 'TV connected' : 'No TV'}
            </span>
            <span className={cn('inline-flex items-center gap-1', status === 'connected' ? 'text-cyan-300' : 'text-amber-300')}>
              <span className={cn('h-1.5 w-1.5 rounded-full', status === 'connected' ? 'bg-cyan-400' : 'bg-amber-400 anim-pulse-soft')} />
              {status === 'connected' ? 'Live' : 'Reconnecting…'}
            </span>
          </div>
        </div>
        <SoundButton onToast={toast} />
        <button
          type="button"
          aria-label="TV, casting and player join"
          onClick={() => setTvOpen(true)}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/8 text-white/80 hover:bg-white/14"
        >
          <Icon name="tv" className="h-5 w-5" />
        </button>
        <Button variant="cyan" size="sm" aria-label="Points and leaderboards" onClick={() => setScoreSheet({ open: true, teamId: null, playerId: null, tab: 'leaderboard' })}>
          <Icon name="trophy" className="h-4 w-4" /> Points
        </Button>
      </header>
      <SiteNav className="mb-3" />

      {status === 'reconnecting' && (
        <div className="anim-rise mb-3 rounded-2xl border border-amber-300/35 bg-amber-400/12 px-4 py-2.5 text-sm font-bold text-amber-100" role="status">
          Connection lost — reconnecting. Your session is safe; buttons are paused until the link is back.
        </div>
      )}

      {ended ? (
        <EndedScreen state={state} tvConnected={tvConnected} act={act} onNewNight={startFresh} />
      ) : state.game ? (
        <GamePlay
          state={state}
          offset={offset}
          meta={meta}
          act={act}
          gact={gact}
          onToast={toast}
        />
      ) : (
        <Lobby
          state={state}
          games={games}
          categories={categories}
          tab={tab}
          setTab={setTab}
          tvConnected={tvConnected}
          act={act}
          onStartGame={startGame}
          onToast={toast}
        />
      )}

      <ScoreSheet
        open={scoreSheet.open}
        teams={state.session.teams}
        scoringMode={state.session.settings.scoringMode}
        initialTeamId={scoreSheet.teamId}
        initialPlayerId={scoreSheet.playerId}
        initialTab={scoreSheet.tab}
        recentEvents={state.session.scoreEvents}
        players={state.session.players}
        onClose={() => setScoreSheet({ open: false, teamId: null, playerId: null })}
        act={act}
      />

      <Modal open={tvOpen} onClose={() => setTvOpen(false)} title="TV, casting and players" subtitle="Connect a TV or a cast screen, or invite players — never the answers.">
        <div className="space-y-3">
          <div className="rounded-2xl border border-white/10 bg-black/25 p-3 text-center">
            <div className="text-xs font-extrabold tracking-[0.22em] text-white/55 uppercase">Session code</div>
            <div className="font-mono text-4xl font-black tracking-[0.18em]">{state.session.code}</div>
            <div className="mt-1 text-sm text-white/65">
              Pair code <span className="font-mono text-lg font-extrabold tracking-widest text-pink-300">{state.session.pairCode}</span>
            </div>
            <div className="mt-3 flex items-start justify-center gap-4">
              <figure className="m-0 flex flex-col items-center gap-1">
                <QrCode text={displayUrl(state.session.code, state.session.pairCode)} size={112} alt="QR code for the TV display link" />
                <figcaption className="inline-flex items-center gap-1 text-[0.68rem] font-extrabold text-cyan-200 uppercase"><Icon name="tv" className="h-3 w-3" /> TV display</figcaption>
              </figure>
              <figure className="m-0 flex flex-col items-center gap-1">
                <QrCode text={joinUrl(state.session.code)} size={112} alt="QR code for players to join" />
                <figcaption className="inline-flex items-center gap-1 text-[0.68rem] font-extrabold text-pink-200 uppercase"><Icon name="phone" className="h-3 w-3" /> Players join</figcaption>
              </figure>
            </div>
          </div>
          <TvCastCard code={state.session.code} pairCode={state.session.pairCode} tvConnected={tvConnected} onToast={toast} />
          <div className="rounded-2xl border border-white/10 bg-black/25 p-3">
            <div className="flex items-center gap-1.5 text-xs font-extrabold tracking-[0.18em] text-pink-200 uppercase"><Icon name="phone" className="h-3.5 w-3.5" /> Players join on their phone</div>
            <div className="mt-1 font-mono text-xs break-all text-cyan-200">{prettyAddress(joinUrl(state.session.code))}</div>
            <p className="mt-1 text-xs text-white/60">
              Players scan the QR on the TV screen, or open this short link and pick a team. Session code <b className="font-mono text-white">{state.session.code}</b>. Send it
              straight to people with WhatsApp, email or your phone's share sheet:
            </p>
            <ShareLinks code={state.session.code} className="mt-2" />
          </div>
        </div>
      </Modal>

      {overlay && (
        <PlayerModeOverlay
          revealId={overlay.id}
          title={overlay.title}
          prompt={overlay.prompt}
          note={overlay.note}
          targetLabel={overlayLabel}
          onHide={async (): Promise<AckResult> => sock.send({ type: 'game', action: { type: 'close_prompt' } })}
          onDone={() => setOverlay(null)}
        />
      )}

      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[70] flex flex-col items-center gap-2 px-4" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="glass-strong anim-rise max-w-md rounded-2xl border border-white/20 px-4 py-2.5 text-center text-sm font-bold text-white shadow-2xl" role="status">
            {t.text}
          </div>
        ))}
      </div>
      <span className="sr-only" aria-live="polite">
        {SCORING_MODE_INFO[state.session.settings.scoringMode].label} scoring is active.
      </span>
    </main>
  );
}
