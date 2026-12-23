import { useEffect, useState, type CSSProperties } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { createSession, fetchServerHealth, recoverSession } from '../lib/api';
import { usePrefs } from '../lib/prefs';
import { loadCreds, saveCreds } from '../lib/storage';
import { Aurora, Button, Card, Modal, Toggle } from '../components/ui';
import { SoundButton, SoundControls } from '../components/SoundControls';
import { HeliosBrand, MarqueeBulbs } from '../components/Helios';
import { Icon, type IconName } from '../components/Icon';
import { SiteNav } from '../components/SiteNav';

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

const FEATURES: { icon: IconName; title: string; text: string }[] = [
  { icon: 'gamepad', title: '16 party games', text: 'Quiz, Christmas Quiz, charades, Blankety Blank, 5 Second Challenge, Final Showdown and more.' },
  { icon: 'phone', title: 'Phone = secret screen', text: 'Hidden answers and secret prompts stay on the host phone.' },
  { icon: 'tv', title: 'TV = public screen', text: 'The TV only gets public information, so nobody sees answers early.' },
  { icon: 'sparkles', title: 'Works without a TV', text: 'Play host-only, read questions aloud, or cast the TV-safe screen.' },
];

const STEPS = [
  { icon: '1', title: 'Make teams', text: 'Two taps adds four ready-named teams. Add or rename any time.' },
  { icon: '2', title: 'Show the TV', text: 'Open the TV browser link, or tap “Cast to TV” for a safe mirror screen.' },
  { icon: '3', title: 'Players join', text: 'Players scan the QR on the TV or open the short link and pick a team.' },
];

const ONE_LINERS = [
  'Keep out of the black and in the red!',
  'Nothing in this game for two in a bed!',
  "Let's have a look at what you could have won!",
  "You can't beat a bit of Bully!",
  'Higher! Higher! Lower! Lower!',
  'You get nothing for a pair!',
  'OK, dollies, do your dealing!',
  'What do points make? PRIZES!',
  "Don't touch the pack, we'll be right back!",
  'Nice to see you, to see you NICE!',
  "Didn't he do well!",
  'Good game, good game!',
  'Cuddly toy! Cuddly toy!',
  'Three, two, one!',
  'Say what you see!',
  "It's good, but it's not right!",
  'Our survey says...',
  "If it's there, I'll give you the money myself!",
  'Can I have a P please, Bob?',
  'Come on down!',
  'You are the weakest link. Goodbye!',
  "I've started, so I'll finish.",
  'Is that your final answer?',
  'Deal or no deal?',
  'Will you start the fans, please!',
  "I'll have a consonant, please, Carol.",
  'Open the box or take the money!',
];

const ONE_LINER_TINTS = ['amber', 'pink', 'cyan', 'violet'];
const ONE_LINER_SIZES = [
  'clamp(0.95rem, 2.1vw, 1.45rem)',
  'clamp(0.8rem, 1.7vw, 1.15rem)',
  'clamp(1.15rem, 2.8vw, 2rem)',
  'clamp(1.35rem, 3.4vw, 2.45rem)',
];

function FlyingOneLiners() {
  return (
    <div className="one-liner-layer" aria-hidden="true">
      {ONE_LINERS.map((line, i) => {
        const duration = 36 + (i % 5) * 6;
        const delay = -((i * 13.7) % duration);
        const top = 7 + ((i * 31) % 86);
        const tilt = (i % 2 === 0 ? -1 : 1) * (1.5 + (i % 4));
        const style: CSSProperties & { '--tilt': string } = {
          top: `${top}%`,
          fontSize: ONE_LINER_SIZES[i % ONE_LINER_SIZES.length],
          animationDuration: `${duration}s`,
          animationDelay: `${delay.toFixed(2)}s`,
          '--tilt': `${tilt}deg`,
        };
        return (
          <span key={line} className={`one-liner one-liner--${ONE_LINER_TINTS[i % ONE_LINER_TINTS.length]}`} style={style}>
            {line}
          </span>
        );
      })}
    </div>
  );
}

export function HomePage() {
  const navigate = useNavigate();
  const creds = loadCreds();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [recoverOpen, setRecoverOpen] = useState(false);
  const [recoverCode, setRecoverCode] = useState('');
  const [busy, setBusy] = useState<'quick' | 'recover' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [storageWarning, setStorageWarning] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchServerHealth()
      .then((health) => {
        if (!cancelled) setStorageWarning(health.persistentStorage === false);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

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
      <FlyingOneLiners />
      <nav className="glass flex items-center justify-between gap-2 rounded-2xl px-3 py-2" aria-label="Main">
        <span className="flex min-w-0 items-center gap-2 text-xs font-black tracking-[0.06em] whitespace-nowrap sm:text-sm">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-pink-500 via-violet-600 to-cyan-500 text-white shadow-lg shadow-violet-700/30 ring-1 ring-white/30 ring-inset" aria-hidden="true">
            <Icon name="mic" className="h-[1.25rem] w-[1.25rem]" strokeWidth={2.1} />
          </span>
          <span className="leading-none">
            GAME NIGHT
            <span className="mt-1 block text-[0.5rem] font-extrabold tracking-[0.16em] text-amber-200/70 uppercase">A Helios show</span>
          </span>
        </span>
        <div className="flex items-center gap-1.5">
          <Link to="/info" className="btn btn-ghost btn-sm">
            <Icon name="info" className="h-4 w-4" /> Info
          </Link>
          <SoundButton />
          <button
            type="button"
            aria-label="Settings"
            onClick={() => setSettingsOpen(true)}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/6 text-white/80 hover:bg-white/12"
          >
            <Icon name="settings" className="h-5 w-5" />
          </button>
        </div>
      </nav>
      <SiteNav className="mt-3" />

      {storageWarning && (
        <div role="status" className="mt-4 flex items-start gap-2 rounded-2xl border border-amber-300/35 bg-amber-400/12 px-4 py-3 text-sm text-amber-100">
          <Icon name="warning" className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
          <span><b className="font-extrabold">Demo storage:</b> sessions, scores and recovery codes can be lost if the server restarts, redeploys or sleeps. For a full game night, use a server with persistent storage.</span>
        </div>
      )}

      <section className="helios-hero relative mt-7 overflow-hidden rounded-[2rem] border border-amber-300/25 px-3 pt-8 pb-8 text-center">
        <div className="helios-hero-rays" aria-hidden="true" />
        <MarqueeBulbs count={22} className="absolute inset-x-5 top-2.5" />
        <MarqueeBulbs count={22} className="absolute inset-x-5 bottom-2.5" />
        <div className="relative z-10 flex flex-col items-center">
          <HeliosBrand />
          <span className="chip mt-4 border-amber-300/30 bg-amber-300/10 text-amber-100">
            <Icon name="sparkles" className="h-3.5 w-3.5" /> The living-room gameshow
          </span>
          <h1 className="neon-title tv-title mt-4 text-6xl sm:text-8xl">GAME NIGHT</h1>
          <p className="mt-4 text-xl font-extrabold text-white/90 sm:text-2xl">One Phone. One Screen. Endless Fun.</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-white/60">
            Run a full quiz night from your phone. Big TV screen, live scores, player phones. No accounts, no downloads.
          </p>
        </div>
      </section>

      <section className="mt-8 space-y-3" aria-label="Get started">
        <div className="flex items-center gap-3 pb-1">
          <div className="gold-rule flex-1" />
          <span className="eyebrow">
            <Icon name="sparkles" className="h-3.5 w-3.5" /> Your night starts here
          </span>
          <div className="gold-rule flex-1" />
        </div>
        {creds && (
          <Link to="/host" className="btn btn-cyan btn-xl">
            <Icon name="play" className="h-5 w-5" /> Continue your night
          </Link>
        )}
        <Link to="/setup" className="btn btn-primary btn-xl">
          Start a Game Night <Icon name="arrowRight" className="h-5 w-5" />
        </Link>
        <div className="grid grid-cols-2 gap-3">
          <Link to="/join" className="glass tile-link feature-tile">
            <span className="mb-2 flex h-11 w-11 items-center justify-center rounded-2xl border border-pink-200/25 bg-gradient-to-br from-pink-500/30 to-violet-500/15 text-pink-100 shadow-lg shadow-pink-500/10" aria-hidden="true">
              <Icon name="user" className="h-6 w-6" />
            </span>
            <span className="text-base font-extrabold">Join a game</span>
            <span className="text-xs leading-snug text-white/55">For players on their own phone</span>
          </Link>
          <Link to="/display" className="glass tile-link feature-tile">
            <span className="mb-2 flex h-11 w-11 items-center justify-center rounded-2xl border border-cyan-200/25 bg-gradient-to-br from-cyan-400/30 to-blue-500/15 text-cyan-100 shadow-lg shadow-cyan-500/10" aria-hidden="true">
              <Icon name="tv" className="h-6 w-6" />
            </span>
            <span className="text-base font-extrabold">TV display</span>
            <span className="text-xs leading-snug text-white/55">Open on a TV, laptop or console</span>
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Button variant="secondary" onClick={quickPlay} disabled={busy === 'quick'}>
            {busy === 'quick' ? 'Starting…' : <><Icon name="lightning" className="h-4 w-4 text-amber-300" /> Quick Play</>}
          </Button>
          <Link to="/info" className="btn btn-secondary">
            <Icon name="sparkles" className="h-4 w-4 text-amber-200" /> How it works
          </Link>
        </div>
      </section>

      {error && (
        <div role="alert" className="mt-4 rounded-2xl border border-red-400/35 bg-red-500/15 px-4 py-3 text-sm font-semibold text-red-100">
          {error}
        </div>
      )}

      <section className="mt-10" aria-label="Features">
        <div className="mb-4 flex items-center gap-3">
          <div className="gold-rule flex-1" />
          <h2 className="eyebrow">The show</h2>
          <div className="gold-rule flex-1" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          {FEATURES.map((f, i) => (
            <div key={f.title} className="glass feature-tile rounded-3xl p-4">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-amber-200/20 bg-gradient-to-br from-amber-300/25 via-pink-500/20 to-violet-500/15 text-amber-100 shadow-lg shadow-black/25" aria-hidden="true">
                  <Icon name={f.icon} className="h-6 w-6" />
                </div>
                <span className="font-mono text-[0.65rem] font-black text-white/25">0{i + 1}</span>
              </div>
              <div className="text-[0.95rem] leading-tight font-extrabold">{f.title}</div>
              <p className="mt-1.5 text-xs leading-relaxed text-white/55">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-10" aria-label="How Game Night works">
        <div className="mb-4 flex items-center gap-3">
          <div className="gold-rule flex-1" />
          <h2 className="eyebrow">Three easy steps</h2>
          <div className="gold-rule flex-1" />
        </div>
        <div className="grid gap-2.5 sm:grid-cols-3">
          {STEPS.map((s) => (
            <div key={s.title} className="glass feature-tile rounded-3xl p-4">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-amber-200 via-yellow-400 to-amber-600 text-sm font-black text-amber-950 shadow-lg shadow-amber-500/20 ring-1 ring-white/40 ring-inset" aria-hidden="true">
                {s.icon}
              </div>
              <div className="mt-3 font-extrabold">{s.title}</div>
              <p className="mt-1 text-xs leading-relaxed text-white/55">{s.text}</p>
            </div>
          ))}
        </div>
        <p className="panel-dark mt-3 flex items-start gap-2.5 rounded-2xl p-3.5 text-left text-xs leading-relaxed text-amber-100/85">
          <Icon name="warning" className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
          <span><b className="font-extrabold text-amber-100">One honest tip:</b> passing one phone cannot stop someone standing next to you from seeing the screen. Use the ready and hide steps, and tell the room to look away.</span>
        </p>
      </section>

      <section className="mt-8 text-center">
        <button type="button" onClick={() => setRecoverOpen((v) => !v)} className="btn btn-ghost btn-sm" aria-expanded={recoverOpen}>
          <Icon name="key" className="h-4 w-4" /> Recover host on another phone
        </button>
        {recoverOpen && (
          <Card className="anim-rise mt-3 text-left">
            <p className="mb-2 text-sm text-white/70">Enter the 8-character recovery code shown on the host phone under Host recovery (and on the Scoreboard tab) to move host control to this device.</p>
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
        <div className="gold-rule mb-6" />
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
          <Link to="/info" className="underline hover:text-white/70">
            Info
          </Link>
          <Link to="/admin" className="underline hover:text-white/70">
            Content admin
          </Link>
          <a href={CREATOR_URL} target="_blank" rel="noopener noreferrer" className="underline hover:text-white/70">
            Creator: Craig Heggie · heggie.netlify.app <Icon name="arrowUpRight" className="h-3 w-3" />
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
