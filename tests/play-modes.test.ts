import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionEngine } from '../src/server/engine/session';
import type { PlayMode } from '../src/shared/types';
import { act, ctrl, gact, makeEngine, pub, setupSession } from './helpers';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-23T20:00:00.000Z'));
});

afterEach(() => {
  vi.useRealTimers();
});

function setMode(engine: SessionEngine, sessionId: string, playMode: PlayMode) {
  act(engine, sessionId, { type: 'update_settings', settings: { playMode } });
}

function playerState(engine: SessionEngine, sessionId: string, playerName: string) {
  const session = engine.get(sessionId)!;
  const player = session.players.find((p) => p.name === playerName)!;
  const state = engine.buildPlayerState(session, player.id);
  if (!state) throw new Error(`No player state for ${playerName}`);
  return { player, state };
}

describe('play modes: settings', () => {
  it('defaults to Controller, accepts All Playing at creation and can switch in settings', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine, { teams: ['Alpha', 'Beta'], playersPerTeam: 1 });
    const controller = ctrl(engine, fx.sessionId);
    expect(controller.session.settings.playMode).toBe('controller');
    expect(pub(engine, fx.sessionId).playMode).toBe('controller');

    act(engine, fx.sessionId, { type: 'update_settings', settings: { playMode: 'all-playing' } });
    expect(ctrl(engine, fx.sessionId).session.settings.playMode).toBe('all-playing');
    expect(pub(engine, fx.sessionId).playMode).toBe('all-playing');

    const created = engine.createSession({ format: 'teams', playMode: 'all-playing' });
    expect(ctrl(engine, created.session.id).session.settings.playMode).toBe('all-playing');

    expect(() => act(engine, fx.sessionId, { type: 'update_settings', settings: { playMode: 'nope' as PlayMode } })).toThrow(/Invalid play mode/i);
  });
});

describe('Controller mode: Quiz Night', () => {
  it('keeps the answer hidden when the timer expires and awards only the team that was asked', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine, { teams: ['Alpha', 'Beta', 'Gamma'], playersPerTeam: 1 });
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'quiz-night', config: { rounds: 2, formats: ['multiple-choice'], timerSeconds: 30 } });
    gact(engine, fx.sessionId, { type: 'start' });

    const before = ctrl(engine, fx.sessionId);
    const view = before.game!.view as any;
    const correct: string = view.secret.correctAnswer;
    const explanation: string = view.secret.explanation;
    expect(view.playMode).toBe('controller');
    expect(view.revealed).toBe(false);

    // TV and player phones do not get the answer or any game secret in controller mode.
    const pubBefore = pub(engine, fx.sessionId);
    expect((pubBefore.game!.view as any).correctAnswer).toBeUndefined();
    expect(JSON.stringify(pubBefore)).not.toContain(explanation);
    expect(JSON.stringify(pubBefore)).not.toContain('"secret"');
    // Joined phones can see the public question. Only the team that was asked can pick an answer.
    const activeTeamId = before.game!.activeTeamId!;
    const activeTeamName = before.session.teams.find((t) => t.id === activeTeamId)!.name;
    const activePlayer = playerState(engine, fx.sessionId, `${activeTeamName} P1`);
    const activeView = activePlayer.state.game?.view as any;
    expect(activeView.kind).toBe('choice-quiz');
    expect(activeView.prompt).toBe(view.prompt);
    expect(activeView.choices).toEqual(view.choices);
    expect(activeView.myAnswer).toBeNull();
    expect(activeView.canAnswer).toBe(true);
    expect(activeView.correctAnswer).toBeUndefined();
    expect(activeView.secret).toBeUndefined();
    expect(JSON.stringify(activePlayer.state)).not.toContain('"correctAnswer"');
    expect(JSON.stringify(activePlayer.state)).not.toContain(explanation);
    const otherPlayerName = fx.playerNames.find((name) => name !== `${activeTeamName} P1`)!;
    const otherPlayer = playerState(engine, fx.sessionId, otherPlayerName);
    expect((otherPlayer.state.game?.view as any).canAnswer).toBe(false);
    expect(() => engine.applyPlayerAction(fx.sessionId, otherPlayer.player.id, { type: 'submit_choice', choice: view.choices[0] })).toThrow(/not your team/i);

    // The joined player can pick a choice on their phone; the host sees the pick after the reveal.
    const activeChoice = view.choices.find((c: string) => c !== correct);
    engine.applyPlayerAction(fx.sessionId, activePlayer.player.id, { type: 'submit_choice', choice: activeChoice });
    const afterChoice = playerState(engine, fx.sessionId, `${activeTeamName} P1`);
    expect((afterChoice.state.game?.view as any).myAnswer).toBe(activeChoice);
    expect((ctrl(engine, fx.sessionId).game!.view as any).answeredPlayerCount).toBe(1);
    // Another player's phone never receives someone else's choice.
    expect((otherPlayer.state.game?.view as any).myAnswer).toBeNull();
    expect(() => engine.applyPlayerAction(fx.sessionId, activePlayer.player.id, { type: 'submit_choice', choice: 'Not a choice' })).toThrow(/choices/i);

    // Timer runs out in controller mode: the timer expires, but the answer stays hidden until the host acts.
    vi.advanceTimersByTime(31_000);
    const expired = ctrl(engine, fx.sessionId);
    expect(expired.game!.phase).toBe('question');
    expect(expired.game!.timer.status).toBe('expired');
    expect((expired.game!.view as any).revealed).toBe(false);
    expect((pub(engine, fx.sessionId).game!.view as any).revealed).toBe(false);
    expect(JSON.stringify(pub(engine, fx.sessionId))).not.toContain(explanation);
    expect(() => gact(engine, fx.sessionId, { type: 'answer', choice: correct })).toThrow(/closed/i);

    // The quizmaster can only award the team that was asked.
    const otherTeamId = fx.teamIds.find((id) => id !== activeTeamId)!;
    expect(() => gact(engine, fx.sessionId, { type: 'award_team', teamId: otherTeamId })).toThrow(/team that was asked/i);
    const winner = activeTeamId;
    const roundPoints: number = (ctrl(engine, fx.sessionId).game!.view as any).pointsAvailable;
    gact(engine, fx.sessionId, { type: 'award_team', teamId: winner });

    const awarded = ctrl(engine, fx.sessionId);
    const afterView = awarded.game!.view as any;
    expect(awarded.game!.phase).toBe('revealed');
    expect(afterView.revealed).toBe(true);
    expect(afterView.scored).toBe(true);
    expect(afterView.verdict).toBe('correct');
    expect(afterView.awardedTeamId).toBe(winner);
    expect(afterView.awarded).toBe(roundPoints);
    expect(afterView.awardedPlayerName).toBeNull();
    expect(awarded.session.teams.find((t) => t.id === winner)!.totalScore).toBe(roundPoints);
    expect(awarded.session.teams.find((t) => t.id === otherTeamId)!.totalScore).toBe(0);
    // The team that was up stays the active team.
    expect(awarded.game!.activeTeamId).toBe(activeTeamId);
    expect(afterView.awardedTeamId).toBe(winner);
    expect((engine.get(fx.sessionId)!.game!.state.turnLog as any[])[0]).toMatchObject({ teamId: winner, outcome: 'correct', points: roundPoints });
    expect((pub(engine, fx.sessionId).game!.view as any).awardedTeamId).toBe(winner);
    expect((pub(engine, fx.sessionId).game!.view as any).correctAnswer).toBe(correct);

    // The host sees the phone pick marked right or wrong after revealing.
    const phoneAnswers = (afterView as any).playerAnswers as any[];
    expect(phoneAnswers).toHaveLength(1);
    expect(phoneAnswers[0]).toMatchObject({ playerName: `${activeTeamName} P1`, answer: activeChoice, correct: activeChoice === correct });
    expect((pub(engine, fx.sessionId).game!.view as any).playerAnswers).toBeUndefined();

    // The host can move on and the next turn is ready.
    gact(engine, fx.sessionId, { type: 'next' });
    expect(ctrl(engine, fx.sessionId).game!.round).toBe(2);
    expect(ctrl(engine, fx.sessionId).game!.phase).toBe('question');
  });
});

describe('All Playing mode: Quiz Night', () => {
  it('shows the question on player phones, reveals only at timer expiry or reveal, then assigns teams or players', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine, { teams: ['Alpha', 'Beta', 'Gamma'], playersPerTeam: 1 });
    setMode(engine, fx.sessionId, 'all-playing');
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'quiz-night', config: { rounds: 2, formats: ['multiple-choice'], timerSeconds: 30 } });
    gact(engine, fx.sessionId, { type: 'start' });

    const started = ctrl(engine, fx.sessionId);
    const view = started.game!.view as any;
    const prompt: string = view.prompt;
    const activeTeam = started.game!.activeTeamId!;
    expect(view.playMode).toBe('all-playing');

    // In All Playing, no screen gets the answer or explanation before reveal — not even the host phone.
    expect(view.secret.correctAnswer).toBeUndefined();
    expect(view.secret.explanation).toBeUndefined();
    expect(JSON.stringify(started)).not.toContain('"correctAnswer"');

    // Public TV and joined phones see the question and choices, but no answer or explanation.
    const pubBefore = pub(engine, fx.sessionId);
    expect((pubBefore.game!.view as any).prompt).toBe(prompt);
    expect((pubBefore.game!.view as any).choices).toEqual(view.choices);
    expect((pubBefore.game!.view as any).correctAnswer).toBeUndefined();
    expect(JSON.stringify(pubBefore)).not.toContain('"secret"');
    expect(JSON.stringify(pubBefore)).not.toContain('"correctAnswer"');
    const activeTeamName = started.session.teams.find((t) => t.id === activeTeam)!.name;
    const activePlayer = playerState(engine, fx.sessionId, `${activeTeamName} P1`);
    expect(activePlayer.state.playMode).toBe('all-playing');
    expect(activePlayer.state.game?.playMode).toBe('all-playing');
    expect((activePlayer.state.game?.view as any).kind).toBe('choice-quiz');
    expect((activePlayer.state.game?.view as any).prompt).toBe(prompt);
    expect((activePlayer.state.game?.view as any).choices).toEqual(view.choices);
    expect(JSON.stringify(activePlayer.state)).not.toContain('"correctAnswer"');
    expect(activePlayer.state.game?.timer?.status).toBe('running');

    // In All Playing, the host cannot assign points before the answer is revealed.
    const otherTeamId = fx.teamIds.find((id) => id !== activeTeam)!;
    expect(() => gact(engine, fx.sessionId, { type: 'award_team', teamId: otherTeamId })).toThrow(/timer|reveal/i);
    expect(() => gact(engine, fx.sessionId, { type: 'award_player', playerId: activePlayer.player.id })).toThrow(/timer|reveal/i);

    // Timer runs out: the answer is revealed on TV and phones, and points wait for assignment.
    vi.advanceTimersByTime(31_000);
    const revealed = ctrl(engine, fx.sessionId);
    const revealedView = revealed.game!.view as any;
    expect(revealed.game!.phase).toBe('revealed');
    expect(revealed.game!.timer.status).toBe('expired');
    expect(revealedView.revealed).toBe(true);
    expect(revealedView.awaitingAssignment).toBe(true);
    expect(revealedView.scored).toBe(false);
    expect(revealedView.skipped).toBe(false);
    expect(revealedView.verdict).toBeNull();
    expect(revealed.session.teams.every((t) => t.totalScore === 0)).toBe(true);
    const correct: string = revealedView.correctAnswer;
    expect(typeof correct).toBe('string');
    expect(revealedView.secret.correctAnswer).toBe(correct);
    expect((pub(engine, fx.sessionId).game!.view as any).correctAnswer).toBe(correct);
    expect((pub(engine, fx.sessionId).game!.view as any).awaitingAssignment).toBe(true);
    expect((playerState(engine, fx.sessionId, 'Alpha P1').state.game?.view as any).revealed).toBe(true);
    expect(() => gact(engine, fx.sessionId, { type: 'verdict', result: 'correct' })).toThrow(/assign|no one/i);

    // Only the team that was asked can get the points.
    expect(() => gact(engine, fx.sessionId, { type: 'award_team', teamId: otherTeamId })).toThrow(/team that was asked/i);
    const winnerTeam = activeTeam;
    const points: number = revealedView.pointsAvailable;
    gact(engine, fx.sessionId, { type: 'award_team', teamId: winnerTeam });
    const teamAwarded = ctrl(engine, fx.sessionId);
    expect((teamAwarded.game!.view as any).awardedTeamId).toBe(winnerTeam);
    expect(teamAwarded.session.teams.find((t) => t.id === winnerTeam)!.totalScore).toBe(points);
    expect(teamAwarded.session.teams.find((t) => t.id === otherTeamId)!.totalScore).toBe(0);
    expect(teamAwarded.game!.activeTeamId).toBe(activeTeam);
    expect((pub(engine, fx.sessionId).game!.view as any).awardedTeamId).toBe(winnerTeam);
    expect((engine.get(fx.sessionId)!.game!.state.turnLog as any[])[0]).toMatchObject({ teamId: winnerTeam, outcome: 'correct', points });

    // Next question: host reveal also reveals without ending the timer wait for assignment.
    gact(engine, fx.sessionId, { type: 'next' });
    expect(ctrl(engine, fx.sessionId).game!.phase).toBe('question');
    gact(engine, fx.sessionId, { type: 'reveal' });
    const manuallyRevealed = ctrl(engine, fx.sessionId);
    expect((manuallyRevealed.game!.view as any).revealed).toBe(true);
    expect((manuallyRevealed.game!.view as any).awaitingAssignment).toBe(true);

    // Assign the answer to one individual player on the active team: personal points only, team totals do not change.
    const nextActiveTeamId = manuallyRevealed.game!.activeTeamId!;
    const nextActiveTeamName = manuallyRevealed.session.teams.find((t) => t.id === nextActiveTeamId)!.name;
    const activeTeamPlayer = playerState(engine, fx.sessionId, `${nextActiveTeamName} P1`);
    const otherTeamPlayerName = fx.playerNames.find((name) => name !== `${nextActiveTeamName} P1`)!;
    const otherTeamPlayer = playerState(engine, fx.sessionId, otherTeamPlayerName);
    expect(() => gact(engine, fx.sessionId, { type: 'award_player', playerId: otherTeamPlayer.player.id })).toThrow(/team that was asked/i);
    const teamTotalBefore = manuallyRevealed.session.teams.find((t) => t.id === activeTeamPlayer.player.teamId!)!.totalScore;
    const playerPointsBefore = activeTeamPlayer.player.points;
    const questionPoints: number = (manuallyRevealed.game!.view as any).pointsAvailable;
    gact(engine, fx.sessionId, { type: 'award_player', playerId: activeTeamPlayer.player.id });
    const playerAwarded = ctrl(engine, fx.sessionId);
    const afterView = playerAwarded.game!.view as any;
    expect(afterView.verdict).toBe('correct');
    expect(afterView.awardedPlayerId).toBe(activeTeamPlayer.player.id);
    expect(afterView.awardedPlayerName).toBe(`${nextActiveTeamName} P1`);
    expect(afterView.awardedTeamId).toBeNull();
    expect(playerAwarded.session.players.find((p) => p.id === activeTeamPlayer.player.id)!.points).toBe(playerPointsBefore + questionPoints);
    expect(playerAwarded.session.teams.find((t) => t.id === activeTeamPlayer.player.teamId!)!.totalScore).toBe(teamTotalBefore);
    expect((pub(engine, fx.sessionId).game!.view as any).awardedPlayerName).toBe(`${nextActiveTeamName} P1`);
    expect((playerState(engine, fx.sessionId, `${nextActiveTeamName} P1`).state.game?.view as any).awardedPlayerName).toBe(`${nextActiveTeamName} P1`);
    expect((engine.get(fx.sessionId)!.game!.state.turnLog as any[])[1]).toMatchObject({ teamId: activeTeamPlayer.player.teamId, outcome: 'correct', points: questionPoints });
  });
});

describe('Player phone answers', () => {
  it('records choice answers in TV + scoreboard mode without revealing early, then shows them to the host at time-up', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine, { teams: ['Alpha', 'Beta'], playersPerTeam: 1 });
    setMode(engine, fx.sessionId, 'all-playing');
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'quiz-night', config: { rounds: 1, formats: ['multiple-choice'], timerSeconds: 30 } });
    gact(engine, fx.sessionId, { type: 'start' });

    const started = ctrl(engine, fx.sessionId);
    const view = started.game!.view as any;
    const choices: string[] = view.choices;
    const activeTeamName = started.session.teams.find((t) => t.id === started.game!.activeTeamId)!.name;
    const active = playerState(engine, fx.sessionId, `${activeTeamName} P1`);
    expect((active.state.game?.view as any).canAnswer).toBe(true);
    expect((active.state.game?.view as any).myAnswer).toBeNull();
    expect(JSON.stringify(active.state)).not.toContain('"correctAnswer"');
    const inactiveName = fx.playerNames.find((name) => name !== `${activeTeamName} P1`)!;
    const inactive = playerState(engine, fx.sessionId, inactiveName);
    expect((inactive.state.game?.view as any).canAnswer).toBe(false);
    expect(() => engine.applyPlayerAction(fx.sessionId, inactive.player.id, { type: 'submit_choice', choice: choices[0] })).toThrow(/not your team/i);

    engine.applyPlayerAction(fx.sessionId, active.player.id, { type: 'submit_choice', choice: choices[0] });
    const afterPick = playerState(engine, fx.sessionId, `${activeTeamName} P1`);
    expect((afterPick.state.game?.view as any).myAnswer).toBe(choices[0]);
    const hostDuring = ctrl(engine, fx.sessionId);
    expect((hostDuring.game!.view as any).answeredPlayerCount).toBe(1);
    expect((hostDuring.game!.view as any).revealed).toBe(false);
    expect((hostDuring.game!.view as any).playerAnswers).toBeUndefined();
    expect(JSON.stringify(active.state)).not.toContain('"correctAnswer"');
    expect(JSON.stringify(afterPick.state)).not.toContain('"correctAnswer"');

    // Player can change their choice until time runs out.
    engine.applyPlayerAction(fx.sessionId, active.player.id, { type: 'submit_choice', choice: choices[1] });
    expect((playerState(engine, fx.sessionId, `${activeTeamName} P1`).state.game?.view as any).myAnswer).toBe(choices[1]);

    vi.advanceTimersByTime(31_000);
    const revealed = ctrl(engine, fx.sessionId);
    const revealedView = revealed.game!.view as any;
    expect(revealedView.revealed).toBe(true);
    expect((revealedView.playerAnswers as any[])[0]).toMatchObject({
      playerName: `${activeTeamName} P1`,
      answer: choices[1],
      correct: choices[1] === revealedView.correctAnswer,
    });
    const afterTime = playerState(engine, fx.sessionId, `${activeTeamName} P1`);
    expect((afterTime.state.game?.view as any).myAnswer).toBe(choices[1]);
    expect((afterTime.state.game?.view as any).canAnswer).toBe(false);
    expect(() => engine.applyPlayerAction(fx.sessionId, active.player.id, { type: 'submit_choice', choice: choices[0] })).toThrow(/closed/i);
  });

  it('accepts player choice answers during the Final Showdown question and shows them to the host at reveal', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine, { teams: ['Alpha', 'Beta'], playersPerTeam: 1 });
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'final-showdown', config: { rounds: 1, timerSeconds: 30 } });
    gact(engine, fx.sessionId, { type: 'start' });
    gact(engine, fx.sessionId, { type: 'lock_wagers' });

    const question = ctrl(engine, fx.sessionId).game!.view as any;
    expect(question.stage).toBe('question');
    const choices: string[] = question.choices;
    const alpha = playerState(engine, fx.sessionId, 'Alpha P1');
    expect((alpha.state.game?.view as any).canAnswer).toBe(true);
    expect((alpha.state.game?.view as any).myAnswer).toBeNull();

    engine.applyPlayerAction(fx.sessionId, alpha.player.id, { type: 'submit_choice', choice: choices[0] });
    expect((playerState(engine, fx.sessionId, 'Alpha P1').state.game?.view as any).myAnswer).toBe(choices[0]);
    expect((ctrl(engine, fx.sessionId).game!.view as any).answeredPlayerCount).toBe(1);

    gact(engine, fx.sessionId, { type: 'reveal' });
    const revealedView = ctrl(engine, fx.sessionId).game!.view as any;
    expect(revealedView.stage).toBe('revealed');
    expect(revealedView.playerAnswers).toEqual([
      expect.objectContaining({ playerName: 'Alpha P1', answer: choices[0], correct: choices[0] === revealedView.correctAnswer }),
    ]);
    expect((pub(engine, fx.sessionId).game!.view as any).playerAnswers).toBeUndefined();
    expect((pub(engine, fx.sessionId).game!.view as any).myAnswer).toBeUndefined();
  });
});

describe('All Playing mode: Charades and Telephone prompts', () => {
  it('sends the Charades prompt only to the acting team phones, starts from the open prompt, and hides it when the turn ends', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine, { teams: ['Alpha', 'Beta'], playersPerTeam: 2 });
    setMode(engine, fx.sessionId, 'all-playing');
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'reverse-charades', config: { rounds: 1, timerSeconds: 60 } });
    gact(engine, fx.sessionId, { type: 'start' });

    const before = ctrl(engine, fx.sessionId);
    const prompt: string = (before.game!.view as any).prompt;
    expect(typeof prompt).toBe('string');
    expect((before.game!.view as any).stage).toBe('handoff');
    expect(JSON.stringify(pub(engine, fx.sessionId))).not.toContain(prompt);

    gact(engine, fx.sessionId, { type: 'open_prompt' });
    const opened = ctrl(engine, fx.sessionId);
    const reveal = opened.privateReveal!;
    expect(reveal.prompt).toBe(prompt);
    expect(reveal.target).toEqual({ kind: 'team', id: fx.teamIds[0] });
    expect((opened.game!.view as any).promptSentToTeam).toBe(true);
    expect((opened.game!.view as any).promptOnController).toBe(false);

    // TV never shows the secret. Only the acting team matches the private reveal.
    const session = engine.get(fx.sessionId)!;
    const alice = session.players.find((p) => p.name === 'Alpha P1')!;
    const bob = session.players.find((p) => p.name === 'Beta P1')!;
    expect(SessionEngine.revealMatchesPlayer(reveal, alice)).toBe(true);
    expect(SessionEngine.revealMatchesPlayer(reveal, bob)).toBe(false);
    expect(JSON.stringify(pub(engine, fx.sessionId))).not.toContain(prompt);
    expect((pub(engine, fx.sessionId).game!.view as any).prompt).toBeUndefined();

    // No close_prompt pass-over needed in All Playing: start the acting timer directly.
    gact(engine, fx.sessionId, { type: 'begin_turn' });
    const acting = ctrl(engine, fx.sessionId);
    expect(acting.game!.phase).toBe('acting');
    expect(acting.game!.timer.status).toBe('running');
    expect(acting.privateReveal?.prompt).toBe(prompt);
    expect(JSON.stringify(pub(engine, fx.sessionId))).not.toContain(prompt);

    // End the turn: prompt appears on the TV in the result and the phone prompt is cleared.
    gact(engine, fx.sessionId, { type: 'correct' });
    gact(engine, fx.sessionId, { type: 'finish' });
    const done = ctrl(engine, fx.sessionId);
    expect(done.privateReveal).toBeNull();
    expect(done.session.teams.find((t) => t.id === fx.teamIds[0])!.totalScore).toBe(1);
    expect((pub(engine, fx.sessionId).game!.view as any).stage).toBe('result');
    expect((pub(engine, fx.sessionId).game!.view as any).revealedPrompt).toBe(prompt);
  });

  it('offers a host-phone fallback for Charades when no team phone is available', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine, { teams: ['Alpha', 'Beta'], playersPerTeam: 0 });
    setMode(engine, fx.sessionId, 'all-playing');
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'reverse-charades', config: { rounds: 1, timerSeconds: 60 } });
    gact(engine, fx.sessionId, { type: 'start' });
    gact(engine, fx.sessionId, { type: 'open_prompt', onController: true });
    const opened = ctrl(engine, fx.sessionId);
    expect(opened.privateReveal!.target).toEqual({ kind: 'host' });
    expect((opened.game!.view as any).promptOnController).toBe(true);
    expect(() => gact(engine, fx.sessionId, { type: 'begin_turn' })).toThrow(/Hide or send/i);
    gact(engine, fx.sessionId, { type: 'close_prompt' });
    expect(ctrl(engine, fx.sessionId).privateReveal).toBeNull();
    gact(engine, fx.sessionId, { type: 'begin_turn' });
    expect(ctrl(engine, fx.sessionId).game!.phase).toBe('acting');
  });

  it('sends the Telephone Charades prompt to the first player phone only and clears it when their turn ends', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine, { teams: ['Alpha', 'Beta'], playersPerTeam: 2 });
    setMode(engine, fx.sessionId, 'all-playing');
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'telephone-charades', config: { rounds: 1, timerSeconds: 10, finalGuessSeconds: 10 } });
    gact(engine, fx.sessionId, { type: 'start' });

    const before = ctrl(engine, fx.sessionId);
    const firstPlayerId: string = (before.game!.view as any).firstPlayerId;
    const firstPlayer = engine.get(fx.sessionId)!.players.find((p) => p.id === firstPlayerId)!;
    const otherPlayer = engine.get(fx.sessionId)!.players.find((p) => p.id !== firstPlayerId && p.teamId === firstPlayer.teamId)!;
    const pubBefore = pub(engine, fx.sessionId);
    expect((pubBefore.game!.view as any).message).toContain('check your phone');

    gact(engine, fx.sessionId, { type: 'open_prompt' });
    const opened = ctrl(engine, fx.sessionId);
    const prompt = opened.privateReveal!.prompt;
    expect(opened.privateReveal!.target).toEqual({ kind: 'player', id: firstPlayerId });
    expect((opened.game!.view as any).prompt).toBeNull();
    expect((opened.game!.view as any).canStartActing).toBe(true);
    expect(SessionEngine.revealMatchesPlayer(opened.privateReveal, firstPlayer)).toBe(true);
    expect(SessionEngine.revealMatchesPlayer(opened.privateReveal, otherPlayer)).toBe(false);
    expect(JSON.stringify(pub(engine, fx.sessionId))).not.toContain(prompt);

    gact(engine, fx.sessionId, { type: 'begin_acting' });
    const acting = ctrl(engine, fx.sessionId);
    expect(acting.game!.phase).toBe('acting');
    expect(acting.game!.timer.status).toBe('running');
    expect(acting.privateReveal?.prompt).toBe(prompt);

    gact(engine, fx.sessionId, { type: 'next_actor' });
    const advanced = ctrl(engine, fx.sessionId);
    expect((advanced.game!.view as any).actorIndex).toBe(1);
    expect(advanced.privateReveal).toBeNull();
    expect(JSON.stringify(pub(engine, fx.sessionId))).not.toContain(prompt);
  });
});
