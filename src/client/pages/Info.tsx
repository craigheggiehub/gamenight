import { Link } from 'react-router-dom';
import { Aurora, Card } from '../components/ui';
import { HeliosBrand } from '../components/Helios';
import { Icon, type IconName } from '../components/Icon';
import { SiteNav } from '../components/SiteNav';

export const CREATOR_URL = 'https://heggie.netlify.app';

const STEPS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'phone', title: 'The host phone runs the game', text: 'Create teams, pick a game, reveal answers and award points. Hidden answers and secret prompts stay on the host phone only.' },
  { icon: 'tv', title: 'The TV is the gameshow screen', text: 'Open the TV display in a TV browser or cast the TV-safe screen. It only ever receives public game information.' },
  { icon: 'user', title: 'Players join on their own phone', text: 'Scan the QR code on the TV or open the short join link. Players pick a team and get private prompts when it is their turn.' },
];

export function InfoPage() {
  return (
    <main className="relative mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-4 px-5 pt-5 pb-10">
      <Aurora />
      <header className="glass flex items-center justify-between gap-2 rounded-2xl p-2">
        <Link to="/" className="btn btn-ghost btn-sm">
          <Icon name="arrowLeft" className="h-4 w-4" /> Front page
        </Link>
        <span className="eyebrow pr-2">Info</span>
      </header>
      <SiteNav className="mt-3" />

      <Card className="stage-card relative overflow-hidden text-center">
        <div className="pointer-events-none absolute -top-20 left-1/2 h-52 w-52 -translate-x-1/2 rounded-full bg-violet-500/30 blur-3xl" aria-hidden="true" />
        <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-pink-500 via-violet-600 to-cyan-500 text-white shadow-2xl shadow-violet-700/40 ring-1 ring-white/30 ring-inset" aria-hidden="true">
          <Icon name="mic" className="h-8 w-8" strokeWidth={2} />
        </div>
        <h1 className="neon-title text-4xl font-black">GAME NIGHT</h1>
        <HeliosBrand className="mt-3" />
        <p className="mt-2 font-bold text-white/80">One Phone. One Screen. Endless Fun.</p>
        <p className="mt-2 text-sm leading-relaxed text-white/60">
          A free party quiz and gameshow app for game nights at home. 17 games, live scoring, a big TV screen and no accounts.
        </p>
      </Card>

      <Card>
        <h2 className="eyebrow mb-3">How it works</h2>
        <div className="space-y-3">
          {STEPS.map((s) => (
            <div key={s.title} className="flex gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/12 bg-gradient-to-br from-white/12 to-white/4 text-amber-100 shadow-inner" aria-hidden="true">
                <Icon name={s.icon} className="h-6 w-6" />
              </div>
              <div>
                <div className="font-extrabold">{s.title}</div>
                <p className="text-sm text-white/65">{s.text}</p>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <h2 className="eyebrow mb-3">Fair play and privacy</h2>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-white/70">
          <li>Answers and secret prompts are removed on the server before anything reaches the TV.</li>
          <li>No sign-up, no email and no download. A session lives on the game server; the host phone holds a private host key.</li>
          <li>Every point is saved in the score history and the last change can be undone.</li>
          <li>No invented survey data. Blankety Blank Verified mode needs real imported source data.</li>
        </ul>
      </Card>

      <Card className="relative overflow-hidden">
        <div className="pointer-events-none absolute -right-10 -bottom-12 h-40 w-40 rounded-full bg-pink-500/25 blur-3xl" aria-hidden="true" />
        <h2 className="eyebrow text-pink-200">Creator info</h2>
        <p className="mt-2 text-lg font-extrabold">Made by Craig Heggie.</p>
        <p className="mt-1 text-sm text-white/70">
          Game Night is a Helios production and a home project by Craig Heggie. For more apps and games, visit the creator site:
        </p>
        <a
          href={CREATOR_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-primary btn-lg mt-3 w-full"
        >
          More apps at heggie.netlify.app <Icon name="arrowUpRight" className="h-4 w-4" />
        </a>
        <p className="mt-2 text-center font-mono text-xs text-cyan-200">heggie.netlify.app</p>
      </Card>

      <Card>
        <h2 className="eyebrow mb-3">Quick links</h2>
        <div className="grid grid-cols-2 gap-2">
          <Link to="/setup" className="btn btn-primary btn-lg col-span-2">
            Start a Game Night
          </Link>
          <Link to="/join" className="btn btn-secondary btn-lg">
            <Icon name="user" className="h-4 w-4" /> Join a game
          </Link>
          <Link to="/display" className="btn btn-secondary btn-lg">
            <Icon name="tv" className="h-4 w-4" /> TV display
          </Link>
        </div>
      </Card>

      <footer className="pt-2 text-center text-xs text-white/40">
        <div className="gold-rule mb-4" />
        <Link to="/" className="underline hover:text-white/70">
          Front page
        </Link>
        <span> · </span>
        <a href={CREATOR_URL} target="_blank" rel="noopener noreferrer" className="underline hover:text-white/70">
          heggie.netlify.app
        </a>
      </footer>
    </main>
  );
}
