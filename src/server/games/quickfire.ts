import type { ContentItem, GameMeta } from '../../shared/types';
import type { GameModule, GameRuntime, ViewRuntime } from '../engine/types';
import { GameError } from '../engine/types';
import { childAgeBand, defaultContentFilter, readInt } from './helpers';

export function createFiveSecondModule(meta: GameMeta): GameModule {
  const contentType = 'five-second-challenge';
  const POINTS = 2;
  const ANSWER_MS = 5000;
  const ADULT_READ_MS = 2000;
  const CHILD_READ_MS = 3000;

  const module: GameModule = {
    id: meta.id,
    meta,
    defaultConfig(session) {
      return { rounds: Math.min(16, Math.max(4, session.settings.rounds + 2)) };
    },
    planConfig(session, rounds) {
      return { rounds: Math.max(3, Math.min(20, rounds)) };
    },
    start(rt, config) {
      const teams = rt.activeTeams();
      if (teams.length === 0) throw new GameError('Add at least one team before starting.');
      const rounds = readInt(config.rounds, 6, 1, 30);
      if (rt.content.byType(contentType).filter(defaultContentFilter(rt.session)).length === 0) {
        throw new GameError('No 5 Second Challenge categories are available.', 'no_content');
      }
      rt.instance.config = { rounds };
      rt.instance.totalRounds = rounds;
      rt.instance.round = 0;
      rt.instance.activeTeamId = null;
      rt.instance.phase = 'intro';
      rt.instance.timer = { status: 'idle', durationMs: 0 };
      rt.instance.state = { turnQueue: rt.planTurns(rounds), turnIndex: -1, scored: false, success: null, points: 0, poolExhausted: false };
    },
    action(rt, action) {
      const inst = rt.instance;
      const s = inst.state;
      if (inst.phase === 'intro') {
        if (action.type === 'start') {
          loadTurn(rt, 0);
          return;
        }
        throw new GameError('Press start to begin.');
      }
      switch (action.type) {
        case 'begin': {
          if (inst.phase !== 'ready') throw new GameError('This turn has already started.');
          inst.phase = 'reading';
          rt.startTimer(childAgeBand(rt.session) ? CHILD_READ_MS : ADULT_READ_MS, 'Reading time');
          return;
        }
        case 'judge': {
          if (inst.phase !== 'playing' && inst.phase !== 'result') throw new GameError('Not available now.');
          if (s.scored) throw new GameError('This turn has already been judged.');
          rt.stopTimer();
          s.scored = true;
          s.success = action.success === true;
          s.points = 0;
          if (s.success && inst.activeTeamId && rt.team(inst.activeTeamId)) {
            rt.award(inst.activeTeamId, POINTS, '5 Second Challenge: three answers');
            s.points = POINTS;
          }
          inst.phase = 'result';
          return;
        }
        case 'next': {
          if (inst.phase !== 'result') throw new GameError('Finish this turn first.');
          if ((s.turnIndex as number) + 1 < (s.turnQueue as string[]).length) loadTurn(rt, (s.turnIndex as number) + 1);
          else rt.completeGame();
          return;
        }
        default:
          throw new GameError('Unknown action for this game.');
      }
    },
    onTimerExpired(rt) {
      const inst = rt.instance;
      if (inst.phase === 'reading') {
        inst.phase = 'playing';
        rt.startTimer(ANSWER_MS, '5 seconds');
        return;
      }
      if (inst.phase === 'playing') {
        inst.phase = 'result';
      }
    },
    publicView(rt) {
      return buildView(rt, false) as any;
    },
    controllerView(rt) {
      return buildView(rt, true) as any;
    },
  };

  function loadTurn(rt: GameRuntime, nextIndex: number) {
    const s = rt.instance.state;
    const queue = s.turnQueue as string[];
    let idx = nextIndex;
    while (idx < queue.length && !rt.team(queue[idx])) idx++;
    if (idx >= queue.length) {
      rt.completeGame();
      return;
    }
    const picked = rt.pickItem(contentType, defaultContentFilter(rt.session));
    if (!picked) throw new GameError('No 5 Second Challenge categories are available.', 'no_content');
    s.turnIndex = idx;
    s.item = picked.item;
    s.poolExhausted = !!picked.exhausted || !!s.poolExhausted;
    s.scored = false;
    s.success = null;
    s.points = 0;
    rt.instance.round = idx + 1;
    rt.instance.activeTeamId = queue[idx];
    rt.instance.phase = 'ready';
    rt.instance.timer = { status: 'idle', durationMs: 0 };
  }

  function buildView(rt: ViewRuntime, forController: boolean) {
    const inst = rt.instance;
    const s = inst.state;
    const item = s.item as ContentItem | undefined;
    if (inst.phase === 'intro' || !item) {
      return { kind: 'five-second' as const, title: meta.name, stage: 'ready' as const, message: meta.tagline, instructions: meta.howToPlay };
    }
    const stage =
      inst.phase === 'ready' ? 'ready' : inst.phase === 'reading' ? 'reading' : inst.phase === 'playing' ? 'playing' : 'result';
    const team = rt.session.teams.find((t) => t.id === inst.activeTeamId);
    const view: Record<string, any> = {
      kind: 'five-second' as const,
      title: meta.name,
      stage,
      teamId: inst.activeTeamId ?? undefined,
      teamName: team?.name,
      prompt: stage === 'ready' ? null : item.prompt,
      success: stage === 'result' ? s.success : null,
      points: stage === 'result' ? s.points : undefined,
      message:
        stage === 'ready'
          ? `${team?.name ?? 'Team'}, get ready…`
          : stage === 'reading'
            ? 'Read the category!'
            : stage === 'playing'
              ? 'Name three things!'
              : s.success
                ? 'Three answers!'
                : s.scored
                  ? 'Missed it!'
                  : "Time's up!",
      poolExhausted: !!s.poolExhausted,
    };
    if (forController) view.judged = !!s.scored;
    return view;
  }

  return module;
}

export function createCategoriesModule(meta: GameMeta): GameModule {
  const contentType = 'categories';

  const module: GameModule = {
    id: meta.id,
    meta,
    defaultConfig(session) {
      return { rounds: Math.min(12, Math.max(3, session.settings.rounds)), timerSeconds: Math.min(90, Math.max(15, session.settings.defaultTimerSeconds)) };
    },
    planConfig(session, rounds) {
      return { rounds: Math.max(2, Math.min(12, Math.ceil(rounds / 2))), timerSeconds: session.settings.defaultTimerSeconds >= 45 ? 45 : 30 };
    },
    start(rt, config) {
      const teams = rt.activeTeams();
      if (teams.length === 0) throw new GameError('Add at least one team before starting.');
      const rounds = readInt(config.rounds, 4, 1, 20);
      const timerSeconds = readInt(config.timerSeconds, 30, 10, 180);
      if (rt.content.byType(contentType).filter(defaultContentFilter(rt.session)).length === 0) {
        throw new GameError('No categories are available.', 'no_content');
      }
      rt.instance.config = { rounds, timerSeconds };
      rt.instance.totalRounds = rounds;
      rt.instance.round = 0;
      rt.instance.activeTeamId = null;
      rt.instance.phase = 'intro';
      rt.instance.timer = { status: 'idle', durationMs: 0 };
      rt.instance.state = { turnQueue: rt.planTurns(rounds), turnIndex: -1, count: 0, awarded: false, points: 0, poolExhausted: false };
    },
    action(rt, action) {
      const inst = rt.instance;
      const s = inst.state;
      if (inst.phase === 'intro') {
        if (action.type === 'start') {
          loadTurn(rt, 0);
          return;
        }
        throw new GameError('Press start to begin.');
      }
      switch (action.type) {
        case 'begin': {
          if (inst.phase !== 'ready') throw new GameError('This turn has already started.');
          s.count = 0;
          inst.phase = 'playing';
          rt.startTimer(readInt(inst.config.timerSeconds, 30, 10, 180) * 1000, 'Categories');
          return;
        }
        case 'add_point': {
          if (inst.phase !== 'playing') throw new GameError('Start the timer first.');
          s.count = Math.min(99, (s.count as number) + 1);
          return;
        }
        case 'remove_point': {
          if (inst.phase !== 'playing') throw new GameError('Start the timer first.');
          s.count = Math.max(0, (s.count as number) - 1);
          return;
        }
        case 'finish': {
          if (inst.phase !== 'playing') throw new GameError('This turn is not running.');
          finishTurn(rt);
          return;
        }
        case 'next': {
          if (inst.phase !== 'result') throw new GameError('Finish this turn first.');
          if ((s.turnIndex as number) + 1 < (s.turnQueue as string[]).length) loadTurn(rt, (s.turnIndex as number) + 1);
          else rt.completeGame();
          return;
        }
        default:
          throw new GameError('Unknown action for this game.');
      }
    },
    onTimerExpired(rt) {
      if (rt.instance.phase === 'playing') finishTurn(rt);
    },
    publicView(rt) {
      return buildView(rt, false) as any;
    },
    controllerView(rt) {
      return buildView(rt, true) as any;
    },
  };

  function loadTurn(rt: GameRuntime, nextIndex: number) {
    const s = rt.instance.state;
    const queue = s.turnQueue as string[];
    let idx = nextIndex;
    while (idx < queue.length && !rt.team(queue[idx])) idx++;
    if (idx >= queue.length) {
      rt.completeGame();
      return;
    }
    const picked = rt.pickItem(contentType, defaultContentFilter(rt.session));
    if (!picked) throw new GameError('No categories are available.', 'no_content');
    s.turnIndex = idx;
    s.item = picked.item;
    s.poolExhausted = !!picked.exhausted || !!s.poolExhausted;
    s.count = 0;
    s.awarded = false;
    s.points = 0;
    rt.instance.round = idx + 1;
    rt.instance.activeTeamId = queue[idx];
    rt.instance.phase = 'ready';
    rt.instance.timer = { status: 'idle', durationMs: 0 };
  }

  function finishTurn(rt: GameRuntime) {
    const s = rt.instance.state;
    const inst = rt.instance;
    if (s.awarded) return;
    rt.stopTimer();
    s.awarded = true;
    const count = s.count as number;
    s.points = count;
    if (count > 0 && inst.activeTeamId && rt.team(inst.activeTeamId)) {
      rt.award(inst.activeTeamId, count, `${meta.name}: ${count} answers`);
    }
    inst.phase = 'result';
  }

  function buildView(rt: ViewRuntime, forController: boolean) {
    const inst = rt.instance;
    const s = inst.state;
    const item = s.item as ContentItem | undefined;
    if (inst.phase === 'intro' || !item) {
      return { kind: 'categories' as const, title: meta.name, stage: 'ready' as const, message: meta.tagline, instructions: meta.howToPlay };
    }
    const stage = inst.phase === 'ready' ? 'ready' : inst.phase === 'playing' ? 'playing' : 'result';
    const team = rt.session.teams.find((t) => t.id === inst.activeTeamId);
    const view: Record<string, any> = {
      kind: 'categories' as const,
      title: meta.name,
      stage,
      teamId: inst.activeTeamId ?? undefined,
      teamName: team?.name,
      category: stage === 'ready' ? null : item.prompt,
      count: stage === 'playing' || stage === 'result' ? s.count : undefined,
      points: stage === 'result' ? s.points : undefined,
      message: stage === 'ready' ? `${team?.name ?? 'Team'}, get ready…` : stage === 'playing' ? 'Go!' : "Time's up!",
      poolExhausted: !!s.poolExhausted,
    };
    if (forController && stage === 'ready') view.upcomingCategory = item.prompt;
    return view;
  }

  return module;
}
