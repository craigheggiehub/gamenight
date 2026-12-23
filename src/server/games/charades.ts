import type { CharadeVariant, ContentItem, GameMeta } from '../../shared/types';
import type { GameModule, GameRuntime, InternalSession, ViewRuntime } from '../engine/types';
import { GameError } from '../engine/types';
import { defaultContentFilter, readInt } from './helpers';

export interface CharadeOptions {
  id: string;
  meta: GameMeta;
  variant: CharadeVariant;
  contentType: string;
}

interface CharadeConfig {
  rounds: number;
  timerSeconds: number;
  prepSeconds: number;
  guessSeconds: number;
  pointsPerCorrect: number;
}

const DEFAULTS: Record<CharadeVariant, { timerSeconds: number; prepSeconds: number; guessSeconds: number; pointsPerCorrect: number }> = {
  'reverse-charades': { timerSeconds: 60, prepSeconds: 0, guessSeconds: 0, pointsPerCorrect: 1 },
  'christmas-charades': { timerSeconds: 60, prepSeconds: 0, guessSeconds: 0, pointsPerCorrect: 1 },
  'sound-effects-charades': { timerSeconds: 45, prepSeconds: 0, guessSeconds: 0, pointsPerCorrect: 1 },
  'human-sculptures': { timerSeconds: 0, prepSeconds: 30, guessSeconds: 30, pointsPerCorrect: 1 },
};

export function createCharadeModule(opts: CharadeOptions): GameModule {
  const { meta, variant, contentType } = opts;
  const defaults = DEFAULTS[variant];
  const isSculpture = variant === 'human-sculptures';

  function cfgOf(rt: { instance: { config: Record<string, any> } }): CharadeConfig {
    const c = rt.instance.config;
    return {
      rounds: readInt(c.rounds, 6, 1, 30),
      timerSeconds: readInt(c.timerSeconds, defaults.timerSeconds || 60, 5, 300),
      prepSeconds: readInt(c.prepSeconds, defaults.prepSeconds || 30, 5, 300),
      guessSeconds: readInt(c.guessSeconds, defaults.guessSeconds || 30, 5, 300),
      pointsPerCorrect: readInt(c.pointsPerCorrect, 1, 1, 5),
    };
  }

  function pickFilter(session: InternalSession) {
    return defaultContentFilter(session);
  }

  function loadTurn(rt: GameRuntime, nextIndex: number) {
    const s = rt.instance.state;
    s.turnIndex = nextIndex;
    rt.instance.round = nextIndex + 1;
    const teamId = s.turnQueue[nextIndex] as string | undefined;
    if (!teamId || !rt.team(teamId)) {
      if (nextIndex + 1 < s.turnQueue.length) return loadTurn(rt, nextIndex + 1);
      rt.completeGame();
      return;
    }
    const picked = rt.pickItem(contentType, pickFilter(rt.session));
    if (!picked) throw new GameError('No prompts are available for this game. Check the content pack.', 'no_content');
    s.item = picked.item;
    s.poolExhausted = !!picked.exhausted || !!s.poolExhausted;
    s.promptStatus = 'waiting';
    s.promptOnController = false;
    s.correctCount = 0;
    s.awarded = false;
    s.scored = false;
    s.result = null;
    s.guesserPlayerId = null;
    s.guesserName = null;
    s.guessedByTeamId = null;
    rt.instance.activeTeamId = teamId;
    rt.instance.phase = 'handoff';
    rt.instance.timer = { status: 'idle', durationMs: 0 };
    rt.hidePrivate();
  }

  function privateNote(rt: GameRuntime): { title: string; note: string } {
    const s = rt.instance.state;
    const team = rt.team(rt.instance.activeTeamId ?? '');
    const item = s.item as ContentItem;
    if (variant === 'reverse-charades' || variant === 'christmas-charades') {
      const guesser = s.guesserName ? `Guessing player: ${s.guesserName}. ` : '';
      return {
        title: `Secret ${variant === 'christmas-charades' ? 'Christmas ' : ''}prompt — ${team?.name ?? 'Acting team'}`,
        note: `${guesser}Make sure the guesser cannot see this screen. Act it out together — no words.`,
      };
    }
    if (variant === 'sound-effects-charades') {
      return {
        title: `Secret prompt — ${team?.name ?? 'Performer'}`,
        note: `${item.variation ? `Variation: ${item.variation}. ` : ''}Make sounds only. No words, no gestures.`,
      };
    }
    return {
      title: `🗿 Secret sculpture — ${team?.name ?? 'Sculpting team'}`,
      note: 'Build a frozen pose. No movement after the preparation timer ends.',
    };
  }

  function finishAct(rt: GameRuntime) {
    const s = rt.instance.state;
    const inst = rt.instance;
    if (s.scored) return;
    const cfg = cfgOf(rt as any);
    const item = s.item as ContentItem;
    const points = Math.max(0, (s.correctCount as number) * cfg.pointsPerCorrect);
    s.scored = true;
    s.awarded = true;
    s.promptStatus = 'done';
    if (points > 0 && inst.activeTeamId && rt.team(inst.activeTeamId)) {
      rt.award(inst.activeTeamId, points, `${meta.name}: ${s.correctCount} correct guess${s.correctCount === 1 ? '' : 'es'}`);
    }
    s.result = {
      prompt: item.prompt,
      variation: item.variation ?? null,
      points,
      correct: points > 0,
      correctCount: s.correctCount,
      guessedByTeamId: null,
    };
    s.turnLog.push({
      round: inst.round,
      teamId: inst.activeTeamId,
      prompt: item.prompt,
      points,
      correctCount: s.correctCount,
      correct: points > 0,
    });
    inst.phase = 'result';
    rt.stopTimer();
    rt.hidePrivate();
  }

  function finishSculpt(rt: GameRuntime, guesserTeamId: string | null) {
    const s = rt.instance.state;
    const inst = rt.instance;
    if (s.scored) return;
    const item = s.item as ContentItem;
    let points = 0;
    if (guesserTeamId && rt.team(guesserTeamId) && guesserTeamId !== inst.activeTeamId) {
      s.scored = true;
      s.guessedByTeamId = guesserTeamId;
      rt.award(guesserTeamId, 3, `${meta.name}: guessed the sculpture`);
      if (inst.activeTeamId && rt.team(inst.activeTeamId)) rt.award(inst.activeTeamId, 1, `${meta.name}: sculpture guessed`);
      points = 4;
      s.result = { prompt: item.prompt, points, correct: true, guessedByTeamId: guesserTeamId };
    } else {
      s.scored = true;
      s.guessedByTeamId = null;
      s.result = { prompt: item.prompt, points: 0, correct: false, guessedByTeamId: null };
    }
    s.awarded = true;
    s.promptStatus = 'done';
    s.turnLog.push({ round: inst.round, teamId: inst.activeTeamId, prompt: item.prompt, points, correct: points > 0, guessedByTeamId: guesserTeamId });
    inst.phase = 'result';
    rt.stopTimer();
    rt.hidePrivate();
  }

  const module: GameModule = {
    id: opts.id,
    meta,

    defaultConfig(session) {
      return {
        rounds: variant === 'human-sculptures' ? Math.max(2, Math.min(10, session.settings.rounds)) : Math.min(20, Math.max(1, session.settings.rounds)),
        timerSeconds: defaults.timerSeconds || session.settings.defaultTimerSeconds,
        prepSeconds: defaults.prepSeconds || 30,
        guessSeconds: defaults.guessSeconds || 30,
        pointsPerCorrect: defaults.pointsPerCorrect,
      };
    },

    planConfig(session, rounds) {
      return { ...this.defaultConfig(session), rounds: Math.max(1, Math.min(30, rounds)) };
    },

    start(rt, config) {
      const teams = rt.activeTeams();
      if (teams.length === 0) throw new GameError('Add at least one team before starting this game.');
      if (variant === 'human-sculptures' && teams.length < 2) {
        throw new GameError('Human Sculptures needs at least two teams: one to sculpt and one to guess.');
      }
      const base = this.defaultConfig(rt.session);
      const merged = { ...base, ...config };
      const rounds = readInt(merged.rounds, base.rounds, 1, 30);
      const normalized = { ...merged, rounds };
      rt.instance.config = normalized;
      rt.instance.totalRounds = rounds;
      rt.instance.round = 0;
      rt.instance.activeTeamId = null;
      rt.instance.phase = 'intro';
      rt.instance.timer = { status: 'idle', durationMs: 0 };
      rt.instance.state = {
        turnQueue: rt.planTurns(rounds),
        turnIndex: -1,
        promptStatus: 'waiting',
        promptOnController: false,
        correctCount: 0,
        awarded: false,
        scored: false,
        result: null,
        turnLog: [],
        guesserPlayerId: null,
        guesserName: null,
        guessedByTeamId: null,
        poolExhausted: false,
      };
      const pool = rt.content.byType(contentType).filter(pickFilter(rt.session));
      if (pool.length === 0) throw new GameError('No prompts are available for this game. Check the content pack.', 'no_content');
    },

    action(rt, action) {
      const inst = rt.instance;
      const s = inst.state;
      const cfg = cfgOf(rt as any);
      if (inst.phase === 'intro') {
        if (action.type === 'start') {
          loadTurn(rt, 0);
          return;
        }
        throw new GameError('Press start to begin.');
      }
      switch (action.type) {
        case 'set_guesser': {
          if (inst.phase !== 'handoff' || s.promptStatus !== 'waiting') throw new GameError('Choose the guesser before showing the prompt.');
          const pid = action.playerId === null || action.playerId === undefined ? null : String(action.playerId);
          if (pid) {
            const player = rt.session.players.find((p) => p.id === pid);
            if (!player || player.teamId !== inst.activeTeamId) throw new GameError('Choose a player from the acting team.');
            s.guesserPlayerId = pid;
            s.guesserName = player.name;
          } else {
            s.guesserPlayerId = null;
            s.guesserName = null;
          }
          return;
        }
        case 'open_prompt': {
          if (inst.phase !== 'handoff' || s.promptStatus !== 'waiting') throw new GameError('The prompt cannot be opened now.');
          const item = s.item as ContentItem;
          const teamId = inst.activeTeamId as string;
          const { title, note } = privateNote(rt);
          const playMode = rt.session.settings.playMode;
          const onController = action.onController === true || playMode === 'controller';
          s.promptOnController = onController;
          if (playMode === 'all-playing' && onController) {
            // All Playing fallback: show on the host phone only when no team phone is available.
            rt.showPrivate({ kind: 'host' }, title, item.prompt, note);
          } else {
            // Controller pass-the-phone and All Playing both target the acting team.
            rt.showPrivate({ kind: 'team', id: teamId }, title, item.prompt, note);
          }
          s.promptStatus = 'open';
          return;
        }
        case 'close_prompt': {
          if (inst.phase !== 'handoff' || s.promptStatus !== 'open') throw new GameError('Open the prompt first.');
          if (!s.promptOnController) throw new GameError('The prompt is on team phones. Start the timer when the team is ready.');
          rt.hidePrivate();
          s.promptStatus = 'hidden';
          inst.phase = 'ready';
          return;
        }
        case 'begin_turn': {
          const readyFromPhone = inst.phase === 'ready' && s.promptStatus === 'hidden';
          const teamPhonePrompt =
            rt.session.settings.playMode === 'all-playing' && inst.phase === 'handoff' && s.promptStatus === 'open' && !s.promptOnController;
          if (!readyFromPhone && !teamPhonePrompt) throw new GameError('Hide or send the prompt before starting the timer.');
          s.promptStatus = 'running';
          if (isSculpture) {
            inst.phase = 'prep';
            rt.startTimer(cfg.prepSeconds * 1000, 'Sculpting');
          } else {
            inst.phase = 'acting';
            rt.startTimer(cfg.timerSeconds * 1000, meta.name);
          }
          return;
        }
        case 'correct': {
          if (inst.phase !== 'acting') throw new GameError('Correct guesses can only be counted while acting.');
          s.correctCount = Math.min(99, (s.correctCount as number) + 1);
          return;
        }
        case 'undo_correct': {
          if (inst.phase !== 'acting') throw new GameError('Not available now.');
          s.correctCount = Math.max(0, (s.correctCount as number) - 1);
          return;
        }
        case 'finish': {
          if (inst.phase !== 'acting') throw new GameError('The turn cannot be finished now.');
          finishAct(rt);
          return;
        }
        case 'end_prep': {
          if (inst.phase !== 'prep') throw new GameError('Not in preparation now.');
          inst.phase = 'guess';
          rt.startTimer(cfg.guessSeconds * 1000, 'Guessing');
          return;
        }
        case 'finish_guess': {
          if (inst.phase !== 'guess') throw new GameError('Not in the guessing phase.');
          const guesser = action.guesserTeamId ? String(action.guesserTeamId) : null;
          if (guesser) {
            const team = rt.team(guesser);
            if (!team) throw new GameError('Unknown team.');
            if (guesser === inst.activeTeamId) throw new GameError('The sculpting team cannot be the guessing team.');
          }
          finishSculpt(rt, guesser);
          return;
        }
        case 'next': {
          if (inst.phase !== 'result') throw new GameError('Finish the current turn first.');
          if (s.turnIndex + 1 < s.turnQueue.length) loadTurn(rt, s.turnIndex + 1);
          else rt.completeGame();
          return;
        }
        default:
          throw new GameError('Unknown action for this game.');
      }
    },

    onTimerExpired(rt) {
      const inst = rt.instance;
      const s = inst.state;
      const cfg = cfgOf(rt as any);
      if (inst.phase === 'acting') {
        finishAct(rt);
      } else if (inst.phase === 'prep') {
        inst.phase = 'guess';
        rt.startTimer(cfg.guessSeconds * 1000, 'Guessing');
      } else if (inst.phase === 'guess') {
        finishSculpt(rt, null);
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
      return {
        kind: 'charade' as const,
        gameTitle: meta.name,
        variant,
        stage: 'intro' as const,
        message: meta.tagline,
        instructions: meta.howToPlay,
      };
    }
    const result = s.result as { prompt: string; variation?: string | null; points: number; correct: boolean; guessedByTeamId?: string | null } | null;
    let stage: 'handoff' | 'acting' | 'prep' | 'guess' | 'result';
    if (inst.phase === 'handoff' || inst.phase === 'ready') stage = 'handoff';
    else if (inst.phase === 'acting') stage = 'acting';
    else if (inst.phase === 'prep') stage = 'prep';
    else if (inst.phase === 'guess') stage = 'guess';
    else stage = 'result';
    const team = inst.activeTeamId ? rt.session.teams.find((t) => t.id === inst.activeTeamId) : undefined;
    const publicView: Record<string, any> = {
      kind: 'charade' as const,
      gameTitle: meta.name,
      variant,
      stage,
      teamId: inst.activeTeamId ?? undefined,
      teamName: team?.name,
      message:
        stage === 'handoff'
          ? inst.phase === 'ready'
            ? 'Phone passed. Get ready…'
            : s.promptStatus === 'open' && !s.promptOnController
              ? `Prompt sent to ${team?.name ?? 'team'} phones. Get ready…`
              : `${team?.name ?? 'Team'}, get ready…`
          : stage === 'acting'
            ? variant === 'sound-effects-charades'
              ? 'Make some noise!'
              : 'Act it out!'
            : stage === 'prep'
              ? 'Sculpting time!'
              : stage === 'guess'
                ? 'Guess the sculpture!'
                : result?.correct
                  ? 'Correct!'
                  : 'No points this time',
      correctCount: stage === 'acting' ? s.correctCount : undefined,
      variation: stage === 'acting' || stage === 'result' ? (item.variation ?? undefined) : undefined,
      poolExhausted: !!s.poolExhausted,
    };
    // The prompt only becomes public in the result stage, after the host ends the turn.
    if (stage === 'result' && result) {
      publicView.revealedPrompt = result.prompt;
      publicView.points = result.points;
      publicView.correct = result.correct;
    }
    if (!forController) return publicView;
    return {
      ...publicView,
      prompt: item.prompt,
      promptStatus: s.promptStatus,
      playMode: rt.session.settings.playMode,
      promptOnController: !!s.promptOnController,
      promptSentToTeam: s.promptStatus === 'open' && !s.promptOnController,
      canOpenPrompt: inst.phase === 'handoff' && s.promptStatus === 'waiting',
      guesserName: s.guesserName ?? null,
      guesserPlayerId: s.guesserPlayerId ?? null,
      guessedByTeamId: s.guessedByTeamId ?? null,
      note: variant === 'reverse-charades' || variant === 'christmas-charades' ? 'The guessing player must not see the prompt.' : undefined,
    };
  }

  return module;
}
