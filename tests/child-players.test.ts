import { describe, expect, it } from 'vitest';
import type { ChildAgeGroup } from '../src/shared/types';
import { act, ctrl, gact, makeEngine, setupSession } from './helpers';

function mkItem(over: Record<string, any>) {
  return {
    gameType: 'quiz-night',
    category: 'Test',
    difficulty: 'easy',
    format: 'multiple-choice',
    prompt: 'Question?',
    choices: ['A', 'B', 'C', 'D'],
    correctAnswer: 'A',
    explanation: 'Because A.',
    familyFriendly: true,
    ...over,
  };
}

const FIXTURE = [
  mkItem({ id: 'adult-mc', prompt: 'Adult multiple choice?' }),
  mkItem({ id: 'kid57-mc', prompt: 'Young child multiple choice?', ageGroups: ['5-7'] }),
  mkItem({ id: 'kid1113-mc', prompt: 'Older child multiple choice?', ageGroups: ['11-13'] }),
  mkItem({
    id: 'adult-closest',
    prompt: 'How many days are in a week?',
    format: 'closest-answer',
    choices: undefined,
    correctAnswer: undefined,
    numericAnswer: 7,
    unit: 'days',
  }),
];

describe('Child players', () => {
  it('creates players as adults by default and supports editing to a child with a quick age group', () => {
    const { engine } = makeEngine({ items: [] });
    const fx = setupSession(engine, { teams: ['Alpha'], playersPerTeam: 0 });
    act(engine, fx.sessionId, { type: 'add_player', name: 'Mia', teamId: fx.teamIds[0] });
    let p = ctrl(engine, fx.sessionId).session.players.find((x) => x.name === 'Mia')!;
    expect(p.kind).toBe('adult');
    expect(p.ageGroup).toBeNull();

    act(engine, fx.sessionId, { type: 'update_player', playerId: p.id, kind: 'child', ageGroup: '8-10' });
    p = ctrl(engine, fx.sessionId).session.players.find((x) => x.name === 'Mia')!;
    expect(p.kind).toBe('child');
    expect(p.ageGroup).toBe('8-10');

    expect(() => act(engine, fx.sessionId, { type: 'update_player', playerId: p.id, ageGroup: '2-4' as any })).toThrow(/age group/i);
    expect(() => act(engine, fx.sessionId, { type: 'update_player', playerId: p.id, kind: 'robot' as any })).toThrow(/adult or child/i);

    act(engine, fx.sessionId, { type: 'update_player', playerId: p.id, kind: 'adult' });
    p = ctrl(engine, fx.sessionId).session.players.find((x) => x.name === 'Mia')!;
    expect(p.kind).toBe('adult');
    expect(p.ageGroup).toBeNull();

    act(engine, fx.sessionId, { type: 'add_player', name: 'Leo', teamId: fx.teamIds[0], kind: 'child', ageGroup: '5-7' });
    p = ctrl(engine, fx.sessionId).session.players.find((x) => x.name === 'Leo')!;
    expect(p.kind).toBe('child');
    expect(p.ageGroup).toBe('5-7');

    const code = engine.get(fx.sessionId)!.code;
    const joinedAdult = engine.joinPlayer(code, 'Ada', fx.teamIds[0]);
    expect(joinedAdult.player.kind).toBe('adult');
    expect(joinedAdult.player.ageGroup).toBeNull();
    const joinedChild = engine.joinPlayer(code, 'Sam', fx.teamIds[0], 'child', '11-13');
    expect(joinedChild.player.kind).toBe('child');
    expect(joinedChild.player.ageGroup).toBe('11-13');
  });

  it('picks age-tailored questions for child players, hides child items from adult-only games, and falls back when needed', () => {
    const runQuiz = (opts: { childAge?: ChildAgeGroup; formats?: string[] }) => {
      const { engine } = makeEngine({ items: FIXTURE });
      const fx = setupSession(engine, { teams: ['Alpha'], playersPerTeam: 0 });
      act(engine, fx.sessionId, { type: 'add_player', name: 'Player', teamId: fx.teamIds[0], kind: opts.childAge ? 'child' : 'adult', ageGroup: opts.childAge ?? null });
      act(engine, fx.sessionId, {
        type: 'start_game',
        gameId: 'quiz-night',
        config: { rounds: 1, formats: opts.formats ?? ['multiple-choice'], timerSeconds: 30 },
      });
      gact(engine, fx.sessionId, { type: 'start' });
      return (ctrl(engine, fx.sessionId).game!.view as any).prompt as string;
    };

    expect(runQuiz({})).toBe('Adult multiple choice?');
    expect(runQuiz({ childAge: '5-7' })).toBe('Young child multiple choice?');
    expect(runQuiz({ childAge: '11-13' })).toBe('Older child multiple choice?');
    // No child closest-answer item exists in this fixture, so the general family-friendly item is the fallback.
    expect(runQuiz({ childAge: '5-7', formats: ['closest-answer'] })).toBe('How many days are in a week?');
  });

  it('uses unused general questions after the tailored child questions run out instead of repeating', () => {
    const items = [
      ...FIXTURE,
      mkItem({ id: 'adult-mc-2', prompt: 'Second adult question?' }),
      mkItem({ id: 'adult-mc-3', prompt: 'Third adult question?' }),
    ];
    const { engine } = makeEngine({ items });
    const fx = setupSession(engine, { teams: ['Alpha'], playersPerTeam: 0 });
    act(engine, fx.sessionId, { type: 'add_player', name: 'Player', teamId: fx.teamIds[0], kind: 'child', ageGroup: '5-7' });
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'quiz-night', config: { rounds: 3, formats: ['multiple-choice'], timerSeconds: 30 } });
    gact(engine, fx.sessionId, { type: 'start' });
    const prompts: string[] = [];
    for (let r = 0; r < 3; r++) {
      const view = ctrl(engine, fx.sessionId).game!.view as any;
      prompts.push(view.prompt);
      gact(engine, fx.sessionId, { type: 'answer', choice: view.secret.correctAnswer });
      gact(engine, fx.sessionId, { type: 'next' });
    }
    expect(prompts[0]).toBe('Young child multiple choice?');
    expect(new Set(prompts).size).toBe(3);
    expect(prompts.slice(1)).not.toContain('Young child multiple choice?');
    for (const prompt of prompts.slice(1)) {
      expect(['Adult multiple choice?', 'Second adult question?', 'Third adult question?']).toContain(prompt);
    }
  });

  it('uses the youngest child age group when several children play, including the bundled child packs', () => {
    const { engine, content } = makeEngine();
    const fx = setupSession(engine, { teams: ['Alpha', 'Beta'], playersPerTeam: 0 });
    act(engine, fx.sessionId, { type: 'add_player', name: 'Older', teamId: fx.teamIds[0], kind: 'child', ageGroup: '11-13' });
    act(engine, fx.sessionId, { type: 'add_player', name: 'Younger', teamId: fx.teamIds[1], kind: 'child', ageGroup: '5-7' });
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'quiz-night', config: { rounds: 1, formats: ['multiple-choice'], timerSeconds: 30 } });
    gact(engine, fx.sessionId, { type: 'start' });
    const view = ctrl(engine, fx.sessionId).game!.view as any;
    const youngPrompts = new Set(content.byType('quiz-night').filter((i) => i.ageGroups?.includes('5-7') && i.format === 'multiple-choice').map((i) => i.prompt));
    expect(youngPrompts.size).toBeGreaterThan(0);
    expect(youngPrompts.has(view.prompt)).toBe(true);
  });
});
