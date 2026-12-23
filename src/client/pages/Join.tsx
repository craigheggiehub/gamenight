import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import type { PublicSessionInfo } from '../../shared/protocol';
import {
  CHILD_AGE_GROUPS,
  CHILD_AGE_GROUP_INFO,
  PLAY_MODE_INFO,
  type ChildAgeGroup,
  type ChoiceQuizView,
  type FinalShowdownView,
  type PlayerAction,
  type PlayerKind,
  type PlayerState,
} from '../../shared/types';
import { formatClock, useCountdown } from '../lib/useCountdown';
import { fetchPublicSession, joinSession, leaveSession } from '../lib/api';
import { usePlayerSocket, type AckResult } from '../lib/socket';
import { clearPlayerCreds, loadPlayerCreds, savePlayerCreds, type PlayerCreds } from '../lib/storage';
import { Aurora, Button, Card, LoadingScreen, TeamDot, cn } from '../components/ui';
import { Icon } from '../components/Icon';
import { PlayerAvatar, RankBadge } from '../components/Leaderboard';
import { SiteNav } from '../components/SiteNav';

// ---------------------------------------------------------------------------
// Joined player device view (strictly restricted: no host controls, no secrets
// unless the server targets this player with a private reveal)
// ---------------------------------------------------------------------------
type PlayerGame = NonNullable<PlayerState['game']>;
type SendPlayerAction = (action: PlayerAction) => Promise<AckResult>;

function PlayerModeBadge({ mode }: { mode?: PlayerGame['playMode'] }) {
  const allPlaying = mode === 'all-playing';
  return (
    <span className={cn('rounded-full px-2.5 py-1 text-[0.65rem] font-extrabold uppercase', allPlaying ? 'bg-emerald-400/15 text-emerald-100' : 'bg-violet-400/15 text-violet-100')}>
      {PLAY_MODE_INFO[allPlaying ? 'all-playing' : 'controller'].short}
    </span>
  );
}

function PlayerChoiceGrid({
  choices,
  myAnswer,
  answerText,
  revealed,
  canAnswer,
  sending,
  onChoose,
}: {
  choices: string[];
  myAnswer: string | null;
  answerText: string;
  revealed: boolean;
  canAnswer: boolean;
  sending: string | null;
  onChoose: (choice: string) => void;
}) {
  return (
    <div className="grid gap-1.5">
      {choices.map((choice, i) => {
        const isMine = myAnswer === choice;
        const isCorrect = revealed && choice === answerText;
        const isWrongMine = revealed && isMine && !isCorrect;
        return (
          <button
            key={choice}
            type="button"
            onClick={() => onChoose(choice)}
            disabled={!canAnswer || sending !== null}
            aria-pressed={isMine}
            className={cn(
              'flex min-h-[3.2rem] w-full items-center gap-2 rounded-xl border-2 px-3 py-2 text-left text-sm font-bold transition-colors',
              isCorrect
                ? 'border-emerald-400 bg-emerald-500/20 text-white'
                : isWrongMine
                  ? 'border-rose-400 bg-rose-500/15 text-white'
                  : isMine
                    ? 'border-cyan-300 bg-cyan-400/15 text-white'
                    : canAnswer
                      ? 'border-white/15 bg-white/5 text-white/85 hover:border-cyan-300/60 active:scale-[0.99]'
                      : 'border-white/10 bg-white/5 text-white/60',
            )}
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/10 text-xs font-black">{String.fromCharCode(65 + i)}</span>
            <span className="min-w-0 flex-1">{choice}</span>
            {sending === choice ? (
              <span className="shrink-0 text-[0.65rem] font-extrabold text-cyan-200 uppercase">Sending…</span>
            ) : isCorrect ? (
              <Icon name="check" className="h-4 w-4 shrink-0 text-emerald-300" strokeWidth={2.6} />
            ) : isWrongMine ? (
              <Icon name="x" className="h-4 w-4 shrink-0 text-rose-300" strokeWidth={2.6} />
            ) : isMine ? (
              <Icon name="check" className="h-4 w-4 shrink-0 text-cyan-200" strokeWidth={2.6} />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

function PlayerQuizCard({ game, offset, teams, myTeamId, sendGame }: { game: PlayerGame & { view: ChoiceQuizView }; offset: number; teams: PlayerState['teams']; myTeamId: string | null; sendGame: SendPlayerAction }) {
  const view = game.view;
  const cd = useCountdown(game.timer, offset);
  const [sending, setSending] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);

  useEffect(() => {
    setPending(null);
    setSendError(null);
  }, [game.round, view.prompt]);

  useEffect(() => {
    if (pending && view.myAnswer === pending) setPending(null);
  }, [view.myAnswer, pending]);

  const choose = async (choice: string) => {
    if (sending || !view.canAnswer) return;
    setSending(choice);
    setSendError(null);
    const res = await sendGame({ type: 'submit_choice', choice });
    setSending(null);
    if (res.ok) setPending(choice);
    else setSendError(res.error ?? 'Could not send your answer. Try again.');
  };

  const formatKind = view.formatKind ?? 'choice';
  const answerText = view.correctAnswer ?? '';
  const answerChoiceIndex = formatKind === 'choice' && view.choices ? view.choices.findIndex((choice) => choice === answerText) : -1;
  const answerDisplay = answerChoiceIndex >= 0 ? `${String.fromCharCode(65 + answerChoiceIndex)}. ${answerText}` : answerText;
  const awardedTeam = view.awardedTeamId ? teams.find((t) => t.id === view.awardedTeamId) : undefined;
  const myAnswer = pending ?? view.myAnswer ?? null;
  const timer = game.timer;
  const timerLive = !!timer && timer.status !== 'idle';
  const timerUrgent = !!timer && timer.status === 'running' && cd.seconds <= 5;
  const timerExpired = timer?.status === 'expired' || (timer?.status === 'running' && cd.expired);
  const activeTeam = teams.find((t) => t.active) ?? null;
  const waitingForOtherTeam = !view.revealed && !view.canAnswer && !!activeTeam && activeTeam.id !== myTeamId && !timerExpired;
  const answerStatus = view.canAnswer
    ? myAnswer
      ? `Your answer: ${myAnswer}. You can change it until time is up.`
      : 'Tap an answer on your phone.'
    : waitingForOtherTeam
      ? `Waiting for ${activeTeam!.name} to answer.`
      : timerExpired
        ? myAnswer
          ? "Time's up. Your answer is locked in."
          : "Time's up. Answers are closed."
        : myAnswer
          ? 'Answers are closed. Your answer is locked in.'
          : 'Answers are closed.';
  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <PlayerModeBadge mode={game.playMode} />
        <span className="text-xs font-extrabold tracking-[0.18em] text-white/50 uppercase">Round {Math.max(1, game.round)} of {game.totalRounds}</span>
        {timerLive && (
          <span className={cn('ml-auto rounded-full px-2.5 py-1 font-mono text-sm font-black tabular-nums', timerUrgent ? 'bg-rose-500/25 text-rose-100' : 'bg-white/10 text-white/80')}>
            {timer!.status === 'paused' ? 'Paused' : timer!.status === 'expired' || cd.expired ? "Time's up" : formatClock(cd.seconds)}
          </span>
        )}
      </div>
      {game.activeTeamName && !view.revealed && <p className="text-xs font-bold text-white/50">{game.activeTeamName} is up</p>}
      {view.prompt && <h2 className="text-xl leading-snug font-extrabold">{view.prompt}</h2>}
      {view.media?.type === 'image' && view.media.url && (
        <img src={view.media.url} alt={view.media.alt || 'Picture clue'} className="mx-auto max-h-56 w-auto max-w-full rounded-2xl border border-white/15 bg-white/5 object-contain" />
      )}
      {formatKind === 'clues' && (view.clues ?? []).length > 0 && (
        <ol className="space-y-1.5">
          {(view.clues ?? []).map((clue, i) => (
            <li key={i} className="flex gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white/85">
              <span className="font-black text-cyan-300">{i + 1}</span>
              <span>{clue}</span>
            </li>
          ))}
        </ol>
      )}
      {formatKind === 'choice' && view.choices && (
        <>
          <PlayerChoiceGrid
            choices={view.choices}
            myAnswer={myAnswer}
            answerText={answerText}
            revealed={!!view.revealed}
            canAnswer={!!view.canAnswer && sending === null}
            sending={sending}
            onChoose={(choice) => void choose(choice)}
          />
          {sendError && (
            <p role="alert" className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-center text-xs font-bold text-rose-100">
              {sendError}
            </p>
          )}
          {!view.revealed && <p className="text-center text-xs font-semibold text-white/55">{answerStatus}</p>}
          {!view.revealed && (view.answeredPlayerCount ?? 0) > 0 && (
            <p className="text-center text-[0.68rem] font-bold text-white/40">
              {view.answeredPlayerCount} player{view.answeredPlayerCount === 1 ? '' : 's'} answered
            </p>
          )}
        </>
      )}
      {view.revealed ? (
        <div className="space-y-2">
          {(formatKind === 'choice' || formatKind === 'clues') && answerText && (
            <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/15 p-3">
              <div className="text-[0.65rem] font-extrabold tracking-[0.18em] text-emerald-200 uppercase">Answer</div>
              <div className="text-lg font-black">{answerDisplay}</div>
            </div>
          )}
          {formatKind === 'choice' && (
            <p className={cn('rounded-xl border px-3 py-2 text-center text-xs font-bold', myAnswer && myAnswer === answerText ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-100' : 'border-white/10 bg-white/5 text-white/65')}>
              {myAnswer
                ? myAnswer === answerText
                  ? `You picked ${myAnswer}. Correct!`
                  : `You picked ${myAnswer}. Not correct this time.`
                : 'You did not pick an answer.'}
            </p>
          )}
          {view.verdict === 'correct' && (
            <p className="rounded-2xl border border-emerald-400/40 bg-emerald-500/10 px-3 py-2 text-center text-sm font-extrabold text-emerald-200">
              {view.awardedPlayerName ? `${view.awardedPlayerName} +${view.awarded ?? 0} points` : `${awardedTeam?.name ?? 'Team'} +${view.awarded ?? 0} points`}
            </p>
          )}
          {!view.scored && !view.skipped && view.verdict === null && <p className="text-center text-sm text-white/65">Answer revealed. The host is choosing who gets the points.</p>}
          {view.skipped && <p className="text-center text-sm text-white/55">No points this turn.</p>}
        </div>
      ) : (
        formatKind !== 'choice' && <p className="text-center text-xs font-semibold text-white/50">Answer aloud or write it down. The answer appears when the timer ends or the host reveals it.</p>
      )}
    </Card>
  );
}

function PlayerFinalShowdownCard({ game, offset, sendGame }: { game: PlayerGame & { view: FinalShowdownView }; offset: number; sendGame: SendPlayerAction }) {
  const view = game.view;
  const cd = useCountdown(game.timer, offset);
  const [sending, setSending] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);

  useEffect(() => {
    setPending(null);
    setSendError(null);
  }, [game.round, view.stage, view.prompt]);

  useEffect(() => {
    if (pending && view.myAnswer === pending) setPending(null);
  }, [view.myAnswer, pending]);

  const choose = async (choice: string) => {
    if (sending || !view.canAnswer) return;
    setSending(choice);
    setSendError(null);
    const res = await sendGame({ type: 'submit_choice', choice });
    setSending(null);
    if (res.ok) setPending(choice);
    else setSendError(res.error ?? 'Could not send your answer. Try again.');
  };

  const myAnswer = pending ?? view.myAnswer ?? null;
  const timer = game.timer;
  const timerLive = !!timer && timer.status !== 'idle';
  const timerUrgent = !!timer && timer.status === 'running' && cd.seconds <= 5;
  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <PlayerModeBadge mode={game.playMode} />
        <span className="text-xs font-extrabold tracking-[0.18em] text-white/50 uppercase">Final Showdown</span>
        {timerLive && (
          <span className={cn('ml-auto rounded-full px-2.5 py-1 font-mono text-sm font-black tabular-nums', timerUrgent ? 'bg-rose-500/25 text-rose-100' : 'bg-white/10 text-white/80')}>
            {timer!.status === 'paused' ? 'Paused' : timer!.status === 'expired' || cd.expired ? "Time's up" : formatClock(cd.seconds)}
          </span>
        )}
      </div>
      {view.stage === 'intro' || view.stage === 'wagering' ? (
        <>
          <div className="text-xl font-extrabold">{game.name}</div>
          <p className="text-sm text-white/65">
            {view.stage === 'intro'
              ? 'Get ready for the final question. The host starts the wager round.'
              : (view.note ?? view.message ?? 'The host is taking wagers. The question appears on your phone when wagers lock.')}
          </p>
        </>
      ) : (
        <>
          {view.category && <span className="inline-block rounded-full bg-white/8 px-3 py-1 text-xs font-bold text-white/70">{view.category}</span>}
          {view.prompt && <h2 className="text-xl leading-snug font-extrabold">{view.prompt}</h2>}
          {view.stage === 'question' && view.choices && (
            <>
              <PlayerChoiceGrid
                choices={view.choices}
                myAnswer={myAnswer}
                answerText={view.correctAnswer ?? ''}
                revealed={!!view.revealed}
                canAnswer={!!view.canAnswer && sending === null}
                sending={sending}
                onChoose={(choice) => void choose(choice)}
              />
              {sendError && (
                <p role="alert" className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-center text-xs font-bold text-rose-100">
                  {sendError}
                </p>
              )}
              <p className="text-center text-xs font-semibold text-white/55">
                {view.canAnswer
                  ? myAnswer
                    ? `Your answer: ${myAnswer}. You can change it until time is up.`
                    : 'Tap an answer on your phone.'
                  : myAnswer
                    ? "Time's up. Your answer is locked in."
                    : "Time's up. Answers are closed."}
              </p>
              {(view.answeredPlayerCount ?? 0) > 0 && (
                <p className="text-center text-[0.68rem] font-bold text-white/40">
                  {view.answeredPlayerCount} player{view.answeredPlayerCount === 1 ? '' : 's'} answered
                </p>
              )}
            </>
          )}
          {view.stage === 'revealed' && (
            <div className="space-y-2">
              {view.correctAnswer && (
                <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/15 p-3">
                  <div className="text-[0.65rem] font-extrabold tracking-[0.18em] text-emerald-200 uppercase">Answer</div>
                  <div className="text-lg font-black">{view.correctAnswer}</div>
                </div>
              )}
              {view.choices && (
                <PlayerChoiceGrid
                  choices={view.choices}
                  myAnswer={myAnswer}
                  answerText={view.correctAnswer ?? ''}
                  revealed
                  canAnswer={false}
                  sending={null}
                  onChoose={() => {}}
                />
              )}
              {myAnswer && view.correctAnswer && (
                <p className={cn('rounded-xl border px-3 py-2 text-center text-xs font-bold', myAnswer === view.correctAnswer ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-100' : 'border-white/10 bg-white/5 text-white/65')}>
                  {myAnswer === view.correctAnswer ? `You picked ${myAnswer}. Correct!` : `You picked ${myAnswer}. Not correct this time.`}
                </p>
              )}
              {view.explanation && <p className="rounded-2xl border border-white/10 bg-white/5 p-3 text-center text-xs text-white/65">{view.explanation}</p>}
              <p className="text-center text-xs text-white/50">The host is marking each team right or wrong.</p>
            </div>
          )}
        </>
      )}
    </Card>
  );
}

function PlayerWatchCard({ game, offset }: { game: PlayerGame; offset: number }) {
  const cd = useCountdown(game.timer, offset);
  const timer = game.timer;
  const showTimer = !!timer && timer.status !== 'idle';
  return (
    <Card>
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-extrabold tracking-[0.22em] text-white/50 uppercase">Now playing</div>
        <PlayerModeBadge mode={game.playMode} />
      </div>
      <div className="mt-1 text-xl font-extrabold">{game.name}</div>
      {showTimer && (
        <div className="mt-1 font-mono text-sm font-black text-white/70 tabular-nums">
          {timer!.status === 'paused' ? 'Paused' : timer!.status === 'expired' || cd.expired ? "Time's up" : formatClock(cd.seconds)}
        </div>
      )}
      <div className="mt-1 text-sm text-white/60">
        {game.phase === 'game_complete'
          ? 'Game finished — waiting for the host.'
          : 'Watch the TV or listen to the host. Your phone shows scores and any private prompts.'}
      </div>
    </Card>
  );
}

function PlayerControllerCard({ game, offset }: { game: NonNullable<PlayerState['game']>; offset: number }) {
  const cd = useCountdown(game.timer, offset);
  const timer = game.timer;
  const showTimer = !!timer && timer.status !== 'idle';
  const urgent = !!timer && timer.status === 'running' && cd.seconds <= 5;
  return (
    <Card>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-extrabold tracking-[0.22em] text-white/50 uppercase">Now playing</div>
          <div className="mt-1 truncate text-xl font-extrabold">{game.name}</div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span className="rounded-full bg-violet-400/15 px-2.5 py-1 text-[0.65rem] font-extrabold text-violet-100 uppercase">{PLAY_MODE_INFO.controller.short}</span>
          {showTimer && (
            <span
              className={cn(
                'rounded-full px-2.5 py-1 font-mono text-sm font-black tabular-nums',
                urgent ? 'bg-rose-500/25 text-rose-100' : timer!.status === 'expired' || cd.expired ? 'bg-white/10 text-white/70' : 'bg-white/10 text-white',
              )}
            >
              {timer!.status === 'paused' ? 'Paused' : timer!.status === 'expired' || cd.expired ? "Time's up" : formatClock(cd.seconds)}
            </span>
          )}
        </div>
      </div>
      <div className="mt-1 text-sm text-white/60">
        {game.phase === 'game_complete' ? 'Game finished — waiting for the host.' : `Round ${Math.max(1, game.round)} of ${game.totalRounds}`}
        {game.activeTeamName ? ` · ${game.activeTeamName} is up` : ''}
      </div>
      <p className="mt-2 text-xs text-white/45">The quizmaster phone runs this game. Watch the TV for the question and answer.</p>
    </Card>
  );
}

function PlayerHome({ creds, onLeave }: { creds: PlayerCreds; onLeave: () => void }) {
  const { state, reveal, status, error, offset, sendGame } = usePlayerSocket(creds);
  const [showSecret, setShowSecret] = useState(false);
  const [board, setBoard] = useState<'teams' | 'players'>('teams');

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
          <div className="mx-auto mb-2 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/12 bg-gradient-to-br from-white/12 to-white/4 text-amber-100" aria-hidden="true">
            <Icon name="user" className="h-7 w-7" />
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
  const players = state.players ?? [];
  const myPoints = state.points ?? 0;
  const myPlayerRow = players.find((p) => p.id === state.playerId);

  return (
    <main className="relative mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-4 pt-5 pb-8">
      <Aurora />
      <header className="glass flex items-center justify-between gap-2 rounded-2xl px-3 py-2">
        <div className="min-w-0">
          <div className="eyebrow">Player phone</div>
          <div className="truncate text-xl font-black">{state.playerName}</div>
        </div>
        <Button variant="ghost" size="sm" className="shrink-0" onClick={onLeave}>
          Leave
        </Button>
      </header>
      <SiteNav />

      <Card className="stage-card relative flex items-center gap-3 overflow-hidden">
        {state.team ? (
          <>
            <TeamDot color={state.team.color} icon={state.team.icon} size="lg" />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-white/50">Playing for</div>
              <div className="truncate text-lg font-extrabold">{state.team.name}</div>
              <div className="mt-0.5 text-xs font-bold text-amber-200">
                Your points: {myPoints}
                {myPlayerRow ? ` · #${myPlayerRow.position}` : ''}
              </div>
            </div>
            <div className="shrink-0 text-right">
              <div className="flex items-center justify-end gap-1 text-[0.65rem] font-extrabold tracking-wide text-white/45 uppercase">{state.scoringMode === 'championship' ? <><Icon name="trophy" className="h-3 w-3" /> Team</> : 'Team'}</div>
              <div className="text-2xl font-black tabular-nums">{myScore}</div>
              <div className="text-[0.6rem] font-bold text-white/40 uppercase">{state.scoringMode === 'championship' ? 'champ pts' : 'points'}</div>
            </div>
          </>
        ) : (
          <div>
            <div className="text-sm text-white/65">You are not on a team. You can still take part when the host passes the phone to you.</div>
            <div className="mt-1 text-xs font-bold text-amber-200">
              Your points: {myPoints}
              {myPlayerRow ? ` · #${myPlayerRow.position}` : ''}
            </div>
          </div>
        )}
      </Card>
      <p className="text-center text-xs text-white/45">Team points update live. Player points are personal bonus awards from the host. Keep this page open for private prompts.</p>

      {state.status === 'ended' ? (
        <Card className="text-center">
          <div className="mx-auto mb-2 flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-300/30 bg-gradient-to-br from-amber-400/25 to-pink-500/15 text-amber-200 shadow-lg shadow-amber-500/15" aria-hidden="true">
            <Icon name="trophy" className="h-8 w-8" />
          </div>
          <div className="mt-1 text-xs font-extrabold tracking-[0.22em] text-amber-200 uppercase">Night over</div>
          <div className="mt-1 text-2xl font-black">
            {championIds.length > 0 ? teams.filter((t) => championIds.includes(t.id)).map((t) => t.name).join(' & ') : 'No champion'} win{championIds.length === 1 ? 's' : ''}!
          </div>
        </Card>
      ) : state.game ? (
        state.game.view?.kind === 'choice-quiz' ? (
          <PlayerQuizCard game={state.game as PlayerGame & { view: ChoiceQuizView }} offset={offset} teams={teams} myTeamId={state.team?.id ?? null} sendGame={sendGame} />
        ) : state.game.view?.kind === 'final-showdown' ? (
          <PlayerFinalShowdownCard game={state.game as PlayerGame & { view: FinalShowdownView }} offset={offset} sendGame={sendGame} />
        ) : state.playMode === 'all-playing' ? (
          <PlayerWatchCard game={state.game} offset={offset} />
        ) : (
          <PlayerControllerCard game={state.game} offset={offset} />
        )
      ) : (
        <Card className="text-sm text-white/65">The host is setting things up. Keep this page open — your private prompts will appear here when it is your turn.</Card>
      )}

      <div>
        <h2 className="mb-2 text-xs font-extrabold tracking-[0.22em] text-white/50 uppercase">Leaderboards</h2>
        <div className="mb-2 grid grid-cols-2 gap-1.5 rounded-2xl border border-white/10 bg-black/25 p-1.5" role="tablist" aria-label="Leaderboard">
          {([
            { id: 'teams' as const, label: 'Teams', icon: 'users' as const },
            { id: 'players' as const, label: 'Players', icon: 'user' as const },
          ]).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={board === t.id}
              onClick={() => setBoard(t.id)}
              className={cn(
                'inline-flex min-h-[2.4rem] items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-extrabold transition-colors',
                board === t.id ? 'bg-gradient-to-r from-pink-500 to-violet-500 text-white shadow-lg shadow-pink-500/20' : 'text-white/60 hover:bg-white/8',
              )}
            >
              <Icon name={t.icon} className="h-4 w-4" /> {t.label}
            </button>
          ))}
        </div>

        {board === 'teams' ? (
          <div className="space-y-1.5">
            {teams.length === 0 && <div className="rounded-2xl border border-dashed border-white/15 px-4 py-5 text-center text-sm text-white/55">No teams yet. The host will add teams soon.</div>}
            {teams.map((t) => (
              <div
                key={t.id}
                className={cn(
                  'flex items-center gap-2 rounded-2xl border px-3 py-2',
                  myTeam?.id === t.id ? 'border-pink-400/55 bg-pink-500/10' : championIds.includes(t.id) ? 'border-amber-300/50 bg-amber-400/10' : 'border-white/10 bg-white/4',
                )}
              >
                <RankBadge position={t.position} size="sm" inactive={(state.scoringMode === 'championship' ? t.championshipScore : t.totalScore) === 0} />
                <TeamDot color={t.color} icon={t.icon} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-extrabold">{t.name}</span>
                  {myTeam?.id === t.id && <span className="block text-[0.63rem] font-bold tracking-wide text-pink-200 uppercase">Your team</span>}
                </span>
                <span className="text-right">
                  <span className="block leading-none font-black tabular-nums">{state.scoringMode === 'championship' ? t.championshipScore : t.totalScore}</span>
                  {state.scoringMode === 'championship' && <span className="mt-0.5 block text-[0.58rem] font-bold text-white/40 uppercase">{t.totalScore} native</span>}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="thin-scroll max-h-80 space-y-1.5 overflow-y-auto pr-0.5">
            {players.length === 0 && <div className="rounded-2xl border border-dashed border-white/15 px-4 py-5 text-center text-sm text-white/55">No players yet.</div>}
            {players.map((p) => (
              <div
                key={p.id}
                className={cn(
                  'flex items-center gap-2 rounded-2xl border px-3 py-2',
                  p.id === state.playerId ? 'border-pink-400/55 bg-pink-500/10' : 'border-white/10 bg-white/4',
                )}
              >
                <RankBadge position={p.position} size="sm" inactive={p.points === 0} />
                <PlayerAvatar name={p.name} color={p.teamColor} icon={p.teamIcon} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-extrabold">
                    {p.name}
                    {p.id === state.playerId && <span className="ml-1.5 rounded-full bg-pink-500/25 px-1.5 py-0.5 text-[0.58rem] font-black text-pink-100 uppercase">You</span>}
                  </span>
                  <span className="block truncate text-xs text-white/45">{p.teamName ?? 'No team'}</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block leading-none font-black text-amber-200 tabular-nums">{p.points}</span>
                  <span className="mt-0.5 block text-[0.58rem] font-bold text-white/40 uppercase">bonus</span>
                </span>
              </div>
            ))}
            <p className="pt-1 text-center text-[0.68rem] text-white/40">Player points are personal bonus points from the host.</p>
          </div>
        )}
      </div>

      <p className="mt-auto text-center text-xs text-white/40">Pick answers on this phone when a quiz shows choices. Host controls live only on the host phone.</p>

      {/* Private reveal targeted at this player */}
      {reveal && (
        <div className="fixed inset-0 z-50 flex flex-col bg-[#070B1C] px-5 py-6" role="dialog" aria-modal="true" aria-label="Private prompt">
          <div className="mx-auto flex min-h-full w-full max-w-md flex-col">
            <div className="text-center">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/40 bg-amber-400/15 px-3 py-1 text-[0.68rem] font-extrabold tracking-[0.2em] text-amber-100 uppercase">
                <Icon name="lock" className="h-3 w-3" /> Just for you
              </span>
            </div>
            {!showSecret ? (
              <div className="flex flex-1 flex-col justify-center gap-5 text-center">
                <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-[2rem] border border-pink-300/25 bg-gradient-to-br from-pink-500/25 via-violet-500/20 to-cyan-400/15 text-amber-100 shadow-2xl shadow-violet-700/25" aria-hidden="true">
                  <Icon name="eyeOff" className="h-12 w-12" strokeWidth={1.7} />
                </div>
                <h1 className="text-3xl font-black">You have a secret prompt</h1>
                <p className="text-white/65">Make sure nobody who should not see it is looking at your screen.</p>
                <Button size="big" onClick={() => setShowSecret(true)}>
                  <Icon name="eye" className="h-5 w-5" /> Tap to Reveal
                </Button>
              </div>
            ) : (
              <div className="flex flex-1 flex-col justify-center gap-4">
                <div className="text-center text-xs font-extrabold tracking-[0.22em] text-cyan-200 uppercase">{reveal.title}</div>
                <div className="glass rounded-[2rem] border-2 border-pink-400/40 p-6 text-center text-3xl leading-snug font-black break-words">{reveal.prompt}</div>
                {reveal.note && <p className="rounded-2xl border border-white/10 bg-white/5 p-3 text-center text-sm text-white/70">{reveal.note}</p>}
                <Button size="big" variant="cyan" onClick={() => setShowSecret(false)}>
                  <Icon name="eyeOff" className="h-5 w-5" /> Hide Prompt
                </Button>
                <p className="text-center text-xs text-white/45">This prompt stays on your phone until the host ends your turn.</p>
              </div>
            )}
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
  const [initial] = useState<{ creds: PlayerCreds | null; stale: PlayerCreds | null }>(() => {
    const saved = loadPlayerCreds();
    if (!saved) return { creds: null, stale: null };
    // A join link for another session replaces the saved player details.
    if (routeCode && saved.code !== routeCode) return { creds: null, stale: saved };
    return { creds: saved, stale: null };
  });
  const [creds, setCreds] = useState<PlayerCreds | null>(initial.creds);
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
    if (initial.stale) {
      // Leave the old session when the player opens a link for a new session.
      void leaveSession(initial.stale.sessionId, initial.stale.playerId, initial.stale.playerToken).catch(() => {});
      clearPlayerCreds();
    }
    // Auto-look-up when arriving from a join link with a code.
    if (routeCode && !initial.creds) void find();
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
      const cleanCode = code.trim().toUpperCase();
      const res = await joinSession(cleanCode, name.trim(), teamId, kind, kind === 'child' ? ageGroup : null);
      const next: PlayerCreds = { sessionId: res.sessionId, playerId: res.playerId, playerToken: res.playerToken, name: res.playerName, code: cleanCode };
      savePlayerCreds(next);
      setCreds(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join the session.');
    } finally {
      setJoining(false);
    }
  };

  const leave = async () => {
    if (!creds) return;
    try {
      await leaveSession(creds.sessionId, creds.playerId, creds.playerToken);
    } catch {
      // Leave locally even if the server cannot be reached.
    }
    clearPlayerCreds();
    setCreds(null);
    setInfo(null);
    setError(null);
  };

  if (creds) {
    return (
      <PlayerHome
        creds={creds}
        onLeave={() => {
          void leave();
        }}
      />
    );
  }

  return (
    <main className="relative mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-5 pt-6 pb-10">
      <Aurora />
      <header className="stage-card rounded-[1.75rem] px-5 py-5 text-center">
        <Link to="/" className="eyebrow justify-center text-amber-200/80">
          <Icon name="mic" className="h-3.5 w-3.5" /> GAME NIGHT
        </Link>
        <h1 className="heading-xl mt-2 text-3xl">Join the game</h1>
        <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-white/60">Pick answers on your phone when a quiz shows choices. Scores, prompts and host controls stay in sync with the TV and host phone.</p>
      </header>
      <SiteNav />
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
                  { value: 'adult', label: 'Adult', icon: 'user' },
                  { value: 'child', label: 'Child', icon: 'child' },
                ] as { value: PlayerKind; label: string; icon: 'user' | 'child' }[]).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={kind === opt.value}
                    onClick={() => setKind(opt.value)}
                    className={cn(
                      'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border-2 px-3 py-2 text-sm font-extrabold',
                      kind === opt.value ? 'border-amber-300/70 bg-amber-400/15 text-amber-100' : 'border-white/10 bg-white/4 text-white/70',
                    )}
                  >
                    <Icon name={opt.icon} className="h-4 w-4" /> {opt.label}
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
              {joining ? 'Joining…' : <>Join Game Night <Icon name="arrowRight" className="h-5 w-5" /></>}
            </Button>
          </div>
        )}
      </Card>
      <div className="mx-auto flex flex-wrap items-center justify-center gap-2">
        <Link to="/" className="btn btn-ghost btn-sm">
          <Icon name="arrowLeft" className="h-4 w-4" /> Front page
        </Link>
        <Link to="/info" className="btn btn-ghost btn-sm">
          <Icon name="info" className="h-4 w-4" /> Info
        </Link>
      </div>
    </main>
  );
}
