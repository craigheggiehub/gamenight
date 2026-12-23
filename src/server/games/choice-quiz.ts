import type { ContentItem, GameMeta, PlayerAnswerSummary } from '../../shared/types';
import type { GameModule, GameRuntime, InternalSession, ViewRuntime } from '../engine/types';
import { GameError } from '../engine/types';
import { defaultContentFilter, readInt, readStringArray } from './helpers';

export interface QuizFormatSpec {
  id: string;
  label: string;
  kind: 'choice' | 'clues' | 'closest';
}

const QUIZ_FORMATS: QuizFormatSpec[] = [
  { id: 'multiple-choice', label: 'Multiple Choice', kind: 'choice' },
  { id: 'true-false', label: 'True or False', kind: 'choice' },
  { id: 'who-am-i', label: 'Who Am I?', kind: 'clues' },
  { id: 'higher-or-lower', label: 'Higher or Lower', kind: 'choice' },
  { id: 'closest-answer', label: 'Closest Answer', kind: 'closest' },
];

const CLUE_POINTS = [15, 10, 5, 5, 5, 5];
const STANDARD_POINTS = 10;

function norm(v: string): string {
  return v.trim().toLowerCase();
}

export function createChoiceQuizModule(opts: {
  id: string;
  meta: GameMeta;
  contentTypes: string[];
  formatSpecs: QuizFormatSpec[];
}): GameModule {
  const { meta, formatSpecs, contentTypes } = opts;
  const formatById = new Map(formatSpecs.map((f) => [f.id, f]));

  function getConfig(rt: { instance: { config: Record<string, any>; state: Record<string, any> } }) {
    const c = rt.instance.config;
    const formats: string[] = Array.isArray(c.formats) ? c.formats.filter((f: string) => formatById.has(f)) : [];
    return {
      rounds: readInt(c.rounds, 6, 1, 30),
      timerSeconds: readInt(c.timerSeconds, 30, 5, 300),
      formats: formats.length > 0 ? formats : formatSpecs.map((f) => f.id),
      categories: Array.isArray(c.categories) ? (c.categories as string[]) : [],
      autoScore: c.autoScore !== false,
    };
  }

  function pointsFor(item: ContentItem, cluesRevealed: number, kind: string): number {
    if (kind === 'clues') {
      const idx = Math.min(Math.max(cluesRevealed - 1, 0), CLUE_POINTS.length - 1);
      return CLUE_POINTS[idx];
    }
    return STANDARD_POINTS;
  }

  function itemMatches(rt: { session: InternalSession; instance: { config: Record<string, any> }; content: ViewRuntime['content'] }, item: ContentItem): boolean {
    const cfg = getConfig(rt as any);
    const spec = item.format ? formatById.get(item.format) : undefined;
    if (!spec || !cfg.formats.includes(spec.id)) return false;
    if (cfg.categories.length > 0 && !cfg.categories.includes(item.category)) return false;
    return defaultContentFilter(rt.session)(item);
  }

  function findPool(rt: ViewRuntime): ContentItem[] {
    return contentTypes.flatMap((t) => rt.content.byType(t)).filter((i) => itemMatches(rt as any, i));
  }

  function loadQuestion(rt: GameRuntime, nextIndex: number) {
    const s = rt.instance.state;
    const cfg = rt.config as any;
    s.turnIndex = nextIndex;
    rt.instance.round = nextIndex + 1;
    const teamId = s.turnQueue[nextIndex] as string | undefined;
    if (!teamId || !rt.team(teamId)) {
      // A team in the queue was removed mid-game: skip to the next valid turn.
      if (nextIndex + 1 < s.turnQueue.length) {
        return loadQuestion(rt, nextIndex + 1);
      }
      rt.completeGame();
      return;
    }
    rt.instance.activeTeamId = teamId;
    const picked = rt.pickItemAny(contentTypes, (i) => itemMatches(rt as any, i));
    if (!picked) throw new GameError('No questions match these settings. Try different categories or difficulty.', 'no_content');
    s.item = picked.item;
    s.poolExhausted = !!picked.exhausted || !!s.poolExhausted;
    const spec = formatById.get(picked.item.format ?? 'multiple-choice')!;
    s.format = spec.id;
    s.cluesRevealed = spec.kind === 'clues' ? 1 : 0;
    s.revealed = false;
    s.skipped = false;
    s.scored = false;
    s.verdict = null;
    s.awarded = 0;
    s.awardedTeamId = null;
    s.awardedPlayerId = null;
    s.awardedPlayerName = null;
    s.teamAnswer = null;
    s.playerAnswers = {};
    s.guesses = [];
    s.submittedTeamIds = [];
    s.closestTeamIds = null;
    rt.instance.phase = 'question';
    rt.startTimer(Math.round((cfg.timerSeconds ?? 30) * 1000), spec.kind === 'closest' ? 'Closest answer' : spec.kind === 'clues' ? 'Who am I?' : 'Answer');
  }

  function addPoints(rt: GameRuntime, teamId: string, points: number, reason: string) {
    if (points > 0) rt.award(teamId, points, reason);
  }

  // Stop a live clock without erasing the "time is up" expired state on the TV.
  function stopClock(rt: GameRuntime) {
    const status = rt.instance.timer?.status;
    if (status === 'running' || status === 'paused') rt.stopTimer();
  }

  function logTurn(rt: GameRuntime, outcome: 'correct' | 'wrong' | 'skipped', points: number, teamId?: string) {
    const s = rt.instance.state;
    const item = s.item as ContentItem;
    s.turnLog.push({
      round: rt.instance.round,
      teamId: teamId ?? rt.instance.activeTeamId,
      itemId: item.id,
      prompt: item.prompt,
      correctAnswer: item.correctAnswer ?? String(item.numericAnswer ?? ''),
      outcome,
      points,
    });
  }

  function applyVerdict(rt: GameRuntime, correct: boolean) {
    const s = rt.instance.state;
    if (s.scored) throw new GameError('Points for this turn are already settled. Use score controls to adjust.');
    const item = s.item as ContentItem;
    const spec = formatById.get(s.format)!;
    const teamId = rt.instance.activeTeamId;
    if (!teamId) throw new GameError('There is no active team for this question.');
    const pts = correct ? pointsFor(item, s.cluesRevealed, spec.kind) : 0;
    s.scored = true;
    s.verdict = correct ? 'correct' : 'wrong';
    s.awarded = pts;
    s.awardedTeamId = correct ? teamId : null;
    s.awardedPlayerId = null;
    s.awardedPlayerName = null;
    if (correct) addPoints(rt, teamId, pts, `${meta.name}: correct answer`);
    logTurn(rt, correct ? 'correct' : 'wrong', pts);
  }

  function computeClosest(rt: GameRuntime) {
    const s = rt.instance.state;
    const item = s.item as ContentItem;
    const target = item.numericAnswer as number;
    const valid = (s.guesses as { teamId: string; value: number }[]).filter((g) => rt.team(g.teamId));
    if (valid.length === 0) return [];
    let minDiff = Infinity;
    for (const g of valid) minDiff = Math.min(minDiff, Math.abs(g.value - target));
    return valid.filter((g) => Math.abs(Math.abs(g.value - target) - minDiff) < 1e-9).map((g) => g.teamId);
  }

  function awardClosest(rt: GameRuntime) {
    const s = rt.instance.state;
    if (s.scored) throw new GameError('Points for this turn are already settled.');
    const winners = (s.closestTeamIds ?? []) as string[];
    if (winners.length === 0) throw new GameError('No team was close enough to score.');
    for (const teamId of winners) {
      addPoints(rt, teamId, STANDARD_POINTS, `${meta.name}: closest answer`);
      logTurn(rt, 'correct', STANDARD_POINTS, teamId);
    }
    s.scored = true;
    s.verdict = 'correct';
    s.awarded = STANDARD_POINTS * winners.length;
  }

  const module: GameModule = {
    id: opts.id,
    meta,

    defaultConfig(session) {
      return {
        rounds: Math.min(20, Math.max(1, session.settings.rounds)),
        timerSeconds: session.settings.defaultTimerSeconds,
        formats: formatSpecs.map((f) => f.id),
        categories: [],
        autoScore: true,
      };
    },

    planConfig(session, rounds) {
      return { ...this.defaultConfig(session), rounds: Math.max(1, Math.min(30, rounds)) };
    },

    start(rt, config) {
      const teams = rt.activeTeams();
      if (teams.length === 0) throw new GameError('Add at least one team before starting.');
      const rounds = readInt(config.rounds, 6, 1, 30);
      const formats = readStringArray(config.formats)?.filter((f) => formatById.has(f)) ?? formatSpecs.map((f) => f.id);
      const categories = readStringArray(config.categories) ?? [];
      const normalized = {
        rounds,
        timerSeconds: readInt(config.timerSeconds, rt.session.settings.defaultTimerSeconds, 5, 300),
        formats: formats.length > 0 ? formats : formatSpecs.map((f) => f.id),
        categories,
        autoScore: config.autoScore !== false,
      };
      rt.instance.config = normalized;
      rt.instance.totalRounds = rounds;
      rt.instance.round = 0;
      rt.instance.activeTeamId = null;
      rt.instance.phase = 'intro';
      const queue = rt.planTurns(rounds);
      rt.instance.state = {
        turnQueue: queue,
        turnIndex: -1,
        cluesRevealed: 0,
        playerAnswers: {},
        guesses: [],
        submittedTeamIds: [],
        revealed: false,
        skipped: false,
        scored: false,
        verdict: null,
        awarded: 0,
        awardedTeamId: null,
        awardedPlayerId: null,
        awardedPlayerName: null,
        closestTeamIds: null,
        turnLog: [],
        poolExhausted: false,
      };
      const pool = findPool(rt as unknown as ViewRuntime);
      if (pool.length === 0) {
        throw new GameError('No questions match these settings. Try different categories or difficulty.', 'no_content');
      }
      rt.instance.state.poolSize = pool.length;
    },

    action(rt, action) {
      const inst = rt.instance;
      const s = inst.state;
      const cfg = getConfig(rt as any);
      if (inst.phase === 'intro') {
        if (action.type === 'start') {
          loadQuestion(rt, 0);
          return;
        }
        throw new GameError('Press start to begin the first question.');
      }
      if (inst.phase !== 'question' && inst.phase !== 'revealed') {
        throw new GameError('That action is not available now.');
      }
      switch (action.type) {
        case 'next_clue': {
          if (inst.phase !== 'question' || s.format !== 'who-am-i') throw new GameError('Clues are not available for this question.');
          const item = s.item as ContentItem;
          const total = item.clues?.length ?? 0;
          if (s.cluesRevealed >= total) throw new GameError('All clues are already showing.');
          s.cluesRevealed += 1;
          return;
        }
        case 'answer': {
          if (inst.phase !== 'question') throw new GameError('Answers are closed.');
          if (inst.timer?.status === 'expired') throw new GameError('Time is up. Answers are closed.');
          const spec = formatById.get(s.format)!;
          if (spec.kind !== 'choice') throw new GameError('This question needs the host to reveal the answer.');
          const item = s.item as ContentItem;
          const choice = typeof action.choice === 'string' ? action.choice : '';
          if (!item.choices?.includes(choice)) throw new GameError('That is not one of the choices.');
          stopClock(rt);
          s.teamAnswer = choice;
          s.revealed = true;
          inst.phase = 'revealed';
          if (cfg.autoScore) {
            applyVerdict(rt, norm(choice) === norm(item.correctAnswer ?? ''));
          }
          return;
        }
        case 'submit_guess': {
          if (s.format !== 'closest-answer') throw new GameError('Guesses are only used in Closest Answer.');
          if (inst.phase !== 'question') throw new GameError('Answers are closed.');
          const teamId = String(action.teamId ?? '');
          if (!rt.team(teamId)) throw new GameError('Unknown team.');
          const value = Number(action.value);
          if (!Number.isFinite(value) || Math.abs(value) > 1e12) throw new GameError('Enter a number.');
          const list = s.guesses as { teamId: string; value: number }[];
          const existing = list.find((g) => g.teamId === teamId);
          if (existing) existing.value = value;
          else list.push({ teamId, value });
          if (!s.submittedTeamIds.includes(teamId)) s.submittedTeamIds.push(teamId);
          return;
        }
        case 'lock_guesses': {
          if (s.format !== 'closest-answer') throw new GameError('Guesses are only used in Closest Answer.');
          if (inst.phase !== 'question') throw new GameError('Answers are already locked.');
          if ((s.guesses as any[]).length === 0) throw new GameError('Enter at least one team guess before locking.');
          stopClock(rt);
          s.revealed = true;
          inst.phase = 'revealed';
          s.closestTeamIds = computeClosest(rt);
          if (cfg.autoScore) awardClosest(rt);
          return;
        }
        case 'reveal': {
          if (inst.phase !== 'question') throw new GameError('The answer is already revealed.');
          stopClock(rt);
          s.revealed = true;
          inst.phase = 'revealed';
          if (s.format === 'closest-answer') {
            if ((s.guesses as any[]).length > 0) {
              s.closestTeamIds = computeClosest(rt);
              if (cfg.autoScore) awardClosest(rt);
            } else {
              s.skipped = true;
              s.scored = true;
              logTurn(rt, 'skipped', 0);
            }
          } else {
            s.skipped = action.skip === true;
            if (s.skipped) {
              s.scored = true;
              s.verdict = null;
              logTurn(rt, 'skipped', 0);
            }
          }
          return;
        }
        case 'verdict': {
          if (inst.phase !== 'revealed') throw new GameError('Reveal the answer first.');
          if (s.skipped) throw new GameError('This question was skipped. Use score controls to add points.');
          if (rt.session.settings.playMode === 'all-playing') {
            throw new GameError('Tap the team that was asked (or one of its players) to assign points, or choose no one got it right.');
          }
          if (s.format === 'closest-answer') throw new GameError('Use "Award closest" for a Closest Answer question.');
          const result = action.result === 'correct' ? 'correct' : action.result === 'wrong' ? 'wrong' : null;
          if (!result) throw new GameError('Choose correct or wrong.');
          applyVerdict(rt, result === 'correct');
          return;
        }
        case 'award_team': {
          if (s.format === 'closest-answer') throw new GameError('Use "Award closest" for a Closest Answer question.');
          if (s.scored) throw new GameError('Points for this turn are already settled. Use score controls to adjust.');
          if (s.skipped) throw new GameError('This question was skipped. Use score controls to add points.');
          if (inst.phase !== 'revealed' && rt.session.settings.playMode !== 'controller') {
            throw new GameError('Wait for the timer or reveal the answer before assigning points.');
          }
          const teamId = String(action.teamId ?? '');
          if (!rt.team(teamId)) throw new GameError('Unknown team.');
          if (!inst.activeTeamId || teamId !== inst.activeTeamId) {
            throw new GameError('Points can only go to the team that was asked. Use the Points panel to adjust scores.');
          }
          const item = s.item as ContentItem;
          const spec = formatById.get(s.format)!;
          const pts = pointsFor(item, s.cluesRevealed, spec.kind);
          stopClock(rt);
          s.revealed = true;
          inst.phase = 'revealed';
          s.scored = true;
          s.verdict = 'correct';
          s.awarded = pts;
          s.awardedTeamId = teamId;
          s.awardedPlayerId = null;
          s.awardedPlayerName = null;
          addPoints(rt, teamId, pts, `${meta.name}: correct answer`);
          logTurn(rt, 'correct', pts, teamId);
          return;
        }
        case 'award_player': {
          if (s.format === 'closest-answer') throw new GameError('Use "Award closest" for a Closest Answer question.');
          if (s.scored) throw new GameError('Points for this turn are already settled. Use score controls to adjust.');
          if (s.skipped) throw new GameError('This question was skipped. Use score controls to add points.');
          if (inst.phase !== 'revealed' && rt.session.settings.playMode !== 'controller') {
            throw new GameError('Wait for the timer or reveal the answer before assigning points.');
          }
          const player = rt.session.players.find((p) => p.id === String(action.playerId ?? ''));
          if (!player) throw new GameError('Unknown player.');
          if (!inst.activeTeamId || player.teamId !== inst.activeTeamId) {
            throw new GameError('Points can only go to a player on the team that was asked. Use the Points panel to adjust scores.');
          }
          const item = s.item as ContentItem;
          const spec = formatById.get(s.format)!;
          const pts = pointsFor(item, s.cluesRevealed, spec.kind);
          stopClock(rt);
          s.revealed = true;
          inst.phase = 'revealed';
          s.scored = true;
          s.verdict = 'correct';
          s.awarded = pts;
          s.awardedTeamId = null;
          s.awardedPlayerId = player.id;
          s.awardedPlayerName = player.name;
          rt.awardPlayer(player.id, pts, `${meta.name}: correct answer`);
          logTurn(rt, 'correct', pts, player.teamId ?? undefined);
          return;
        }
        case 'no_answer': {
          if (inst.phase !== 'revealed') throw new GameError('Reveal the answer before closing this question.');
          if (s.scored) throw new GameError('Points for this turn are already settled.');
          if (s.format === 'closest-answer') throw new GameError('Use "Award closest" for a Closest Answer question.');
          s.skipped = true;
          s.scored = true;
          s.verdict = null;
          s.awarded = 0;
          stopClock(rt);
          logTurn(rt, 'skipped', 0);
          return;
        }
        case 'award_closest': {
          if (s.format !== 'closest-answer' || inst.phase !== 'revealed') throw new GameError('Not available now.');
          awardClosest(rt);
          return;
        }
        case 'next': {
          if (inst.phase !== 'revealed') throw new GameError('Reveal the answer before moving on.');
          if (s.turnIndex + 1 < s.turnQueue.length) {
            loadQuestion(rt, s.turnIndex + 1);
          } else {
            rt.completeGame();
          }
          return;
        }
        default:
          throw new GameError('Unknown action for this game.');
      }
    },

    playerAction(rt, player, action) {
      if (action.type !== 'submit_choice') throw new GameError('Unknown player action.');
      const inst = rt.instance;
      const s = inst.state;
      if (inst.phase !== 'question' || s.revealed) throw new GameError('Answers are closed.');
      if (inst.timer?.status === 'expired') throw new GameError('Time is up. Answers are closed.');
      const spec = formatById.get(s.format);
      if (!spec || spec.kind !== 'choice') throw new GameError('This question does not take phone choices.');
      if (!inst.activeTeamId || player.teamId !== inst.activeTeamId) throw new GameError("It is not your team's turn to answer.");
      const item = s.item as ContentItem;
      const choice = typeof action.choice === 'string' ? action.choice : '';
      if (!item.choices?.includes(choice)) throw new GameError('That is not one of the choices.');
      if (!s.playerAnswers || typeof s.playerAnswers !== 'object') s.playerAnswers = {};
      (s.playerAnswers as Record<string, string>)[player.id] = choice;
    },

    playerView(rt, player) {
      const view = buildView(rt, false) as Record<string, any>;
      const inst = rt.instance;
      const s = inst.state;
      const spec = s.format ? formatById.get(s.format) : undefined;
      const answers = (s.playerAnswers ?? {}) as Record<string, string>;
      view.myAnswer = spec?.kind === 'choice' ? (answers[player.id] ?? null) : null;
      view.canAnswer =
        !!spec &&
        spec.kind === 'choice' &&
        inst.phase === 'question' &&
        !s.revealed &&
        inst.timer?.status !== 'expired' &&
        !!inst.activeTeamId &&
        player.teamId === inst.activeTeamId;
      return view as any;
    },

    onTimerExpired(rt) {
      const inst = rt.instance;
      const s = inst.state;
      if (inst.phase !== 'question') return;
      // Controller mode: the quizmaster decides when to reveal. The timer stops,
      // but the answer stays hidden until the host reveals or awards points.
      if (rt.session.settings.playMode === 'controller') return;
      if (s.format === 'closest-answer' && (s.guesses as any[]).length > 0) {
        s.revealed = true;
        inst.phase = 'revealed';
        s.skipped = false;
        s.closestTeamIds = computeClosest(rt);
        const cfg = getConfig(rt as any);
        if (cfg.autoScore) awardClosest(rt);
      } else if (s.format === 'closest-answer') {
        s.revealed = true;
        inst.phase = 'revealed';
        s.skipped = true;
        s.scored = true;
        s.verdict = null;
        logTurn(rt, 'skipped', 0);
      } else {
        // All Playing: reveal the answer when the timer runs out, then let the
        // host assign points to a team or a player (or close with no answer).
        s.revealed = true;
        inst.phase = 'revealed';
        s.skipped = false;
        s.scored = false;
        s.verdict = null;
      }
    },

    publicView(rt) {
      return buildView(rt, false) as any;
    },

    controllerView(rt) {
      return buildView(rt, true) as any;
    },
  };

  function buildView(rt: ViewRuntime, forController: boolean) {
    const inst = rt.instance;
    const s = inst.state;
    const item = s.item as ContentItem | undefined;
    const cfg = getConfig(rt as any);
    if (inst.phase === 'intro' || !item) {
      return {
        kind: 'choice-quiz' as const,
        title: meta.name,
        intro: { rules: meta.howToPlay, scoring: meta.scoring },
        revealed: false,
        formats: formatSpecs.map((f) => ({ id: f.id, label: f.label })),
        poolSize: (s.poolSize as number) ?? 0,
        poolExhausted: !!s.poolExhausted,
      };
    }
    const spec = formatById.get(s.format)!;
    const revealed = !!s.revealed;
    const allClues = item.clues ?? [];
    const cluesShown = revealed ? allClues : allClues.slice(0, s.cluesRevealed);
    const view: Record<string, any> = {
      kind: 'choice-quiz' as const,
      title: meta.name,
      intro: null,
      format: spec.id,
      formatLabel: spec.label,
      formatKind: spec.kind,
      category: item.category,
      difficulty: item.difficulty,
      prompt: item.prompt,
      media: item.media ?? null,
      choices: item.choices ?? undefined,
      clues: spec.kind === 'clues' ? cluesShown : undefined,
      totalClues: spec.kind === 'clues' ? allClues.length : undefined,
      cluesRevealed: s.cluesRevealed,
      revealed,
      skipped: !!s.skipped,
      scored: !!s.scored,
      verdict: s.verdict,
      awarded: s.awarded ?? 0,
      awardedTeamId: s.awardedTeamId ?? null,
      awardedPlayerId: s.awardedPlayerId ?? null,
      awardedPlayerName: s.awardedPlayerName ?? null,
      playMode: rt.session.settings.playMode,
      awaitingAssignment: revealed && !s.scored && !s.skipped && s.verdict === null && spec.kind !== 'closest',
      pointsAvailable: pointsFor(item, s.cluesRevealed, spec.kind),
      autoScore: cfg.autoScore,
      pointsForWhoAmI: spec.kind === 'clues' && !s.scored ? pointsFor(item, s.cluesRevealed, spec.kind) : undefined,
      pointsSchedule: spec.kind === 'clues' ? CLUE_POINTS : undefined,
      submittedTeamIds: spec.kind === 'closest' ? s.submittedTeamIds : undefined,
      poolExhausted: !!s.poolExhausted,
    };
    if (spec.kind === 'choice') {
      const answers = (s.playerAnswers ?? {}) as Record<string, string>;
      view.answeredPlayerCount = rt.session.players.filter((p) => answers[p.id] !== undefined).length;
    }
    if (revealed) {
      view.correctAnswer = item.correctAnswer ?? String(item.numericAnswer ?? '');
      view.explanation = item.explanation ?? null;
      if (spec.kind === 'closest') {
        view.numericAnswer = item.numericAnswer ?? null;
        view.unit = item.unit ?? null;
        view.guesses = (s.guesses as { teamId: string; value: number }[]).map((g) => ({ teamId: g.teamId, value: g.value }));
        view.closestTeamIds = s.closestTeamIds;
      }
    }
    if (forController) {
      // All Playing hides the answer on every screen, including the host phone,
      // until the timer ends or the host taps Reveal. Do not send it too early.
      const hideAnswer = rt.session.settings.playMode === 'all-playing' && !revealed;
      view.secret = hideAnswer
        ? { allClues }
        : {
            correctAnswer: item.correctAnswer ?? String(item.numericAnswer ?? ''),
            explanation: item.explanation ?? '',
            numericAnswer: item.numericAnswer,
            unit: item.unit,
            allClues,
          };
      view.teamAnswer = s.teamAnswer ?? null;
      view.poolExhausted = !!s.poolExhausted;
      if (revealed && spec.kind === 'choice') {
        const answers = (s.playerAnswers ?? {}) as Record<string, string>;
        const list: PlayerAnswerSummary[] = rt.session.players
          .filter((p) => answers[p.id] !== undefined)
          .map((p) => ({
            playerId: p.id,
            playerName: p.name,
            teamId: p.teamId,
            answer: answers[p.id],
            correct: norm(answers[p.id]) === norm(item.correctAnswer ?? ''),
          }));
        view.playerAnswers = list;
      }
    }
    return view;
  }

  return module;
}

export const QUIZ_FORMAT_LIST = QUIZ_FORMATS;
