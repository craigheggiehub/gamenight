import type { BlanketyMode, ContentItem, GameMeta } from '../../shared/types';
import { normaliseAnswer } from '../../shared/types';
import type { GameModule, GameRuntime, InternalSession, ViewRuntime } from '../engine/types';
import { GameError } from '../engine/types';
import { defaultContentFilter, readInt } from './helpers';

const MODES: BlanketyMode[] = ['majority', 'panel', 'verified'];

export function createBlanketyModule(meta: GameMeta): GameModule {
  const contentType = 'blankety-blank';

  function cfgOf(rt: { instance: { config: Record<string, any>; state: Record<string, any> } }) {
    const c = rt.instance.config;
    const mode = MODES.includes(c.mode) ? (c.mode as BlanketyMode) : 'majority';
    return {
      rounds: readInt(c.rounds, 4, 1, 20),
      timerSeconds: readInt(c.timerSeconds, 45, 5, 300),
      mode,
    };
  }

  function pickFilter(session: InternalSession, mode: BlanketyMode) {
    const base = defaultContentFilter(session);
    if (mode === 'verified') return (item: ContentItem) => base(item) && !!item.survey && !!item.survey.source;
    return base;
  }

  function teamsInOrder(rt: { session: InternalSession; activeTeams(): any[] }) {
    return rt.activeTeams();
  }

  function challengerFor(rt: GameRuntime, panelTeamId: string): string | null {
    const ids = teamsInOrder(rt).map((t) => t.id as string);
    const idx = ids.indexOf(panelTeamId);
    if (idx === -1 || ids.length < 2) return null;
    return ids[(idx + 1) % ids.length];
  }

  function loadQuestion(rt: GameRuntime, nextIndex: number) {
    const s = rt.instance.state;
    const cfg = cfgOf(rt as any);
    const queue = s.turnQueue as string[];
    let idx = nextIndex;
    while (idx < queue.length && !rt.team(queue[idx])) idx++;
    if (idx >= queue.length) {
      rt.completeGame();
      return;
    }
    s.turnIndex = idx;
    rt.instance.round = idx + 1;
    const picked = rt.pickItem(contentType, pickFilter(rt.session, cfg.mode));
    if (!picked) throw new GameError('No Blankety Blank statements match these settings.', 'no_content');
    const panelTeamId = queue[idx];
    s.item = picked.item;
    s.poolExhausted = !!picked.exhausted || !!s.poolExhausted;
    s.mode = cfg.mode;
    s.answers = {};
    s.order = cfg.mode === 'panel' ? ([panelTeamId, challengerFor(rt, panelTeamId)].filter(Boolean) as string[]) : teamsInOrder(rt).map((t) => t.id as string);
    s.panelTeamId = cfg.mode === 'panel' ? panelTeamId : null;
    s.challengerTeamId = cfg.mode === 'majority' ? null : (s.order[1] ?? null);
    s.revealedAnswers = [];
    s.pointsByTeam = {};
    s.skipped = false;
    s.scored = false;
    s.expectedTeamId = s.order[0];
    s.note = '';
    rt.instance.phase = 'submitting';
    rt.instance.activeTeamId = panelTeamId;
    rt.hidePrivate();
    rt.startTimer(cfg.timerSeconds * 1000, cfg.mode === 'panel' ? 'Panel answer' : 'Lock in answers');
  }

  function teamName(rt: { session: InternalSession }, id: string): string {
    return rt.session.teams.find((t) => t.id === id)?.name ?? 'Team';
  }

  function reveal(rt: GameRuntime) {
    const s = rt.instance.state;
    const cfg = cfgOf(rt as any);
    const item = s.item as ContentItem;
    const mode = s.mode as BlanketyMode;
    const answers = s.answers as Record<string, string>;
    const order = s.order as string[];
    const pointsByTeam: Record<string, number> = {};
    let revealedAnswers: any[] = [];
    rt.stopTimer();

    if (mode === 'verified') {
      const survey = item.survey;
      const entries = order.filter((id) => answers[id] !== undefined);
      if (entries.length === 0) {
        s.skipped = true;
      }
      for (const teamId of entries) {
        const text = answers[teamId];
        const norm = normaliseAnswer(text);
        let pts = 0;
        let surveyIndex = -1;
        survey?.answers.forEach((ans, i) => {
          const options = [ans.text, ...(ans.accepted ?? [])].map(normaliseAnswer);
          if (surveyIndex === -1 && norm.length > 0 && options.includes(norm)) {
            surveyIndex = i;
            pts = ans.points ?? (i === 0 ? 5 : i === 1 ? 3 : 2);
          }
        });
        pointsByTeam[teamId] = pts;
        revealedAnswers.push({ teamId, text, points: pts, matchedWith: surveyIndex >= 0 ? [survey!.answers[surveyIndex].text] : [] });
      }
      for (const teamId of Object.keys(pointsByTeam)) {
        if (pointsByTeam[teamId] > 0) rt.award(teamId, pointsByTeam[teamId], `Blankety Blank: verified popular answer`);
      }
    } else if (mode === 'panel') {
      const [panelId, challengerId] = order;
      const panelText = answers[panelId];
      const challengerText = challengerId ? answers[challengerId] : undefined;
      const match = panelText !== undefined && challengerText !== undefined && normaliseAnswer(panelText) === normaliseAnswer(challengerText) && normaliseAnswer(panelText).length > 0;
      pointsByTeam[panelId] = 0;
      if (challengerId) {
        pointsByTeam[challengerId] = 0;
        if (match) {
          pointsByTeam[challengerId] = 2;
          rt.award(challengerId, 2, `Blankety Blank: matched the panel`);
        } else if (panelText !== undefined) {
          pointsByTeam[panelId] = 1;
          rt.award(panelId, 1, `Blankety Blank: stumped the challenger`);
        }
      }
      revealedAnswers = [
        { teamId: panelId, text: panelText ?? '', points: pointsByTeam[panelId], matchedWith: match && challengerId ? [challengerId] : [] },
      ];
      if (challengerId) {
        revealedAnswers.push({ teamId: challengerId, text: challengerText ?? '', points: pointsByTeam[challengerId], matchedWith: match ? [panelId] : [] });
      }
    } else {
      const entries = order.filter((id) => answers[id] !== undefined);
      if (entries.length === 0) s.skipped = true;
      const groups = new Map<string, string[]>();
      for (const teamId of entries) {
        const key = normaliseAnswer(answers[teamId]);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key)!.push(teamId);
      }
      for (const teamId of entries) {
        const key = normaliseAnswer(answers[teamId]);
        const group = groups.get(key)!;
        const others = group.filter((id) => id !== teamId);
        const pts = others.length; // 1 point per other team that matched
        pointsByTeam[teamId] = pts;
        if (pts > 0) rt.award(teamId, pts, `Blankety Blank: matched ${pts} other team${pts === 1 ? '' : 's'}`);
        revealedAnswers.push({ teamId, text: answers[teamId], points: pts, matchedWith: others });
      }
      // keep the reveal in team order for the display
      revealedAnswers = order
        .filter((id) => answers[id] !== undefined)
        .map((id) => revealedAnswers.find((r) => r.teamId === id));
    }

    s.revealedAnswers = revealedAnswers;
    s.pointsByTeam = pointsByTeam;
    s.scored = true;
    s.expectedTeamId = null;
    rt.instance.phase = 'revealed';
  }

  const module: GameModule = {
    id: meta.id,
    meta,

    defaultConfig(session) {
      return {
        rounds: Math.min(10, Math.max(2, Math.ceil(session.settings.rounds / 2))),
        timerSeconds: Math.max(30, session.settings.defaultTimerSeconds),
        mode: 'majority',
      };
    },

    planConfig(session, rounds) {
      return { ...this.defaultConfig(session), rounds: Math.max(1, Math.min(12, Math.ceil(rounds / 2))) };
    },

    start(rt, config) {
      const teams = rt.activeTeams();
      const mode = MODES.includes(config.mode as BlanketyMode) ? (config.mode as BlanketyMode) : 'majority';
      if (teams.length === 0) throw new GameError('Add teams before starting Blankety Blank.');
      if (teams.length < 2) throw new GameError('Blankety Blank needs at least two teams.');
      const rounds = readInt(config.rounds, 4, 1, 20);
      const cfg = {
        rounds,
        timerSeconds: readInt(config.timerSeconds, 45, 5, 300),
        mode,
      };
      const pool = rt.content.byType(contentType).filter(pickFilter(rt.session, mode));
      if (pool.length === 0) {
        if (mode === 'verified') {
          throw new GameError('No verified survey pack is installed, so Verified Popular Answers is not available. Choose Match the Majority or Match the Panel.', 'no_content');
        }
        throw new GameError('No Blankety Blank statements are available for these settings.', 'no_content');
      }
      rt.instance.config = cfg;
      rt.instance.totalRounds = rounds;
      rt.instance.round = 0;
      rt.instance.activeTeamId = null;
      rt.instance.phase = 'intro';
      rt.instance.timer = { status: 'idle', durationMs: 0 };
      rt.instance.state = {
        turnQueue: rt.planTurns(rounds),
        turnIndex: -1,
        mode,
        answers: {},
        order: [],
        panelTeamId: null,
        challengerTeamId: null,
        revealedAnswers: [],
        pointsByTeam: {},
        skipped: false,
        scored: false,
        expectedTeamId: null,
        turnLog: [],
        poolExhausted: false,
        poolSize: pool.length,
      };
    },

    action(rt, action) {
      const inst = rt.instance;
      const s = inst.state;
      const cfg = cfgOf(rt as any);
      if (inst.phase === 'intro') {
        if (action.type === 'start') {
          loadQuestion(rt, 0);
          return;
        }
        throw new GameError('Press start to begin.');
      }
      switch (action.type) {
        case 'submit_answer': {
          if (inst.phase !== 'submitting' && inst.phase !== 'challenger') throw new GameError('Answers are closed.');
          const teamId = String(action.teamId ?? '');
          const order = s.order as string[];
          if (!order.includes(teamId)) throw new GameError('That team is not answering now.');
          if (s.answers[teamId] !== undefined) throw new GameError('That team has already locked in an answer.');
          if (cfg.mode === 'panel') {
            const expected = inst.phase === 'challenger' ? order[1] : order[0];
            if (teamId !== expected) throw new GameError('It is not that team\'s turn to answer.');
          }
          const text = typeof action.text === 'string' ? action.text.replace(/\s+/g, ' ').trim().slice(0, 60) : '';
          if (!text) throw new GameError('Type an answer first.');
          s.answers[teamId] = text;
          if (cfg.mode === 'panel') {
            if (inst.phase === 'submitting') {
              inst.phase = 'challenger';
              s.expectedTeamId = order[1] ?? null;
              const prev = inst.timer;
              rt.startTimer(Math.max(1000, (prev.durationMs || cfg.timerSeconds * 1000)), 'Challenger answer');
              return;
            }
            reveal(rt);
            return;
          }
          // majority / verified: reveal automatically once every team has locked in
          if (order.every((id) => s.answers[id] !== undefined)) {
            reveal(rt);
          }
          return;
        }
        case 'reveal_answers': {
          if (inst.phase !== 'submitting' && inst.phase !== 'challenger') throw new GameError('The answers are already revealed.');
          if (cfg.mode === 'panel') {
            const order = s.order as string[];
            if (s.answers[order[0]] === undefined) throw new GameError('The panel team must lock in an answer first.');
            if (inst.phase !== 'challenger' || (order[1] && s.answers[order[1]] === undefined)) {
              throw new GameError('Wait for the challenger team to lock in an answer, or let the timer run out.');
            }
          }
          reveal(rt);
          return;
        }
        case 'next': {
          if (inst.phase !== 'revealed') throw new GameError('Reveal the answers first.');
          const queue = s.turnQueue as string[];
          const turnIndex = s.turnIndex as number;
          if (turnIndex + 1 < queue.length) loadQuestion(rt, turnIndex + 1);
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
      if (inst.phase === 'submitting' || inst.phase === 'challenger') {
        const answers = s.answers as Record<string, string>;
        if (Object.keys(answers).length === 0) {
          // Nobody locked in an answer: skip without points.
          s.skipped = true;
          s.scored = true;
          s.revealedAnswers = [];
          s.pointsByTeam = {};
          s.expectedTeamId = null;
          inst.phase = 'revealed';
          return;
        }
        reveal(rt);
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
    const mode = (s.mode as BlanketyMode) ?? 'majority';
    if (inst.phase === 'intro' || !item) {
      return {
        kind: 'blankety' as const,
        mode: cfgOf(rt as any).mode,
        stage: 'intro' as const,
        message: meta.tagline,
        instructions: meta.howToPlay,
        statement: null,
      };
    }
    const phase = inst.phase;
    const stage = phase === 'revealed' ? 'revealed' : phase === 'challenger' ? 'challenger' : 'submitting';
    const answers = s.answers as Record<string, string>;
    const order = s.order as string[];
    const publicView: Record<string, any> = {
      kind: 'blankety' as const,
      mode,
      stage,
      statement: item.prompt,
      submittedTeamIds: Object.keys(answers),
      panelTeamId: s.panelTeamId ?? undefined,
      challengerTeamId: s.challengerTeamId ?? undefined,
      revealedAnswers: stage === 'revealed' ? s.revealedAnswers : undefined,
      survey: stage === 'revealed' && mode === 'verified' ? item.survey ?? null : null,
      pointsByTeam: stage === 'revealed' ? s.pointsByTeam : undefined,
      skipped: stage === 'revealed' ? !!s.skipped : undefined,
      message:
        stage === 'revealed'
          ? s.skipped
            ? 'No answers locked in.'
            : 'Answers revealed!'
          : mode === 'panel' && stage === 'challenger'
            ? `${teamName(rt, s.challengerTeamId)} tries to match the panel…`
            : mode === 'panel'
              ? `${teamName(rt, s.panelTeamId)} is whispering an answer…`
              : 'Lock in your answers on the phone.',
      poolExhausted: !!s.poolExhausted,
    };
    if (!forController) return publicView;
    return {
      ...publicView,
      answersSoFar: order.filter((id) => answers[id] !== undefined).map((id) => ({ teamId: id, text: answers[id] })),
      expectedTeamId:
        inst.phase === 'challenger'
          ? order[1] ?? null
          : mode === 'panel'
            ? order[0] ?? null
            : order.find((id) => answers[id] === undefined) ?? null,
      canReveal: (inst.phase === 'submitting' || inst.phase === 'challenger') && Object.keys(answers).length > 0,
      allTeamIds: order,
    };
  }

  return module;
}
