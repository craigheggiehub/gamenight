import type { ContentItem, GameMeta, PlayerAnswerSummary } from '../../shared/types';
import type { GameModule, GameRuntime, ViewRuntime } from '../engine/types';
import { GameError } from '../engine/types';
import { defaultContentFilter, readInt } from './helpers';

export function createFinalShowdownModule(meta: GameMeta): GameModule {
  const contentType = 'final-showdown';

  function maxWager(score: number): number {
    // Teams with no points yet can still wager up to 10, so the finale always has stakes.
    return Math.max(0, Math.floor(Math.max(score, 10)));
  }

  function loadQuestion(rt: GameRuntime, nextIndex: number) {
    const s = rt.instance.state;
    const picked = rt.pickItem(contentType, defaultContentFilter(rt.session));
    if (!picked) throw new GameError('No Final Showdown questions are available.', 'no_content');
    s.questionIndex = nextIndex;
    s.item = picked.item;
    s.poolExhausted = !!picked.exhausted || !!s.poolExhausted;
    s.wagers = {};
    s.playerAnswers = {};
    s.locked = false;
    s.judgments = {};
    s.pointsByTeam = {};
    s.revealed = false;
    rt.instance.round = nextIndex + 1;
    rt.instance.phase = 'wagering';
    rt.instance.activeTeamId = null;
    rt.instance.timer = { status: 'idle', durationMs: 0 };
  }

  const module: GameModule = {
    id: meta.id,
    meta,
    defaultConfig(session) {
      return { rounds: 1, timerSeconds: Math.max(30, session.settings.defaultTimerSeconds) };
    },
    planConfig(session) {
      return { rounds: 1, timerSeconds: Math.max(30, session.settings.defaultTimerSeconds) };
    },
    start(rt, config) {
      const teams = rt.activeTeams();
      if (teams.length === 0) throw new GameError('Add at least one team before starting.');
      const rounds = readInt(config.rounds, 1, 1, 5);
      const timerSeconds = readInt(config.timerSeconds, 45, 10, 300);
      if (rt.content.byType(contentType).filter(defaultContentFilter(rt.session)).length === 0) {
        throw new GameError('No Final Showdown questions are available for these settings.', 'no_content');
      }
      rt.instance.config = { rounds, timerSeconds };
      rt.instance.totalRounds = rounds;
      rt.instance.round = 0;
      rt.instance.activeTeamId = null;
      rt.instance.phase = 'intro';
      rt.instance.timer = { status: 'idle', durationMs: 0 };
      rt.instance.state = {
        questionIndex: -1,
        wagers: {},
        playerAnswers: {},
        locked: false,
        judgments: {},
        pointsByTeam: {},
        revealed: false,
        turnLog: [],
        poolExhausted: false,
      };
    },
    action(rt, action) {
      const inst = rt.instance;
      const s = inst.state;
      if (inst.phase === 'intro') {
        if (action.type === 'start') {
          loadQuestion(rt, 0);
          return;
        }
        throw new GameError('Press start to begin the wager round.');
      }
      switch (action.type) {
        case 'set_wager': {
          if (inst.phase !== 'wagering') throw new GameError('Wagers are closed.');
          const teamId = String(action.teamId ?? '');
          const team = rt.team(teamId);
          if (!team) throw new GameError('Unknown team.');
          const amount = Number(action.amount);
          if (!Number.isFinite(amount) || !Number.isInteger(amount)) throw new GameError('Wagers must be whole points.');
          if (amount < 0) throw new GameError('Wagers cannot be negative.');
          const max = maxWager(team.totalScore);
          if (amount > max) throw new GameError(`${team.name} can wager at most ${max} points.`);
          s.wagers[teamId] = amount;
          return;
        }
        case 'lock_wagers': {
          if (inst.phase !== 'wagering') throw new GameError('Wagers are already locked.');
          for (const t of rt.activeTeams()) {
            if (s.wagers[t.id] === undefined) s.wagers[t.id] = 0;
          }
          s.locked = true;
          inst.phase = 'question';
          rt.startTimer(readInt(inst.config.timerSeconds, 45, 10, 300) * 1000, 'Final question');
          return;
        }
        case 'reveal': {
          if (inst.phase !== 'question') throw new GameError('The answer is already revealed.');
          rt.stopTimer();
          s.revealed = true;
          inst.phase = 'revealed';
          return;
        }
        case 'judge_team': {
          if (inst.phase !== 'revealed') throw new GameError('Reveal the answer first.');
          const teamId = String(action.teamId ?? '');
          const team = rt.team(teamId);
          if (!team) throw new GameError('Unknown team.');
          if (s.judgments[teamId] !== undefined) throw new GameError(`${team.name} has already been marked.`);
          const correct = action.correct === true;
          s.judgments[teamId] = correct;
          const wager = Number(s.wagers[teamId] ?? 0);
          const delta = correct ? wager : -wager;
          s.pointsByTeam[teamId] = delta;
          if (wager > 0) rt.award(teamId, delta, `${meta.name}: ${correct ? 'correct' : 'wrong'} wager of ${wager}`);
          if (Object.keys(s.judgments).length === rt.activeTeams().length) {
            s.turnLog.push({ round: inst.round, wagers: { ...s.wagers }, judgments: { ...s.judgments }, pointsByTeam: { ...s.pointsByTeam } });
          }
          return;
        }
        case 'next': {
          if (inst.phase !== 'revealed') throw new GameError('Reveal the answer first.');
          const teams = rt.activeTeams();
          if (teams.some((t) => s.judgments[t.id] === undefined)) {
            throw new GameError('Mark every team right or wrong before continuing.');
          }
          if ((s.questionIndex as number) + 1 < inst.totalRounds) loadQuestion(rt, (s.questionIndex as number) + 1);
          else rt.completeGame();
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
      const item = s.item as ContentItem | undefined;
      const choice = typeof action.choice === 'string' ? action.choice : '';
      if (!item?.choices?.includes(choice)) throw new GameError('That is not one of the choices.');
      if (!s.playerAnswers || typeof s.playerAnswers !== 'object') s.playerAnswers = {};
      (s.playerAnswers as Record<string, string>)[player.id] = choice;
    },

    playerView(rt, player) {
      const view = buildView(rt, false) as Record<string, any>;
      const inst = rt.instance;
      const s = inst.state;
      const answers = (s.playerAnswers ?? {}) as Record<string, string>;
      view.myAnswer = inst.phase === 'question' || inst.phase === 'revealed' ? (answers[player.id] ?? null) : null;
      view.canAnswer = inst.phase === 'question' && !s.revealed && inst.timer?.status !== 'expired';
      return view as any;
    },

    onTimerExpired(rt) {
      const inst = rt.instance;
      const s = inst.state;
      if (inst.phase === 'question') {
        s.revealed = true;
        inst.phase = 'revealed';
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
    if (inst.phase === 'intro' || !item) {
      return { kind: 'final-showdown' as const, stage: 'intro' as const, revealed: false, message: meta.tagline, instructions: meta.howToPlay };
    }
    const stage = inst.phase === 'wagering' ? 'wagering' : inst.phase === 'question' ? 'question' : 'revealed';
    const view: Record<string, any> = {
      kind: 'final-showdown' as const,
      stage,
      category: item.category,
      prompt: stage === 'wagering' ? undefined : item.prompt,
      choices: stage === 'wagering' ? undefined : item.choices,
      revealed: stage === 'revealed',
      correctAnswer: stage === 'revealed' ? (item.correctAnswer ?? '') : undefined,
      explanation: stage === 'revealed' ? (item.explanation ?? null) : undefined,
      lockedWagerTeamIds: Object.keys(s.wagers ?? {}),
      judgments: stage === 'revealed' ? s.judgments : undefined,
      pointsByTeam: stage === 'revealed' ? s.pointsByTeam : undefined,
      wagers: stage === 'revealed' ? s.wagers : undefined,
      note:
        stage === 'wagering'
          ? 'Choose your wagers on the phone. The question stays hidden until every wager is locked.'
          : stage === 'question'
            ? 'All wagers are locked. Talk it over and answer before time runs out.'
            : 'Reveal settled. Host marks each team right or wrong on the phone.',
      poolExhausted: !!s.poolExhausted,
    };
    if (stage === 'question' || stage === 'revealed') {
      const answers = (s.playerAnswers ?? {}) as Record<string, string>;
      view.answeredPlayerCount = rt.session.players.filter((p) => answers[p.id] !== undefined).length;
    }
    if (!forController) return view;
    if (stage === 'revealed') {
      const answers = (s.playerAnswers ?? {}) as Record<string, string>;
      const norm = (value: string) => value.trim().toLowerCase();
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
    return {
      ...view,
      wagers: s.wagers ?? {},
      secret: { correctAnswer: item.correctAnswer ?? '', explanation: item.explanation ?? '' },
      allWagersSet: rt.session.teams.filter((t) => t.active).every((t) => s.wagers?.[t.id] !== undefined),
    };
  }

  return module;
}
