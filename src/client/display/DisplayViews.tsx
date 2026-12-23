import { useEffect, useRef, useState, type ReactNode } from 'react';
import type {
  BlanketyView,
  CategoriesView,
  CharadeView,
  ChoiceQuizView,
  FinalShowdownView,
  FiveSecondView,
  PublicGameEnvelope,
  PublicState,
  PublicTeam,
  TelephoneView,
  TimerState,
} from '../../shared/types';
import { formatClock, useCountdown } from '../lib/useCountdown';
import { useTimerSounds } from '../lib/useTimerSounds';
import { Confetti, TeamDot, cn } from '../components/ui';
import { QrCode, joinUrl, prettyAddress } from '../components/QrCode';
import { HeliosBrand, HeliosSun } from '../components/Helios';
import { GameIcon, Icon } from '../components/Icon';
import { PlayerAvatar, PublicPlayerRows, RankBadge } from '../components/Leaderboard';

// ---------------------------------------------------------------------------
// Shared TV pieces
// ---------------------------------------------------------------------------
export function TvTimer({ timer, offset, size = 'lg', silent = false }: { timer: TimerState; offset: number; size?: 'md' | 'lg'; silent?: boolean }) {
  const cd = useCountdown(timer, offset);
  useTimerSounds(timer, cd, !silent);

  if (!timer || timer.status === 'idle') return null;
  const paused = timer.status === 'paused';
  const urgent = timer.status === 'running' && cd.seconds <= 5;
  const R = 52;
  const C = 2 * Math.PI * R;
  const color = paused ? '#F59E0B' : urgent ? '#FB7185' : '#22D3EE';
  return (
    <div
      className={cn('relative shrink-0', size === 'md' ? 'w-32 sm:w-36' : 'w-40 sm:w-52')}
      role="timer"
      aria-label={`${timer.label ?? 'Timer'}: ${cd.seconds} seconds remaining`}
    >
      <div className="relative aspect-square w-full">
        <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden="true">
          <circle cx="60" cy="60" r={R} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="9" />
          <circle
            cx="60"
            cy="60"
            r={R}
            fill="none"
            stroke={color}
            strokeWidth="9"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - Math.max(0, Math.min(1, cd.progress)))}
            style={{ transition: 'stroke-dashoffset 0.2s linear' }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className={cn('tv-title tabular-nums', urgent ? 'text-rose-300' : paused ? 'text-amber-200' : 'text-white', size === 'md' ? 'text-3xl' : 'text-4xl sm:text-5xl')}>
            {paused ? <span className="text-2xl">Paused</span> : formatClock(cd.seconds)}
          </span>
          {timer.label && (
            <span className="mt-0.5 max-w-[90%] truncate text-[0.55rem] font-extrabold tracking-[0.2em] text-white/45 uppercase">
              {paused ? 'Paused' : cd.expired ? "Time's up" : timer.label}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function AnimatedScore({ value, className }: { value: number; className?: string }) {
  const prev = useRef(value);
  const [bump, setBump] = useState(0);
  useEffect(() => {
    if (prev.current !== value) {
      prev.current = value;
      setBump((b) => b + 1);
    }
  }, [value]);
  return (
    <span key={bump} className={cn('inline-block tabular-nums', bump > 0 && 'anim-bump', className)}>
      {value}
    </span>
  );
}

export function TvChip({ children, className, style }: { children: ReactNode; className?: string; style?: React.CSSProperties }) {
  return (
    <span
      style={style}
      className={cn('inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/8 px-3.5 py-1.5 text-xs font-extrabold tracking-[0.14em] text-white/85 uppercase sm:text-sm', className)}
    >
      {children}
    </span>
  );
}

function TeamChip({ team, label, className }: { team: PublicTeam; label?: string; className?: string }) {
  return (
    <span
      className={cn('inline-flex items-center gap-2.5 rounded-full border-2 px-3 py-1.5 text-base font-extrabold sm:text-xl', className)}
      style={{ borderColor: `${team.color}aa`, background: `${team.color}22` }}
    >
      <TeamDot color={team.color} icon={team.icon} size="sm" />
      <span className="max-w-[16rem] truncate">{team.name}</span>
      {label && <span className="text-xs font-bold tracking-wider text-white/60 uppercase">{label}</span>}
    </span>
  );
}

function ScoreTicker({ state }: { state: PublicState }) {
  const teams = [...state.teams].sort((a, b) => a.position - b.position);
  const topPlayer = (state.players ?? []).find((p) => p.points > 0);
  if (teams.length === 0 && !topPlayer) return null;
  const championship = state.scoringMode === 'championship';
  return (
    <div className="mt-[2vh] flex flex-wrap items-center justify-center gap-2.5 sm:gap-3" aria-label="Scoreboard">
      {teams.map((t) => (
        <div
          key={t.id}
          className={cn(
            'flex items-center gap-2.5 rounded-2xl border px-3 py-1.5 sm:px-4 sm:py-2',
            t.active ? 'border-white/60 bg-white/12 shadow-lg' : t.position === 1 ? 'border-amber-300/40 bg-amber-400/8' : 'border-white/10 bg-white/4',
          )}
        >
          {t.position === 1 ? <RankBadge position={1} size="sm" inactive={(championship ? t.championshipScore : t.totalScore) === 0} /> : <span className="w-6 text-center text-sm font-black text-white/40">{t.position}</span>}
          <TeamDot color={t.color} icon={t.icon} size="sm" />
          <span className="max-w-[10rem] truncate text-base font-extrabold sm:text-xl">{t.name}</span>
          <AnimatedScore value={championship ? t.championshipScore : t.totalScore} className={cn('text-xl font-black sm:text-2xl', t.active ? 'text-amber-200' : 'text-white')} />
          {championship && <span className="text-xs font-bold text-white/40 sm:text-sm">{t.totalScore}</span>}
        </div>
      ))}
      {topPlayer && (
        <div className="flex items-center gap-2 rounded-2xl border border-amber-300/40 bg-amber-400/12 px-3 py-1.5 sm:px-4 sm:py-2" aria-label="Top player">
          <Icon name="crown" className="h-4 w-4 text-amber-300" />
          <PlayerAvatar name={topPlayer.name} color={topPlayer.teamColor} icon={topPlayer.teamIcon} size="sm" />
          <span className="max-w-[9rem] truncate text-sm font-extrabold text-amber-100 sm:text-lg">{topPlayer.name}</span>
          <span className="text-base font-black text-amber-200 tabular-nums sm:text-xl">{topPlayer.points}</span>
          <span className="hidden text-[0.6rem] font-bold tracking-wide text-amber-100/60 uppercase sm:inline">pts</span>
        </div>
      )}
    </div>
  );
}

function TvIntro({ game, view }: { game: PublicGameEnvelope; view: PublicQuizAnyView }) {
  const anyView = view as any;
  const instructions: string[] = anyView.intro?.rules ?? anyView.instructions ?? [];
  const scoring: string | undefined = anyView.intro?.scoring;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-[3vh] py-[3vh] text-center">
      <div className="anim-float flex h-[16vh] w-[16vh] items-center justify-center rounded-[2rem] border border-white/20 bg-gradient-to-br from-pink-500/30 via-violet-600/30 to-cyan-500/30 text-amber-100 shadow-2xl shadow-violet-800/40" aria-hidden="true">
        <GameIcon icon={game.icon} className="h-[8.5vh] w-[8.5vh]" />
      </div>
      <div>
        <div className="text-sm font-extrabold tracking-[0.35em] text-cyan-200 uppercase sm:text-lg">Next up</div>
        <h1 className="tv-title mt-1 text-5xl sm:text-6xl xl:text-7xl">{game.name}</h1>
      </div>
      {instructions.length > 0 && (
        <ol className="grid max-w-5xl gap-2.5 text-left sm:grid-cols-2">
          {instructions.slice(0, 6).map((line, i) => (
            <li key={line} className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-lg text-white/85 sm:text-xl">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-pink-500 to-violet-500 text-sm font-black">{i + 1}</span>
              {line}
            </li>
          ))}
        </ol>
      )}
      {scoring && <p className="flex max-w-3xl items-center gap-2 text-base font-bold text-amber-200 sm:text-xl"><Icon name="trophy" className="h-5 w-5 shrink-0" /> {scoring}</p>}
      <p className="anim-pulse-soft text-sm font-extrabold tracking-[0.3em] text-white/55 uppercase sm:text-base">Get ready — the host starts the game</p>
    </div>
  );
}

type PublicQuizAnyView = PublicGameEnvelope['view'];

function blankify(text: string): ReactNode[] {
  const parts = text.split(/_{2,}/g);
  const out: ReactNode[] = [];
  parts.forEach((part, i) => {
    out.push(<span key={`t-${i}`}>{part}</span>);
    if (i < parts.length - 1) {
      out.push(<span key={`b-${i}`} className="mx-1 inline-block h-[0.8em] w-[3.2em] rounded-lg border-b-4 border-pink-400 bg-pink-400/10 align-baseline" aria-label="blank" />);
    }
  });
  return out;
}

// ---------------------------------------------------------------------------
// Welcome screen (no game running)
// ---------------------------------------------------------------------------
export function WelcomeTv({ state, joinCode }: { state: PublicState; joinCode?: string }) {
  const teams = [...state.teams].sort((a, b) => a.position - b.position);
  const championship = state.scoringMode === 'championship';
  const url = joinCode ? joinUrl(joinCode) : null;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-[2.4vh] py-[1.5vh] text-center">
      <div>
        <div className="text-sm font-extrabold tracking-[0.4em] text-cyan-200 uppercase sm:text-lg">{state.name}</div>
        <h1 className="neon-title tv-title mt-2 text-5xl sm:text-7xl xl:text-8xl">WELCOME TO GAME NIGHT!</h1>
        <p className="mt-2 text-lg font-bold text-white/70 sm:text-2xl">One Phone. One Screen. Endless Fun.</p>
        <div className="mt-3 flex justify-center">
          <HeliosBrand />
        </div>
      </div>

      {url && joinCode && (
        <div className="glass flex items-center gap-4 rounded-3xl border-cyan-300/35 px-5 py-3 text-left">
          <QrCode text={url} size={120} alt="QR code to join this Game Night on your phone" className="shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[0.7rem] font-extrabold tracking-[0.24em] text-cyan-200 uppercase sm:text-sm">
              <Icon name="phone" className="h-4 w-4" /> Players: join on your phone
            </div>
            <div className="mt-1 font-mono text-xl font-black break-all text-white sm:text-3xl">{prettyAddress(url)}</div>
            <div className="mt-1 text-xs text-white/65 sm:text-base">
              Scan the code, or type the link. Session code: <span className="font-mono font-black text-pink-200">{joinCode}</span>
            </div>
          </div>
        </div>
      )}

      {teams.length > 0 ? (
        <div
          className={cn(
            'grid w-full gap-3 sm:gap-4',
            teams.length === 1
              ? 'mx-auto max-w-sm grid-cols-1'
              : teams.length === 2
                ? 'mx-auto max-w-3xl grid-cols-1 sm:grid-cols-2'
                : 'max-w-6xl grid-cols-2 lg:grid-cols-4',
          )}
        >
          {teams.map((t, i) => (
            <div
              key={t.id}
              className={cn('anim-pop glass relative overflow-hidden rounded-3xl p-4 text-left sm:p-5', i < 4 && `delay-${i + 1}`)}
              style={{ borderColor: `${t.color}55` }}
            >
              <div className="pointer-events-none absolute -top-10 -right-10 h-28 w-28 rounded-full opacity-30 blur-2xl" style={{ background: t.color }} aria-hidden="true" />
              <div className="absolute top-3 right-3">
                <RankBadge position={t.position} size="sm" inactive={(championship ? t.championshipScore : t.totalScore) === 0} />
              </div>
              <div className="flex items-center gap-3 pr-6">
                <TeamDot color={t.color} icon={t.icon} size="lg" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xl font-black sm:text-2xl">{t.name}</div>
                  <div className="truncate text-xs text-white/55 sm:text-sm">{t.playerNames.length > 0 ? t.playerNames.join(', ') : 'Team'}</div>
                </div>
              </div>
              <div className="mt-3 flex items-end justify-between">
                <span className="text-xs font-bold tracking-widest text-white/45 uppercase">{championship ? 'Championship' : 'Points'}</span>
                <AnimatedScore value={championship ? t.championshipScore : t.totalScore} className="text-4xl font-black sm:text-5xl" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="glass anim-pulse-soft rounded-3xl px-8 py-6 text-xl font-bold text-white/70 sm:text-2xl">The host is setting up the teams…</div>
      )}

      {(state.players ?? []).some((p) => p.points > 0) && (
        <div className="w-full max-w-5xl rounded-3xl border border-amber-300/25 bg-black/25 p-3 text-left sm:p-4">
          <div className="mb-2 flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-xs font-extrabold tracking-[0.22em] text-amber-200 uppercase sm:text-sm">
              <Icon name="crown" className="h-4 w-4" /> Top players
            </span>
            <span className="text-[0.65rem] font-bold tracking-wide text-white/40 uppercase sm:text-xs">Personal bonus points</span>
          </div>
          <PublicPlayerRows
            players={state.players.filter((p) => p.points > 0)}
            limit={6}
            className="grid gap-2 sm:grid-cols-2"
            rowClassName="py-1.5"
          />
        </div>
      )}

      {state.gameHistory.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="text-xs font-extrabold tracking-[0.25em] text-white/40 uppercase">Played tonight</span>
          {state.gameHistory.map((h, i) => (
            <TvChip key={`${h.gameId}-${i}`}>
              <GameIcon icon={h.icon} className="h-4 w-4" /> {h.gameName}
            </TvChip>
          ))}
        </div>
      )}

      <div className="mt-[1vh] flex flex-wrap items-center justify-center gap-3">
        <TvChip className="border-pink-300/40 bg-pink-500/15 text-pink-100"><Icon name="phone" className="h-4 w-4" /> Host phone has the controls</TvChip>
        <TvChip className="border-cyan-300/40 bg-cyan-400/10 text-cyan-100"><Icon name="gamepad" className="h-4 w-4" /> Pick a game to begin</TvChip>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Champion screen (night ended)
// ---------------------------------------------------------------------------
export function ChampionTv({ state }: { state: PublicState }) {
  const teams = [...state.teams].sort((a, b) => a.position - b.position);
  const championIds = state.champion?.teamIds ?? [];
  const winners = teams.filter((t) => championIds.includes(t.id));
  const decidedBy = state.champion?.decidedBy ?? state.scoringMode;
  return (
    <>
      <Confetti count={90} />
      <div className="flex flex-1 flex-col items-center justify-center gap-[2.5vh] py-[2vh] text-center">
        <div className="anim-float flex h-[16vh] w-[16vh] items-center justify-center rounded-[2.2rem] border border-amber-300/40 bg-gradient-to-br from-amber-400/30 via-pink-500/15 to-violet-600/20 text-amber-200 shadow-2xl shadow-amber-500/20" aria-hidden="true">
          <Icon name="trophy" className="h-[9vh] w-[9vh]" strokeWidth={1.7} />
        </div>
        <div>
          <div className="text-sm font-extrabold tracking-[0.45em] text-amber-200 uppercase sm:text-xl">Tonight's Game Night</div>
          <h1 className="neon-title tv-title mt-2 text-6xl sm:text-7xl xl:text-8xl">CHAMPIONS!</h1>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-4">
          {winners.length === 0 && <div className="text-2xl font-bold text-white/70">No points were scored tonight — everyone wins!</div>}
          {winners.map((t) => (
            <div key={t.id} className="anim-pop glass-strong flex items-center gap-4 rounded-[2rem] border-2 px-6 py-4 shadow-2xl" style={{ borderColor: t.color, boxShadow: `0 0 60px -12px ${t.color}` }}>
              <TeamDot color={t.color} icon={t.icon} size="lg" />
              <div className="text-left">
                <div className="text-3xl font-black sm:text-5xl">{t.name}</div>
                <div className="text-sm font-bold text-white/65 sm:text-lg">
                  {decidedBy === 'championship' ? `${t.championshipScore} championship pts · ${t.totalScore} native pts` : `${t.totalScore} points`}
                </div>
              </div>
            </div>
          ))}
        </div>
        {teams.length > 0 && (
          <div className="flex w-full max-w-5xl flex-wrap items-stretch justify-center gap-2.5">
            {teams.map((t, i) => (
              <div
                key={t.id}
                className={cn('flex min-w-[11rem] flex-1 items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left', championIds.includes(t.id) ? 'border-amber-300/60 bg-amber-400/12' : 'border-white/10 bg-white/5')}
              >
                <span className="text-lg font-black text-white/40">{i + 1}</span>
                <TeamDot color={t.color} icon={t.icon} size="sm" />
                <span className="min-w-0 flex-1 truncate text-lg font-extrabold sm:text-xl">{t.name}</span>
                <span className="text-xl font-black tabular-nums sm:text-2xl">{state.scoringMode === 'championship' ? t.championshipScore : t.totalScore}</span>
              </div>
            ))}
          </div>
        )}
        {(state.players ?? []).some((p) => p.points > 0) && (
          <div className="w-full max-w-4xl text-left">
            <div className="mb-2 text-center text-xs font-extrabold tracking-[0.3em] text-amber-200 uppercase sm:text-sm">Player leaderboard</div>
            <PublicPlayerRows
              players={state.players.filter((p) => p.points > 0)}
              limit={4}
              className="grid gap-2 sm:grid-cols-2"
              rowClassName="py-1.5"
            />
          </div>
        )}
        <p className="flex items-center justify-center gap-2 text-sm font-bold tracking-[0.28em] text-white/45 uppercase sm:text-base">
          <HeliosSun size={18} /> Thanks for playing · A Helios production
        </p>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Podium (a game just finished)
// ---------------------------------------------------------------------------
export function PodiumTv({ state, game }: { state: PublicState; game: PublicGameEnvelope }) {
  const result = game.result;
  const teams = [...state.teams].sort((a, b) => (result?.roundPoints[b.id] ?? 0) - (result?.roundPoints[a.id] ?? 0) || a.position - b.position);
  const winners = teams.filter((t) => (result?.winnerTeamIds ?? []).includes(t.id));
  const championship = state.scoringMode === 'championship';
  return (
    <>
      <Confetti count={70} />
      <div className="flex flex-1 flex-col items-center justify-center gap-[2vh] py-[2vh] text-center">
        <div>
          <div className="flex items-center justify-center gap-2 text-sm font-extrabold tracking-[0.4em] text-cyan-200 uppercase sm:text-lg"><GameIcon icon={game.icon} className="h-5 w-5" /> {game.name} · complete</div>
          <h1 className="tv-title mt-2 text-5xl sm:text-6xl xl:text-7xl">
            {winners.length > 1 ? 'JOINT WINNERS!' : winners.length === 1 ? 'ROUND WINNER!' : 'GAME OVER!'}
          </h1>
        </div>
        {winners.length > 0 && (
          <div className="flex flex-wrap justify-center gap-3">
            {winners.map((t) => (
              <div key={t.id} className="anim-pop glass-strong flex items-center gap-3 rounded-3xl border-2 px-5 py-3" style={{ borderColor: t.color, boxShadow: `0 0 45px -12px ${t.color}` }}>
                <TeamDot color={t.color} icon={t.icon} size="lg" />
                <span className="text-3xl font-black sm:text-4xl">{t.name}</span>
              </div>
            ))}
          </div>
        )}
        <div className="grid w-full max-w-5xl gap-2 sm:grid-cols-2">
          {teams.map((t, i) => (
            <div key={t.id} className={cn('flex items-center gap-3 rounded-2xl border px-4 py-2.5 text-left', (result?.roundPoints[t.id] ?? 0) > 0 ? 'border-white/20 bg-white/8' : 'border-white/8 bg-white/3 opacity-70')}>
              <span className="w-6 text-center text-lg font-black text-white/40">{i + 1}</span>
              <TeamDot color={t.color} icon={t.icon} size="sm" />
              <span className="min-w-0 flex-1 truncate text-lg font-extrabold sm:text-xl">{t.name}</span>
              <span className="text-right">
                <span className="block text-xl font-black text-emerald-300 tabular-nums sm:text-2xl">+{result?.roundPoints[t.id] ?? 0}</span>
                {championship && <span className="block text-xs font-bold text-amber-200 sm:text-sm">+{result?.championshipPoints[t.id] ?? 0} championship</span>}
              </span>
            </div>
          ))}
        </div>
        {state.plan?.nextGameName && <p className="anim-pulse-soft text-base font-extrabold tracking-[0.2em] text-white/60 uppercase sm:text-xl">Up next: {state.plan.nextGameName}</p>}
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Quiz Night / pick-one quiz games
// ---------------------------------------------------------------------------
export function QuizTv({ state, game, view, offset }: { state: PublicState; game: PublicGameEnvelope; view: ChoiceQuizView; offset: number }) {
  if (game.phase === 'intro') return <TvIntro game={game} view={view} />;
  const revealed = !!view.revealed;
  const formatKind = view.formatKind ?? 'choice';
  const activeTeam = state.teams.find((t) => t.id === game.activeTeamId);
  const awardedTeam = view.awardedTeamId ? state.teams.find((t) => t.id === view.awardedTeamId) : undefined;
  const winnerName = view.awardedPlayerName ?? awardedTeam?.name ?? activeTeam?.name ?? 'Team';
  const answer = view.correctAnswer ?? '';
  const answerChoiceIndex = formatKind === 'choice' && view.choices ? view.choices.findIndex((choice) => choice === answer) : -1;
  const answerDisplay = answerChoiceIndex >= 0 ? `${String.fromCharCode(65 + answerChoiceIndex)}. ${answer}` : answer;
  const longPrompt = (view.prompt ?? '').length > 95;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <TvChip className="border-cyan-300/40 bg-cyan-400/15 text-cyan-100">{view.formatLabel ?? 'Question'}</TvChip>
          {view.category && <TvChip>{view.category}</TvChip>}
          {activeTeam && <TeamChip team={activeTeam} label="is up" />}
        </div>
        <TvTimer timer={game.timer} offset={offset} size="md" />
      </div>

      <div className="flex flex-1 flex-col justify-center gap-[2.5vh] py-[2vh]">
        {view.prompt && <h1 className={cn('tv-title text-center', longPrompt ? 'text-3xl sm:text-4xl xl:text-5xl' : 'text-4xl sm:text-5xl xl:text-6xl')}>{view.prompt}</h1>}
        {view.media?.type === 'image' && view.media.url && (
          <div className="anim-pop mx-auto flex w-full justify-center">
            <img
              src={view.media.url}
              alt={view.media.alt || 'Picture clue'}
              className="max-h-[30vh] w-auto max-w-full rounded-[1.75rem] border-2 border-white/20 bg-white/5 object-contain shadow-[0_18px_60px_-24px_rgba(56,189,248,0.9)]"
            />
          </div>
        )}

        {/* CHOICE */}
        {formatKind === 'choice' && view.choices && (
          <div className={cn('grid gap-3 sm:gap-4', view.choices.length <= 2 ? 'mx-auto w-full max-w-4xl grid-cols-2' : 'grid-cols-1 sm:grid-cols-2')}>
            {view.choices.map((choice, i) => {
              const isCorrect = revealed && choice === answer;
              return (
                <div
                  key={choice}
                  className={cn(
                    'anim-pop flex items-center gap-3 rounded-2xl border-2 px-4 py-3 text-xl font-extrabold transition-all sm:gap-4 sm:px-5 sm:py-4 sm:text-2xl xl:text-3xl',
                    isCorrect
                      ? 'scale-[1.03] border-emerald-300 bg-emerald-500/25 text-white shadow-[0_0_50px_-8px_rgba(34,197,94,0.75)]'
                      : revealed
                        ? 'border-white/8 bg-white/3 text-white/25'
                        : 'border-white/15 bg-white/6 text-white',
                    i < 4 && `delay-${i + 1}`,
                  )}
                >
                  <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-base font-black sm:h-11 sm:w-11 sm:text-xl', isCorrect ? 'bg-emerald-400 text-emerald-950' : 'bg-white/12 text-white/70')}>
                    {String.fromCharCode(65 + i)}
                  </span>
                  <span className="min-w-0 flex-1">{choice}</span>
                  {isCorrect && <Icon name="check" className="h-6 w-6 shrink-0 sm:h-8 sm:w-8" strokeWidth={2.6} />}
                </div>
              );
            })}
          </div>
        )}

        {/* CLUES (Who Am I?) */}
        {formatKind === 'clues' && (
          <div className="mx-auto w-full max-w-4xl space-y-2.5">
            {(view.clues ?? []).map((clue, i) => (
              <div key={i} className="anim-pop flex items-start gap-3 rounded-2xl border border-white/12 bg-white/6 px-4 py-3 text-lg text-white/90 sm:text-2xl">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cyan-400/25 text-sm font-black text-cyan-100 sm:h-10 sm:w-10 sm:text-base">{i + 1}</span>
                <span>{clue}</span>
              </div>
            ))}
            {!revealed && <p className="anim-pulse-soft pt-1 text-center text-sm font-extrabold tracking-[0.25em] text-white/45 uppercase sm:text-base">More clues = fewer points. Guess early!</p>}
          </div>
        )}

        {/* CLOSEST */}
        {formatKind === 'closest' && !revealed && (
          <div className="mx-auto w-full max-w-4xl text-center">
            {view.note && <p className="text-lg font-bold text-white/65 sm:text-2xl">{view.note}</p>}
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {state.teams
                .filter((t) => (view.submittedTeamIds ?? []).includes(t.id))
                .map((t) => (
                  <TeamChip key={t.id} team={t} label="locked in" className="anim-pop" />
                ))}
            </div>
          </div>
        )}
        {formatKind === 'closest' && revealed && (
          <div className="mx-auto w-full max-w-4xl space-y-4 text-center">
            <div className="anim-pop rounded-3xl border-2 border-emerald-300/60 bg-emerald-500/15 p-5">
              <div className="text-xs font-extrabold tracking-[0.3em] text-emerald-200 uppercase sm:text-base">The answer</div>
              <div className="tv-title mt-1 text-6xl tabular-nums sm:text-7xl">
                {view.numericAnswer} <span className="text-2xl font-bold text-white/70 sm:text-4xl">{view.unit ?? ''}</span>
              </div>
            </div>
            <div className="flex flex-wrap justify-center gap-2.5">
              {(view.guesses ?? []).map((g) => {
                const team = state.teams.find((t) => t.id === g.teamId);
                if (!team) return null;
                const closest = (view.closestTeamIds ?? []).includes(g.teamId);
                return (
                  <div key={g.teamId} className={cn('flex items-center gap-2.5 rounded-2xl border-2 px-4 py-2.5 text-lg font-extrabold sm:text-2xl', closest ? 'anim-pop border-emerald-300 bg-emerald-500/20' : 'border-white/10 bg-white/4 opacity-70')}>
                    <TeamDot color={team.color} icon={team.icon} size="sm" />
                    <span className="max-w-[10rem] truncate">{team.name}</span>
                    <span className="tabular-nums">{g.value}</span>
                    {closest && <span className="inline-flex items-center gap-1 text-sm font-black text-emerald-300"><Icon name="trophy" className="h-4 w-4" /> CLOSEST</span>}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Revealed answer (non-closest) */}
        {revealed && formatKind !== 'closest' && (
          <div className="anim-pop mx-auto w-full max-w-4xl space-y-3 text-center">
            <div className="rounded-3xl border-2 border-emerald-300/60 bg-emerald-500/15 px-5 py-4 shadow-[0_0_60px_-14px_rgba(34,197,94,0.8)]">
              <div className="text-xs font-extrabold tracking-[0.3em] text-emerald-200 uppercase sm:text-base">The answer is</div>
              <div className="tv-title mt-1 text-4xl sm:text-5xl xl:text-6xl">{answerDisplay}</div>
            </div>
            {view.explanation && <p className="mx-auto max-w-3xl text-base text-white/70 sm:text-xl">{view.explanation}</p>}
            {view.skipped && !view.verdict && <p className="text-base font-bold text-white/50 sm:text-lg">No one got it right — no points this round.</p>}
            {view.verdict === 'correct' && <p className="inline-flex items-center gap-2 text-xl font-black text-emerald-300 sm:text-2xl"><Icon name="check" className="h-7 w-7" strokeWidth={2.6} /> {winnerName} scores{view.awarded ? ` +${view.awarded}` : ''}!</p>}
            {view.verdict === 'wrong' && <p className="inline-flex items-center gap-2 text-xl font-black text-rose-300 sm:text-2xl"><Icon name="x" className="h-7 w-7" strokeWidth={2.6} /> Not this time, {activeTeam?.name ?? 'team'}.</p>}
            {view.awaitingAssignment && <p className="anim-pulse-soft text-base font-extrabold tracking-wide text-cyan-200 sm:text-xl">Who got it right? The host is awarding points to {activeTeam?.name ?? 'the team that was asked'}.</p>}
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Charades family
// ---------------------------------------------------------------------------
export function CharadeTv({ state, game, view, offset }: { state: PublicState; game: PublicGameEnvelope; view: CharadeView; offset: number }) {
  if (game.phase === 'intro' || view.stage === 'intro') return <TvIntro game={game} view={view} />;
  const team = state.teams.find((t) => t.id === view.teamId);
  const variant = view.variant;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <TvChip className="border-pink-300/40 bg-pink-500/15 text-pink-100">{variant === 'reverse-charades' ? 'Reverse Charades' : variant === 'christmas-charades' ? 'Christmas Charades' : variant === 'sound-effects-charades' ? 'Sound Effects Charades' : 'Human Sculptures'}</TvChip>
          {team && <TeamChip team={team} />}
          {view.variation && <TvChip className="border-amber-300/40 bg-amber-400/15 text-amber-100">Variation: {view.variation}</TvChip>}
        </div>
        {view.stage !== 'handoff' && view.stage !== 'result' && <TvTimer timer={game.timer} offset={offset} />}
      </div>

      <div className="flex flex-1 flex-col items-center justify-center gap-[2.5vh] py-[2vh] text-center">
        {view.stage === 'handoff' && (
          <>
            <div className="anim-float flex h-[17vh] w-[17vh] items-center justify-center rounded-[2.2rem] border border-pink-300/30 bg-gradient-to-br from-pink-500/25 via-violet-600/20 to-cyan-500/15 text-amber-100 shadow-2xl shadow-violet-800/30" aria-hidden="true">
              <Icon name="eyeOff" className="h-[9vh] w-[9vh]" strokeWidth={1.6} />
            </div>
            <h1 className="tv-title text-5xl sm:text-6xl xl:text-7xl">{team?.name ?? 'Team'}, get ready…</h1>
            <p className="text-xl font-bold text-white/65 sm:text-2xl">
              {variant === 'human-sculptures' ? 'The sculpting team is planning their pose.' : variant === 'sound-effects-charades' ? 'The performer is checking the secret sound.' : variant === 'christmas-charades' ? 'The acting team is checking the secret Christmas prompt.' : 'The acting team is checking the secret prompt.'}
            </p>
            <p className="anim-pulse-soft text-sm font-extrabold tracking-[0.3em] text-white/40 uppercase sm:text-base">No secrets on the big screen</p>
          </>
        )}

        {view.stage === 'acting' && (
          <>
            <h1 className="tv-title text-6xl sm:text-7xl xl:text-8xl">{view.message ?? 'Act it out!'}</h1>
            <div className="flex flex-wrap items-center justify-center gap-5">
              <TvTimer timer={game.timer} offset={offset} />
              <div className="rounded-3xl border-2 border-emerald-300/50 bg-emerald-500/12 px-6 py-4">
                <div className="text-xs font-extrabold tracking-[0.3em] text-emerald-200 uppercase sm:text-base">Correct guesses</div>
                <div className="tv-title text-6xl text-emerald-300 tabular-nums sm:text-7xl">{view.correctCount ?? 0}</div>
              </div>
            </div>
            {view.variation && <p className="text-lg font-bold text-amber-200 sm:text-xl">Rule: {view.variation}</p>}
            <p className="text-base text-white/50 sm:text-lg">The secret prompt stays hidden until the host ends the turn.</p>
          </>
        )}

        {view.stage === 'prep' && (
          <>
            <h1 className="tv-title flex items-center justify-center gap-3 text-5xl sm:text-6xl xl:text-7xl"><Icon name="statue" className="h-[0.85em] w-[0.85em]" /> SCULPTING TIME!</h1>
            <TvTimer timer={game.timer} offset={offset} />
            <p className="text-xl font-bold text-white/65 sm:text-2xl">Hold that pose. Freeze when time runs out.</p>
          </>
        )}

        {view.stage === 'guess' && (
          <>
            <h1 className="tv-title text-5xl sm:text-6xl xl:text-7xl">GUESS THE SCULPTURE!</h1>
            <TvTimer timer={game.timer} offset={offset} />
            <p className="text-xl font-bold text-white/65 sm:text-2xl">No moving, sculptors. Other teams, shout it out!</p>
          </>
        )}

        {view.stage === 'result' && (
          <>
            <div className="text-sm font-extrabold tracking-[0.35em] text-cyan-200 uppercase sm:text-lg">The secret prompt was</div>
            <div className="anim-pop tv-title max-w-5xl rounded-[2rem] border-2 border-pink-400/50 bg-pink-500/12 px-6 py-5 text-4xl sm:text-5xl xl:text-6xl" style={{ boxShadow: '0 0 70px -16px rgba(236,72,153,0.8)' }}>
              {view.revealedPrompt}
            </div>
            {view.correct ? (
              <div className="anim-pop text-2xl font-black text-emerald-300 sm:text-3xl">
                <Icon name="check" className="inline-block h-6 w-6 align-[-0.12em] sm:h-7 sm:w-7" strokeWidth={2.6} /> {team?.name ?? 'Team'} scores +{view.points ?? 0}!
                {variant === 'human-sculptures' && view.guessedByTeamId && (
                  <div className="mt-1 text-lg font-bold text-white/75 sm:text-xl">+1 also goes to {state.teams.find((t) => t.id === view.guessedByTeamId)?.name ?? 'the guessing team'}</div>
                )}
              </div>
            ) : (
              <div className="text-xl font-bold text-white/55 sm:text-2xl">No points this time</div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Telephone Charades
// ---------------------------------------------------------------------------
export function TelephoneTv({ game, view, offset }: { state: PublicState; game: PublicGameEnvelope; view: TelephoneView; offset: number }) {
  if (game.phase === 'intro' || view.stage === 'intro') return <TvIntro game={game} view={view} />;
  const chain = view.players.map((p) => p.name);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <TvChip className="border-pink-300/40 bg-pink-500/15 text-pink-100"><Icon name="phoneHandset" className="h-4 w-4" /> Telephone Charades</TvChip>
        {(view.stage === 'acting' || view.stage === 'final-guess') && <TvTimer timer={game.timer} offset={offset} />}
      </div>

      <div className="flex flex-1 flex-col items-center justify-center gap-[2.5vh] py-[2vh] text-center">
        {view.stage === 'handoff' && (
          <>
            <div className="anim-float flex h-[17vh] w-[17vh] items-center justify-center rounded-[2.2rem] border border-pink-300/30 bg-gradient-to-br from-pink-500/25 via-violet-600/20 to-cyan-500/15 text-amber-100 shadow-2xl shadow-violet-800/30" aria-hidden="true">
              <Icon name="phoneHandset" className="h-[9vh] w-[9vh]" strokeWidth={1.6} />
            </div>
            <h1 className="tv-title text-5xl sm:text-6xl xl:text-7xl">Pass the phone to {chain[0] ?? 'the first player'}</h1>
            <p className="text-xl font-bold text-white/65 sm:text-2xl">Only they can see the secret prompt. Everyone else: look away!</p>
          </>
        )}

        {view.stage === 'acting' && (
          <>
            <div className="text-sm font-extrabold tracking-[0.35em] text-cyan-200 uppercase sm:text-lg">
              {chain.length} players · {view.totalActors} performances
            </div>
            <h1 className="tv-title text-5xl sm:text-6xl xl:text-7xl">
              {view.actorName} <span className="text-white/45">acts for</span> {view.receiverName}
            </h1>
            <p className="text-lg font-bold text-white/60 sm:text-2xl">Watch closely — act what you saw for the next person!</p>
          </>
        )}

        {view.stage === 'final-guess' && (
          <>
            <div className="anim-float flex h-[17vh] w-[17vh] items-center justify-center rounded-[2.2rem] border border-amber-300/30 bg-gradient-to-br from-amber-400/20 via-pink-500/20 to-violet-600/20 text-amber-100 shadow-2xl shadow-violet-800/30" aria-hidden="true">
              <Icon name="mic" className="h-[9vh] w-[9vh]" strokeWidth={1.7} />
            </div>
            <h1 className="tv-title text-5xl sm:text-6xl xl:text-7xl">{view.finalPlayerName}, what was the original prompt?</h1>
            <p className="text-xl font-bold text-white/65 sm:text-2xl">Say it out loud. The host will reveal the truth.</p>
          </>
        )}

        {view.stage === 'result' && (
          <>
            <div className="text-sm font-extrabold tracking-[0.35em] text-cyan-200 uppercase sm:text-lg">The original prompt was</div>
            <div className="anim-pop tv-title max-w-5xl rounded-[2rem] border-2 border-pink-400/50 bg-pink-500/12 px-6 py-5 text-4xl sm:text-5xl xl:text-6xl">{view.originalPrompt}</div>
            <div className="text-xl text-white/75 sm:text-2xl">
              <span className="font-bold text-white/50">{view.finalPlayerName} guessed: </span>
              <span className="font-extrabold">“{view.finalGuess || 'no guess'}”</span>
            </div>
            {view.correct === true && <div className="anim-pop inline-flex items-center gap-2 text-2xl font-black text-emerald-300 sm:text-3xl"><Icon name="check" className="h-8 w-8" strokeWidth={2.6} /> Correct! +{view.points ?? 0} points</div>}
            {view.correct === false && <div className="text-2xl font-bold text-white/55 sm:text-3xl">Not quite — no points</div>}
          </>
        )}

        {chain.length > 0 && view.stage !== 'result' && (
          <div className="flex max-w-5xl flex-wrap items-center justify-center gap-x-2 gap-y-2">
            {chain.map((name, i) => {
              const activeActor = view.stage === 'acting' && i === view.actorIndex;
              const activeReceiver = view.stage === 'acting' && i === view.actorIndex + 1;
              const done = view.stage === 'acting' ? i < view.actorIndex : view.stage === 'final-guess' ? i < chain.length - 1 : false;
              return (
                <div key={`${name}-${i}`} className="flex items-center gap-2">
                  <span
                    className={cn(
                      'rounded-full border px-3.5 py-1.5 text-base font-extrabold sm:text-xl',
                      activeActor ? 'border-cyan-300 bg-cyan-400/25 text-white' : activeReceiver ? 'border-pink-300 bg-pink-500/25 text-white' : done ? 'border-white/10 bg-white/5 text-white/40' : 'border-white/15 bg-white/8 text-white/70',
                    )}
                  >
                    {name}
                  </span>
                  {i < chain.length - 1 && <span className="text-white/30">→</span>}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Blankety Blank
// ---------------------------------------------------------------------------
export function BlanketyTv({ state, game, view, offset }: { state: PublicState; game: PublicGameEnvelope; view: BlanketyView; offset: number }) {
  if (game.phase === 'intro' || view.stage === 'intro') return <TvIntro game={game} view={view} />;
  const teams = [...state.teams].sort((a, b) => a.position - b.position);
  const submitted = view.submittedTeamIds ?? [];
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <TvChip className="border-pink-300/40 bg-pink-500/15 text-pink-100"><Icon name="pencil" className="h-4 w-4" /> Blankety Blank</TvChip>
        {view.mode === 'panel' && (
          <TvChip className="border-violet-300/40 bg-violet-500/20 text-violet-100">
            Panel: {state.teams.find((t) => t.id === view.panelTeamId)?.name ?? '—'} · Challenger: {state.teams.find((t) => t.id === view.challengerTeamId)?.name ?? '—'}
          </TvChip>
        )}
        {view.stage !== 'revealed' && (
          <TvChip className="border-white/15 bg-white/6 text-white/75">
            {view.mode === 'majority' ? '1 point for each team that matches' : view.mode === 'panel' ? 'Match = challenger +2 · No match = panel +1' : 'Verified survey answers'}
          </TvChip>
        )}
        {view.stage !== 'revealed' && <TvTimer timer={game.timer} offset={offset} size="md" />}
      </div>

      <div className="flex flex-1 flex-col items-center justify-center gap-[2.5vh] py-[2vh]">
        <div className={cn('anim-pop w-full rounded-[2rem] border-2 border-white/15 bg-white/6 px-6 py-5 text-center', view.stage === 'revealed' ? 'max-w-5xl' : 'max-w-5xl')}>
          <div className="mb-2 text-xs font-extrabold tracking-[0.35em] text-pink-200 uppercase sm:text-base">Fill in the blank</div>
          <div className={cn('tv-title', view.stage === 'revealed' ? 'text-2xl sm:text-3xl xl:text-4xl' : 'text-3xl sm:text-4xl xl:text-5xl')}>{blankify(view.statement ?? '')}</div>
        </div>

        {view.stage !== 'revealed' && (
          <>
            <p className="text-xl font-bold text-white/70 sm:text-2xl">{view.message}</p>
            <div className="flex flex-wrap justify-center gap-2.5">
              {teams.map((t) => {
                const locked = submitted.includes(t.id);
                return (
                  <div key={t.id} className={cn('flex items-center gap-2.5 rounded-2xl border-2 px-4 py-2.5 text-lg font-extrabold sm:text-xl', locked ? 'border-emerald-300/60 bg-emerald-500/15' : 'border-white/10 bg-white/4 opacity-70')}>
                    <TeamDot color={t.color} icon={t.icon} size="sm" />
                    <span className="max-w-[11rem] truncate">{t.name}</span>
                    <span className={cn('inline-flex items-center gap-1 text-xs font-black tracking-wide uppercase', locked ? 'text-emerald-300' : 'text-white/40')}>{locked ? <><Icon name="lock" className="h-3.5 w-3.5" /> Locked</> : 'Thinking…'}</span>
                  </div>
                );
              })}
            </div>
            <p className="text-sm font-bold tracking-[0.25em] text-white/40 uppercase sm:text-base">Answers appear only after the reveal</p>
          </>
        )}

        {view.stage === 'revealed' && (
          <>
            <div className="grid w-full max-w-5xl gap-2.5 sm:grid-cols-2">
              {(view.revealedAnswers ?? []).map((a, i) => {
                const t = state.teams.find((x) => x.id === a.teamId);
                const matched = (a.matchedWith ?? []).length > 0;
                return (
                  <div
                    key={a.teamId}
                    className={cn('anim-pop flex items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left', (a.points ?? 0) > 0 ? 'border-emerald-300/60 bg-emerald-500/15' : 'border-white/10 bg-white/4', i < 4 && `delay-${i + 1}`)}
                  >
                    <TeamDot color={t?.color ?? '#888'} icon={t?.icon} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-extrabold tracking-wide text-white/55 uppercase sm:text-sm">
                        {t?.name ?? 'Team'}
                        {matched && <span className="ml-2 text-emerald-300">matched {(a.matchedWith ?? []).length}</span>}
                      </div>
                      <div className="truncate text-xl font-black sm:text-2xl">“{a.text}”</div>
                    </div>
                    <span className={cn('shrink-0 text-2xl font-black sm:text-3xl', (a.points ?? 0) > 0 ? 'text-emerald-300' : 'text-white/35')}>+{a.points ?? 0}</span>
                  </div>
                );
              })}
            </div>
            {view.mode === 'verified' && view.survey && (
              <div className="w-full max-w-3xl rounded-2xl border border-amber-300/30 bg-amber-400/10 px-4 py-3 text-left text-sm sm:text-base">
                <div className="mb-1 text-xs font-extrabold tracking-[0.2em] text-amber-200 uppercase">Verified survey answers</div>
                <div className="flex flex-wrap gap-x-5 gap-y-1">
                  {view.survey.answers.map((s) => (
                    <span key={s.text} className="font-bold text-white/85">
                      {s.text} {s.percent !== undefined ? `· ${s.percent}%` : s.points !== undefined ? `· ${s.points} pts` : ''}
                    </span>
                  ))}
                </div>
                <div className="mt-1 text-xs text-white/50">
                  Source: {view.survey.source}
                  {view.survey.year ? ` (${view.survey.year})` : ''}
                </div>
              </div>
            )}
            {view.skipped && <p className="text-lg font-bold text-white/55">No answers were locked in.</p>}
            {!view.skipped && view.mode !== 'verified' && (
              <p className="text-sm font-bold tracking-[0.22em] text-white/40 uppercase sm:text-base">
                {view.mode === 'majority' ? 'Each matching team scores 1 point per team it matched' : 'Match: challenger +2 · No match: panel +1'}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 5 Second Challenge
// ---------------------------------------------------------------------------
export function FiveSecondTv({ state, game, view, offset }: { state: PublicState; game: PublicGameEnvelope; view: FiveSecondView; offset: number }) {
  if (game.phase === 'intro') return <TvIntro game={game} view={view} />;
  const team = state.teams.find((t) => t.id === view.teamId);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <TvChip className="border-amber-300/40 bg-amber-400/15 text-amber-100"><Icon name="lightning" className="h-4 w-4" /> 5 Second Challenge</TvChip>
        {team && <TeamChip team={team} label="is up" />}
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-[3vh] py-[2vh] text-center">
        {view.stage === 'ready' && (
          <>
            <div className="anim-float flex h-[17vh] w-[17vh] items-center justify-center rounded-[2.2rem] border border-amber-300/35 bg-gradient-to-br from-amber-400/25 via-orange-500/15 to-pink-500/15 text-amber-200 shadow-2xl shadow-amber-500/20" aria-hidden="true">
              <Icon name="lightning" className="h-[8.5vh] w-[8.5vh]" strokeWidth={1.7} />
            </div>
            <h1 className="tv-title text-5xl sm:text-6xl xl:text-7xl">{view.message}</h1>
            <p className="text-xl font-bold text-white/65 sm:text-2xl">Name three answers in five seconds. No repeats, no passing!</p>
          </>
        )}
        {view.stage === 'reading' && (
          <>
            <div className="text-sm font-extrabold tracking-[0.35em] text-amber-200 uppercase sm:text-lg">{view.message}</div>
            <h1 className="tv-title max-w-5xl text-4xl sm:text-5xl xl:text-6xl">{view.prompt}</h1>
            <TvTimer timer={game.timer} offset={offset} silent />
          </>
        )}
        {view.stage === 'playing' && (
          <>
            <div className="text-sm font-extrabold tracking-[0.35em] text-amber-200 uppercase sm:text-lg">{view.message}</div>
            <h1 className="tv-title max-w-5xl text-4xl sm:text-5xl xl:text-6xl">{view.prompt}</h1>
            <TvTimer timer={game.timer} offset={offset} />
          </>
        )}
        {view.stage === 'result' && (
          <>
            <h1 className="tv-title max-w-5xl text-3xl sm:text-4xl xl:text-5xl">{view.prompt}</h1>
            {view.success === true ? (
              <div className="anim-pop inline-flex items-center gap-2 text-3xl font-black text-emerald-300 sm:text-4xl xl:text-5xl"><Icon name="check" className="h-9 w-9" strokeWidth={2.6} /> Three answers! +{view.points ?? 2} points</div>
            ) : (
              <div className="text-2xl font-bold text-white/55 sm:text-3xl">Time's up! Five seconds goes fast.</div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------
export function CategoriesTv({ state, game, view, offset }: { state: PublicState; game: PublicGameEnvelope; view: CategoriesView; offset: number }) {
  if (game.phase === 'intro') return <TvIntro game={game} view={view} />;
  const team = state.teams.find((t) => t.id === view.teamId);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <TvChip className="border-cyan-300/40 bg-cyan-400/15 text-cyan-100"><Icon name="grid" className="h-4 w-4" /> Categories</TvChip>
        {team && <TeamChip team={team} label="is up" />}
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-[3vh] py-[2vh] text-center">
        {view.stage === 'ready' && (
          <>
            <div className="anim-float flex h-[17vh] w-[17vh] items-center justify-center rounded-[2.2rem] border border-cyan-300/30 bg-gradient-to-br from-cyan-400/25 via-blue-500/15 to-violet-600/20 text-cyan-100 shadow-2xl shadow-cyan-700/20" aria-hidden="true">
              <Icon name="grid" className="h-[8.5vh] w-[8.5vh]" strokeWidth={1.7} />
            </div>
            <h1 className="tv-title text-5xl sm:text-6xl xl:text-7xl">{view.message}</h1>
            <p className="text-xl font-bold text-white/65 sm:text-2xl">One point for every correct answer before time runs out.</p>
          </>
        )}
        {view.stage === 'playing' && (
          <>
            <div className="text-sm font-extrabold tracking-[0.35em] text-cyan-200 uppercase sm:text-lg">Category</div>
            <h1 className="tv-title max-w-5xl text-4xl sm:text-5xl xl:text-6xl">{view.category}</h1>
            <div className="flex flex-wrap items-center justify-center gap-6">
              <TvTimer timer={game.timer} offset={offset} />
              <div className="rounded-3xl border-2 border-emerald-300/50 bg-emerald-500/12 px-6 py-4">
                <div className="text-xs font-extrabold tracking-[0.3em] text-emerald-200 uppercase sm:text-base">Answers</div>
                <div className="tv-title text-6xl text-emerald-300 tabular-nums sm:text-7xl">{view.count ?? 0}</div>
              </div>
            </div>
          </>
        )}
        {view.stage === 'result' && (
          <>
            <div className="text-sm font-extrabold tracking-[0.35em] text-cyan-200 uppercase sm:text-lg">{view.category}</div>
            <div className="tv-title text-5xl sm:text-6xl xl:text-7xl">{(view.count ?? 0) > 0 ? `${view.count} answers · +${view.points ?? 0} points!` : 'No points this time'}</div>
            <div className="text-2xl font-black text-emerald-300 sm:text-3xl">+{view.points ?? 0} for {team?.name ?? 'the team'}</div>
          </>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Final Showdown
// ---------------------------------------------------------------------------
export function FinalShowdownTv({ state, game, view, offset }: { state: PublicState; game: PublicGameEnvelope; view: FinalShowdownView; offset: number }) {
  if (game.phase === 'intro' || view.stage === 'intro') return <TvIntro game={game} view={view} />;
  const teams = [...state.teams].sort((a, b) => a.position - b.position);
  const locked = view.lockedWagerTeamIds ?? [];
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <TvChip className="border-amber-300/50 bg-amber-400/20 text-amber-100"><Icon name="trophy" className="h-4 w-4" /> THE FINAL SHOWDOWN</TvChip>
        {view.category && <TvChip>{view.category}</TvChip>}
        {(view.stage === 'question' || view.stage === 'wagering') && <TvTimer timer={game.timer} offset={offset} size="md" />}
      </div>

      <div className="flex flex-1 flex-col items-center justify-center gap-[2.5vh] py-[2vh]">
        {view.stage === 'wagering' && (
          <>
            <div className="anim-float flex h-[17vh] w-[17vh] items-center justify-center rounded-[2.2rem] border border-amber-300/35 bg-gradient-to-br from-amber-400/25 via-yellow-500/15 to-pink-500/15 text-amber-200 shadow-2xl shadow-amber-500/20" aria-hidden="true">
              <Icon name="crown" className="h-[8.5vh] w-[8.5vh]" strokeWidth={1.7} />
            </div>
            <h1 className="tv-title text-center text-5xl sm:text-6xl xl:text-7xl">WAGER ROUND</h1>
            <p className="max-w-3xl text-center text-xl font-bold text-white/65 sm:text-2xl">Every team is risking points before seeing the question. The question stays secret until all wagers are locked in.</p>
            <div className="flex flex-wrap justify-center gap-2.5">
              {teams.map((t) => {
                const isLocked = locked.includes(t.id);
                return (
                  <div key={t.id} className={cn('flex items-center gap-2.5 rounded-2xl border-2 px-4 py-2.5 text-lg font-extrabold sm:text-xl', isLocked ? 'border-emerald-300/60 bg-emerald-500/15' : 'border-white/10 bg-white/4 opacity-70')}>
                    <TeamDot color={t.color} icon={t.icon} size="sm" />
                    <span className="max-w-[11rem] truncate">{t.name}</span>
                    <span className={cn('inline-flex items-center gap-1 text-xs font-black uppercase', isLocked ? 'text-emerald-300' : 'text-white/40')}>{isLocked ? <><Icon name="lock" className="h-3.5 w-3.5" /> Set</> : 'Choosing…'}</span>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {view.stage === 'question' && (
          <>
            <h1 className="tv-title max-w-5xl text-center text-3xl sm:text-4xl xl:text-5xl">{view.prompt}</h1>
            <div className="grid w-full max-w-5xl grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
              {(view.choices ?? []).map((choice, i) => (
                <div key={choice} className={cn('anim-pop flex items-center gap-3 rounded-2xl border-2 border-white/15 bg-white/6 px-4 py-3 text-xl font-extrabold sm:gap-4 sm:px-5 sm:py-4 sm:text-2xl xl:text-3xl', i < 4 && `delay-${i + 1}`)}>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/12 text-base font-black text-white/70 sm:h-11 sm:w-11 sm:text-xl">{String.fromCharCode(65 + i)}</span>
                  <span className="min-w-0 flex-1">{choice}</span>
                </div>
              ))}
            </div>
            <p className="anim-pulse-soft text-base font-extrabold tracking-[0.25em] text-amber-200 uppercase sm:text-lg">Wagers locked · talk it over!</p>
          </>
        )}

        {view.stage === 'revealed' && (
          <>
            <div className="anim-pop w-full max-w-4xl rounded-3xl border-2 border-emerald-300/60 bg-emerald-500/15 px-5 py-4 text-center shadow-[0_0_60px_-14px_rgba(34,197,94,0.8)]">
              <div className="text-xs font-extrabold tracking-[0.3em] text-emerald-200 uppercase sm:text-base">The answer is</div>
              <div className="tv-title mt-1 text-4xl sm:text-5xl xl:text-6xl">{view.correctAnswer}</div>
            </div>
            {view.explanation && <p className="max-w-3xl text-center text-base text-white/70 sm:text-xl">{view.explanation}</p>}
            <div className="grid w-full max-w-5xl gap-2.5 sm:grid-cols-2">
              {teams.map((t) => {
                const wager = view.wagers?.[t.id] ?? 0;
                const judgment = view.judgments?.[t.id];
                const settled = judgment !== undefined;
                return (
                  <div
                    key={t.id}
                    className={cn(
                      'anim-pop flex items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left',
                      !settled ? 'border-white/12 bg-white/5' : judgment ? 'border-emerald-300/60 bg-emerald-500/15' : 'border-rose-300/50 bg-rose-500/12',
                    )}
                  >
                    <TeamDot color={t.color} icon={t.icon} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-lg font-extrabold sm:text-xl">{t.name}</div>
                      <div className="text-xs font-bold text-white/50 sm:text-sm">Wager: {wager} points</div>
                    </div>
                    {settled ? (
                      <span className={cn('shrink-0 text-2xl font-black sm:text-3xl', judgment ? 'text-emerald-300' : 'text-rose-300')}>
                        {judgment ? `+${wager}` : `−${wager}`}
                      </span>
                    ) : (
                      <span className="anim-pulse-soft shrink-0 text-xs font-black tracking-wide text-white/45 uppercase">Judging…</span>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Game router (public state with an active or just-finished game)
// ---------------------------------------------------------------------------
export function GameTv({ state, game, offset }: { state: PublicState; game: PublicGameEnvelope; offset: number }) {
  const view = game.view;
  let body: ReactNode = null;
  if (game.phase === 'game_complete' && game.result) {
    body = <PodiumTv state={state} game={game} />;
  } else if (view.kind === 'choice-quiz') {
    body = <QuizTv state={state} game={game} view={view} offset={offset} />;
  } else if (view.kind === 'charade') {
    body = <CharadeTv state={state} game={game} view={view} offset={offset} />;
  } else if (view.kind === 'telephone') {
    body = <TelephoneTv state={state} game={game} view={view} offset={offset} />;
  } else if (view.kind === 'blankety') {
    body = <BlanketyTv state={state} game={game} view={view} offset={offset} />;
  } else if (view.kind === 'five-second') {
    body = <FiveSecondTv state={state} game={game} view={view} offset={offset} />;
  } else if (view.kind === 'categories') {
    body = <CategoriesTv state={state} game={game} view={view} offset={offset} />;
  } else if (view.kind === 'final-showdown') {
    body = <FinalShowdownTv state={state} game={game} view={view} offset={offset} />;
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between gap-3 text-white/60">
        <div className="flex min-w-0 items-center gap-2 text-base font-extrabold tracking-wide sm:text-xl">
          <GameIcon icon={game.icon} className="h-6 w-6 text-amber-200" />
          <span className="truncate">{game.name}</span>
          <span className="text-white/25">·</span>
          <span className="text-white/50">
            {state.plan ? `${state.plan.title} ${Math.min(state.plan.currentStage + 1, state.plan.totalStages)}/${state.plan.totalStages}` : game.totalRounds > 1 ? `Round ${Math.max(1, game.round)} of ${game.totalRounds}` : ''}
          </span>
        </div>
        <div className="hidden items-center gap-2 text-sm font-bold tracking-wider text-white/40 uppercase sm:flex">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          {state.name}
        </div>
      </div>
      {state.status === 'ended' ? <ChampionTv state={state} /> : body}
      {state.status !== 'ended' && <ScoreTicker state={state} />}
    </div>
  );
}
