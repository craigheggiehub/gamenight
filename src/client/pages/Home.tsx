import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { createSession, recoverSession } from '../lib/api';
import { usePrefs } from '../lib/prefs';
import { loadCreds, saveCreds } from '../lib/storage';
import { Aurora, Button, Card, Modal, Toggle } from '../components/ui';
import { SoundButton, SoundControls } from '../components/SoundControls';
import { HeliosBrand, MarqueeBulbs } from '../components/Helios';

const CREATOR_URL = 'https://heggie.netlify.app';

function SettingsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { prefs, setPref, resetPrefs } = usePrefs();
  return (
    <Modal open={open} onClose={onClose} title="Settings" subtitle="Saved on this device. Gameplay settings live in the host panel.">
      <div className="divide-y divide-white/10">
        <SoundControls />
        <Toggle label="Reduced motion" description="Minimise animations and transitions." checked={prefs.reducedMotion} onChange={(v) => setPref('reducedMotion', v)} />
        <Toggle label="High contrast" description="Stronger contrasts and solid panels." checked={prefs.highContrast} onChange={(v) => setPref('highContrast', v)} />
        <Toggle label="Larger text" checked={prefs.largeText} onChange={(v) => setPref('largeText', v)} />
        <Toggle label="Extra-large text" checked={prefs.xlargeText} onChange={(v) => setPref('xlargeText', v)} />
        <Toggle
          label="Extended timers"
          description="New games start with 50% more time (5 Second Challenge stays at 5 seconds)."
          checked={prefs.extendedTimers}
          onChange={(v) => setPref('extendedTimers', v)}
        />
      </div>
      <div className="mt-4 flex justify-end">
        <Button variant="ghost" size="sm" onClick={resetPrefs}>
          Reset defaults
        </Button>
      </div>
    </Modal>
  );
}

const FEATURES = [
  { icon: '🎮', title: '14 party games', text: 'Quiz, charades, Blankety Blank, 5 Second Challenge, Final Showdown and more.' },
  { icon: '📱', title: 'Phone = secret screen', text: 'Hidden answers and secret prompts stay on the host phone.' },
  { icon: '📺', title: 'TV = public screen', text: 'The TV only gets public information, so nobody sees answers early.' },
  { icon: '✨', title: 'Works without a TV', text: 'Play host-only, read questions aloud, or cast the TV-safe screen.' },
];

const STEPS = [
  { icon: '1', title: 'Make teams', text: 'Two taps adds four ready-named teams. Add or rename any time.' },
  { icon: '2', title: 'Show the TV', text: 'Open the TV browser link, or tap “Cast to TV” for a safe mirror screen.' },
  { icon: '3', title: 'Players join', text: 'Players scan the QR on the TV or open the short link and pick a team.' },
];

export function HomePage() {
  const navigate = useNavigate();
  const creds = loadCreds();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [recoverOpen, setRecoverOpen] = useState(false);
  const [recoverCode, setRecoverCode] = useState('');
  const [busy, setBusy] = useState<'quick' | 'recover' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const quickPlay = async () => {
    setError(null);
    setBusy('quick');
    try {
      const res = await createSession('quick', 'Quick Play Night');
      saveCreds({ sessionId: res.sessionId, controllerKey: res.controllerKey, code: res.code });
      navigate('/host?quick=1');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start a session.');
    } finally {
      setBusy(null);
    }
  };

  const recover = async () => {
    setError(null);
    setBusy('recover');
    try {
      const res = await recoverSession(recoverCode);
      saveCreds({ sessionId: res.sessionId, controllerKey: res.controllerKey });
      navigate('/host');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Recovery failed.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <main className="relative mx-auto flex min-h-dvh w-full max-w-2xl flex-col px-5 pt-5 pb-8">
      <Aurora />
      <nav className="flex items-center justify-between gap-2" aria-label="Main">
        <span className="flex items-center gap-2 text-sm font-black tracking-tight">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-pink-500 via-violet-600 to-cyan-500 text-lg shadow-lg shadow-violet-700/30" aria-hidden="true">
            🎙️
          </span>
          GAME NIGHT
        </span>
        <div className="flex items-center gap-1.5">
          <Link to="/info" className="btn btn-ghost btn-sm">
            ℹ️ Info
          </Link>
          <SoundButton />
          <button
            type="button"
            aria-label="Settings"
            onClick={() => setSettingsOpen(true)}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/6 text-lg hover:bg-white/12"
          >
            ⚙️
          </button>
        </div>
      </nav>

      <section className="helios-hero relative mt-7 overflow-hidden rounded-[2rem] border border-amber-300/25 px-3 pt-8 pb-8 text-center">
        <div className="helios-hero-rays" aria-hidden="true" />
        <MarqueeBulbs count={22} className="absolute inset-x-5 top-2.5" />
        <MarqueeBulbs count={22} className="absolute inset-x-5 bottom-2.5" />
        <div className="relative z-10 flex flex-col items-center">
          <HeliosBrand />
          <span className="chip mt-4">🎉 The living-room gameshow</span>
          <h1 className="neon-title tv-title mt-4 text-6xl sm:text-8xl">GAME NIGHT</h1>
          <p className="mt-4 text-xl font-extrabold text-white/90 sm:text-2xl">One Phone. One Screen. Endless Fun.</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-white/60">
            Run a full quiz night from your phone. Big TV screen, live scores, player phones. No accounts, no downloads.
          </p>
        </div>
      </section>

      <section className="mt-8 space-y-3" aria-label="Get started">
        {creds && (
          <Link to="/host" className="btn btn-cyan btn-xl">
            ▶ Continue your night
          </Link>
        )}
        <Link to="/setup" className="btn btn-primary btn-xl">
          Start a Game Night →
        </Link>
        <div className="grid grid-cols-2 gap-3">
          <Link to="/join" className="glass tile-link">
            <span className="text-2xl" aria-hidden="true">
              🙋
            </span>
            <span className="text-base font-extrabold">Join a game</span>
            <span className="text-xs leading-snug text-white/55">For players on their own phone</span>
          </Link>
          <Link to="/display" className="glass tile-link">
            <span className="text-2xl" aria-hidden="true">
              📺
            </span>
            <span className="text-base font-extrabold">TV display</span>
            <span className="text-xs leading-snug text-white/55">Open on a TV, laptop or console</span>
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Button variant="secondary" size="lg" onClick={quickPlay} disabled={busy === 'quick'}>
            {busy === 'quick' ? 'Starting…' : '⚡ Quick Play'}
          </Button>
          <Link to="/info" className="btn btn-secondary btn-lg">
            ✨ How it works
          </Link>
        </div>
      </section>

      {error && (
        <div role="alert" className="mt-4 rounded-2xl border border-red-400/35 bg-red-500/15 px-4 py-3 text-sm font-semibold text-red-100">
          {error}
        </div>
      )}

      <section className="mt-9" aria-label="Features">
        <div className="grid grid-cols-2 gap-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="glass rounded-2xl p-4">
              <div className="text-2xl" aria-hidden="true">
                {f.icon}
              </div>
              <div className="mt-2 text-sm font-extrabold">{f.title}</div>
              <p className="mt-1 text-xs leading-snug text-white/55">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-8" aria-label="How Game Night works">
        <h2 className="mb-3 text-center text-xs font-extrabold tracking-[0.24em] text-white/45 uppercase">Three easy steps</h2>
        <div className="grid gap-2 sm:grid-cols-3">
          {STEPS.map((s) => (
            <div key={s.title} className="glass rounded-2xl p-4">
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-pink-500 to-violet-500 text-sm font-black" aria-hidden="true">
                {s.icon}
              </div>
              <div className="mt-2 font-extrabold">{s.title}</div>
              <p className="mt-1 text-xs leading-snug text-white/55">{s.text}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 rounded-2xl border border-amber-400/25 bg-amber-400/10 p-3 text-center text-xs text-amber-100/90">
          One honest tip: passing one phone cannot stop someone standing next to you from seeing the screen. Use the ready and hide steps, and tell the room to look away.
        </p>
      </section>

      <section className="mt-8 text-center">
        <button type="button" onClick={() => setRecoverOpen((v) => !v)} className="btn btn-ghost btn-sm" aria-expanded={recoverOpen}>
          🔑 Recover host on another phone
        </button>
        {recoverOpen && (
          <Card className="anim-rise mt-3 text-left">
            <p className="mb-2 text-sm text-white/70">Enter the 8-character recovery code shown on the host phone to move host control to this device.</p>
            <div className="flex gap-2">
              <input
                className="input uppercase"
                placeholder="ABCD-EFGH"
                value={recoverCode}
                onChange={(e) => setRecoverCode(e.target.value.toUpperCase())}
                aria-label="Recovery code"
                maxLength={9}
              />
              <Button onClick={recover} disabled={busy === 'recover' || recoverCode.trim().length < 8}>
                {busy === 'recover' ? '…' : 'Recover'}
              </Button>
            </div>
          </Card>
        )}
      </section>

      <footer className="mt-auto pt-10 text-center text-xs text-white/40">
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
          <Link to="/info" className="underline hover:text-white/70">
            Info
          </Link>
          <Link to="/admin" className="underline hover:text-white/70">
            Content admin
          </Link>
          <a href={CREATOR_URL} target="_blank" rel="noopener noreferrer" className="underline hover:text-white/70">
            Creator: Craig Heggie · heggie.netlify.app ↗
          </a>
        </div>
        <p className="mt-2 font-bold tracking-wide text-amber-200/70">
          Game Night brought to you by <span className="font-black text-amber-200">HELIOS</span>
        </p>
        <p className="mt-1">No accounts. No downloads required.</p>
      </footer>

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </main>
  );
}
