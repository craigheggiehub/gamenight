import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { clearDisplayCreds } from '../lib/storage';
import { sound } from '../lib/sound';
import { useDisplaySocket } from '../lib/socket';
import { Aurora, Button } from '../components/ui';
import { SoundButton } from '../components/SoundControls';
import { HeliosBrand, TvClipOverlay, TvStageLights, type TvClip, type TvClipKind } from '../components/Helios';
import { ChampionTv, GameTv, WelcomeTv } from '../display/DisplayViews';
import { Icon } from '../components/Icon';

const CLIP_DURATION_MS: Record<TvClipKind, number> = { open: 6000, winner: 5000, loser: 4600 };

/** True when lights, flashes and clips should stay still (app setting or system setting). */
function motionOff(): boolean {
  if (typeof document !== 'undefined' && document.documentElement.dataset.reducedMotion === 'true') return true;
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function Brand() {
  return (
    <div className="text-center">
      <div className="anim-float mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-[1.7rem] bg-gradient-to-br from-pink-500 via-violet-600 to-cyan-500 text-white shadow-2xl shadow-violet-700/40 ring-1 ring-white/25 ring-inset" aria-hidden="true">
        <Icon name="mic" className="h-10 w-10" strokeWidth={2} />
      </div>
      <div className="text-xs font-extrabold tracking-[0.42em] text-white/55 uppercase">Live from your living room</div>
      <h1 className="neon-title tv-title mt-2 text-5xl sm:text-7xl">GAME NIGHT</h1>
      <p className="mt-2 text-base font-semibold text-white/70 sm:text-xl">One Phone. One Screen. Endless Fun.</p>
      <div className="mt-3 flex justify-center">
        <HeliosBrand />
      </div>
    </div>
  );
}

/** Shown until the TV browser has had its first tap, because browsers block audio before that. */
function TvSoundPrompt() {
  const [ready, setReady] = useState(() => sound.isReady());
  useEffect(() => {
    const check = () => setReady(sound.isReady());
    const id = window.setInterval(check, 700);
    window.addEventListener('pointerdown', check);
    window.addEventListener('keydown', check);
    check();
    return () => {
      window.clearInterval(id);
      window.removeEventListener('pointerdown', check);
      window.removeEventListener('keydown', check);
    };
  }, []);
  if (ready) return null;
  return (
    <button
      type="button"
      onClick={() => {
        sound.unlock();
        window.setTimeout(() => setReady(sound.isReady()), 350);
      }}
      className="anim-pulse-soft absolute top-2 left-2 z-30 flex items-center gap-2 rounded-full border border-amber-300/50 bg-amber-400/20 px-4 py-2 text-sm font-extrabold text-amber-100 backdrop-blur hover:bg-amber-400/30 sm:text-base"
    >
      <Icon name="volume" className="h-4 w-4" /> Tap for intro music &amp; timer sounds
    </button>
  );
}

function PairingScreen({ onConnect, initialCode }: { onConnect: (code: string, pair: string) => void; initialCode: string }) {
  const [code, setCode] = useState(initialCode);
  const [pair, setPair] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submit = () => {
    if (code.trim().length < 4) {
      setError('Enter the 6-character session code shown on the host phone.');
      return;
    }
    if (pair.trim().length < 3) {
      setError('Enter the 4-digit pair code shown under the session code.');
      return;
    }
    setError(null);
    onConnect(code.trim().toUpperCase(), pair.trim());
  };
  return (
    <main className="relative mx-auto flex min-h-dvh w-full max-w-xl flex-col items-center justify-center gap-6 px-5 py-10">
      <Aurora />
      <Brand />
      <div className="glass w-full rounded-[2rem] p-5 sm:p-6">
        <h2 className="text-center text-xl font-extrabold sm:text-2xl">Connect this screen to the party</h2>
        <p className="mt-1 text-center text-sm text-white/60">On the host phone, open the Scores tab. Type both codes here.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-[1.4fr_1fr]">
          <label className="block">
            <span className="mb-1 block text-xs font-bold tracking-wide text-white/60 uppercase">Session code</span>
            <input
              className="input input-code"
              placeholder="ABC123"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
              autoCapitalize="characters"
              autoComplete="off"
              aria-label="Session code"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-bold tracking-wide text-white/60 uppercase">Pair code</span>
            <input
              className="input input-code"
              placeholder="1234"
              inputMode="numeric"
              value={pair}
              onChange={(e) => setPair(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))}
              autoComplete="off"
              aria-label="Pair code"
            />
          </label>
        </div>
        {error && (
          <p className="mt-3 text-center text-sm font-bold text-rose-300" role="alert">
            {error}
          </p>
        )}
        <Button size="xl" className="mt-4" onClick={submit}>
          <Icon name="tv" className="h-5 w-5" /> Connect Display
        </Button>
        <p className="mt-3 text-center text-xs text-white/45">
          This screen only ever receives public game information. Secret answers and private prompts stay on the host phone.
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Link to="/" className="btn btn-ghost btn-sm">
          ← Game Night home
        </Link>
        <Link to="/info" className="btn btn-ghost btn-sm">
          <Icon name="info" className="h-4 w-4" /> Info
        </Link>
      </div>
    </main>
  );
}

export function DisplayPage() {
  const [searchParams] = useSearchParams();
  const routeParams = useParams<{ code?: string; pair?: string }>();
  const codeParam = ((routeParams.code ?? searchParams.get('code')) ?? '').toUpperCase();
  const pairParam = (routeParams.pair ?? searchParams.get('pair')) ?? '';
  const [auth, setAuth] = useState<{ code: string; pair: string } | null>(() => (codeParam && pairParam ? { code: codeParam, pair: pairParam } : null));
  const { state, status, error, offset } = useDisplaySocket(auth);
  const prevRef = useRef<{ gameKey: string | null; phase: string | null; revealed: boolean; verdict: string | null; stageKey: string | null; ended: boolean; total: number | null }>({
    gameKey: null,
    phase: null,
    revealed: false,
    verdict: null,
    stageKey: null,
    ended: false,
    total: null,
  });
  const welcomedRef = useRef(false);
  const isDisplay = Boolean(auth);

  // Short gameshow clips (opener, winner, wooden spoon) play in a queue on the TV.
  const [clipQueue, setClipQueue] = useState<TvClip[]>([]);
  const clipSeq = useRef(0);
  const activeClip = clipQueue[0] ?? null;
  const lastClipSound = useRef<number | null>(null);
  const prevClipRef = useRef<{ gameKey: string | null; phase: string | null; ended: boolean }>({ gameKey: null, phase: null, ended: false });

  // Full-screen light flash for correct, wrong, reveal and score moments.
  const [flash, setFlash] = useState<{ kind: 'gold' | 'green' | 'red'; id: number } | null>(null);
  const flashSeq = useRef(0);
  const flashTimer = useRef<number | null>(null);

  const triggerFlash = useCallback((kind: 'gold' | 'green' | 'red') => {
    if (motionOff()) return;
    const id = ++flashSeq.current;
    setFlash({ kind, id });
    if (flashTimer.current) window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlash((f) => (f && f.id === id ? null : f)), 900);
  }, []);

  const enqueueClip = useCallback(
    (clip: Omit<TvClip, 'id'>) => {
      if (!isDisplay || motionOff()) return;
      setClipQueue((q) => [...q, { ...clip, id: ++clipSeq.current }]);
    },
    [isDisplay],
  );
  const dismissClip = useCallback(() => setClipQueue((q) => q.slice(1)), []);

  // Stop the theme music when leaving this page.
  useEffect(
    () => () => {
      sound.stopMusic();
      if (flashTimer.current) window.clearTimeout(flashTimer.current);
    },
    [],
  );

  // The TV layouts are designed for a 1080p screen. Scale the whole UI with the
  // viewport height on larger screens so nothing overlaps on 720p TVs or a laptop
  // browser, while phones showing /display keep normal phone typography.
  useEffect(() => {
    if (!isDisplay) return;
    const root = document.documentElement;
    const apply = () => {
      if (window.innerWidth < 700) {
        root.style.fontSize = '';
        return;
      }
      const prefMult = root.dataset.text === 'xlarge' ? 1.34 : root.dataset.text === 'large' ? 1.18 : 1;
      const scale = Math.max(0.55, Math.min(1.25, window.innerHeight / 1080));
      root.style.fontSize = `${(16 * scale * prefMult).toFixed(2)}px`;
    };
    apply();
    window.addEventListener('resize', apply);
    return () => {
      window.removeEventListener('resize', apply);
      root.style.fontSize = '';
    };
  }, [isDisplay]);

  // Sound effects for big moments (never the only signal — everything is also visual).
  useEffect(() => {
    if (!state) return;
    const g = state.game;
    const v = g?.view as any;
    const prev = prevRef.current;
    const gameKey = g ? `${g.gameId}:${g.round}:${g.phase === 'intro' ? 'intro' : 'live'}` : null;
    const ended = state.status === 'ended';
    const stageKey = g && v ? `${g.gameId}:${g.round}:${v.stage ?? ''}` : null;
    const total = state.teams.reduce((n, t) => n + t.totalScore, 0);

    if (ended && !prev.ended) {
      sound.stopMusic();
      sound.play('winner');
      sound.playMusic('champion', 0.9);
    }
    if (!ended && prev.ended) sound.stopMusic();
    if (g && gameKey !== prev.gameKey && g.phase === 'intro') {
      sound.play('select');
      sound.playMusic('intro');
    }
    if (prev.phase === 'intro' && (!g || g.phase !== 'intro')) sound.stopMusic();
    if (g && g.phase === 'game_complete' && prev.phase !== 'game_complete') {
      sound.play('round');
      sound.stopMusic();
    }
    if (g && v?.kind === 'choice-quiz' && v.revealed && !prev.revealed) {
      sound.play('reveal');
      triggerFlash('gold');
    }
    if (g && v?.kind === 'choice-quiz' && v.revealed && v.verdict && v.verdict !== prev.verdict) {
      sound.play(v.verdict === 'correct' ? 'correct' : 'wrong');
      triggerFlash(v.verdict === 'correct' ? 'green' : 'red');
    }
    if (g && v?.stage === 'result' && stageKey !== prev.stageKey && prev.stageKey && g.gameId !== 'telephone-charades') {
      sound.play('reveal');
      triggerFlash('gold');
    }
    if (g && !prev.gameKey) {
      if (stageKey !== prev.stageKey && prev.stageKey) sound.play('select');
    }
    if (!g && !ended && state.teams.length > 0 && !welcomedRef.current) {
      welcomedRef.current = true;
      sound.play('welcome');
    }
    if (prev.total !== null && total > prev.total) {
      sound.play('score');
      triggerFlash('gold');
    }
    prevRef.current = {
      gameKey: g ? `${g.gameId}:${g.phase === 'intro' ? 'intro' : 'live'}` : null,
      phase: g?.phase ?? null,
      revealed: !!v?.revealed,
      verdict: v?.verdict ?? null,
      stageKey,
      ended,
      total,
    };
  }, [state, triggerFlash]);

  // Queue short show clips: opener when a game gets ready, winner and wooden spoon when a game finishes,
  // and the champion clip when the night ends.
  useEffect(() => {
    if (!state || !isDisplay) return;
    const g = state.game;
    const gameKey = g ? `${g.gameId}:${g.round}` : null;
    const phase = g?.phase ?? null;
    const ended = state.status === 'ended';
    const prev = prevClipRef.current;

    if (g && phase === 'intro' && (prev.gameKey !== gameKey || prev.phase !== 'intro')) {
      enqueueClip({
        kind: 'open',
        kicker: 'A Helios production',
        title: g.name,
        sub: state.plan?.title ?? state.name,
        durationMs: CLIP_DURATION_MS.open,
      });
    }

    if (g && phase === 'game_complete' && prev.phase !== 'game_complete' && g.result && !ended) {
      const result = g.result;
      const teams = state.teams;
      const winnerIds = result.winnerTeamIds ?? [];
      const winners = teams.filter((t) => winnerIds.includes(t.id));
      if (winners.length > 0) {
        enqueueClip({
          kind: 'winner',
          kicker: winners.length > 1 ? 'Joint winners' : 'Round winner',
          title: winners.map((t) => t.name).join(' & '),
          sub: 'Round complete',
          durationMs: CLIP_DURATION_MS.winner,
        });
      }
      if (teams.length >= 2) {
        const points = (id: string) => result.roundPoints?.[id] ?? 0;
        const values = teams.map((t) => points(t.id));
        const lowest = Math.min(...values);
        const highest = Math.max(...values);
        const lastTeams = teams.filter((t) => points(t.id) === lowest);
        const anyWinnerLast = lastTeams.some((t) => winnerIds.includes(t.id));
        if (lowest < highest && lastTeams.length > 0 && !anyWinnerLast) {
          enqueueClip({
            kind: 'loser',
            kicker: lastTeams.length > 1 ? 'Joint wooden spoon' : 'Wooden spoon',
            title: lastTeams.map((t) => t.name).join(', '),
            sub: 'Better luck next time!',
            durationMs: CLIP_DURATION_MS.loser,
          });
        }
      }
    }

    if (ended && !prev.ended) {
      const ids = state.champion?.teamIds ?? [];
      const champs = state.teams.filter((t) => ids.includes(t.id));
      enqueueClip({
        kind: 'winner',
        kicker: "Tonight's champions",
        title: champs.length > 0 ? champs.map((t) => t.name).join(' & ') : 'Everyone wins!',
        sub: 'Game Night champion',
        durationMs: CLIP_DURATION_MS.winner,
      });
    }

    prevClipRef.current = { gameKey, phase, ended };
  }, [state, isDisplay, enqueueClip]);

  // Clip sounds: the winner fanfare (unless the night-end fanfare already played) and the wooden spoon trombone.
  useEffect(() => {
    if (!activeClip || lastClipSound.current === activeClip.id) return;
    lastClipSound.current = activeClip.id;
    if (activeClip.kind === 'loser') sound.play('loser');
    if (activeClip.kind === 'winner' && state?.status !== 'ended') sound.play('winner');
  }, [activeClip, state?.status]);

  const reconnectToPairing = () => {
    clearDisplayCreds();
    setAuth(null);
  };

  // --- Pairing / connection problems ---------------------------------------
  if (!auth) {
    return <PairingScreen initialCode={codeParam} onConnect={(code, pair) => setAuth({ code, pair })} />;
  }

  if (status === 'error') {
    return (
      <main className="relative mx-auto flex min-h-dvh w-full max-w-xl flex-col items-center justify-center gap-5 px-5 py-10 text-center">
        <Aurora />
        <Brand />
        <div className="glass w-full rounded-[2rem] border-amber-300/30 p-6">
          <div className="mx-auto mb-2 flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-300/30 bg-amber-400/10 text-amber-200" aria-hidden="true">
            <Icon name="tv" className="h-8 w-8" />
          </div>
          <h2 className="mt-2 text-2xl font-black">Could not connect this display</h2>
          <p className="mt-1 text-white/70">{error ?? 'The session code or pair code is not correct.'}</p>
          <p className="mt-2 text-sm text-white/50">Ask the host to read the session code and pair code again from the Scores tab on their phone.</p>
          <Button size="xl" className="mt-4" onClick={reconnectToPairing}>
            Enter codes again
          </Button>
        </div>
        <Link to="/" className="btn btn-ghost btn-sm">
          ← Game Night home
        </Link>
      </main>
    );
  }

  if (!state) {
    return (
      <main className="relative flex min-h-dvh w-full flex-col items-center justify-center gap-5 px-5">
        <Aurora />
        <div className="flex h-24 w-24 items-center justify-center rounded-[2rem] border border-white/15 bg-white/8 shadow-2xl shadow-violet-700/30" aria-hidden="true">
          <Icon name="loader" className="anim-spin-slow h-12 w-12 text-amber-200" strokeWidth={2.2} />
        </div>
        <div className="text-center">
          <h1 className="text-3xl font-black">Connecting to Game Night…</h1>
          <p className="mt-1 text-white/60">{status === 'reconnecting' ? 'Trying to reach the host session again.' : 'Waking up the gameshow screen.'}</p>
        </div>
        <Button variant="ghost" size="sm" onClick={reconnectToPairing}>
          Use different codes
        </Button>
      </main>
    );
  }

  const reconnecting = status === 'reconnecting';
  return (
    <main className="tv-screen relative h-dvh w-full overflow-hidden">
      <Aurora />
      <TvStageLights />
      <TvSoundPrompt />
      <div className="tv-screen-inner relative z-10 flex h-full w-full flex-col px-[3.5vw] pt-[3vh] pb-[3.2vh]">
        {reconnecting && (
          <div className="anim-rise absolute top-4 left-1/2 z-30 -translate-x-1/2 rounded-full border border-amber-300/40 bg-amber-400/20 px-5 py-2 text-sm font-extrabold text-amber-100 backdrop-blur" role="status">
            Reconnecting… the show will go on
          </div>
        )}
        {state.status === 'ended' ? (
          <ChampionTv state={state} />
        ) : state.game ? (
          <GameTv state={state} game={state.game} offset={offset} />
        ) : (
          <WelcomeTv state={state} joinCode={auth.code} />
        )}
      </div>

      {flash && <div key={flash.id} className={`tv-flash tv-flash--${flash.kind}`} aria-hidden="true" />}
      {activeClip && <TvClipOverlay clip={activeClip} onDone={dismissClip} />}

      {/* Tiny display-only controls */}
      <div className="absolute top-2 right-2 z-30 flex gap-1.5">
        <SoundButton
          small
          className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-base opacity-40 transition-opacity hover:opacity-100 focus-visible:opacity-100"
        />
        <button
          type="button"
          aria-label="Toggle fullscreen"
          onClick={() => {
            if (document.fullscreenElement) void document.exitFullscreen();
            else void document.documentElement.requestFullscreen?.().catch(() => undefined);
          }}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-base opacity-40 transition-opacity hover:opacity-100 focus-visible:opacity-100"
        >
          <Icon name="fullscreen" className="h-4 w-4" />
        </button>
      </div>
    </main>
  );
}
