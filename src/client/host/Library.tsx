import { useMemo, useState } from 'react';
import type { GameLibraryEntry } from '../../shared/protocol';
import { CHILD_AGE_GROUPS, CHILD_AGE_GROUP_INFO, PLAY_MODE_INFO, type Player, type SessionSettings, type Team } from '../../shared/types';
import { answerRevealFor } from '../../shared/gameCatalog';
import { timerWithPrefs, usePrefs } from '../lib/prefs';
import { Badge, Button, Card, Modal, Segmented, Stepper, Toggle, cn } from '../components/ui';
import { GameIcon, Icon } from '../components/Icon';

const PHYSICAL_LABEL: Record<string, string> = { none: 'No movement', low: 'Gentle', medium: 'Active', high: 'Very active' };
const DIFFICULTY_LABEL: Record<string, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };

const FILTERS = [
  { id: 'all', label: 'All games' },
  { id: 'Quiz', label: 'Quiz' },
  { id: 'Acting', label: 'Acting' },
  { id: 'Wordplay', label: 'Wordplay' },
  { id: 'Quickfire', label: 'Quickfire' },
];

const QUIZ_FORMATS = [
  { id: 'multiple-choice', label: 'Multiple Choice' },
  { id: 'true-false', label: 'True or False' },
  { id: 'who-am-i', label: 'Who Am I?' },
  { id: 'higher-or-lower', label: 'Higher or Lower' },
  { id: 'closest-answer', label: 'Closest Answer' },
];

const PICK_ONE_GAMES = ['odd-one-out', 'emoji-decoder', 'guess-the-year', 'fact-or-fiction', 'higher-or-lower', 'christmas-quiz'];
const TIMER_GAMES = ['quiz-night', 'christmas-quiz', 'reverse-charades', 'christmas-charades', 'sound-effects-charades', 'telephone-charades', 'blankety-blank', 'categories', 'final-showdown'];
const NO_TIMER_GAMES = ['five-second-challenge'];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export interface LibraryProps {
  games: GameLibraryEntry[];
  categories: Record<string, string[]>;
  teams: Team[];
  players: Player[];
  settings: SessionSettings;
  planActive?: boolean;
  onStart: (gameId: string, config: Record<string, unknown>) => Promise<boolean>;
}

function buildDefaultConfig(gameId: string, settings: SessionSettings, players: Player[], extend: boolean): Record<string, any> {
  const t = (sec: number) => (extend ? timerWithPrefs(sec, { extendedTimers: true } as any) : sec);
  switch (gameId) {
    case 'quiz-night':
      return {
        rounds: clamp(settings.rounds, 1, 20),
        timerSeconds: t(settings.defaultTimerSeconds),
        formats: QUIZ_FORMATS.map((f) => f.id),
        categories: [],
        autoScore: true,
      };
    case 'christmas-quiz':
      return {
        rounds: clamp(settings.rounds, 1, 20),
        timerSeconds: t(settings.defaultTimerSeconds),
        formats: ['multiple-choice'],
        categories: [],
        autoScore: true,
      };
    case 'reverse-charades':
      return { rounds: clamp(settings.rounds, 1, 20), timerSeconds: t(60) };
    case 'christmas-charades':
      return { rounds: clamp(settings.rounds, 1, 20), timerSeconds: t(60) };
    case 'sound-effects-charades':
      return { rounds: clamp(settings.rounds, 1, 20), timerSeconds: t(45) };
    case 'human-sculptures':
      return { rounds: clamp(settings.rounds, 2, 10), prepSeconds: t(30), guessSeconds: t(30) };
    case 'telephone-charades':
      return { rounds: 2, timerSeconds: t(25), finalGuessSeconds: t(30), playerIds: players.map((p) => p.id) };
    case 'blankety-blank':
      return { rounds: clamp(Math.ceil(settings.rounds / 2), 2, 10), timerSeconds: t(Math.max(30, settings.defaultTimerSeconds)), mode: 'majority' };
    case 'five-second-challenge':
      return { rounds: clamp(settings.rounds + 2, 4, 16) };
    case 'categories':
      return { rounds: clamp(settings.rounds, 3, 12), timerSeconds: t(clamp(settings.defaultTimerSeconds, 15, 90)) };
    case 'final-showdown':
      return { rounds: 1, timerSeconds: t(Math.max(30, settings.defaultTimerSeconds)) };
    default:
      return { rounds: clamp(settings.rounds, 1, 20), timerSeconds: t(settings.defaultTimerSeconds), categories: [] };
  }
}

export function GameConfigSheet({
  game,
  categories,
  teams,
  players,
  settings,
  planActive,
  onClose,
  onStart,
}: LibraryProps & { game: GameLibraryEntry; onClose: () => void }) {
  const { prefs } = usePrefs();
  const [config, setConfig] = useState<Record<string, any>>(() => buildDefaultConfig(game.id, settings, players, prefs.extendedTimers));
  const [starting, setStarting] = useState(false);
  const set = (patch: Record<string, any>) => setConfig((c) => ({ ...c, ...patch }));
  // Only Telephone Charades has a player chain; every other game has no playerIds.
  const chainIds: string[] = Array.isArray(config.playerIds) ? (config.playerIds as string[]) : [];

  const childPlayers = players.filter((p) => p.kind === 'child' && !!p.ageGroup);
  const childGroup = CHILD_AGE_GROUPS.find((g) => childPlayers.some((p) => p.ageGroup === g));
  const verifiedCount = game.verifiedSurveyCount ?? 0;
  const reveal = answerRevealFor(game.id, settings.playMode);

  const warnings: string[] = [];
  if (teams.length === 0) warnings.push('Add at least one team first.');
  if (game.id === 'human-sculptures' && teams.length < 2) warnings.push('Human Sculptures needs at least two teams: one to sculpt and one to guess.');
  if (game.id === 'blankety-blank' && teams.length < 2) warnings.push('Blankety Blank needs at least two teams.');
  if (game.id === 'blankety-blank' && config.mode === 'verified' && verifiedCount === 0) warnings.push('Verified mode needs an imported survey pack. Choose Match the Majority or Match the Panel.');
  if (game.id === 'telephone-charades' && chainIds.length < 3) warnings.push('Telephone Charades needs at least three players in the chain. Add players in the Teams tab.');
  if (game.contentCount === 0) warnings.push('No playable content is available for this game.');
  if (game.physicalLevel === 'medium' && settings.physical === 'low') warnings.push('Your physical preference is set to Gentle. Change it in Night settings to allow active games.');

  const start = async () => {
    setStarting(true);
    const ok = await onStart(game.id, config);
    setStarting(false);
    if (ok) onClose();
  };

  const toggleList = (key: string, value: string) => {
    const list: string[] = config[key] ?? [];
    set({ [key]: list.includes(value) ? list.filter((v) => v !== value) : [...list, value] });
  };

  const movePlayer = (index: number, dir: -1 | 1) => {
    const list = [...chainIds];
    const target = index + dir;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    set({ playerIds: list });
  };

  const pickOneCategories = categories[game.id] ?? [];
  const quizCategories = categories['quiz-night'] ?? [];
  const notInChain = players.filter((p) => !chainIds.includes(p.id));

  return (
    <Modal
      open
      onClose={onClose}
      title={game.name}
      subtitle={game.tagline}
      footer={
        <div className="space-y-2">
          {warnings.length > 0 && (
            <ul className="space-y-1 text-sm font-semibold text-amber-200" role="alert">
              {warnings.map((w) => (
                <li key={w} className="flex items-start gap-1.5"><Icon name="warning" className="mt-0.5 h-4 w-4 shrink-0" /> {w}</li>
              ))}
            </ul>
          )}
          <Button size="xl" onClick={start} disabled={starting || warnings.length > 0}>
            {starting ? 'Starting…' : <><Icon name="play" className="h-4 w-4" /> Start Game</>}
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        <div className="flex flex-wrap gap-1.5">
          <Badge>{game.category}</Badge>
          <Badge>{game.durationMinutes[0]}–{game.durationMinutes[1]} min</Badge>
          <Badge>{DIFFICULTY_LABEL[game.difficulty]}</Badge>
          <Badge>{PHYSICAL_LABEL[game.physicalLevel]}</Badge>
          {game.minPlayers > 1 && <Badge>{game.minPlayers}+ players</Badge>}
          {game.supportsTV && <Badge className="border-cyan-300/30 bg-cyan-400/10 text-cyan-100"><Icon name="tv" className="h-3.5 w-3.5" /> TV ready</Badge>}
        </div>
        <p className="text-sm text-white/75">{game.description}</p>
        <div className={cn('rounded-2xl border px-3 py-2.5 text-sm', reveal.automatic ? 'border-emerald-300/30 bg-emerald-400/10' : 'border-cyan-300/30 bg-cyan-400/10')}>
          <div className="flex items-center gap-2 font-extrabold text-white">
            <Icon name={reveal.automatic ? 'eye' : 'lock'} className="h-4 w-4 shrink-0" />
            Answers: {reveal.label}
          </div>
          <p className="mt-1 text-xs leading-relaxed text-white/70">{reveal.detail}</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-black/25 px-3 py-2.5 text-sm">
          <div className="font-extrabold text-white/85">Play mode: {PLAY_MODE_INFO[settings.playMode].label}</div>
          <p className="mt-0.5 text-xs leading-relaxed text-white/55">{PLAY_MODE_INFO[settings.playMode].description} Change this in Night settings.</p>
        </div>
        {childGroup && (
          <div className="rounded-2xl border border-amber-300/30 bg-amber-400/10 px-3 py-2 text-sm font-semibold text-amber-100">
            <span className="inline-flex items-start gap-1.5"><Icon name="child" className="mt-0.5 h-4 w-4 shrink-0" /> <span>Child mode: this game will use questions and prompts for ages {CHILD_AGE_GROUP_INFO[childGroup].short}.</span></span>
          </div>
        )}

        <div className="rounded-2xl border border-white/10 bg-black/25 p-4">
          <h4 className="mb-2 text-xs font-extrabold tracking-[0.2em] text-white/55 uppercase">How to play</h4>
          <ol className="list-decimal space-y-1.5 pl-5 text-sm text-white/80">
            {game.howToPlay.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <p className="mt-3 text-sm text-white/60">
            <span className="font-bold text-white/80">Points: </span>
            {game.scoring}
          </p>
          <p className="mt-1 text-xs text-white/45">
            {game.contentCount} {game.contentLabel} available
          </p>
        </div>

        {planActive && (
          <p className="rounded-2xl border border-amber-400/25 bg-amber-400/10 p-3 text-sm text-amber-100/90">
            Starting a game by hand pauses and cancels the current smart playlist.
          </p>
        )}

        <div className="space-y-3">
          <h4 className="text-xs font-extrabold tracking-[0.2em] text-white/55 uppercase">Game setup</h4>

          {/* Rounds */}
          <div className="flex items-center justify-between gap-3">
            <span className="font-bold">{game.id === 'final-showdown' ? 'Questions' : game.id === 'telephone-charades' ? 'Chains' : 'Rounds / turns'}</span>
            <Stepper
              value={config.rounds}
              min={game.id === 'human-sculptures' ? 2 : 1}
              max={game.id === 'final-showdown' ? 3 : game.id === 'telephone-charades' ? 6 : 20}
              onChange={(v) => set({ rounds: v })}
            />
          </div>

          {/* Timer */}
          {TIMER_GAMES.includes(game.id) && (
            <div className="flex items-center justify-between gap-3">
              <span className="font-bold">{game.id === 'final-showdown' ? 'Thinking time' : 'Seconds per turn'}</span>
              <Stepper value={config.timerSeconds} min={10} max={300} step={5} suffix="s" onChange={(v) => set({ timerSeconds: v })} />
            </div>
          )}
          {game.id === 'human-sculptures' && (
            <>
              <div className="flex items-center justify-between gap-3">
                <span className="font-bold">Sculpting time</span>
                <Stepper value={config.prepSeconds} min={10} max={180} step={5} suffix="s" onChange={(v) => set({ prepSeconds: v })} />
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="font-bold">Guessing time</span>
                <Stepper value={config.guessSeconds} min={10} max={180} step={5} suffix="s" onChange={(v) => set({ guessSeconds: v })} />
              </div>
            </>
          )}
          {game.id === 'telephone-charades' && (
            <>
              <div className="flex items-center justify-between gap-3">
                <span className="font-bold">Acting time per player</span>
                <Stepper value={config.timerSeconds} min={10} max={120} step={5} suffix="s" onChange={(v) => set({ timerSeconds: v })} />
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="font-bold">Final guess time</span>
                <Stepper value={config.finalGuessSeconds} min={10} max={180} step={5} suffix="s" onChange={(v) => set({ finalGuessSeconds: v })} />
              </div>
            </>
          )}
          {NO_TIMER_GAMES.includes(game.id) && (
            <p className="text-sm text-white/55">Every prompt is a strict 5-second countdown. A team scores +2 when it names three answers in time.</p>
          )}

          {/* Quiz formats */}
          {game.id === 'quiz-night' && (
            <div>
              <div className="mb-2 font-bold">Round formats</div>
              <div className="flex flex-wrap gap-2">
                {QUIZ_FORMATS.map((f) => {
                  const on = (config.formats as string[]).includes(f.id);
                  return (
                    <button
                      key={f.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => {
                        const next = on ? (config.formats as string[]).filter((x) => x !== f.id) : [...(config.formats as string[]), f.id];
                        set({ formats: next.length > 0 ? next : [f.id] });
                      }}
                      className={cn(
                        'min-h-[2.5rem] rounded-xl border px-3 py-1.5 text-sm font-bold',
                        on ? 'border-transparent bg-gradient-to-r from-pink-500/90 to-violet-500/90' : 'border-white/15 bg-white/5 text-white/70',
                      )}
                    >
                      {on ? <Icon name="check" className="mr-1 h-3.5 w-3.5" strokeWidth={2.6} /> : ''}
                      {f.label}
                    </button>
                  );
                })}
              </div>
              <div className="mt-2">
                <Toggle
                  label="Automatic scoring"
                  description="Award points as soon as a team answers. Turn off to judge every answer yourself."
                  checked={config.autoScore !== false}
                  onChange={(v) => set({ autoScore: v })}
                />
              </div>
            </div>
          )}

          {/* Quiz category filter */}
          {game.id === 'quiz-night' && quizCategories.length > 0 && (
            <CategoryPicker
              categories={quizCategories}
              selected={config.categories as string[]}
              onToggle={(c) => toggleList('categories', c)}
              onClear={() => set({ categories: [] })}
            />
          )}
          {PICK_ONE_GAMES.includes(game.id) && pickOneCategories.length > 1 && (
            <CategoryPicker
              categories={pickOneCategories}
              selected={config.categories as string[]}
              onToggle={(c) => toggleList('categories', c)}
              onClear={() => set({ categories: [] })}
            />
          )}

          {/* Blankety modes */}
          {game.id === 'blankety-blank' && (
            <div>
              <div className="mb-2 font-bold">How do teams score?</div>
              <Segmented
                options={[
                  { value: 'majority', label: 'Match the Majority' },
                  { value: 'panel', label: 'Match the Panel' },
                  ...(verifiedCount > 0 ? [{ value: 'verified' as const, label: `Verified (${verifiedCount})` }] : []),
                ]}
                value={config.mode}
                onChange={(v) => set({ mode: v })}
              />
              <div className="mt-2 rounded-2xl border border-white/10 bg-black/25 p-3 text-sm text-white/75">
                {config.mode === 'majority' && (
                  <>
                    <p className="font-bold text-white">Everyone fills the blank. Think alike to score.</p>
                    <ol className="mt-2 list-decimal space-y-1 pl-5 text-white/70">
                      <li>Read the statement with a gap, like “The best pizza topping is ______.”</li>
                      <li>Every team secretly types one answer on the host phone. The TV only shows that they are locked in.</li>
                      <li>Reveal. Each team gets 1 point for every other team that wrote the same answer.</li>
                    </ol>
                    <p className="mt-2 text-xs text-white/55">Example: 3 teams write “cheese” and 1 writes “pizza”. The 3 matching teams each get 2 points; the odd one out gets 0.</p>
                  </>
                )}
                {config.mode === 'panel' && (
                  <>
                    <p className="font-bold text-white">Two teams per turn: one hides an answer, one tries to guess it.</p>
                    <ol className="mt-2 list-decimal space-y-1 pl-5 text-white/70">
                      <li>The panel team secretly types an answer. The other teams do not see it.</li>
                      <li>The next team (the challenger) tries to guess the panel’s exact answer.</li>
                      <li>Reveal. If the answers match, the challenger gets 2 points. If not, the panel gets 1 point.</li>
                    </ol>
                    <p className="mt-2 text-xs text-white/55">Teams take turns being the panel, so every team gets a chance to score.</p>
                  </>
                )}
                {config.mode === 'verified' && (
                  <p>
                    {verifiedCount === 0
                      ? 'No verified survey pack is loaded, so this mode cannot be used yet. Import survey questions with a real source through Content Admin. Nothing is faked.'
                      : 'Points follow the answers of an imported survey. The survey source is shown on the TV with the answers.'}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Telephone chain order */}
          {game.id === 'telephone-charades' && (
            <div>
              <div className="mb-2 font-bold">Player chain (in acting order)</div>
              <p className="mb-2 text-sm text-white/55">The first player sees the secret prompt. Each player acts it out for the next one.</p>
              <div className="space-y-1.5">
                {chainIds.map((id, i) => {
                  const p = players.find((x) => x.id === id);
                  return (
                    <div key={id} className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/25 px-3 py-2">
                      <span className="w-6 text-center text-sm font-extrabold text-cyan-300">{i + 1}</span>
                      <span className="min-w-0 flex-1 truncate font-bold">{p?.name ?? 'Player'}</span>
                      <button type="button" aria-label="Move up" onClick={() => movePlayer(i, -1)} disabled={i === 0} className="h-9 w-9 rounded-lg bg-white/10 font-black disabled:opacity-25">
                        ↑
                      </button>
                      <button type="button" aria-label="Move down" onClick={() => movePlayer(i, 1)} disabled={i === chainIds.length - 1} className="h-9 w-9 rounded-lg bg-white/10 font-black disabled:opacity-25">
                        ↓
                      </button>
                      <button type="button" aria-label="Remove from chain" onClick={() => set({ playerIds: chainIds.filter((x) => x !== id) })} className="h-9 w-9 rounded-lg bg-red-500/20 font-black text-red-200">
                        ×
                      </button>
                    </div>
                  );
                })}
              </div>
              {notInChain.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {notInChain.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => set({ playerIds: [...chainIds, p.id] })}
                      className="rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold text-white/75"
                    >
                      + {p.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

        </div>
      </div>
    </Modal>
  );
}

function CategoryPicker({
  categories,
  selected,
  onToggle,
  onClear,
}: {
  categories: string[];
  selected: string[];
  onToggle: (c: string) => void;
  onClear: () => void;
}) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="font-bold">Categories</span>
        <button type="button" onClick={onClear} className={cn('text-xs font-bold', selected.length === 0 ? 'text-cyan-300' : 'text-white/50 underline')}>
          {selected.length === 0 ? 'All categories' : 'Back to all'}
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {categories.map((c) => {
          const on = selected.includes(c);
          return (
            <button
              key={c}
              type="button"
              aria-pressed={on}
              onClick={() => onToggle(c)}
              className={cn(
                'rounded-full border px-3 py-1.5 text-xs font-bold',
                on ? 'border-cyan-300/60 bg-cyan-400/20 text-white' : 'border-white/12 bg-white/5 text-white/65',
              )}
            >
              {c}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function GameLibrary(props: LibraryProps) {
  const { games, settings } = props;
  const [filter, setFilter] = useState('all');
  const [selected, setSelected] = useState<GameLibraryEntry | null>(null);
  const [query, setQuery] = useState('');

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return games.filter((g) => {
      if (filter !== 'all' && g.category !== filter) return false;
      if (q && !`${g.name} ${g.description} ${g.category}`.toLowerCase().includes(q)) return false;
      if (settings.physical === 'low' && g.physicalLevel === 'medium') return false;
      return true;
    });
  }, [games, filter, query, settings.physical]);

  return (
    <div className="space-y-3">
      <input
        className="input"
        placeholder="Search games…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label="Search games"
      />
      <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            aria-pressed={filter === f.id}
            className={cn(
              'shrink-0 rounded-full border px-3.5 py-2 text-sm font-bold',
              filter === f.id ? 'border-transparent bg-gradient-to-r from-pink-500 to-violet-500 text-white' : 'border-white/15 bg-white/5 text-white/70',
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {shown.map((game, i) => {
          const blocked = (settings.physical === 'low' && game.physicalLevel === 'medium') || game.contentCount === 0;
          const reveal = answerRevealFor(game.id, settings.playMode);
          return (
            <Card
              key={game.id}
              className={cn('anim-rise feature-tile relative flex flex-col gap-2 overflow-hidden', i < 6 ? `delay-${Math.min(i, 4)}` : '')}
              style={{ borderColor: `${game.accent}38` }}
            >
              <div
                className="pointer-events-none absolute -top-10 -right-10 h-32 w-32 rounded-full opacity-25 blur-2xl"
                style={{ background: game.accent }}
                aria-hidden="true"
              />
              <div className="pointer-events-none absolute inset-x-5 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${game.accent}, transparent)` }} aria-hidden="true" />
              <div className="flex items-start gap-3">
                <div
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/15 text-xl text-white shadow-lg"
                  style={{ background: `linear-gradient(145deg, ${game.accent}55, ${game.accent}22)`, boxShadow: `0 6px 22px -8px ${game.accent}` }}
                  aria-hidden="true"
                >
                  <GameIcon icon={game.icon} className="h-6 w-6" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-lg leading-tight font-extrabold">{game.name}</h3>
                  <p className="text-xs font-semibold text-white/55">
                    {game.category} · {game.durationMinutes[0]}–{game.durationMinutes[1]} min · {DIFFICULTY_LABEL[game.difficulty]}
                  </p>
                </div>
              </div>
              <p className="line-clamp-2 text-sm text-white/70">{game.tagline}</p>
              <div className="flex flex-wrap items-center gap-1.5 text-[0.68rem]">
                <Badge>{game.contentCount} {game.contentLabel}</Badge>
                {game.supportsTV && <Badge className="border-cyan-300/30 bg-cyan-400/10 text-cyan-100"><Icon name="tv" className="h-3.5 w-3.5" /> TV</Badge>}
                <Badge className={reveal.automatic ? 'border-emerald-300/30 bg-emerald-400/10 text-emerald-100' : 'border-cyan-300/30 bg-cyan-400/10 text-cyan-100'}>
                  <Icon name={reveal.automatic ? 'eye' : 'lock'} className="h-3.5 w-3.5" /> {reveal.label}
                </Badge>
                {game.physicalLevel !== 'none' && <Badge><Icon name="users" className="h-3.5 w-3.5" /> {PHYSICAL_LABEL[game.physicalLevel]}</Badge>}
              </div>
              <Button className="mt-1 w-full" variant={blocked ? 'secondary' : 'primary'} disabled={blocked} onClick={() => setSelected(game)}>
                {game.contentCount === 0 ? 'No content yet' : blocked ? 'Blocked by preferences' : <><Icon name="play" className="h-4 w-4" /> Set up & play</>}
              </Button>
            </Card>
          );
        })}
      </div>
      {shown.length === 0 && <p className="py-8 text-center text-sm text-white/50">No games match your filters.</p>}

      {selected && <GameConfigSheet key={selected.id} {...props} game={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
