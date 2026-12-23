import type { ContentItem, GameMeta } from '../../shared/types';
import type { GameModule, GameRuntime, InternalSession, ViewRuntime } from '../engine/types';
import { GameError } from '../engine/types';
import { defaultContentFilter, readInt } from './helpers';

interface ChainPlayer {
  playerId: string;
  name: string;
  teamId: string | null;
}

export function createTelephoneModule(meta: GameMeta): GameModule {
  const contentType = 'telephone-charades';
  const POINTS_CORRECT = 5;

  function cfgOf(rt: { instance: { config: Record<string, any> } }) {
    const c = rt.instance.config;
    return {
      rounds: readInt(c.rounds, 2, 1, 10),
      timerSeconds: readInt(c.timerSeconds, 25, 5, 180),
      finalGuessSeconds: readInt(c.finalGuessSeconds, 30, 5, 180),
      playerIds: Array.isArray(c.playerIds) ? (c.playerIds as string[]) : [],
    };
  }

  function pickPlayers(session: InternalSession, playerIds: string[]): ChainPlayer[] {
    const all = session.players.filter((p) => p.teamId === null || session.teams.some((t) => t.id === p.teamId));
    const chosen = playerIds.length > 0 ? playerIds.map((id) => all.find((p) => p.id === id)).filter((p): p is NonNullable<typeof p> => !!p) : all;
    return chosen.map((p) => ({ playerId: p.id, name: p.name, teamId: p.teamId }));
  }

  function activeTeamFor(session: InternalSession, chain: ChainPlayer[], index: number): string | null {
    const teamId = chain[Math.min(index, chain.length - 1)]?.teamId ?? null;
    if (teamId && session.teams.some((t) => t.id === teamId)) return teamId;
    return null;
  }

  function loadChain(rt: GameRuntime, chainIndex: number) {
    const s = rt.instance.state;
    const cfg = rt.config as any;
    const players = pickPlayers(rt.session, cfg.playerIds ?? []);
    if (players.length < 3) {
      throw new GameError('Telephone Charades needs at least three players. Add players in the lobby, then choose them in the game setup.');
    }
    // Rotate who starts each chain so different players open the chain.
    const offset = chainIndex % players.length;
    const chain = [...players.slice(offset), ...players.slice(0, offset)];
    const picked = rt.pickItem(contentType, defaultContentFilter(rt.session));
    if (!picked) throw new GameError('No Telephone Charades prompts are available.', 'no_content');
    s.chainIndex = chainIndex;
    s.chain = chain;
    s.item = picked.item;
    s.poolExhausted = !!picked.exhausted || !!s.poolExhausted;
    s.actorIndex = 0;
    s.promptStatus = 'waiting';
    s.promptOnController = false;
    s.finalGuess = '';
    s.correct = null;
    s.scored = false;
    s.points = 0;
    s.phaseStep = 'handoff';
    rt.instance.round = chainIndex + 1;
    rt.instance.phase = 'handoff';
    rt.instance.activeTeamId = activeTeamFor(rt.session, chain, 0);
    rt.instance.timer = { status: 'idle', durationMs: 0 };
    rt.hidePrivate();
  }

  function beginActing(rt: GameRuntime, actorIndex: number) {
    const s = rt.instance.state;
    const cfg = cfgOf(rt as any);
    s.actorIndex = actorIndex;
    s.promptStatus = 'running';
    rt.instance.phase = 'acting';
    rt.instance.activeTeamId = activeTeamFor(rt.session, s.chain as ChainPlayer[], actorIndex);
    rt.startTimer(cfg.timerSeconds * 1000, `Act ${actorIndex + 1}`);
  }

  function advanceActor(rt: GameRuntime) {
    const s = rt.instance.state;
    const cfg = cfgOf(rt as any);
    const chain = s.chain as ChainPlayer[];
    rt.stopTimer();
    rt.hidePrivate();
    const next = (s.actorIndex as number) + 1;
    if (next > chain.length - 2) {
      rt.instance.phase = 'final_guess';
      s.promptStatus = 'done';
      rt.instance.activeTeamId = activeTeamFor(rt.session, chain, chain.length - 1);
      rt.startTimer(cfg.finalGuessSeconds * 1000, 'Final guess');
    } else {
      beginActing(rt, next);
    }
  }

  function gotoFinalGuess(rt: GameRuntime) {
    const s = rt.instance.state;
    const chain = s.chain as ChainPlayer[];
    const cfg = cfgOf(rt as any);
    rt.instance.phase = 'final_guess';
    s.promptStatus = 'done';
    rt.instance.activeTeamId = activeTeamFor(rt.session, chain, chain.length - 1);
    rt.startTimer(cfg.finalGuessSeconds * 1000, 'Final guess');
  }

  const module: GameModule = {
    id: meta.id,
    meta,

    defaultConfig(session) {
      return {
        rounds: 2,
        timerSeconds: 25,
        finalGuessSeconds: 30,
        playerIds: session.players.map((p) => p.id),
      };
    },

    planConfig(session, rounds) {
      return { ...this.defaultConfig(session), rounds: Math.max(1, Math.min(6, rounds)) };
    },

    start(rt, config) {
      const base = this.defaultConfig(rt.session);
      const merged = { ...base, ...config };
      const rounds = readInt(merged.rounds, 2, 1, 10);
      merged.rounds = rounds;
      rt.instance.config = merged;
      rt.instance.totalRounds = rounds;
      rt.instance.round = 0;
      rt.instance.activeTeamId = null;
      rt.instance.phase = 'intro';
      rt.instance.timer = { status: 'idle', durationMs: 0 };
      rt.instance.state = {
        chainIndex: 0,
        chain: [] as ChainPlayer[],
        actorIndex: 0,
        promptStatus: 'waiting',
        promptOnController: false,
        finalGuess: '',
        correct: null,
        scored: false,
        points: 0,
        turnLog: [],
        poolExhausted: false,
      };
      const players = pickPlayers(rt.session, (merged.playerIds as string[]) ?? []);
      if (players.length < 3) {
        throw new GameError('Telephone Charades needs at least three players. Add players in the lobby, then choose them in the game setup.');
      }
      if (rt.content.byType(contentType).filter(defaultContentFilter(rt.session)).length === 0) {
        throw new GameError('No Telephone Charades prompts are available.', 'no_content');
      }
    },

    action(rt, action) {
      const inst = rt.instance;
      const s = inst.state;
      const chain = s.chain as ChainPlayer[];
      if (inst.phase === 'intro') {
        if (action.type === 'start') {
          loadChain(rt, 0);
          return;
        }
        throw new GameError('Press start to begin the first chain.');
      }
      switch (action.type) {
        case 'open_prompt': {
          if (inst.phase !== 'handoff' || s.promptStatus !== 'waiting') throw new GameError('The prompt cannot be opened now.');
          const first = chain[0];
          const item = s.item as ContentItem;
          const playMode = rt.session.settings.playMode;
          const onController = action.onController === true || playMode === 'controller';
          s.promptOnController = onController;
          rt.showPrivate(
            playMode === 'all-playing' && onController ? { kind: 'host' } : { kind: 'player', id: first.playerId },
            `🤫 Your secret prompt — ${first.name}`,
            item.prompt,
            onController
              ? `Pass the phone to ${first.name} only. Act it out for ${chain[1]?.name ?? 'the next player'} without words. Then hide the prompt and return the phone to the host.`
              : `Keep this phone with you. Act it out for ${chain[1]?.name ?? 'the next player'} without words. The prompt disappears when your turn ends.`,
          );
          s.promptStatus = 'open';
          return;
        }
        case 'close_prompt': {
          if (inst.phase !== 'handoff' || s.promptStatus !== 'open') throw new GameError('Open the prompt first.');
          if (!s.promptOnController) throw new GameError('The prompt is on the first player\'s phone.');
          rt.hidePrivate();
          beginActing(rt, 0);
          return;
        }
        case 'begin_acting': {
          if (inst.phase !== 'handoff' || s.promptStatus !== 'open') throw new GameError('Send the prompt first.');
          if (rt.session.settings.playMode !== 'all-playing' || s.promptOnController) {
            throw new GameError('Hide the prompt on the host phone before starting.');
          }
          beginActing(rt, 0);
          return;
        }
        case 'next_actor': {
          if (inst.phase !== 'acting') throw new GameError('Not acting now.');
          advanceActor(rt);
          return;
        }
        case 'finish_guess': {
          if (inst.phase !== 'final_guess') throw new GameError('The final guess has not started yet.');
          rt.stopTimer();
          rt.hidePrivate();
          s.finalGuess = typeof action.guess === 'string' ? action.guess.replace(/\s+/g, ' ').trim().slice(0, 80) : '';
          s.promptStatus = 'done';
          inst.phase = 'result';
          return;
        }
        case 'verdict': {
          if (inst.phase !== 'result') throw new GameError('Finish the final guess first.');
          if (s.scored) throw new GameError('This chain has already been scored.');
          const correct = action.correct === true;
          s.scored = true;
          s.correct = correct;
          if (correct) {
            const last = chain[chain.length - 1];
            const teamId = inst.activeTeamId;
            if (teamId && rt.team(teamId)) {
              rt.award(teamId, POINTS_CORRECT, 'Telephone Charades: correct final guess');
              s.points = POINTS_CORRECT;
            } else {
              s.points = 0;
              s.note = `${last.name} has no team. Award points with the score controls.`;
            }
          } else {
            s.points = 0;
          }
          const item = s.item as ContentItem;
          s.turnLog.push({
            round: inst.round,
            prompt: item.prompt,
            finalGuess: s.finalGuess,
            correct,
            points: s.points,
          });
          return;
        }
        case 'next': {
          if (inst.phase !== 'result') throw new GameError('Finish the current chain first.');
          if (s.chainIndex + 1 < inst.totalRounds) loadChain(rt, s.chainIndex + 1);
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
      if (inst.phase === 'acting') {
        advanceActor(rt);
      } else if (inst.phase === 'final_guess') {
        rt.hidePrivate();
        s.finalGuess = '';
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

  function buildView(rt: ViewRuntime, forController: boolean) {
    const inst = rt.instance;
    const s = inst.state;
    const chain = (s.chain as ChainPlayer[]) ?? [];
    const item = s.item as ContentItem | undefined;
    if (inst.phase === 'intro' || !item || chain.length === 0) {
      return {
        kind: 'telephone' as const,
        stage: 'intro' as const,
        players: [],
        actorIndex: 0,
        message: meta.tagline,
        instructions: meta.howToPlay,
      };
    }
    const actorIndex = (s.actorIndex as number) ?? 0;
    const last = chain[chain.length - 1];
    const players = chain.map((p) => ({ name: p.name }));
    let stage: 'handoff' | 'acting' | 'final-guess' | 'result';
    let message: string;
    if (inst.phase === 'handoff') {
      stage = 'handoff';
      message =
        rt.session.settings.playMode === 'all-playing' && !s.promptOnController
          ? `${chain[0].name}, check your phone`
          : `Pass the phone to ${chain[0].name}`;
    } else if (inst.phase === 'acting') {
      stage = 'acting';
      message = `${chain[actorIndex].name} is acting for ${chain[actorIndex + 1].name}`;
    } else if (inst.phase === 'final_guess') {
      stage = 'final-guess';
      message = `${last.name}, what was the original prompt?`;
    } else {
      stage = 'result';
      message = s.correct ? 'Correct!' : s.correct === false ? 'Not quite!' : 'The big reveal';
    }
    const view: Record<string, any> = {
      kind: 'telephone' as const,
      stage,
      players,
      actorIndex,
      totalActors: chain.length - 1,
      actorName: stage === 'acting' ? chain[actorIndex].name : undefined,
      receiverName: stage === 'acting' ? chain[actorIndex + 1].name : undefined,
      finalPlayerName: stage === 'final-guess' || stage === 'result' ? last.name : undefined,
      finalGuess: stage === 'result' || stage === 'final-guess' ? (s.finalGuess || null) : undefined,
      originalPrompt: stage === 'result' ? item.prompt : null,
      correct: stage === 'result' ? s.correct : null,
      points: stage === 'result' ? s.points : undefined,
      message,
      note: stage === 'result' && typeof s.note === 'string' ? s.note : undefined,
    };
    if (!forController) {
      delete view.note;
      return view;
    }
    return {
      ...view,
      firstPlayerId: chain[0].playerId,
      prompt: stage === 'result' ? item.prompt : null,
      promptOpen: s.promptStatus === 'open',
      promptOnController: !!s.promptOnController,
      canStartActing: inst.phase === 'handoff' && s.promptStatus === 'open' && !s.promptOnController,
      playMode: rt.session.settings.playMode,
      canNext: inst.phase === 'result',
      scored: !!s.scored,
    };
  }

  return module;
}
