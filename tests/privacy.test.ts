import { describe, expect, it } from 'vitest';
import { act, ctrl, gact, makeEngine, pub, setupSession } from './helpers';
import { SessionEngine } from '../src/server/engine/session';

describe('controller vs public display separation', () => {
  it('never includes charades secrets in the public or player state', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine);
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'reverse-charades', config: { rounds: 2 } });
    gact(engine, fx.sessionId, { type: 'start' });
    const controller = ctrl(engine, fx.sessionId);
    const view = controller.game!.view as any;
    const prompt: string = view.prompt;
    expect(typeof prompt).toBe('string');
    expect(prompt.length).toBeGreaterThan(3);

    // Before the host opens the prompt, nobody receives it.
    expect(controller.privateReveal).toBeNull();
    expect(view.canOpenPrompt).toBe(true);

    const pubBefore = pub(engine, fx.sessionId);
    expect(JSON.stringify(pubBefore)).not.toContain(prompt);
    expect(pubBefore.game!.view).toMatchObject({ kind: 'charade', stage: 'handoff' });
    expect((pubBefore.game!.view as any).revealedPrompt).toBeUndefined();
    expect((pubBefore.game!.view as any).prompt).toBeUndefined();

    gact(engine, fx.sessionId, { type: 'open_prompt' });
    const opened = ctrl(engine, fx.sessionId);
    expect(opened.privateReveal).not.toBeNull();
    expect(opened.privateReveal!.prompt).toBe(prompt);
    expect(opened.privateReveal!.target).toEqual({ kind: 'team', id: fx.teamIds[0] });

    // The public display must not receive the secret, even while it is open on the controller.
    const pubDuring = JSON.stringify(pub(engine, fx.sessionId));
    expect(pubDuring).not.toContain(prompt);
    expect(pubDuring).not.toContain('privateReveal');
    expect(pubDuring).not.toContain('private');

    // Only joined devices of the target team are eligible for the private prompt.
    const session = engine.get(fx.sessionId)!;
    const alice = session.players.find((p) => p.name === 'Alpha P1')!;
    const bob = session.players.find((p) => p.name === 'Beta P1')!;
    expect(SessionEngine.revealMatchesPlayer(opened.privateReveal, alice)).toBe(true);
    expect(SessionEngine.revealMatchesPlayer(opened.privateReveal, bob)).toBe(false);
    expect(JSON.stringify(engine.buildPlayerState(session, alice.id))).not.toContain(prompt);
    expect(JSON.stringify(engine.buildPlayerState(session, bob.id))).not.toContain(prompt);

    // Hiding clears the reveal everywhere.
    gact(engine, fx.sessionId, { type: 'close_prompt' });
    expect(ctrl(engine, fx.sessionId).privateReveal).toBeNull();

    // Acting phase still hides the prompt from the TV.
    gact(engine, fx.sessionId, { type: 'begin_turn' });
    const actingPub = pub(engine, fx.sessionId);
    expect(JSON.stringify(actingPub)).not.toContain(prompt);
    expect((actingPub.game!.view as any).stage).toBe('acting');

    // The prompt is revealed publicly only in the result stage, after the host ends the turn.
    gact(engine, fx.sessionId, { type: 'correct' });
    gact(engine, fx.sessionId, { type: 'finish' });
    const resultPub = pub(engine, fx.sessionId);
    expect((resultPub.game!.view as any).stage).toBe('result');
    expect((resultPub.game!.view as any).revealedPrompt).toBe(prompt);
  });

  it('hides quiz answers and explanations until the reveal action', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine);
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'quiz-night', config: { rounds: 2, formats: ['multiple-choice'], timerSeconds: 30 } });
    gact(engine, fx.sessionId, { type: 'start' });
    const controller = ctrl(engine, fx.sessionId);
    const view = controller.game!.view as any;
    const explanation: string = controller.game!.view && (controller.game!.view as any).secret.explanation;
    expect(explanation.length).toBeGreaterThan(5);

    const p = pub(engine, fx.sessionId);
    const pView = p.game!.view as any;
    expect(pView.revealed).toBe(false);
    expect(pView.correctAnswer).toBeUndefined();
    expect(pView.explanation).toBeUndefined();
    expect(JSON.stringify(p)).not.toContain(explanation);
    expect(JSON.stringify(p)).not.toContain('"secret"');
    expect(JSON.stringify(p)).not.toContain('correctAnswer');
    expect(JSON.stringify(p)).not.toContain(fx.controllerKey);

    // The host can see the secret, because the host is the authorised operator.
    expect(typeof view.secret.correctAnswer).toBe('string');
    expect(view.secret.explanation).toBe(explanation);

    // Reveal makes the answer and explanation public.
    gact(engine, fx.sessionId, { type: 'reveal', skip: true });
    const revealed = pub(engine, fx.sessionId);
    expect((revealed.game!.view as any).revealed).toBe(true);
    expect((revealed.game!.view as any).correctAnswer).toBe(view.secret.correctAnswer);
    expect(JSON.stringify(revealed)).toContain(explanation);
  });

  it('never puts display pairing or controller credentials into public state', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine);
    const session = engine.get(fx.sessionId)!;
    const text = JSON.stringify(pub(engine, fx.sessionId));
    expect(text).not.toContain(session.pairCode);
    expect(text).not.toContain(fx.controllerKey);
    expect(text).not.toContain('controllerKey');
    expect(text).not.toContain('pairCode');
  });

  it('keeps Blankety Blank submissions private until all answers are revealed', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine, { teams: ['Alpha', 'Beta', 'Gamma'], playersPerTeam: 0 });
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'blankety-blank', config: { rounds: 1, mode: 'majority' } });
    gact(engine, fx.sessionId, { type: 'start' });
    gact(engine, fx.sessionId, { type: 'submit_answer', teamId: fx.teamIds[0], text: 'secret-pizza-answer' });
    const during = pub(engine, fx.sessionId);
    expect(JSON.stringify(during)).not.toContain('secret-pizza-answer');
    expect((during.game!.view as any).revealedAnswers).toBeUndefined();
    expect((ctrl(engine, fx.sessionId).game!.view as any).answersSoFar[0].text).toBe('secret-pizza-answer');

    gact(engine, fx.sessionId, { type: 'submit_answer', teamId: fx.teamIds[1], text: 'Secret Pizza Answer' });
    gact(engine, fx.sessionId, { type: 'submit_answer', teamId: fx.teamIds[2], text: 'toaster' });
    const after = pub(engine, fx.sessionId);
    expect(after.game!.view.kind).toBe('blankety');
    expect((after.game!.view as any).stage).toBe('revealed');
    expect(JSON.stringify(after)).toContain('secret-pizza-answer');
  });

  it('hides the Telephone Charades prompt until the final reveal', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine, { teams: ['Alpha', 'Beta'], playersPerTeam: 2 });
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'telephone-charades', config: { rounds: 1 } });
    gact(engine, fx.sessionId, { type: 'start' });
    gact(engine, fx.sessionId, { type: 'open_prompt' });
    const c = ctrl(engine, fx.sessionId);
    const promptText: string = c.privateReveal!.prompt;
    expect(c.privateReveal!.target.kind).toBe('player');
    expect(JSON.stringify(pub(engine, fx.sessionId))).not.toContain(promptText);
    // The live prompt is NOT in the controller's main game view either; only in the private reveal.
    expect((c.game!.view as any).prompt).toBeNull();
    gact(engine, fx.sessionId, { type: 'close_prompt' });
    expect(ctrl(engine, fx.sessionId).privateReveal).toBeNull();
    for (let i = 0; i < 3; i++) gact(engine, fx.sessionId, { type: 'next_actor' });
    expect(pub(engine, fx.sessionId).game!.phase).toBe('final_guess');
    expect(JSON.stringify(pub(engine, fx.sessionId))).not.toContain(promptText);
    expect(JSON.stringify(pub(engine, fx.sessionId))).not.toContain(promptText);
    gact(engine, fx.sessionId, { type: 'finish_guess', guess: 'something' });
    // The result stage reveals the original prompt after the final guess, then the host marks it.
    expect((pub(engine, fx.sessionId).game!.view as any).stage).toBe('result');
    gact(engine, fx.sessionId, { type: 'verdict', correct: true });
    const final = pub(engine, fx.sessionId);
    expect((final.game!.view as any).stage).toBe('result');
    expect((final.game!.view as any).originalPrompt).toBe(promptText);
  });

  it('hides Final Showdown wagers and question until the correct stage', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine);
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'final-showdown', config: { rounds: 1 } });
    gact(engine, fx.sessionId, { type: 'start' });
    const c = ctrl(engine, fx.sessionId);
    const prompt: string = (c.game!.view as any).prompt === undefined ? (c.game!.view as any).secret.correctAnswer : '';
    // During wagering the question is not public and wager amounts are private.
    gact(engine, fx.sessionId, { type: 'set_wager', teamId: fx.teamIds[0], amount: 7 });
    const w = pub(engine, fx.sessionId);
    expect((w.game!.view as any).stage).toBe('wagering');
    expect((w.game!.view as any).prompt).toBeUndefined();
    expect(JSON.stringify(w)).not.toContain('"wagers"');
    expect((ctrl(engine, fx.sessionId).game!.view as any).wagers[fx.teamIds[0]]).toBe(7);
    gact(engine, fx.sessionId, { type: 'lock_wagers' });
    const q = pub(engine, fx.sessionId);
    expect((q.game!.view as any).stage).toBe('question');
    expect((q.game!.view as any).revealed).toBe(false);
    expect((q.game!.view as any).correctAnswer).toBeUndefined();
    expect(JSON.stringify(q)).not.toContain((ctrl(engine, fx.sessionId).game!.view as any).secret.explanation);
    expect(prompt.length).toBeGreaterThanOrEqual(0);
    gact(engine, fx.sessionId, { type: 'reveal' });
    const r = pub(engine, fx.sessionId);
    expect((r.game!.view as any).correctAnswer).toBe((ctrl(engine, fx.sessionId).game!.view as any).secret.correctAnswer);
    expect((r.game!.view as any).wagers[fx.teamIds[0]]).toBe(7);
  });
});
