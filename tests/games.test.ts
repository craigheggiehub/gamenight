import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { GAME_CATALOG, answerRevealFor } from '../src/shared/gameCatalog';
import { act, ctrl, gact, makeEngine, pub, setupSession, type Fixture } from './helpers';
import type { SessionEngine } from '../src/server/engine/session';

function total(engine: SessionEngine, sessionId: string, teamId: string): number {
  return ctrl(engine, sessionId).session.teams.find((t) => t.id === teamId)!.totalScore;
}

function champ(engine: SessionEngine, sessionId: string, teamId: string): number {
  return ctrl(engine, sessionId).session.teams.find((t) => t.id === teamId)!.championshipScore;
}

describe('Game setup answer clarity', () => {
  it('explains whether answers show automatically or need a host reveal for every game', () => {
    for (const game of GAME_CATALOG) {
      for (const mode of ['controller', 'all-playing'] as const) {
        const info = answerRevealFor(game.id, mode);
        expect(info.label.length).toBeGreaterThan(3);
        expect(info.detail.length).toBeGreaterThan(20);
      }
    }
    expect(answerRevealFor('quiz-night', 'controller')).toMatchObject({ label: 'Host must reveal', automatic: false });
    expect(answerRevealFor('quiz-night', 'all-playing')).toMatchObject({ label: 'Answers show automatically', automatic: true });
    expect(answerRevealFor('final-showdown', 'controller')).toMatchObject({ label: 'Answer shows at time-up', automatic: true });
    expect(answerRevealFor('blankety-blank', 'controller')).toMatchObject({ label: 'Answers show automatically', automatic: true });
    expect(answerRevealFor('five-second-challenge', 'controller')).toMatchObject({ label: 'Host judges, no reveal', automatic: false });
  });
});

describe('Quiz Night', () => {
  it('plays a complete game with four teams, fair rotation, hidden answers and championship points', () => {
    const { engine } = makeEngine();
    const fx: Fixture = setupSession(engine);
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'quiz-night', config: { rounds: 4, formats: ['multiple-choice'], timerSeconds: 30 } });
    expect(ctrl(engine, fx.sessionId).game!.phase).toBe('intro');
    gact(engine, fx.sessionId, { type: 'start' });

    const turns: string[] = [];
    for (let r = 0; r < 4; r++) {
      const c = ctrl(engine, fx.sessionId);
      const view = c.game!.view as any;
      expect(c.game!.phase).toBe('question');
      expect(c.game!.round).toBe(r + 1);
      expect(view.format).toBe('multiple-choice');
      expect(view.revealed).toBe(false);
      expect(view.choices).toHaveLength(4);
      expect(view.choices).toContain(view.secret.correctAnswer);
      turns.push(c.game!.activeTeamId!);

      const pubBefore = pub(engine, fx.sessionId);
      expect((pubBefore.game!.view as any).revealed).toBe(false);
      expect((pubBefore.game!.view as any).correctAnswer).toBeUndefined();

      const correct: string = view.secret.correctAnswer;
      const wrong: string = view.choices.find((ch: string) => ch !== correct);
      const active = c.game!.activeTeamId!;
      const before = total(engine, fx.sessionId, active);
      if (r < 2) {
        gact(engine, fx.sessionId, { type: 'answer', choice: correct });
        const after = ctrl(engine, fx.sessionId);
        expect(after.game!.phase).toBe('revealed');
        expect((after.game!.view as any).scored).toBe(true);
        expect((after.game!.view as any).verdict).toBe('correct');
        expect((after.game!.view as any).awarded).toBe(10);
        expect(total(engine, fx.sessionId, active)).toBe(before + 10);
        expect((pub(engine, fx.sessionId).game!.view as any).correctAnswer).toBe(correct);
        expect(() => gact(engine, fx.sessionId, { type: 'verdict', result: 'wrong' })).toThrow(/already settled/i);
      } else if (r === 2) {
        gact(engine, fx.sessionId, { type: 'answer', choice: wrong });
        const after = ctrl(engine, fx.sessionId);
        expect((after.game!.view as any).verdict).toBe('wrong');
        expect(total(engine, fx.sessionId, active)).toBe(before);
      } else {
        // Host-controlled scoring: reveal first, then mark wrong.
        expect(() => gact(engine, fx.sessionId, { type: 'verdict', result: 'correct' })).toThrow(/Reveal/i);
        gact(engine, fx.sessionId, { type: 'reveal' });
        expect((ctrl(engine, fx.sessionId).game!.view as any).scored).toBe(false);
        gact(engine, fx.sessionId, { type: 'verdict', result: 'wrong' });
        expect((ctrl(engine, fx.sessionId).game!.view as any).scored).toBe(true);
        expect(total(engine, fx.sessionId, active)).toBe(before);
      }
      gact(engine, fx.sessionId, { type: 'next' });
    }

    // Every team had exactly one turn.
    expect(new Set(turns).size).toBe(4);
    expect([...turns].sort()).toEqual([...fx.teamIds].sort());

    const done = ctrl(engine, fx.sessionId);
    expect(done.game!.phase).toBe('game_complete');
    expect(done.game!.result).toBeDefined();
    const result = done.game!.result!;
    const scorers = fx.teamIds.filter((id) => result.roundPoints[id] === 10);
    expect(scorers).toHaveLength(2);
    expect(result.winnerTeamIds.sort()).toEqual([...scorers].sort());
    // Winners tie for 1st (10 championship points); the other two tie for 3rd (5 points).
    for (const id of fx.teamIds) {
      expect(champ(engine, fx.sessionId, id)).toBe(scorers.includes(id) ? 10 : 5);
      expect(total(engine, fx.sessionId, id)).toBe(scorers.includes(id) ? 10 : 0);
    }
    // Native totals do not include championship points; session scoring mode decides the ranking.
    const leaderboard = pub(engine, fx.sessionId);
    expect(leaderboard.teams[0].championshipScore).toBe(10);
    expect(done.session.gameHistory).toHaveLength(1);
    expect(done.session.gameHistory[0].gameId).toBe('quiz-night');
    expect(done.session.gameHistory[0].result.winnerTeamIds.sort()).toEqual([...scorers].sort());
  });

  it('does not repeat questions inside a session until the pool is exhausted, and can reset', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine, { teams: ['Alpha', 'Beta'], playersPerTeam: 0 });
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'quiz-night', config: { rounds: 3, formats: ['multiple-choice'], timerSeconds: 30 } });
    gact(engine, fx.sessionId, { type: 'start' });
    for (let r = 0; r < 3; r++) {
      const view = ctrl(engine, fx.sessionId).game!.view as any;
      gact(engine, fx.sessionId, { type: 'answer', choice: view.secret.correctAnswer });
      gact(engine, fx.sessionId, { type: 'next' });
    }
    const firstIds = [...engine.get(fx.sessionId)!.usedContentIds];
    expect(firstIds).toHaveLength(3);
    expect(new Set(firstIds).size).toBe(3);

    act(engine, fx.sessionId, { type: 'start_game', gameId: 'quiz-night', config: { rounds: 2, formats: ['multiple-choice'], timerSeconds: 30 } });
    gact(engine, fx.sessionId, { type: 'start' });
    const secondIds = engine.get(fx.sessionId)!.usedContentIds;
    expect(secondIds).toHaveLength(4);
    expect(new Set(secondIds).size).toBe(4);
    expect(secondIds[3]).not.toBe(firstIds[0]);

    act(engine, fx.sessionId, { type: 'reset_content' });
    expect(engine.get(fx.sessionId)!.usedContentIds).toHaveLength(0);
  });

  it('supports Who Am I clues with decreasing points', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine, { teams: ['Alpha', 'Beta'], playersPerTeam: 0 });
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'quiz-night', config: { rounds: 1, formats: ['who-am-i'], timerSeconds: 60 } });
    gact(engine, fx.sessionId, { type: 'start' });
    let view = ctrl(engine, fx.sessionId).game!.view as any;
    expect(view.formatKind).toBe('clues');
    expect(view.clues).toHaveLength(1);
    expect(view.totalClues).toBeGreaterThanOrEqual(3);
    expect(view.pointsForWhoAmI).toBe(15);
    expect(view.secret.allClues.length).toBe(view.totalClues);
    expect(JSON.stringify(pub(engine, fx.sessionId))).not.toContain(view.secret.explanation);

    gact(engine, fx.sessionId, { type: 'next_clue' });
    view = ctrl(engine, fx.sessionId).game!.view as any;
    expect(view.clues).toHaveLength(2);
    expect(view.pointsForWhoAmI).toBe(10);
    gact(engine, fx.sessionId, { type: 'next_clue' });
    view = ctrl(engine, fx.sessionId).game!.view as any;
    expect(view.cluesRevealed).toBe(3);
    expect(view.pointsForWhoAmI).toBe(5);
    expect((pub(engine, fx.sessionId).game!.view as any).clues).toHaveLength(3);

    gact(engine, fx.sessionId, { type: 'reveal' });
    gact(engine, fx.sessionId, { type: 'verdict', result: 'correct' });
    const active = ctrl(engine, fx.sessionId).game!.activeTeamId!;
    expect(total(engine, fx.sessionId, active)).toBe(5);
    gact(engine, fx.sessionId, { type: 'next' });
    expect(ctrl(engine, fx.sessionId).game!.phase).toBe('game_complete');
  });

  it('supports Closest Answer with private submissions and closest-team scoring', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine, { teams: ['Alpha', 'Beta', 'Gamma'], playersPerTeam: 0 });
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'quiz-night', config: { rounds: 1, formats: ['closest-answer'], timerSeconds: 30 } });
    gact(engine, fx.sessionId, { type: 'start' });
    const view = ctrl(engine, fx.sessionId).game!.view as any;
    const target = view.secret.numericAnswer as number;
    expect(view.formatKind).toBe('closest');
    const pubView = pub(engine, fx.sessionId).game!.view as any;
    expect(pubView.numericAnswer).toBeUndefined();
    expect(pubView.guesses).toBeUndefined();
    expect(JSON.stringify(pubView)).not.toContain('"numericAnswer"');

    gact(engine, fx.sessionId, { type: 'submit_guess', teamId: fx.teamIds[0], value: target + 10 });
    gact(engine, fx.sessionId, { type: 'submit_guess', teamId: fx.teamIds[1], value: target - 0.2 });
    gact(engine, fx.sessionId, { type: 'submit_guess', teamId: fx.teamIds[2], value: target + 1 });
    // Editing a guess before locking is allowed.
    gact(engine, fx.sessionId, { type: 'submit_guess', teamId: fx.teamIds[0], value: target + 5 });
    let p = pub(engine, fx.sessionId);
    expect((p.game!.view as any).submittedTeamIds).toEqual(fx.teamIds);
    expect((p.game!.view as any).guesses).toBeUndefined();
    gact(engine, fx.sessionId, { type: 'lock_guesses' });
    p = pub(engine, fx.sessionId);
    expect((p.game!.view as any).revealed).toBe(true);
    expect((p.game!.view as any).closestTeamIds).toEqual([fx.teamIds[1]]);
    expect((p.game!.view as any).guesses).toHaveLength(3);
    expect(total(engine, fx.sessionId, fx.teamIds[1])).toBe(10);
    expect(() => gact(engine, fx.sessionId, { type: 'award_closest' })).toThrow(/already settled/i);
    gact(engine, fx.sessionId, { type: 'next' });
    expect(ctrl(engine, fx.sessionId).game!.phase).toBe('game_complete');
  });

  it('needs host confirmation for Who Am I and rejects content-less settings', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine, { teams: ['Alpha'], playersPerTeam: 0 });
    expect(() =>
      act(engine, fx.sessionId, { type: 'start_game', gameId: 'quiz-night', config: { rounds: 2, categories: ['Nonexistent Category'] } }),
    ).toThrow(/No questions/i);
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'quiz-night', config: { rounds: 1, formats: ['closest-answer'] } });
    gact(engine, fx.sessionId, { type: 'start' });
    expect(() => gact(engine, fx.sessionId, { type: 'verdict', result: 'correct' })).toThrow(/Reveal/i);
    expect(() => gact(engine, fx.sessionId, { type: 'next' })).toThrow(/Reveal/i);
  });
});

describe('Charades framework', () => {
  it('plays Reverse Charades for each team with private prompts and correct-guess scoring', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine);
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'reverse-charades', config: { rounds: 4, timerSeconds: 60 } });
    // Choosing a guesser outside the acting team is rejected.
    gact(engine, fx.sessionId, { type: 'start' });
    const active = ctrl(engine, fx.sessionId).game!.activeTeamId!;
    const outsider = engine.get(fx.sessionId)!.players.find((p) => p.teamId !== active)!;
    expect(() => gact(engine, fx.sessionId, { type: 'set_guesser', playerId: outsider.id })).toThrow(/acting team/i);
    const insider = engine.get(fx.sessionId)!.players.find((p) => p.teamId === active)!;
    gact(engine, fx.sessionId, { type: 'set_guesser', playerId: insider.id });
    expect((ctrl(engine, fx.sessionId).game!.view as any).guesserName).toBe(insider.name);

    const turnTeams: string[] = [];
    for (let r = 0; r < 4; r++) {
      const c = ctrl(engine, fx.sessionId);
      const team = c.game!.activeTeamId!;
      turnTeams.push(team);
      const prompt = (c.game!.view as any).prompt as string;
      expect(typeof prompt).toBe('string');
      // Cannot start the timer before the private prompt has been opened and hidden.
      expect(() => gact(engine, fx.sessionId, { type: 'begin_turn' })).toThrow();
      gact(engine, fx.sessionId, { type: 'open_prompt' });
      expect(ctrl(engine, fx.sessionId).privateReveal!.prompt).toBe(prompt);
      gact(engine, fx.sessionId, { type: 'close_prompt' });
      expect(ctrl(engine, fx.sessionId).privateReveal).toBeNull();
      expect(ctrl(engine, fx.sessionId).game!.phase).toBe('ready');
      gact(engine, fx.sessionId, { type: 'begin_turn' });
      expect(ctrl(engine, fx.sessionId).game!.phase).toBe('acting');
      expect(ctrl(engine, fx.sessionId).game!.timer.status).toBe('running');
      gact(engine, fx.sessionId, { type: 'correct' });
      gact(engine, fx.sessionId, { type: 'correct' });
      gact(engine, fx.sessionId, { type: 'correct' });
      gact(engine, fx.sessionId, { type: 'undo_correct' });
      expect((pub(engine, fx.sessionId).game!.view as any).correctCount).toBe(2);
      expect(JSON.stringify(pub(engine, fx.sessionId))).not.toContain(prompt);
      gact(engine, fx.sessionId, { type: 'finish' });
      const result = pub(engine, fx.sessionId).game!.view as any;
      expect(result.stage).toBe('result');
      expect(result.revealedPrompt).toBe(prompt);
      expect(result.points).toBe(2);
      expect(total(engine, fx.sessionId, team)).toBe(2);
      expect(() => gact(engine, fx.sessionId, { type: 'finish' })).toThrow();
      gact(engine, fx.sessionId, { type: 'next' });
    }
    expect(new Set(turnTeams).size).toBe(4);
    const done = ctrl(engine, fx.sessionId);
    expect(done.game!.phase).toBe('game_complete');
    expect(fx.teamIds.map((id) => done.game!.result!.roundPoints[id])).toEqual([2, 2, 2, 2]);
    expect(fx.teamIds.map((id) => champ(engine, fx.sessionId, id))).toEqual([10, 10, 10, 10]);
  });

  it('plays Sound Effects Charades and shows the variation on the TV while acting', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine, { teams: ['Alpha', 'Beta'], playersPerTeam: 0 });
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'sound-effects-charades', config: { rounds: 1, timerSeconds: 45 } });
    gact(engine, fx.sessionId, { type: 'start' });
    gact(engine, fx.sessionId, { type: 'open_prompt' });
    const reveal = ctrl(engine, fx.sessionId).privateReveal!;
    expect(reveal.note).toMatch(/Variation:/);
    gact(engine, fx.sessionId, { type: 'close_prompt' });
    gact(engine, fx.sessionId, { type: 'begin_turn' });
    const actingPub = pub(engine, fx.sessionId).game!.view as any;
    expect(actingPub.stage).toBe('acting');
    expect(actingPub.variation).toBeTruthy();
    expect(JSON.stringify(pub(engine, fx.sessionId))).not.toContain(reveal.prompt);
    gact(engine, fx.sessionId, { type: 'finish' });
    expect((pub(engine, fx.sessionId).game!.view as any).revealedPrompt).toBe(reveal.prompt);
  });

  it('plays Human Sculptures with preparation, guessing and two-team scoring', () => {
    const { engine } = makeEngine();
    const solo = setupSession(engine, { teams: ['Only'], playersPerTeam: 0 });
    expect(() => act(engine, solo.sessionId, { type: 'start_game', gameId: 'human-sculptures', config: { rounds: 2 } })).toThrow(/two teams/i);

    const fx = setupSession(engine, { teams: ['Alpha', 'Beta', 'Gamma'], playersPerTeam: 0 });
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'human-sculptures', config: { rounds: 2, prepSeconds: 20, guessSeconds: 20 } });
    gact(engine, fx.sessionId, { type: 'start' });
    const sculptors = ctrl(engine, fx.sessionId).game!.activeTeamId!;
    gact(engine, fx.sessionId, { type: 'open_prompt' });
    gact(engine, fx.sessionId, { type: 'close_prompt' });
    gact(engine, fx.sessionId, { type: 'begin_turn' });
    expect(ctrl(engine, fx.sessionId).game!.phase).toBe('prep');
    expect(ctrl(engine, fx.sessionId).game!.timer.status).toBe('running');
    gact(engine, fx.sessionId, { type: 'end_prep' });
    expect(ctrl(engine, fx.sessionId).game!.phase).toBe('guess');
    const guesser = fx.teamIds.find((id) => id !== sculptors)!;
    expect(() => gact(engine, fx.sessionId, { type: 'finish_guess', guesserTeamId: sculptors })).toThrow();
    gact(engine, fx.sessionId, { type: 'finish_guess', guesserTeamId: guesser });
    expect(total(engine, fx.sessionId, sculptors)).toBe(1);
    expect(total(engine, fx.sessionId, guesser)).toBe(3);
    const view = pub(engine, fx.sessionId).game!.view as any;
    expect(view.stage).toBe('result');
    expect(view.correct).toBe(true);
    gact(engine, fx.sessionId, { type: 'next' });

    // Second turn: nobody guesses, so no points are awarded.
    gact(engine, fx.sessionId, { type: 'open_prompt' });
    gact(engine, fx.sessionId, { type: 'close_prompt' });
    gact(engine, fx.sessionId, { type: 'begin_turn' });
    gact(engine, fx.sessionId, { type: 'end_prep' });
    gact(engine, fx.sessionId, { type: 'finish_guess', guesserTeamId: null });
    expect((pub(engine, fx.sessionId).game!.view as any).points).toBe(0);
    gact(engine, fx.sessionId, { type: 'next' });
    expect(ctrl(engine, fx.sessionId).game!.phase).toBe('game_complete');
  });

  it('plays Telephone Charades through the chain and awards the final guesser', () => {
    const { engine } = makeEngine();
    const twoPlayers = setupSession(engine, { teams: ['Alpha', 'Beta'], playersPerTeam: 1 });
    // That session has only 2 players, so start must reject it and leave no game behind.
    expect(() => act(engine, twoPlayers.sessionId, { type: 'start_game', gameId: 'telephone-charades', config: { rounds: 1 } })).toThrow(/three players/i);
    expect(ctrl(engine, twoPlayers.sessionId).game).toBeNull();

    const fx = setupSession(engine, { teams: ['Alpha', 'Beta'], playersPerTeam: 2 });
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'telephone-charades', config: { rounds: 1, timerSeconds: 25 } });
    expect(() => gact(engine, fx.sessionId, { type: 'next' })).toThrow();
    gact(engine, fx.sessionId, { type: 'start' });
    let view = pub(engine, fx.sessionId).game!.view as any;
    expect(view.stage).toBe('handoff');
    expect(view.players).toHaveLength(4);
    gact(engine, fx.sessionId, { type: 'open_prompt' });
    const first = ctrl(engine, fx.sessionId).privateReveal!;
    expect(first.target).toEqual({ kind: 'player', id: fx.playerIds[0] });
    gact(engine, fx.sessionId, { type: 'close_prompt' });
    view = pub(engine, fx.sessionId).game!.view as any;
    expect(view.stage).toBe('acting');
    expect(view.actorIndex).toBe(0);
    expect(view.actorName).toBe('Alpha P1');
    expect(view.receiverName).toBe('Alpha P2');
    gact(engine, fx.sessionId, { type: 'next_actor' });
    expect((pub(engine, fx.sessionId).game!.view as any).actorIndex).toBe(1);
    gact(engine, fx.sessionId, { type: 'next_actor' });
    expect((pub(engine, fx.sessionId).game!.view as any).actorIndex).toBe(2);
    gact(engine, fx.sessionId, { type: 'next_actor' });
    view = pub(engine, fx.sessionId).game!.view as any;
    expect(view.stage).toBe('final-guess');
    expect(view.finalPlayerName).toBe('Beta P2');
    gact(engine, fx.sessionId, { type: 'finish_guess', guess: 'a penguin' });
    expect((pub(engine, fx.sessionId).game!.view as any).finalGuess).toBe('a penguin');
    gact(engine, fx.sessionId, { type: 'verdict', correct: true });
    view = pub(engine, fx.sessionId).game!.view as any;
    expect(view.stage).toBe('result');
    expect(view.correct).toBe(true);
    expect(view.points).toBe(5);
    expect(view.originalPrompt).toBe(first.prompt);
    expect(total(engine, fx.sessionId, ctrl(engine, fx.sessionId).session.teams.find((t) => t.name === 'Beta')!.id)).toBe(5);
    expect(() => gact(engine, fx.sessionId, { type: 'verdict', correct: false })).toThrow(/already been scored/i);
    expect(() => gact(engine, fx.sessionId, { type: 'finish_guess', guess: 'ignored' })).toThrow(/final guess/i);
    gact(engine, fx.sessionId, { type: 'next' });
    expect(ctrl(engine, fx.sessionId).game!.phase).toBe('game_complete');
  });
});

describe('Blankety Blank', () => {
  it('Match the Majority locks submissions, matches answers and awards one point per match', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine, { teams: ['Alpha', 'Beta', 'Gamma'], playersPerTeam: 0 });
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'blankety-blank', config: { rounds: 1, mode: 'majority', timerSeconds: 60 } });
    gact(engine, fx.sessionId, { type: 'start' });
    let c = ctrl(engine, fx.sessionId);
    expect(c.game!.phase).toBe('submitting');
    expect((c.game!.view as any).statement).toContain('______');
    expect(JSON.stringify(pub(engine, fx.sessionId))).toContain('______');
    expect(() => gact(engine, fx.sessionId, { type: 'submit_answer', teamId: fx.teamIds[0], text: '  ' })).toThrow(/Type an answer/i);
    gact(engine, fx.sessionId, { type: 'submit_answer', teamId: fx.teamIds[0], text: 'A toaster.' });
    expect(() => gact(engine, fx.sessionId, { type: 'submit_answer', teamId: fx.teamIds[0], text: 'again' })).toThrow(/already locked/i);
    gact(engine, fx.sessionId, { type: 'submit_answer', teamId: fx.teamIds[1], text: 'toaster' });
    // Still waiting for Gamma: answers stay hidden.
    expect(ctrl(engine, fx.sessionId).game!.phase).toBe('submitting');
    expect(JSON.stringify(pub(engine, fx.sessionId))).not.toContain('toaster');
    gact(engine, fx.sessionId, { type: 'submit_answer', teamId: fx.teamIds[2], text: 'Your phone' });
    c = ctrl(engine, fx.sessionId);
    expect(c.game!.phase).toBe('revealed');
    expect(total(engine, fx.sessionId, fx.teamIds[0])).toBe(1);
    expect(total(engine, fx.sessionId, fx.teamIds[1])).toBe(1);
    expect(total(engine, fx.sessionId, fx.teamIds[2])).toBe(0);
    const view = pub(engine, fx.sessionId).game!.view as any;
    expect(view.stage).toBe('revealed');
    expect(view.revealedAnswers.map((a: any) => a.points)).toEqual([1, 1, 0]);
    expect(view.revealedAnswers[0].matchedWith).toEqual([fx.teamIds[1]]);
    gact(engine, fx.sessionId, { type: 'next' });
    const done = ctrl(engine, fx.sessionId);
    expect(done.game!.phase).toBe('game_complete');
    expect(done.game!.result!.championshipPoints[fx.teamIds[0]]).toBe(10);
    expect(done.game!.result!.championshipPoints[fx.teamIds[2]]).toBe(5);
  });

  it('Match the Panel: challenger scores 2 for a match, panel scores 1 for a stump', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine, { teams: ['Alpha', 'Beta'], playersPerTeam: 0 });
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'blankety-blank', config: { rounds: 1, mode: 'panel', timerSeconds: 60 } });
    gact(engine, fx.sessionId, { type: 'start' });
    const panel = ctrl(engine, fx.sessionId).game!.activeTeamId!;
    const challenger = fx.teamIds.find((id) => id !== panel)!;
    expect((ctrl(engine, fx.sessionId).game!.view as any).panelTeamId).toBe(panel);
    expect(() => gact(engine, fx.sessionId, { type: 'submit_answer', teamId: challenger, text: 'dog' })).toThrow(/not that team/i);
    expect(() => gact(engine, fx.sessionId, { type: 'reveal_answers' })).toThrow(/panel team must lock/i);
    gact(engine, fx.sessionId, { type: 'submit_answer', teamId: panel, text: 'A dog' });
    expect(ctrl(engine, fx.sessionId).game!.phase).toBe('challenger');
    expect((pub(engine, fx.sessionId).game!.view as any).stage).toBe('challenger');
    expect(JSON.stringify(pub(engine, fx.sessionId))).not.toContain('A dog');
    gact(engine, fx.sessionId, { type: 'submit_answer', teamId: challenger, text: 'dog!' });
    expect(ctrl(engine, fx.sessionId).game!.phase).toBe('revealed');
    expect(total(engine, fx.sessionId, challenger)).toBe(2);
    expect(total(engine, fx.sessionId, panel)).toBe(0);
    gact(engine, fx.sessionId, { type: 'next' });

    // Second round: panel stumps the challenger.
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'blankety-blank', config: { rounds: 1, mode: 'panel', timerSeconds: 60 } });
    gact(engine, fx.sessionId, { type: 'start' });
    const panel2 = ctrl(engine, fx.sessionId).game!.activeTeamId!;
    const challenger2 = fx.teamIds.find((id) => id !== panel2)!;
    const panelBefore = total(engine, fx.sessionId, panel2);
    const challengerBefore = total(engine, fx.sessionId, challenger2);
    gact(engine, fx.sessionId, { type: 'submit_answer', teamId: panel2, text: 'dog' });
    gact(engine, fx.sessionId, { type: 'submit_answer', teamId: challenger2, text: 'cat' });
    expect(total(engine, fx.sessionId, panel2)).toBe(panelBefore + 1);
    expect(total(engine, fx.sessionId, challenger2)).toBe(challengerBefore);
  });

  it('Verified Popular Answers needs a verified survey pack and scores from genuine provenance', () => {
    const bare = makeEngine();
    const fxBare = setupSession(bare.engine, { teams: ['Alpha', 'Beta'], playersPerTeam: 0 });
    expect(() => act(bare.engine, fxBare.sessionId, { type: 'start_game', gameId: 'blankety-blank', config: { rounds: 1, mode: 'verified' } })).toThrow(/verified survey pack/i);

    const items = [
      {
        id: 'survey-test-1',
        gameType: 'blankety-blank',
        category: 'Test',
        difficulty: 'easy',
        prompt: 'A thing you should never bring on a plane is ______.',
        survey: {
          answers: [
            { text: 'a bomb', accepted: ['bomb'], points: 5, percent: 48 },
            { text: 'a snake', accepted: ['snake'], points: 3, percent: 21 },
            { text: 'a sandwich', points: 2, percent: 9 },
          ],
          source: 'Example Survey, Test Fixture',
          year: 2026,
          sampleSize: 1200,
        },
      },
    ];
    const { engine } = makeEngine({ items });
    const fx = setupSession(engine, { teams: ['Alpha', 'Beta', 'Gamma'], playersPerTeam: 0 });
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'blankety-blank', config: { rounds: 1, mode: 'verified', timerSeconds: 60 } });
    gact(engine, fx.sessionId, { type: 'start' });
    gact(engine, fx.sessionId, { type: 'submit_answer', teamId: fx.teamIds[0], text: 'Bomb' });
    gact(engine, fx.sessionId, { type: 'submit_answer', teamId: fx.teamIds[1], text: 'a snake' });
    gact(engine, fx.sessionId, { type: 'submit_answer', teamId: fx.teamIds[2], text: 'a piano' });
    const view = pub(engine, fx.sessionId).game!.view as any;
    expect(view.stage).toBe('revealed');
    expect(total(engine, fx.sessionId, fx.teamIds[0])).toBe(5);
    expect(total(engine, fx.sessionId, fx.teamIds[1])).toBe(3);
    expect(total(engine, fx.sessionId, fx.teamIds[2])).toBe(0);
    expect(view.survey.source).toBe('Example Survey, Test Fixture');
    expect(view.survey.answers).toHaveLength(3);
  });

  it('requires at least two teams', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine, { teams: ['Alpha'], playersPerTeam: 0 });
    expect(() => act(engine, fx.sessionId, { type: 'start_game', gameId: 'blankety-blank', config: { rounds: 1 } })).toThrow(/two teams/i);
  });
});

describe('Quickfire games', () => {
  it('5 Second Challenge: 2 second reading pause, 5 second timer, judgement and duplicate protection', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-23T20:00:00.000Z'));
    try {
      const { engine } = makeEngine();
      const fx = setupSession(engine, { teams: ['Alpha', 'Beta'], playersPerTeam: 0 });
      act(engine, fx.sessionId, { type: 'start_game', gameId: 'five-second-challenge', config: { rounds: 2 } });
      gact(engine, fx.sessionId, { type: 'start' });
      let view = pub(engine, fx.sessionId).game!.view as any;
      expect(view.stage).toBe('ready');
      expect(view.prompt).toBeNull();
      const team = ctrl(engine, fx.sessionId).game!.activeTeamId!;
      gact(engine, fx.sessionId, { type: 'begin' });
      view = pub(engine, fx.sessionId).game!.view as any;
      expect(view.stage).toBe('reading');
      expect(typeof view.prompt).toBe('string');
      let game = ctrl(engine, fx.sessionId).game!;
      expect(game.phase).toBe('reading');
      expect(game.timer.durationMs).toBe(2000);
      expect(game.timer.label).toBe('Reading time');
      expect(() => gact(engine, fx.sessionId, { type: 'judge', success: true })).toThrow(/not available/i);
      vi.advanceTimersByTime(2_010);
      view = pub(engine, fx.sessionId).game!.view as any;
      expect(view.stage).toBe('playing');
      game = ctrl(engine, fx.sessionId).game!;
      expect(game.timer.durationMs).toBe(5000);
      expect(game.timer.endsAt! - game.timer.startedAt!).toBe(5000);
      gact(engine, fx.sessionId, { type: 'judge', success: true });
      expect(total(engine, fx.sessionId, team)).toBe(2);
      expect(() => gact(engine, fx.sessionId, { type: 'judge', success: true })).toThrow(/already been judged/i);
      expect(() => gact(engine, fx.sessionId, { type: 'judge', success: false })).toThrow(/already been judged/i);
      gact(engine, fx.sessionId, { type: 'next' });
      expect(ctrl(engine, fx.sessionId).game!.phase).toBe('ready');
      gact(engine, fx.sessionId, { type: 'begin' });
      expect((pub(engine, fx.sessionId).game!.view as any).stage).toBe('reading');
      vi.advanceTimersByTime(2_010);
      expect((pub(engine, fx.sessionId).game!.view as any).stage).toBe('playing');
      gact(engine, fx.sessionId, { type: 'judge', success: false });
      gact(engine, fx.sessionId, { type: 'next' });
      expect(ctrl(engine, fx.sessionId).game!.phase).toBe('game_complete');
      expect(fx.teamIds.map((id) => total(engine, fx.sessionId, id)).sort()).toEqual([0, 2]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('Rapid Categories: counts answers, awards points and finishes', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine, { teams: ['Alpha', 'Beta'], playersPerTeam: 0 });
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'categories', config: { rounds: 1, timerSeconds: 30 } });
    gact(engine, fx.sessionId, { type: 'start' });
    const team = ctrl(engine, fx.sessionId).game!.activeTeamId!;
    expect(ctrl(engine, fx.sessionId).game!.phase).toBe('ready');
    expect((ctrl(engine, fx.sessionId).game!.view as any).upcomingCategory).toBeTruthy();
    expect((pub(engine, fx.sessionId).game!.view as any).category).toBeNull();
    gact(engine, fx.sessionId, { type: 'begin' });
    expect((pub(engine, fx.sessionId).game!.view as any).category).toBeTruthy();
    gact(engine, fx.sessionId, { type: 'add_point' });
    gact(engine, fx.sessionId, { type: 'add_point' });
    gact(engine, fx.sessionId, { type: 'add_point' });
    gact(engine, fx.sessionId, { type: 'remove_point' });
    expect((pub(engine, fx.sessionId).game!.view as any).count).toBe(2);
    gact(engine, fx.sessionId, { type: 'finish' });
    expect((pub(engine, fx.sessionId).game!.view as any).stage).toBe('result');
    expect(total(engine, fx.sessionId, team)).toBe(2);
    expect(() => gact(engine, fx.sessionId, { type: 'add_point' })).toThrow();
    gact(engine, fx.sessionId, { type: 'next' });
    expect(ctrl(engine, fx.sessionId).game!.phase).toBe('game_complete');
  });
});

describe('Pick-one quiz games', () => {
  const games = ['odd-one-out', 'emoji-decoder', 'guess-the-year', 'fact-or-fiction', 'higher-or-lower'];

  for (const gameId of games) {
    it(`${gameId}: complete a game with correct and incorrect answers`, () => {
      const { engine } = makeEngine();
      const fx = setupSession(engine, { teams: ['Alpha', 'Beta'], playersPerTeam: 0 });
      act(engine, fx.sessionId, { type: 'start_game', gameId, config: { rounds: 2, timerSeconds: 30 } });
      gact(engine, fx.sessionId, { type: 'start' });
      let view = ctrl(engine, fx.sessionId).game!.view as any;
      expect(view.kind).toBe('choice-quiz');
      expect(view.choices.length).toBeGreaterThanOrEqual(2);
      expect(view.choices).toContain(view.secret.correctAnswer);
      expect(view.revealed).toBe(false);
      expect(JSON.stringify(pub(engine, fx.sessionId))).not.toContain(view.secret.explanation);
      const team1 = ctrl(engine, fx.sessionId).game!.activeTeamId!;
      gact(engine, fx.sessionId, { type: 'answer', choice: view.secret.correctAnswer });
      expect(total(engine, fx.sessionId, team1)).toBe(10);
      expect((pub(engine, fx.sessionId).game!.view as any).revealed).toBe(true);
      expect((pub(engine, fx.sessionId).game!.view as any).explanation).toBeTruthy();
      gact(engine, fx.sessionId, { type: 'next' });

      view = ctrl(engine, fx.sessionId).game!.view as any;
      const team2 = ctrl(engine, fx.sessionId).game!.activeTeamId!;
      const wrong = view.choices.find((c: string) => c.toLowerCase() !== view.secret.correctAnswer.toLowerCase());
      gact(engine, fx.sessionId, { type: 'answer', choice: wrong });
      expect(total(engine, fx.sessionId, team2)).toBe(0);
      expect((ctrl(engine, fx.sessionId).game!.view as any).verdict).toBe('wrong');
      gact(engine, fx.sessionId, { type: 'next' });
      const done = ctrl(engine, fx.sessionId);
      expect(done.game!.phase).toBe('game_complete');
      expect(done.game!.result!.winnerTeamIds).toEqual([team1]);
    });
  }
});

describe('Final Showdown', () => {
  it('wagers, settles correct and incorrect teams and adds championship points', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine);
    const [alpha, beta, gamma, delta] = fx.teamIds;
    act(engine, fx.sessionId, { type: 'award_score', teamId: alpha, delta: 20, reason: 'Earlier games' });
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'final-showdown', config: { rounds: 1, timerSeconds: 45 } });
    gact(engine, fx.sessionId, { type: 'start' });
    expect(ctrl(engine, fx.sessionId).game!.phase).toBe('wagering');
    expect(() => gact(engine, fx.sessionId, { type: 'judge_team', teamId: alpha, correct: true })).toThrow(/Reveal/i);
    gact(engine, fx.sessionId, { type: 'set_wager', teamId: alpha, amount: 7 });
    expect(() => gact(engine, fx.sessionId, { type: 'set_wager', teamId: beta, amount: 11 })).toThrow(/at most 10/i);
    expect(() => gact(engine, fx.sessionId, { type: 'set_wager', teamId: beta, amount: -1 })).toThrow(/negative/i);
    gact(engine, fx.sessionId, { type: 'set_wager', teamId: beta, amount: 5 });
    gact(engine, fx.sessionId, { type: 'lock_wagers' });
    expect(ctrl(engine, fx.sessionId).game!.phase).toBe('question');
    expect((pub(engine, fx.sessionId).game!.view as any).revealed).toBe(false);
    expect((pub(engine, fx.sessionId).game!.view as any).correctAnswer).toBeUndefined();
    gact(engine, fx.sessionId, { type: 'reveal' });
    const pubView = pub(engine, fx.sessionId).game!.view as any;
    expect(pubView.revealed).toBe(true);
    expect(pubView.wagers[alpha]).toBe(7);
    gact(engine, fx.sessionId, { type: 'judge_team', teamId: alpha, correct: true });
    expect(() => gact(engine, fx.sessionId, { type: 'judge_team', teamId: alpha, correct: true })).toThrow(/already been marked/i);
    gact(engine, fx.sessionId, { type: 'judge_team', teamId: beta, correct: false });
    gact(engine, fx.sessionId, { type: 'judge_team', teamId: gamma, correct: true });
    gact(engine, fx.sessionId, { type: 'judge_team', teamId: delta, correct: false });
    expect(() => gact(engine, fx.sessionId, { type: 'judge_team', teamId: delta, correct: true })).toThrow(/already been marked/i);
    gact(engine, fx.sessionId, { type: 'next' });
    const done = ctrl(engine, fx.sessionId);
    expect(done.game!.phase).toBe('game_complete');
    expect(total(engine, fx.sessionId, alpha)).toBe(27);
    expect(total(engine, fx.sessionId, beta)).toBe(-5);
    expect(total(engine, fx.sessionId, gamma)).toBe(0);
    expect(total(engine, fx.sessionId, delta)).toBe(0);
    // Native: Alpha 7, Gamma 0, Delta 0, Beta -5 → championship 10, 7, 7, 3.
    expect(champ(engine, fx.sessionId, alpha)).toBe(10);
    expect(champ(engine, fx.sessionId, gamma)).toBe(7);
    expect(champ(engine, fx.sessionId, delta)).toBe(7);
    expect(champ(engine, fx.sessionId, beta)).toBe(3);
  });

  it('blocks next until every team is judged', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine, { teams: ['Alpha', 'Beta'], playersPerTeam: 0 });
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'final-showdown', config: { rounds: 1 } });
    gact(engine, fx.sessionId, { type: 'start' });
    gact(engine, fx.sessionId, { type: 'lock_wagers' });
    gact(engine, fx.sessionId, { type: 'reveal' });
    gact(engine, fx.sessionId, { type: 'judge_team', teamId: fx.teamIds[0], correct: true });
    expect(() => gact(engine, fx.sessionId, { type: 'next' })).toThrow(/Mark every team/i);
    gact(engine, fx.sessionId, { type: 'judge_team', teamId: fx.teamIds[1], correct: false });
    gact(engine, fx.sessionId, { type: 'next' });
    expect(ctrl(engine, fx.sessionId).game!.phase).toBe('game_complete');
  });
});

describe('Session rules and game switching', () => {
  it('keeps scores when switching games and does not award championship points for aborted games', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine, { teams: ['Alpha', 'Beta'], playersPerTeam: 0 });
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'quiz-night', config: { rounds: 3, formats: ['multiple-choice'] } });
    gact(engine, fx.sessionId, { type: 'start' });
    const view = ctrl(engine, fx.sessionId).game!.view as any;
    const team = ctrl(engine, fx.sessionId).game!.activeTeamId!;
    gact(engine, fx.sessionId, { type: 'answer', choice: view.secret.correctAnswer });
    expect(total(engine, fx.sessionId, team)).toBe(10);

    // Switch games mid-round: the old game is left, scores already earned remain.
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'categories', config: { rounds: 1, timerSeconds: 30 } });
    let c = ctrl(engine, fx.sessionId);
    expect(c.game!.gameId).toBe('categories');
    expect(c.session.gameHistory).toHaveLength(0);
    expect(total(engine, fx.sessionId, team)).toBe(10);
    expect(c.session.teams.find((t) => t.id === team)!.championshipScore).toBe(0);

    gact(engine, fx.sessionId, { type: 'start' });
    const categoryTeam = ctrl(engine, fx.sessionId).game!.activeTeamId!;
    const categoryTeamBefore = total(engine, fx.sessionId, categoryTeam);
    gact(engine, fx.sessionId, { type: 'begin' });
    gact(engine, fx.sessionId, { type: 'add_point' });
    gact(engine, fx.sessionId, { type: 'finish' });
    expect(total(engine, fx.sessionId, categoryTeam)).toBe(categoryTeamBefore + 1);
    expect(total(engine, fx.sessionId, team)).toBe(10 + (categoryTeam === team ? 1 : 0));
    gact(engine, fx.sessionId, { type: 'next' });
    c = ctrl(engine, fx.sessionId);
    expect(c.session.gameHistory).toHaveLength(1);
    expect(c.session.teams.find((t) => t.id === categoryTeam)!.championshipScore).toBe(10);
    expect(c.session.teams.find((t) => t.id !== categoryTeam)!.championshipScore).toBe(7);
  });

  it('returns to the lobby and keeps scores when a team is deleted mid-game', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine);
    act(engine, fx.sessionId, { type: 'award_score', teamId: fx.teamIds[0], delta: 12 });
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'quiz-night', config: { rounds: 2, formats: ['multiple-choice'] } });
    gact(engine, fx.sessionId, { type: 'start' });
    act(engine, fx.sessionId, { type: 'delete_team', teamId: fx.teamIds[1] });
    const c = ctrl(engine, fx.sessionId);
    expect(c.game).toBeNull();
    expect(c.session.teams).toHaveLength(3);
    expect(c.session.teams.find((t) => t.id === fx.teamIds[0])!.totalScore).toBe(12);
    expect(c.session.status).toBe('ready');
  });

  it('abort_game keeps earned points and returns to the lobby', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine, { teams: ['Alpha', 'Beta'], playersPerTeam: 0 });
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'quiz-night', config: { rounds: 2 } });
    act(engine, fx.sessionId, { type: 'award_score', teamId: fx.teamIds[0], delta: 4 });
    act(engine, fx.sessionId, { type: 'abort_game' });
    expect(ctrl(engine, fx.sessionId).game).toBeNull();
    expect(total(engine, fx.sessionId, fx.teamIds[0])).toBe(4);
    expect(() => act(engine, fx.sessionId, { type: 'abort_game' })).toThrow(/no game/i);
  });

  it('ends the session with a champion decided by the scoring mode', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine, { teams: ['Alpha', 'Beta'], playersPerTeam: 0 });
    act(engine, fx.sessionId, { type: 'award_score', teamId: fx.teamIds[0], delta: 30 });
    act(engine, fx.sessionId, { type: 'award_score', teamId: fx.teamIds[1], delta: 10 });
    act(engine, fx.sessionId, { type: 'update_settings', settings: { scoringMode: 'native' } });
    act(engine, fx.sessionId, { type: 'end_session' });
    let c = ctrl(engine, fx.sessionId);
    expect(c.session.status).toBe('ended');
    expect(c.session.champion).toEqual({ teamIds: [fx.teamIds[0]], decidedBy: 'native' });
    expect(() => act(engine, fx.sessionId, { type: 'award_score', teamId: fx.teamIds[0], delta: 5 })).toThrow(/ended/i);
    expect(() => act(engine, fx.sessionId, { type: 'start_game', gameId: 'quiz-night' })).toThrow(/ended/i);
    act(engine, fx.sessionId, { type: 'reopen_session' });
    c = ctrl(engine, fx.sessionId);
    expect(c.session.status).toBe('ready');
    expect(c.session.champion).toBeNull();
    act(engine, fx.sessionId, { type: 'award_score', teamId: fx.teamIds[0], delta: 5 });
    expect(total(engine, fx.sessionId, fx.teamIds[0])).toBe(35);
  });

  it('rejects game actions when no game is running', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine);
    expect(() => gact(engine, fx.sessionId, { type: 'start' })).toThrow(/no game/i);
  });
});

describe('Smart Game Night', () => {
  function playQuizStage(engine: SessionEngine, sessionId: string) {
    gact(engine, sessionId, { type: 'start' });
    for (let guard = 0; guard < 30; guard++) {
      const c = ctrl(engine, sessionId);
      if (!c.game || c.game.phase === 'game_complete') return;
      const view = c.game.view as any;
      if (c.game.phase === 'intro') {
        gact(engine, sessionId, { type: 'start' });
        continue;
      }
      if (c.game.phase === 'question') {
        if (view.formatKind === 'choice') {
          gact(engine, sessionId, { type: 'answer', choice: view.secret.correctAnswer });
        } else if (view.formatKind === 'closest') {
          gact(engine, sessionId, { type: 'submit_guess', teamId: c.game.activeTeamId!, value: view.secret.numericAnswer });
          gact(engine, sessionId, { type: 'lock_guesses' });
        } else {
          gact(engine, sessionId, { type: 'reveal' });
        }
        continue;
      }
      if (c.game.phase === 'revealed') {
        if (!view.scored && !view.skipped && view.formatKind !== 'closest') {
          gact(engine, sessionId, { type: 'verdict', result: 'correct' });
        }
        gact(engine, sessionId, { type: 'next' });
      }
    }
    throw new Error('Quiz stage did not finish');
  }

  it('builds a timed playlist, starts the first stage, advances after completion and can be cancelled', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine);
    act(engine, fx.sessionId, { type: 'start_plan', minutes: 45 });
    let c = ctrl(engine, fx.sessionId);
    expect(c.session.plan).not.toBeNull();
    expect(c.session.plan!.stages.length).toBeGreaterThanOrEqual(4);
    expect(c.session.plan!.currentStage).toBe(0);
    expect(c.game!.gameId).toBe(c.session.plan!.stages[0].gameId);
    expect(c.session.status).toBe('playing');
    const publicPlan = pub(engine, fx.sessionId).plan!;
    expect(publicPlan.title).toContain('45-Minute');
    expect(publicPlan.nextGameName).toBeTruthy();

    playQuizStage(engine, fx.sessionId);
    c = ctrl(engine, fx.sessionId);
    expect(c.game!.phase).toBe('game_complete');
    expect(c.session.plan!.currentStage).toBe(1);

    // Free play is blocked while a game is running, but plan_advance starts the next stage after completion.
    act(engine, fx.sessionId, { type: 'plan_advance' });
    c = ctrl(engine, fx.sessionId);
    expect(c.game!.gameId).toBe(c.session.plan!.stages[1].gameId);
    expect(c.game!.phase).toBe('intro');

    act(engine, fx.sessionId, { type: 'abort_game' });
    act(engine, fx.sessionId, { type: 'cancel_plan' });
    expect(ctrl(engine, fx.sessionId).session.plan).toBeNull();
    expect(ctrl(engine, fx.sessionId).session.status).toBe('ready');
  });

  it('creates a random Surprise Me playlist and respects starting a different game (cancels the plan)', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine);
    act(engine, fx.sessionId, { type: 'start_plan', minutes: 60, random: true });
    let c = ctrl(engine, fx.sessionId);
    expect(c.session.plan!.title).toBe('Surprise Me: 60 Minutes');
    expect(c.session.plan!.stages.some((s) => s.gameId === 'quiz-night')).toBe(true);
    expect(c.session.plan!.stages.at(-1)!.gameId).toBe('final-showdown');
    act(engine, fx.sessionId, { type: 'abort_game' });
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'five-second-challenge' });
    c = ctrl(engine, fx.sessionId);
    expect(c.session.plan).toBeNull();
    expect(c.game!.gameId).toBe('five-second-challenge');
  });

  it('rejects a plan when there are no teams or no eligible games', () => {
    const { engine } = makeEngine();
    const { session } = engine.createSession({ format: 'teams' });
    expect(() => act(engine, session.id, { type: 'start_plan', minutes: 30 })).toThrow(/team/i);
    const fx = setupSession(engine);
    act(engine, fx.sessionId, { type: 'update_settings', settings: { familyFriendly: false } });
    expect(() => act(engine, fx.sessionId, { type: 'start_plan', minutes: 5 })).toThrow(/between 10 and 240/i);
  });
});

describe('Christmas Charades', () => {
  it('plays Christmas Charades with secret random Christmas prompts', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine, { teams: ['Alpha', 'Beta'], playersPerTeam: 2 });
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'christmas-charades', config: { rounds: 2, timerSeconds: 30 } });
    gact(engine, fx.sessionId, { type: 'start' });
    const prompts: string[] = [];
    for (let r = 0; r < 2; r++) {
      const c = ctrl(engine, fx.sessionId);
      const view = c.game!.view as any;
      expect(view.kind).toBe('charade');
      expect(view.variant).toBe('christmas-charades');
      expect(view.stage).toBe('handoff');
      const prompt: string = view.prompt;
      expect(typeof prompt).toBe('string');
      expect(prompt.length).toBeGreaterThan(3);
      prompts.push(prompt);
      expect(JSON.stringify(pub(engine, fx.sessionId))).not.toContain(prompt);
      expect(c.privateReveal).toBeNull();

      gact(engine, fx.sessionId, { type: 'open_prompt' });
      expect(ctrl(engine, fx.sessionId).privateReveal!.prompt).toBe(prompt);
      expect(JSON.stringify(pub(engine, fx.sessionId))).not.toContain(prompt);
      gact(engine, fx.sessionId, { type: 'close_prompt' });
      gact(engine, fx.sessionId, { type: 'begin_turn' });
      const acting = ctrl(engine, fx.sessionId).game!.view as any;
      expect(acting.stage).toBe('acting');
      expect(acting.message).toBe('Act it out!');
      gact(engine, fx.sessionId, { type: 'correct' });
      gact(engine, fx.sessionId, { type: 'correct' });
      gact(engine, fx.sessionId, { type: 'finish' });
      const result = ctrl(engine, fx.sessionId).game!.view as any;
      expect(result.stage).toBe('result');
      expect(result.revealedPrompt).toBe(prompt);
      expect(result.points).toBe(2);
      gact(engine, fx.sessionId, { type: 'next' });
    }
    expect(new Set(prompts).size).toBe(2);
    expect(ctrl(engine, fx.sessionId).game!.phase).toBe('game_complete');
  });
});

describe('Christmas Quiz', () => {
  it('plays a complete game with hidden answers, explanation and championship points', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine, { teams: ['Alpha', 'Beta'], playersPerTeam: 0 });
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'christmas-quiz', config: { rounds: 2, timerSeconds: 30 } });
    gact(engine, fx.sessionId, { type: 'start' });
    let view = ctrl(engine, fx.sessionId).game!.view as any;
    expect(view.kind).toBe('choice-quiz');
    expect(view.title).toBe('Christmas Quiz');
    expect(view.format).toBe('multiple-choice');
    expect(view.choices).toHaveLength(4);
    expect(view.choices).toContain(view.secret.correctAnswer);
    expect(view.secret.explanation.length).toBeGreaterThan(10);
    const hiddenPub = pub(engine, fx.sessionId);
    const hiddenView = hiddenPub.game!.view as any;
    expect(hiddenView.revealed).toBe(false);
    expect(hiddenView.correctAnswer).toBeUndefined();
    expect(hiddenView.explanation).toBeUndefined();
    expect(JSON.stringify(hiddenPub)).not.toContain('"secret"');
    expect(JSON.stringify(hiddenPub)).not.toContain(view.secret.explanation);

    const firstTeam = ctrl(engine, fx.sessionId).game!.activeTeamId!;
    gact(engine, fx.sessionId, { type: 'answer', choice: view.secret.correctAnswer });
    expect(total(engine, fx.sessionId, firstTeam)).toBe(10);
    const revealed = pub(engine, fx.sessionId).game!.view as any;
    expect(revealed.revealed).toBe(true);
    expect(revealed.correctAnswer).toBe(view.secret.correctAnswer);
    expect(revealed.explanation).toBe(view.secret.explanation);
    gact(engine, fx.sessionId, { type: 'next' });

    view = ctrl(engine, fx.sessionId).game!.view as any;
    const secondTeam = ctrl(engine, fx.sessionId).game!.activeTeamId!;
    const wrong = view.choices.find((choice: string) => choice !== view.secret.correctAnswer);
    gact(engine, fx.sessionId, { type: 'answer', choice: wrong });
    expect(total(engine, fx.sessionId, secondTeam)).toBe(0);
    expect((ctrl(engine, fx.sessionId).game!.view as any).verdict).toBe('wrong');
    gact(engine, fx.sessionId, { type: 'next' });

    const done = ctrl(engine, fx.sessionId);
    expect(done.game!.phase).toBe('game_complete');
    expect(done.game!.result!.winnerTeamIds).toEqual([firstTeam]);
    expect(done.session.gameHistory[0].gameId).toBe('christmas-quiz');
  });
});

describe('Character Quiz', () => {
  it('plays picture questions with four choices, one correct answer and public image media', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine, { teams: ['Alpha', 'Beta'], playersPerTeam: 0 });
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'character-quiz', config: { rounds: 2, timerSeconds: 30 } });
    gact(engine, fx.sessionId, { type: 'start' });

    const first = ctrl(engine, fx.sessionId);
    const view = first.game!.view as any;
    expect(view.format).toBe('multiple-choice');
    expect(view.formatLabel).toBe('Picture Choice');
    expect(view.choices).toHaveLength(4);
    expect(view.choices).toContain(view.secret.correctAnswer);
    expect(view.media).toMatchObject({ type: 'image' });
    expect(view.media.url).toMatch(/^\/characters\/char-\d+\.svg$/);
    expect(fs.existsSync(path.resolve(process.cwd(), 'public', view.media.url.replace(/^\//, '')))).toBe(true);
    expect(view.media.alt.toLowerCase()).not.toContain(view.secret.correctAnswer.toLowerCase());

    // The TV gets the picture and choices, but never the answer before the reveal.
    const shown = pub(engine, fx.sessionId).game!.view as any;
    expect(shown.media).toEqual(view.media);
    expect(shown.choices).toEqual(view.choices);
    expect(shown.correctAnswer).toBeUndefined();
    expect(shown.secret).toBeUndefined();
    expect(shown.explanation).toBeUndefined();

    const firstTeam = first.game!.activeTeamId!;
    gact(engine, fx.sessionId, { type: 'answer', choice: view.secret.correctAnswer });
    expect(total(engine, fx.sessionId, firstTeam)).toBe(10);
    const revealed = pub(engine, fx.sessionId).game!.view as any;
    expect(revealed.revealed).toBe(true);
    expect(revealed.correctAnswer).toBe(view.secret.correctAnswer);
    expect(revealed.media).toEqual(view.media);
    gact(engine, fx.sessionId, { type: 'next' });

    const second = ctrl(engine, fx.sessionId);
    const secondView = second.game!.view as any;
    const secondTeam = second.game!.activeTeamId!;
    const wrong = secondView.choices.find((choice: string) => choice !== secondView.secret.correctAnswer);
    gact(engine, fx.sessionId, { type: 'answer', choice: wrong });
    expect(total(engine, fx.sessionId, secondTeam)).toBe(0);
    expect((ctrl(engine, fx.sessionId).game!.view as any).verdict).toBe('wrong');
    gact(engine, fx.sessionId, { type: 'next' });

    const done = ctrl(engine, fx.sessionId);
    expect(done.game!.phase).toBe('game_complete');
    expect(done.session.gameHistory[0].gameId).toBe('character-quiz');
  });
});

describe('catalog and content', () => {
  it('has a full Character Quiz picture pack with local original images', () => {
    const { engine } = makeEngine();
    const items = engine.content.byType('character-quiz');
    expect(items.length).toBeGreaterThanOrEqual(100);
    expect(items.filter((i) => i.category === 'Video Game Characters').length).toBeGreaterThanOrEqual(24);
    const characterNames = items.map((i) => i.correctAnswer);
    for (const name of ['Wario', 'Waluigi', 'Rosalina', 'Princess Daisy', 'Bowser Jr.', 'Samus Aran', 'Master Chief', 'Lara Croft', 'Kratos', 'Nathan Drake', 'Solid Snake', 'Ezio Auditore']) {
      expect(characterNames).toContain(name);
    }
    for (const item of items) {
      expect(item.format).toBe('multiple-choice');
      expect(item.choices).toHaveLength(4);
      expect(new Set(item.choices).size).toBe(4);
      expect(item.choices).toContain(item.correctAnswer);
      expect(item.media?.type).toBe('image');
      expect(item.media!.url).toMatch(/^\/characters\/char-\d+\.svg$/);
      expect(fs.existsSync(path.resolve(process.cwd(), 'public', item.media!.url.replace(/^\//, '')))).toBe(true);
      expect(item.media!.alt?.toLowerCase() ?? '').not.toContain(item.correctAnswer!.toLowerCase());
    }
    expect([...new Set(items.map((i) => i.category))].sort()).toEqual(['Film Characters', 'Pocket Creatures', 'Super Heroes', 'Video Game Characters']);
  });

  it('meets the adult question target for every game and keeps Final Showdown and Odd One Out unique', () => {
    const { engine } = makeEngine();
    const targets: Record<string, number> = {
      'quiz-night': 1000,
      'christmas-quiz': 500,
      'reverse-charades': 500,
      'christmas-charades': 200,
      'telephone-charades': 200,
      'sound-effects-charades': 300,
      'human-sculptures': 250,
      'blankety-blank': 500,
      'five-second-challenge': 500,
      categories: 500,
      'odd-one-out': 500,
      'emoji-decoder': 300,
      'character-quiz': 100,
      'guess-the-year': 200,
      'fact-or-fiction': 500,
      'higher-or-lower': 500,
      'final-showdown': 100,
    };
    for (const [gameType, target] of Object.entries(targets)) {
      const adult = engine.content.byType(gameType).filter((item) => !Array.isArray(item.ageGroups) || item.ageGroups.length === 0);
      expect(adult.length, `${gameType} adult pool`).toBeGreaterThanOrEqual(target);
    }
    const final = engine.content.byType('final-showdown');
    expect(final).toHaveLength(100);
    expect(new Set(final.map((item) => item.prompt)).size).toBe(100);
    const odd = engine.content.byType('odd-one-out').filter((item) => !Array.isArray(item.ageGroups) || item.ageGroups.length === 0);
    const choiceSets = odd.map((item) => [...(item.choices ?? [])].sort().join('|'));
    expect(new Set(choiceSets).size).toBe(choiceSets.length);
    let maxShared = 0;
    for (let i = 0; i < odd.length; i++) {
      const left = new Set(odd[i].choices!.map((choice) => choice.toLowerCase()));
      for (let j = i + 1; j < odd.length; j++) {
        let shared = 0;
        for (const choice of odd[j].choices!) if (left.has(choice.toLowerCase())) shared++;
        if (shared > maxShared) maxShared = shared;
      }
    }
    expect(maxShared).toBeLessThan(3);
  });

  it('avoids recently used questions across sessions and picks at random from what is left', () => {
    const items = Array.from({ length: 10 }, (_, i) => ({
      id: `recent-${i}`,
      gameType: 'quiz-night',
      category: 'Test',
      difficulty: 'easy',
      format: 'multiple-choice',
      prompt: `Test question ${i}?`,
      choices: ['A', 'B', 'C', 'D'],
      correctAnswer: 'A',
      explanation: 'Because A.',
      familyFriendly: true,
    }));
    const { engine } = makeEngine({ items });
    const firstPicks: string[] = [];
    for (let i = 0; i < 4; i++) {
      const fx = setupSession(engine, { teams: ['Alpha'], playersPerTeam: 0 });
      act(engine, fx.sessionId, { type: 'start_game', gameId: 'quiz-night', config: { rounds: 1, formats: ['multiple-choice'], timerSeconds: 30 } });
      gact(engine, fx.sessionId, { type: 'start' });
      firstPicks.push(engine.get(fx.sessionId)!.usedContentIds[0]);
    }
    expect(new Set(firstPicks).size).toBe(4);
  });

  it('every advertised game has a module and playable content', () => {
    for (const meta of GAME_CATALOG) {
      expect(meta.howToPlay.length).toBeGreaterThanOrEqual(3);
      expect(meta.scoring.length).toBeGreaterThan(10);
      expect(meta.supportsTV).toBe(true);
    }
  });
});
