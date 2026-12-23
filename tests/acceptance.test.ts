import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp, type GameNightApp } from '../src/server/app';
import type { PublicState } from '../src/shared/types';
import { CONTENT_DIR, seededRng } from './helpers';
import { ControllerDriver, connectDisplay, postJson, waitUntil } from './ws-helpers';

// End-to-end acceptance scenario: four teams, one TV, six different games,
// live controller actions over WebSocket, and a security audit of everything
// the public display ever received.
describe('acceptance: four teams, six games, one television', () => {
  let app: GameNightApp;
  let base: string;
  let wsUrl: string;

  beforeAll(async () => {
    app = createApp({ dbPath: ':memory:', contentDir: CONTENT_DIR, serveStatic: false, rng: seededRng(23) });
    const port = await app.listen(0);
    base = `http://127.0.0.1:${port}`;
    wsUrl = `ws://127.0.0.1:${port}/ws`;
  });

  afterAll(async () => {
    await app.close();
  });

  it('runs a full night with balanced turns, private secrets and accurate final rankings', async () => {
    const created = await postJson(`${base}/api/sessions`, { format: 'teams', name: 'Acceptance Night' });
    expect(created.status).toBe(201);
    const { sessionId, controllerKey, code, pairCode } = created.body;

    const ctrl = await ControllerDriver.connect(wsUrl, sessionId, controllerKey);
    const display = await connectDisplay(wsUrl, { sessionCode: code, pairCode });

    // --- Teams and players -------------------------------------------------
    for (const name of ['Team Legends', 'The Brainiacs', 'Quiz Wizards', 'The Underdogs']) {
      await ctrl.act({ type: 'add_team', name });
    }
    const teamIds = ctrl.state.session.teams.map((t) => t.id);
    expect(teamIds).toHaveLength(4);
    for (const t of ctrl.state.session.teams) {
      for (const suffix of ['A', 'B']) await ctrl.act({ type: 'add_player', name: `${t.name} ${suffix}`, teamId: t.id });
    }
    expect(ctrl.state.session.players).toHaveLength(8);
    expect(ctrl.state.session.players.every((p) => p.teamId)).toBe(true);

    const syncTV = async (): Promise<PublicState> => {
      const rev = ctrl.state.revision;
      const msg = await display.client.waitFor((m) => m.type === 'state' && m.state.revision >= rev);
      return msg.state as PublicState;
    };
    /** Asserts that nothing the TV has received so far contains this live secret. */
    const assertNotOnTV = (secret: string, label: string) => {
      expect(display.client.text(), `public display traffic leaked: ${label}`).not.toContain(secret);
    };
    const teamTotal = (id: string) => ctrl.latest.session.teams.find((t) => t.id === id)!.totalScore;

    // --- GAME 1: Quiz Night (4 turns, every team gets one) ------------------
    await ctrl.act({ type: 'start_game', gameId: 'quiz-night', config: { rounds: 4, formats: ['multiple-choice'], timerSeconds: 30 } });
    await ctrl.game({ type: 'start' });
    const quizTurns: string[] = [];
    for (let r = 0; r < 4; r++) {
      const g = ctrl.state.game!;
      const view = g.view as any;
      expect(g.phase).toBe('question');
      expect(view.format).toBe('multiple-choice');
      expect(view.revealed).toBe(false);
      quizTurns.push(g.activeTeamId!);
      assertNotOnTV(view.secret.explanation, 'quiz explanation before reveal');
      const tvQuestion = await syncTV();
      expect((tvQuestion.game!.view as any).revealed).toBe(false);
      expect((tvQuestion.game!.view as any).correctAnswer).toBeUndefined();
      expect(JSON.stringify(tvQuestion)).not.toContain(view.secret.explanation);

      const before = teamTotal(g.activeTeamId!);
      const choice = r < 2 ? view.secret.correctAnswer : view.choices.find((c: string) => c !== view.secret.correctAnswer);
      await ctrl.game({ type: 'answer', choice });
      const revealed = await syncTV();
      expect((revealed.game!.view as any).revealed).toBe(true);
      expect((revealed.game!.view as any).correctAnswer).toBe(view.secret.correctAnswer);
      expect((revealed.game!.view as any).explanation).toBe(view.secret.explanation);
      expect(teamTotal(g.activeTeamId!)).toBe(r < 2 ? before + 10 : before);
      await ctrl.game({ type: 'next' });
    }
    // Balanced rotation: each team had exactly one quiz turn.
    expect([...quizTurns].sort()).toEqual([...teamIds].sort());
    expect(ctrl.state.game!.phase).toBe('game_complete');
    const quizDone = await syncTV();
    expect(quizDone.gameHistory).toHaveLength(1);
    expect(quizDone.game!.result!.winnerTeamIds).toHaveLength(2);
    expect(quizDone.game!.result!.winnerTeamIds.sort()).toEqual([...quizTurns.slice(0, 2)].sort());

    // --- GAME 2: Reverse Charades (4 turns, every team acts once) ------------
    await ctrl.act({ type: 'start_game', gameId: 'reverse-charades', config: { rounds: 4, timerSeconds: 60 } });
    await ctrl.game({ type: 'start' });
    const charadeTurns: string[] = [];
    for (let r = 0; r < 4; r++) {
      const g = ctrl.state.game!;
      const prompt = (g.view as any).prompt as string;
      expect(typeof prompt).toBe('string');
      charadeTurns.push(g.activeTeamId!);
      await ctrl.game({ type: 'open_prompt' });
      expect(ctrl.state.privateReveal!.prompt).toBe(prompt);
      expect(ctrl.state.privateReveal!.target).toEqual({ kind: 'team', id: g.activeTeamId });
      await syncTV();
      assertNotOnTV(prompt, 'reverse charades prompt while open');
      await ctrl.game({ type: 'close_prompt' });
      expect(ctrl.state.privateReveal).toBeNull();
      await ctrl.game({ type: 'begin_turn' });
      const actingTV = await syncTV();
      expect((actingTV.game!.view as any).stage).toBe('acting');
      assertNotOnTV(prompt, 'reverse charades prompt while acting');
      await ctrl.game({ type: 'correct' });
      const before = teamTotal(g.activeTeamId!);
      await ctrl.game({ type: 'finish' });
      const resultTV = await syncTV();
      expect((resultTV.game!.view as any).stage).toBe('result');
      expect((resultTV.game!.view as any).revealedPrompt).toBe(prompt);
      expect(teamTotal(g.activeTeamId!)).toBe(before + 1);
      await ctrl.game({ type: 'next' });
    }
    expect([...charadeTurns].sort()).toEqual([...teamIds].sort());
    expect(ctrl.state.game!.phase).toBe('game_complete');
    await syncTV();

    // --- GAME 3: Blankety Blank (all four teams lock answers privately) -----
    await ctrl.act({ type: 'start_game', gameId: 'blankety-blank', config: { rounds: 1, mode: 'majority', timerSeconds: 60 } });
    await ctrl.game({ type: 'start' });
    const answers = ['A toaster', 'toaster', 'Your phone', 'A television'];
    for (let i = 0; i < teamIds.length; i++) {
      await ctrl.game({ type: 'submit_answer', teamId: teamIds[i], text: answers[i] });
      const tv = await syncTV();
      if (i < teamIds.length - 1) {
        expect((tv.game!.view as any).revealedAnswers).toBeUndefined();
        assertNotOnTV(answers[i], 'blankety blank answer before reveal');
      } else {
        expect((tv.game!.view as any).stage).toBe('revealed');
        expect((tv.game!.view as any).revealedAnswers).toHaveLength(4);
      }
    }
    const blanketyTV = await syncTV();
    const bPoints = Object.fromEntries((blanketyTV.game!.view as any).revealedAnswers.map((a: any) => [a.teamId, a.points]));
    expect(bPoints[teamIds[0]]).toBe(1);
    expect(bPoints[teamIds[1]]).toBe(1);
    expect(bPoints[teamIds[2]]).toBe(0);
    expect(bPoints[teamIds[3]]).toBe(0);
    await ctrl.game({ type: 'next' });
    expect(ctrl.state.game!.phase).toBe('game_complete');
    await syncTV();

    // --- GAME 4: Sound Effects Charades -------------------------------------
    await ctrl.act({ type: 'start_game', gameId: 'sound-effects-charades', config: { rounds: 1, timerSeconds: 45 } });
    await ctrl.game({ type: 'start' });
    await ctrl.game({ type: 'open_prompt' });
    const sfxPrompt = ctrl.state.privateReveal!.prompt;
    await syncTV();
    assertNotOnTV(sfxPrompt, 'sound effects prompt');
    await ctrl.game({ type: 'close_prompt' });
    await ctrl.game({ type: 'begin_turn' });
    await syncTV();
    assertNotOnTV(sfxPrompt, 'sound effects prompt while acting');
    await ctrl.game({ type: 'correct' });
    await ctrl.game({ type: 'finish' });
    await ctrl.game({ type: 'next' });
    expect(ctrl.state.game!.phase).toBe('game_complete');
    await syncTV();

    // --- GAME 5: Telephone Charades (chain of all eight players) ------------
    await ctrl.act({ type: 'start_game', gameId: 'telephone-charades', config: { rounds: 1, timerSeconds: 25 } });
    await ctrl.game({ type: 'start' });
    expect((ctrl.state.game!.view as any).players).toHaveLength(8);
    await ctrl.game({ type: 'open_prompt' });
    const phonePrompt = ctrl.state.privateReveal!.prompt;
    await syncTV();
    assertNotOnTV(phonePrompt, 'telephone prompt while open');
    await ctrl.game({ type: 'close_prompt' });
    for (let i = 0; i < 7; i++) await ctrl.game({ type: 'next_actor' });
    expect(ctrl.state.game!.phase).toBe('final_guess');
    await syncTV();
    assertNotOnTV(phonePrompt, 'telephone prompt before final guess');
    await ctrl.game({ type: 'finish_guess', guess: 'something completely different' });
    await ctrl.game({ type: 'verdict', correct: true });
    const phoneTV = await syncTV();
    expect((phoneTV.game!.view as any).stage).toBe('result');
    expect((phoneTV.game!.view as any).originalPrompt).toBe(phonePrompt);
    await ctrl.game({ type: 'next' });
    expect(ctrl.state.game!.phase).toBe('game_complete');
    await syncTV();

    // --- GAME 6: Final Showdown (wagers, reveal, settle) --------------------
    await ctrl.act({ type: 'start_game', gameId: 'final-showdown', config: { rounds: 1, timerSeconds: 45 } });
    await ctrl.game({ type: 'start' });
    await ctrl.game({ type: 'set_wager', teamId: teamIds[0], amount: 7 });
    await ctrl.game({ type: 'set_wager', teamId: teamIds[1], amount: 5 });
    const wagerTV = await syncTV();
    expect((wagerTV.game!.view as any).stage).toBe('wagering');
    expect((wagerTV.game!.view as any).prompt).toBeUndefined();
    expect(JSON.stringify(wagerTV)).not.toContain('"wagers"');
    const finalSecret = (ctrl.state.game!.view as any).secret;
    assertNotOnTV(finalSecret.explanation, 'final showdown explanation while wagering');
    await ctrl.game({ type: 'lock_wagers' });
    const questionTV = await syncTV();
    expect((questionTV.game!.view as any).stage).toBe('question');
    expect((questionTV.game!.view as any).revealed).toBe(false);
    expect((questionTV.game!.view as any).correctAnswer).toBeUndefined();
    assertNotOnTV(finalSecret.explanation, 'final showdown explanation before reveal');
    await ctrl.game({ type: 'reveal' });
    const revealedTV = await syncTV();
    expect((revealedTV.game!.view as any).revealed).toBe(true);
    expect((revealedTV.game!.view as any).correctAnswer).toBe(finalSecret.correctAnswer);
    expect((revealedTV.game!.view as any).wagers[teamIds[0]]).toBe(7);
    const beforeFinal = { ...Object.fromEntries(teamIds.map((id) => [id, teamTotal(id)])) };
    for (let i = 0; i < 4; i++) await ctrl.game({ type: 'judge_team', teamId: teamIds[i], correct: i === 0 });
    expect(teamTotal(teamIds[0])).toBe(beforeFinal[teamIds[0]] + 7);
    expect(teamTotal(teamIds[1])).toBe(beforeFinal[teamIds[1]] - 5);
    await ctrl.game({ type: 'next' });
    expect(ctrl.state.game!.phase).toBe('game_complete');
    await syncTV();

    // --- TV and controller agree on everything after six games --------------
    const finalTV = await syncTV();
    expect(finalTV.gameHistory.map((h) => h.gameId)).toEqual([
      'quiz-night',
      'reverse-charades',
      'blankety-blank',
      'sound-effects-charades',
      'telephone-charades',
      'final-showdown',
    ]);
    expect(finalTV.teams).toHaveLength(4);
    for (const t of ctrl.latest.session.teams) {
      const tvTeam = finalTV.teams.find((x) => x.id === t.id)!;
      expect(tvTeam.totalScore, `total for ${t.name}`).toBe(t.totalScore);
      expect(tvTeam.championshipScore, `championship for ${t.name}`).toBe(t.championshipScore);
      expect(t.championshipScore, `${t.name} earned championship points`).toBeGreaterThan(0);
    }
    // The leaderboard on the TV is ordered and its positions use standard competition ranking.
    for (let i = 1; i < finalTV.teams.length; i++) {
      expect(finalTV.teams[i].position).toBeGreaterThanOrEqual(finalTV.teams[i - 1].position);
    }
    // Native score totals were never wiped when switching games.
    expect(finalTV.gameHistory).toHaveLength(6);
    expect(ctrl.latest.session.scoreEvents.length).toBeGreaterThan(10);

    // --- End the night and check the champion is calculated correctly ------
    await ctrl.act({ type: 'end_session' });
    const endedTV = (await display.client.waitFor((m) => m.type === 'state' && m.state.status === 'ended')).state as PublicState;
    const teams = ctrl.latest.session.teams;
    const expectedChampionIds = ctrl.latest.session.champion!.teamIds;
    expect(ctrl.latest.session.champion!.decidedBy).toBe('championship');
    expect(endedTV.champion!.teamIds).toEqual(expectedChampionIds);
    const maxChamp = Math.max(...teams.map((t) => t.championshipScore));
    const topByChamp = teams.filter((t) => t.championshipScore === maxChamp);
    const maxTotal = Math.max(...topByChamp.map((t) => t.totalScore));
    const expected = topByChamp.filter((t) => t.totalScore === maxTotal).map((t) => t.id).sort();
    expect([...expectedChampionIds].sort()).toEqual(expected);
    expect(expectedChampionIds.length).toBeGreaterThan(0);
    for (const id of expectedChampionIds) {
      const t = teams.find((x) => x.id === id)!;
      expect(t.championshipScore).toBe(maxChamp);
    }
    expect(endedTV.status).toBe('ended');

    // --- Security audit of ALL traffic the public display ever received -----
    expect(display.client.messages.length).toBeGreaterThan(20);
    for (const m of display.client.messages) {
      expect(['state', 'pong', 'auth_ok']).toContain(m.type);
      if (m.type === 'state') {
        const st = m.state;
        expect(st.role).toBe('public');
        expect(st).not.toHaveProperty('session');
        expect(st).not.toHaveProperty('privateReveal');
        expect(JSON.stringify(st)).not.toContain(pairCode);
        expect(JSON.stringify(st)).not.toContain(controllerKey);
        if (st.game) {
          expect((st.game.view as any).secret).toBeUndefined();
          expect(st.game.view).not.toHaveProperty('promptStatus');
          expect(st.game.view).not.toHaveProperty('answersSoFar');
        }
      }
    }
    expect(ctrl.latest.presence.displays).toBe(1);
    await waitUntil(() => ctrl.latest.presence.players === 0, 1000, 'no players connected');
    display.client.close();
    ctrl.client.close();
  }, 30000);
});
