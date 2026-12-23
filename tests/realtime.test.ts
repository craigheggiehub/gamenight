import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp, type GameNightApp } from '../src/server/app';
import type { PublicState } from '../src/shared/types';
import { CONTENT_DIR, seededRng } from './helpers';
import {
  ControllerDriver,
  WsTestClient,
  connectDisplay,
  connectPlayer,
  getJson,
  postJson,
  rawAuthExpectError,
  sleep,
  waitUntil,
} from './ws-helpers';

let app: GameNightApp;
let port: number;
let base: string;
let wsUrl: string;

beforeEach(async () => {
  app = createApp({ dbPath: ':memory:', contentDir: CONTENT_DIR, serveStatic: false, rng: seededRng(11) });
  port = await app.listen(0);
  base = `http://127.0.0.1:${port}`;
  wsUrl = `ws://127.0.0.1:${port}/ws`;
});

afterEach(async () => {
  await app.close();
});

async function newSession() {
  const created = await postJson(`${base}/api/sessions`, { format: 'teams', name: 'Living Room' });
  expect(created.status).toBe(201);
  return created.body as { sessionId: string; controllerKey: string; code: string; pairCode: string };
}

describe('HTTP API', () => {
  it('serves health, the game library with content counts, and public session info', async () => {
    const health = await getJson(`${base}/api/health`);
    expect(health.status).toBe(200);
    expect(health.body.ok).toBe(true);

    const games = await getJson(`${base}/api/games`);
    expect(games.status).toBe(200);
    expect(games.body.games.length).toBe(16);
    for (const g of games.body.games) {
      expect(g.contentCount, `${g.id} has no content`).toBeGreaterThan(0);
      expect(g.howToPlay.length).toBeGreaterThanOrEqual(3);
    }

    const s = await newSession();
    const info = await getJson(`${base}/api/sessions/code/${s.code.toLowerCase()}`);
    expect(info.status).toBe(200);
    expect(info.body).toMatchObject({ exists: true, name: 'Living Room', status: 'setup' });
    expect(JSON.stringify(info.body)).not.toContain(s.pairCode);
    const missing = await getJson(`${base}/api/sessions/code/ZZZZZZ`);
    expect(missing.status).toBe(404);
    expect(missing.body.exists).toBe(false);
  });

  it('locks content administration unless an admin key is configured', async () => {
    const res = await getJson(`${base}/api/admin/content`);
    expect(res.status).toBe(403);
    const imp = await postJson(`${base}/api/admin/content/import`, { items: [] });
    expect(imp.status).toBe(403);
  });

  it('validates and imports content with an admin key', async () => {
    const adminApp = createApp({ dbPath: ':memory:', contentDir: CONTENT_DIR, serveStatic: false, adminKey: 'secret-admin' });
    const adminPort = await adminApp.listen(0);
    const adminBase = `http://127.0.0.1:${adminPort}`;
    try {
      const unauthorised = await getJson(`${adminBase}/api/admin/content`);
      expect(unauthorised.status).toBe(403);
      const headers = { 'x-admin-key': 'secret-admin', 'content-type': 'application/json' };
      const good = {
        id: 'admin-custom-1',
        gameType: 'categories',
        category: 'Test',
        difficulty: 'easy',
        prompt: 'Admin imported category',
      };
      const bad = { id: 'admin-bad-1', gameType: 'quiz-night', category: 'Test', difficulty: 'easy', format: 'multiple-choice', prompt: 'Broken question', choices: ['A', 'B'] };
      const check = await fetch(`${adminBase}/api/admin/content/validate`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ items: [good, bad] }),
      }).then((r) => r.json());
      expect(check.acceptedCount).toBe(1);
      expect(check.rejected.length).toBeGreaterThan(0);

      const imported = await fetch(`${adminBase}/api/admin/content/import`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ items: [good, bad], commit: true }),
      }).then((r) => r.json());
      expect(imported.committed).toBe(true);
      expect(imported.acceptedCount).toBe(1);
      expect(imported.rejectedCount).toBeGreaterThan(0);

      const list = await fetch(`${adminBase}/api/admin/content`, { headers }).then((r) => r.json());
      expect(list.items.some((i: any) => i.id === 'admin-custom-1')).toBe(true);
      expect(list.items.some((i: any) => i.id === 'admin-bad-1')).toBe(false);

      // Deactivate the imported item and check it disappears from the store.
      await fetch(`${adminBase}/api/admin/content/override`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ id: 'admin-custom-1', deactivated: true }),
      });
      const after = await fetch(`${adminBase}/api/admin/content`, { headers }).then((r) => r.json());
      expect(after.items.some((i: any) => i.id === 'admin-custom-1')).toBe(false);

      const exported = await fetch(`${adminBase}/api/admin/content/export`, { headers }).then((r) => r.json());
      expect(exported.items.length).toBeGreaterThan(400);
    } finally {
      await adminApp.close();
    }
  });
});

describe('controller and display synchronisation', () => {
  it('broadcasts team and score changes to the TV in real time and restores state after a TV reconnect', async () => {
    const s = await newSession();
    const ctrl = await ControllerDriver.connect(wsUrl, s.sessionId, s.controllerKey);
    expect(ctrl.state.role).toBe('controller');
    expect(ctrl.state.session.code).toBe(s.code);

    const display = await connectDisplay(wsUrl, { sessionCode: s.code, pairCode: s.pairCode });
    expect(display.state.role).toBe('public');
    expect(display.state.name).toBe('Living Room');
    expect(display.state.game).toBeNull();

    for (const name of ['Team Legends', 'The Brainiacs', 'Quiz Wizards', 'The Underdogs']) {
      await ctrl.act({ type: 'add_team', name });
    }
    // The display updates without any refresh.
    const fourTeams = await display.client.waitFor((m) => m.type === 'state' && m.state.teams.length === 4);
    expect(fourTeams.state.teams.map((t: any) => t.name)).toEqual(['Team Legends', 'The Brainiacs', 'Quiz Wizards', 'The Underdogs']);
    expect(fourTeams.state.revision).toBe(ctrl.state.revision);

    const legends = ctrl.state.session.teams[0].id;
    await ctrl.act({ type: 'award_score', teamId: legends, delta: 10, reason: 'Manual award' });
    const scored = await display.client.waitFor((m) => m.type === 'state' && m.state.teams.some((t: any) => t.id === legends && t.totalScore === 10));
    expect(scored.state.revision).toBe(ctrl.state.revision);
    const pubText = JSON.stringify(scored.state);
    expect(pubText).not.toContain(s.pairCode);
    expect(pubText).not.toContain(s.controllerKey);
    expect(pubText).not.toContain('scoreEvents');
    expect(pubText).not.toContain('controllerKeyHash');
    expect(scored.state.role).toBe('public');

    // Presence shows one connected TV.
    await waitUntil(() => ctrl.latest.presence.displays === 1, 2000, 'display presence');

    // TV disconnects: the session continues and keeps scores.
    const token = display.displayToken;
    display.client.close();
    await waitUntil(() => ctrl.latest.presence.displays === 0, 2000, 'display disconnect');
    await ctrl.act({ type: 'award_score', teamId: legends, delta: 5, reason: 'TV off' });
    expect(ctrl.latest.session.teams[0].totalScore).toBe(15);
    await ctrl.act({ type: 'start_game', gameId: 'categories', config: { rounds: 2, timerSeconds: 30 } });
    await ctrl.game({ type: 'start' });
    await ctrl.game({ type: 'begin' });
    await sleep(30);
    expect(ctrl.latest.game!.gameId).toBe('categories');

    // TV reconnects with its stored display token and gets the full current public state.
    const display2 = await connectDisplay(wsUrl, { displayToken: token });
    expect(display2.state.teams.find((t) => t.id === legends)!.totalScore).toBe(15);
    expect(display2.state.game!.gameId).toBe('categories');
    expect(display2.state.revision).toBe(ctrl.latest.revision);
    expect(JSON.stringify(display2.state)).not.toContain('privateReveal');

    // A new TV can pair again with the session and pairing codes.
    const display3 = await connectDisplay(wsUrl, { sessionCode: s.code, pairCode: s.pairCode });
    expect(display3.state.teams).toHaveLength(4);
    expect(display3.state.game!.gameId).toBe('categories');
    display2.client.close();
    display3.client.close();
  });

  it('rejects wrong pairing codes and stale display tokens', async () => {
    const s = await newSession();
    const badPair = await rawAuthExpectError(wsUrl, { type: 'auth', role: 'display', sessionCode: s.code, pairCode: '0000' });
    expect(badPair.type).toBe('auth_error');
    const badCode = await rawAuthExpectError(wsUrl, { type: 'auth', role: 'display', sessionCode: 'ZZZZZZ', pairCode: s.pairCode });
    expect(badCode.type).toBe('auth_error');
    const badToken = await rawAuthExpectError(wsUrl, { type: 'auth', role: 'display', displayToken: 'not-a-real-display-token' });
    expect(badToken.type).toBe('auth_error');
  });

  it('never sends charades secrets to the TV, including when the TV reconnects mid-reveal', async () => {
    const s = await newSession();
    const ctrl = await ControllerDriver.connect(wsUrl, s.sessionId, s.controllerKey);
    const display = await connectDisplay(wsUrl, { sessionCode: s.code, pairCode: s.pairCode });
    for (const name of ['Alpha', 'Beta']) await ctrl.act({ type: 'add_team', name });

    await ctrl.act({ type: 'start_game', gameId: 'reverse-charades', config: { rounds: 2, timerSeconds: 60 } });
    await ctrl.game({ type: 'start' });
    const prompt = (ctrl.state.game!.view as any).prompt as string;
    expect(typeof prompt).toBe('string');

    await ctrl.game({ type: 'open_prompt' });
    expect(ctrl.state.privateReveal!.prompt).toBe(prompt);
    const revised = ctrl.state.revision;
    await display.client.waitFor((m) => m.type === 'state' && m.state.revision >= revised);
    expect(display.client.text()).not.toContain(prompt);
    expect(display.client.messages.some((m) => m.type === 'private')).toBe(false);
    const states = display.client.messages.filter((m) => m.type === 'state');
    for (const m of states) {
      expect(m.state.role).toBe('public');
      expect(m.state).not.toHaveProperty('privateReveal');
      expect(JSON.stringify(m.state)).not.toContain('"prompt"');
    }

    // TV reconnects while the private prompt is open: the fresh public state still has no secret.
    const reconnected = await connectDisplay(wsUrl, { displayToken: display.displayToken });
    expect(reconnected.client.text()).not.toContain(prompt);
    expect(reconnected.client.messages.some((m) => m.type === 'private')).toBe(false);
    expect((reconnected.state.game!.view as any).stage).toBe('handoff');

    await ctrl.game({ type: 'close_prompt' });
    expect(ctrl.state.privateReveal).toBeNull();
    await ctrl.game({ type: 'begin_turn' });
    await ctrl.game({ type: 'correct' });
    const actingRev = ctrl.state.revision;
    await display.client.waitFor((m) => m.type === 'state' && m.state.revision >= actingRev);
    const actingMsg = display.client.messages.filter((m) => m.type === 'state' && m.state.revision >= actingRev).at(-1)!;
    expect(actingMsg.state.game.view.stage).toBe('acting');
    expect(display.client.text()).not.toContain(prompt);

    await ctrl.game({ type: 'finish' });
    const result = await display.client.waitFor((m) => m.type === 'state' && m.state.game?.view?.stage === 'result');
    expect(result.state.game.view.revealedPrompt).toBe(prompt);
    expect(result.state.game.view.points).toBe(1);
    reconnected.client.close();
  });
});

describe('player devices and permissions', () => {
  it('delivers private prompts only to the targeted player device and refuses player actions', async () => {
    const s = await newSession();
    const ctrl = await ControllerDriver.connect(wsUrl, s.sessionId, s.controllerKey);
    await ctrl.act({ type: 'add_team', name: 'Alpha' });
    await ctrl.act({ type: 'add_team', name: 'Beta' });
    const [alpha, beta] = ctrl.state.session.teams.map((t) => t.id);

    const aliceJoin = await postJson(`${base}/api/sessions/join`, { code: s.code, name: 'Alice', teamId: alpha });
    expect(aliceJoin.status).toBe(201);
    const bobJoin = await postJson(`${base}/api/sessions/join`, { code: s.code, name: 'Bob', teamId: beta });
    expect(bobJoin.status).toBe(201);
    const dupJoin = await postJson(`${base}/api/sessions/join`, { code: s.code, name: 'alice', teamId: beta });
    expect(dupJoin.status).toBe(400);
    const badJoin = await postJson(`${base}/api/sessions/join`, { code: 'ZZZZZZ', name: 'Nobody', teamId: alpha });
    expect(badJoin.status).toBe(404);

    const alice = await connectPlayer(wsUrl, { sessionId: s.sessionId, playerId: aliceJoin.body.playerId, playerToken: aliceJoin.body.playerToken });
    const bob = await connectPlayer(wsUrl, { sessionId: s.sessionId, playerId: bobJoin.body.playerId, playerToken: bobJoin.body.playerToken });
    expect(alice.state.role).toBe('player');
    expect(alice.state.playerName).toBe('Alice');
    expect(alice.state.team!.name).toBe('Alpha');

    // Player devices cannot send controller actions.
    const mark = alice.client.messages.length;
    alice.client.send({ type: 'action', actionId: 'player-1', action: { type: 'award_score', teamId: alpha, delta: 100 } });
    const denied = await alice.client.waitFor((m) => m.type === 'ack' && m.actionId === 'player-1', mark);
    expect(denied.ok).toBe(false);
    expect(denied.code).toBe('forbidden');
    await sleep(30);
    expect(ctrl.latest.session.teams.find((t) => t.id === alpha)!.totalScore).toBe(0);

    // A player token cannot be used to gain controller access.
    const badPlayer = await rawAuthExpectError(wsUrl, { type: 'auth', role: 'player', sessionId: s.sessionId, playerId: aliceJoin.body.playerId, playerToken: 'wrong-token' });
    expect(badPlayer.type).toBe('auth_error');
    const forged = await rawAuthExpectError(wsUrl, { type: 'auth', role: 'controller', sessionId: s.sessionId, controllerKey: aliceJoin.body.playerToken });
    expect(forged.type).toBe('auth_error');

    await ctrl.act({ type: 'start_game', gameId: 'reverse-charades', config: { rounds: 1, timerSeconds: 60 } });
    await ctrl.game({ type: 'start' });
    // The first turn belongs to Alpha, so the prompt is addressed to the Alpha team.
    expect(ctrl.state.game!.activeTeamId).toBe(alpha);
    const prompt = (ctrl.state.game!.view as any).prompt as string;
    const aliceMark = alice.client.messages.length;
    const bobMark = bob.client.messages.length;
    await ctrl.game({ type: 'open_prompt' });
    const priv = await alice.client.waitFor((m) => m.type === 'private', aliceMark);
    expect(priv.reveal.prompt).toBe(prompt);
    expect(priv.reveal.target).toEqual({ kind: 'team', id: alpha });
    await sleep(60);
    expect(bob.client.text(bobMark)).not.toContain(prompt);
    expect(bob.client.messages.slice(bobMark).some((m) => m.type === 'private')).toBe(false);
    // Player state itself never contains the secret.
    expect(JSON.stringify(alice.state)).not.toContain(prompt);

    await ctrl.game({ type: 'close_prompt' });
    const cleared = await alice.client.waitFor((m) => m.type === 'private_clear', aliceMark);
    expect(cleared.revealId).toBe(priv.reveal.id);
    // After the timer starts, the TV-safe state is all the player device sees.
    await ctrl.game({ type: 'begin_turn' });
    await waitUntil(() => JSON.stringify(alice.client.lastState()).includes('acting'), 2000, 'player game state');
    // Only the targeted private message ever carried the prompt; player state updates never do.
    for (const m of alice.client.stateMessages()) {
      expect(JSON.stringify(m)).not.toContain(prompt);
    }
    expect(alice.client.messages.filter((m) => m.type === 'private')).toHaveLength(1);

    // Removing the player closes their device session.
    await ctrl.act({ type: 'remove_player', playerId: aliceJoin.body.playerId });
    const removed = await alice.client.waitFor((m) => m.type === 'auth_error' && /removed/i.test(m.message), aliceMark);
    expect(removed.code).toBe('player_removed');
    alice.client.close();
    bob.client.close();
  });

  it('lets joined players select and send choice answers on their phone', async () => {
    const s = await newSession();
    const ctrl = await ControllerDriver.connect(wsUrl, s.sessionId, s.controllerKey);
    const display = await connectDisplay(wsUrl, { sessionCode: s.code, pairCode: s.pairCode });
    await ctrl.act({ type: 'add_team', name: 'Alpha' });
    await ctrl.act({ type: 'add_team', name: 'Beta' });
    const [alpha, beta] = ctrl.state.session.teams.map((t) => t.id);

    const aliceJoin = await postJson(`${base}/api/sessions/join`, { code: s.code, name: 'Alice', teamId: alpha });
    const bobJoin = await postJson(`${base}/api/sessions/join`, { code: s.code, name: 'Bob', teamId: beta });
    const alice = await connectPlayer(wsUrl, { sessionId: s.sessionId, playerId: aliceJoin.body.playerId, playerToken: aliceJoin.body.playerToken });
    const bob = await connectPlayer(wsUrl, { sessionId: s.sessionId, playerId: bobJoin.body.playerId, playerToken: bobJoin.body.playerToken });

    await ctrl.act({ type: 'start_game', gameId: 'quiz-night', config: { rounds: 1, formats: ['multiple-choice'], timerSeconds: 30 } });
    await ctrl.game({ type: 'start' });
    await waitUntil(() => ctrl.latest.game?.phase === 'question', 2000, 'quiz question');
    const activeTeamId = ctrl.latest.game!.activeTeamId;
    const activeIsAlpha = activeTeamId === alpha;
    const activePlayer = activeIsAlpha ? alice : bob;
    const activePlayerName = activeIsAlpha ? 'Alice' : 'Bob';
    const otherPlayer = activeIsAlpha ? bob : alice;
    await waitUntil(() => {
      const state = activePlayer.client.lastState() as any;
      return state?.game?.view?.kind === 'choice-quiz';
    }, 2000, 'quiz view on player phone');
    const activeView = (activePlayer.client.lastState() as any).game.view as any;
    const choices: string[] = activeView.choices;
    expect(choices.length).toBeGreaterThan(1);
    expect(activeView.canAnswer).toBe(true);
    expect(activeView.correctAnswer).toBeUndefined();
    expect((otherPlayer.client.lastState() as any)?.game?.view?.canAnswer).toBe(false);
    expect((otherPlayer.client.lastState() as any)?.game?.view?.myAnswer).toBeNull();
    const choice = choices[0];

    // A player on the other team cannot answer during this team's turn.
    const otherMark = otherPlayer.client.messages.length;
    otherPlayer.client.send({ type: 'player_action', actionId: 'player-answer-other', action: { type: 'submit_choice', choice } });
    const otherAck = await otherPlayer.client.waitFor((m) => m.type === 'ack' && m.actionId === 'player-answer-other', otherMark);
    expect(otherAck.ok).toBe(false);

    const mark = activePlayer.client.messages.length;
    activePlayer.client.send({ type: 'player_action', actionId: 'player-answer-1', action: { type: 'submit_choice', choice } });
    const ack = await activePlayer.client.waitFor((m) => m.type === 'ack' && m.actionId === 'player-answer-1', mark);
    expect(ack.ok).toBe(true);
    await waitUntil(() => (activePlayer.client.lastState() as any)?.game?.view?.myAnswer === choice, 2000, 'saved answer on player phone');
    expect((activePlayer.client.lastState() as any).game.view.myAnswer).toBe(choice);
    expect((otherPlayer.client.lastState() as any)?.game?.view?.myAnswer).toBeNull();
    await waitUntil(() => (ctrl.latest.game!.view as any).answeredPlayerCount === 1, 2000, 'host answer count');

    // Invalid choices are rejected and nothing is revealed early.
    const badMark = activePlayer.client.messages.length;
    activePlayer.client.send({ type: 'player_action', actionId: 'player-answer-2', action: { type: 'submit_choice', choice: 'Not a real choice' } });
    const badAck = await activePlayer.client.waitFor((m) => m.type === 'ack' && m.actionId === 'player-answer-2', badMark);
    expect(badAck.ok).toBe(false);
    expect(JSON.stringify(display.client.lastState())).not.toContain('playerAnswers');
    expect(JSON.stringify(display.client.lastState())).not.toContain('myAnswer');

    // After reveal the host can see the phone pick for scoring, while the TV still has no player answer list.
    await ctrl.game({ type: 'reveal' });
    await waitUntil(() => (ctrl.latest.game!.view as any).revealed === true, 2000, 'host reveal');
    const revealedView = ctrl.latest.game!.view as any;
    expect(revealedView.playerAnswers).toEqual([expect.objectContaining({ playerName: activePlayerName, answer: choice })]);
    expect((activePlayer.client.lastState() as any).game.view.myAnswer).toBe(choice);
    await waitUntil(() => display.client.messages.some((m) => m.type === 'state' && m.state?.game?.view?.revealed === true), 2000, 'TV reveal');
    expect(JSON.stringify(display.client.lastState())).not.toContain('playerAnswers');
    expect(JSON.stringify(display.client.lastState())).not.toContain('myAnswer');

    alice.client.close();
    bob.client.close();
    display.client.close();
  });
});

describe('controller security', () => {
  it('rejects wrong controller keys and moves control securely with a recovery code', async () => {
    const s = await newSession();
    const bad = await rawAuthExpectError(wsUrl, { type: 'auth', role: 'controller', sessionId: s.sessionId, controllerKey: 'wrong-key-0000000000000000' });
    expect(bad.type).toBe('auth_error');
    const publicCode = await rawAuthExpectError(wsUrl, { type: 'auth', role: 'controller', sessionId: s.sessionId, controllerKey: s.code });
    expect(publicCode.type).toBe('auth_error');

    const ctrl = await ControllerDriver.connect(wsUrl, s.sessionId, s.controllerKey);
    await ctrl.act({ type: 'add_team', name: 'Alpha' });
    await ctrl.act({ type: 'create_recovery' });
    const code = ctrl.latest.session.recovery!.code;
    expect(code).toBeTruthy();

    // Wrong recovery codes fail.
    const wrong = await postJson(`${base}/api/sessions/recover`, { code: 'AAAA-AAAA' });
    expect(wrong.status).toBe(404);

    const mark = ctrl.client.messages.length;
    const recovered = await postJson(`${base}/api/sessions/recover`, { code });
    expect(recovered.status).toBe(200);
    expect(recovered.body.sessionId).toBe(s.sessionId);
    expect(recovered.body.controllerKey).not.toBe(s.controllerKey);

    // The old controller is locked out immediately: the server drops its socket when control moves.
    const moved = await ctrl.client.waitFor((m) => m.type === 'auth_error' && m.code === 'controller_moved', mark);
    expect(moved).toBeTruthy();
    await sleep(40);
    expect(ctrl.client.messages.slice(mark).some((m) => m.type === 'ack' && m.ok)).toBe(false);
    expect(ctrl.latest.session.teams[0].totalScore).toBe(0);
    const oldKeyAuth = await rawAuthExpectError(wsUrl, { type: 'auth', role: 'controller', sessionId: s.sessionId, controllerKey: s.controllerKey });
    expect(oldKeyAuth.type).toBe('auth_error');

    // The new controller works and the TV sees its changes.
    const display = await connectDisplay(wsUrl, { sessionCode: s.code, pairCode: s.pairCode });
    const ctrl2 = await ControllerDriver.connect(wsUrl, s.sessionId, recovered.body.controllerKey);
    await ctrl2.act({ type: 'award_score', teamId: ctrl2.state.session.teams[0].id, delta: 5 });
    const tv = await display.client.waitFor((m) => m.type === 'state' && m.state.teams[0]?.totalScore === 5);
    expect(tv.state.role).toBe('public');

    // The recovery code is one-time.
    const reuse = await postJson(`${base}/api/sessions/recover`, { code });
    expect(reuse.status).toBe(404);
    // Displays cannot send actions either.
    const dMark = display.client.messages.length;
    display.client.send({ type: 'action', actionId: 'tv-1', action: { type: 'award_score', teamId: ctrl2.state.session.teams[0].id, delta: 50 } });
    const dAck = await display.client.waitFor((m) => m.type === 'ack' && m.actionId === 'tv-1', dMark);
    expect(dAck.ok).toBe(false);
    expect(ctrl2.latest.session.teams[0].totalScore).toBe(5);
    display.client.close();
    ctrl.client.close();
  });

  it('keeps scores correct with duplicate action ids and simultaneous actions from one controller', async () => {
    const s = await newSession();
    const ctrl = await ControllerDriver.connect(wsUrl, s.sessionId, s.controllerKey);
    const display = await connectDisplay(wsUrl, { sessionCode: s.code, pairCode: s.pairCode });
    await ctrl.act({ type: 'add_team', name: 'Alpha' });
    const alpha = ctrl.state.session.teams[0].id;

    // Duplicate button press: same action id sent twice.
    const dupId = 'dup-action-1';
    ctrl.client.send({ type: 'action', actionId: dupId, action: { type: 'award_score', teamId: alpha, delta: 10 } });
    ctrl.client.send({ type: 'action', actionId: dupId, action: { type: 'award_score', teamId: alpha, delta: 10 } });
    await waitUntil(() => ctrl.client.messages.filter((m) => m.type === 'ack' && m.actionId === dupId).length === 2, 2000, 'duplicate acks');
    const acks = ctrl.client.messages.filter((m) => m.type === 'ack' && m.actionId === dupId);
    expect(acks.every((a) => a.ok)).toBe(true);
    await waitUntil(() => (ctrl.latest.session.teams[0]?.totalScore ?? 0) === 10, 2000, 'single award applied');

    // Two different actions sent back-to-back without waiting for the first ack.
    ctrl.client.send({ type: 'action', actionId: 'sim-1', action: { type: 'award_score', teamId: alpha, delta: 5 } });
    ctrl.client.send({ type: 'action', actionId: 'sim-2', action: { type: 'award_score', teamId: alpha, delta: 7 } });
    await waitUntil(() => ctrl.latest.session.teams[0]?.totalScore === 22, 2000, 'both simultaneous awards applied');
    expect(ctrl.latest.session.teams[0].totalScore).toBe(22);
    expect(ctrl.latest.session.scoreEvents.filter((e) => e.teamId === alpha)).toHaveLength(3);
    // Undo once removes only the last award.
    await ctrl.act({ type: 'undo_score' });
    expect(ctrl.latest.session.teams[0].totalScore).toBe(15);
    const tv = await display.client.waitFor((m) => m.type === 'state' && m.state.teams[0]?.totalScore === 15);
    expect(tv.state.teams[0].totalScore).toBe(15);
    display.client.close();
  });

  it('an invalid action returns a clear error and does not change state', async () => {
    const s = await newSession();
    const ctrl = await ControllerDriver.connect(wsUrl, s.sessionId, s.controllerKey);
    const before = ctrl.state.revision;
    const ack = await ctrl.action({ type: 'award_score', teamId: 'missing', delta: 5 });
    expect(ack.ok).toBe(false);
    expect(ack.error).toMatch(/Team not found/i);
    expect(ctrl.latest.revision).toBe(before);
    const ack2 = await ctrl.action({ type: 'start_game', gameId: 'does-not-exist' } as any);
    expect(ack2.ok).toBe(false);
    expect(ctrl.latest.game).toBeNull();
  });
});
