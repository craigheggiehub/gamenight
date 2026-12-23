import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { GameError } from '../src/server/engine/types';
import { act, ctrl, findTeamByName, makeEngine, pub, setupSession, CONTENT_DIR } from './helpers';
import { ContentStore } from '../src/server/content';
import { Store } from '../src/server/db';
import { SessionEngine } from '../src/server/engine/session';

describe('team management', () => {
  it('creates, renames, edits, reorders and deletes teams', () => {
    const { engine } = makeEngine();
    const { session } = engine.createSession({ format: 'teams' });
    for (const name of ['Team Legends', 'The Brainiacs', 'Quiz Wizards', 'The Underdogs']) {
      act(engine, session.id, { type: 'add_team', name });
    }
    let st = ctrl(engine, session.id).session;
    expect(st.teams.map((t) => t.name)).toEqual(['Team Legends', 'The Brainiacs', 'Quiz Wizards', 'The Underdogs']);
    expect(st.status).toBe('ready');

    const legends = findTeamByName(engine, session.id, 'Team Legends');
    act(engine, session.id, { type: 'update_team', teamId: legends, name: 'Legends', color: '#123456', icon: '◆' });
    st = ctrl(engine, session.id).session;
    const edited = st.teams.find((t) => t.id === legends)!;
    expect(edited.name).toBe('Legends');
    expect(edited.color).toBe('#123456');
    expect(edited.icon).toBe('◆');

    act(engine, session.id, { type: 'move_team', teamId: legends, direction: 'down' });
    st = ctrl(engine, session.id).session;
    expect(st.teams.map((t) => t.name).slice(0, 2)).toEqual(['The Brainiacs', 'Legends']);

    act(engine, session.id, { type: 'delete_team', teamId: legends });
    st = ctrl(engine, session.id).session;
    expect(st.teams.map((t) => t.name)).toEqual(['The Brainiacs', 'Quiz Wizards', 'The Underdogs']);
    expect(st.teams.map((t) => t.order)).toEqual([0, 1, 2]);
  });

  it('supports more than four teams', () => {
    const { engine } = makeEngine();
    const { session } = engine.createSession({ format: 'teams' });
    for (let i = 1; i <= 10; i++) act(engine, session.id, { type: 'add_team', name: `Team ${i}` });
    expect(ctrl(engine, session.id).session.teams).toHaveLength(10);
  });

  it('rejects duplicate and empty team names', () => {
    const { engine } = makeEngine();
    const { session } = engine.createSession({ format: 'teams' });
    act(engine, session.id, { type: 'add_team', name: 'Legends' });
    expect(() => act(engine, session.id, { type: 'add_team', name: 'legends' })).toThrow(/already exists/i);
    const tid = ctrl(engine, session.id).session.teams[0].id;
    expect(() => act(engine, session.id, { type: 'update_team', teamId: tid, name: '  ' })).toThrow(/cannot be empty/i);
  });

  it('adds players, assigns them to teams, moves them and removes them', () => {
    const { engine } = makeEngine();
    const { session } = engine.createSession({ format: 'teams' });
    act(engine, session.id, { type: 'add_team', name: 'Team Legends' });
    act(engine, session.id, { type: 'add_team', name: 'Quiz Wizards' });
    const [legends, wizards] = ctrl(engine, session.id).session.teams.map((t) => t.id);
    act(engine, session.id, { type: 'add_player', name: 'Craig', teamId: legends });
    act(engine, session.id, { type: 'add_player', name: 'Sarah', teamId: legends });
    act(engine, session.id, { type: 'add_player', name: 'Emma', teamId: wizards });
    act(engine, session.id, { type: 'add_player', name: 'Unassigned' });
    let st = ctrl(engine, session.id).session;
    expect(st.teams.find((t) => t.id === legends)!.playerIds).toHaveLength(2);
    expect(st.teams.find((t) => t.id === wizards)!.playerIds).toHaveLength(1);
    expect(st.players.find((p) => p.name === 'Unassigned')!.teamId).toBeNull();

    const sarah = st.players.find((p) => p.name === 'Sarah')!;
    act(engine, session.id, { type: 'update_player', playerId: sarah.id, name: 'Sarah B', teamId: wizards });
    st = ctrl(engine, session.id).session;
    expect(st.teams.find((t) => t.id === legends)!.playerIds).not.toContain(sarah.id);
    expect(st.teams.find((t) => t.id === wizards)!.playerIds).toContain(sarah.id);
    expect(st.players.find((p) => p.id === sarah.id)!.name).toBe('Sarah B');

    act(engine, session.id, { type: 'remove_player', playerId: sarah.id });
    st = ctrl(engine, session.id).session;
    expect(st.players.find((p) => p.id === sarah.id)).toBeUndefined();
    expect(st.teams.find((t) => t.id === wizards)!.playerIds).not.toContain(sarah.id);

    expect(() => act(engine, session.id, { type: 'add_player', name: 'Craig' })).toThrow(/already exists/i);
    expect(() => act(engine, session.id, { type: 'add_player', name: 'Ghost', teamId: 'nope' })).toThrow(/does not exist/i);
  });

  it('unassigns players when their team is deleted', () => {
    const { engine } = makeEngine();
    const { sessionId } = setupSession(engine, { teams: ['Alpha', 'Beta'], playersPerTeam: 1 });
    act(engine, sessionId, { type: 'delete_team', teamId: findTeamByName(engine, sessionId, 'Alpha') });
    const st = ctrl(engine, sessionId).session;
    expect(st.players.find((p) => p.name === 'Alpha P1')!.teamId).toBeNull();
  });
});

describe('scoring engine', () => {
  it('awards, deducts, undoes and keeps an auditable history', () => {
    const { engine } = makeEngine();
    const { sessionId } = setupSession(engine);
    const alpha = findTeamByName(engine, sessionId, 'Alpha');
    const beta = findTeamByName(engine, sessionId, 'Beta');
    act(engine, sessionId, { type: 'award_score', teamId: alpha, delta: 10, reason: 'Quiz Night' });
    act(engine, sessionId, { type: 'award_score', teamId: beta, delta: 5, reason: 'Sound Effects Charades' });
    act(engine, sessionId, { type: 'award_score', teamId: alpha, delta: -5, reason: 'Host correction' });
    let st = ctrl(engine, sessionId);
    expect(st.session.teams.find((t) => t.id === alpha)!.totalScore).toBe(5);
    expect(st.session.teams.find((t) => t.id === beta)!.totalScore).toBe(5);
    expect(st.session.scoreEvents.map((e) => `${e.delta}:${e.kind}`)).toEqual(['10:award', '5:award', '-5:deduct']);

    act(engine, sessionId, { type: 'undo_score' });
    st = ctrl(engine, sessionId);
    expect(st.session.teams.find((t) => t.id === alpha)!.totalScore).toBe(10);
    const undo = st.session.scoreEvents.at(-1)!;
    expect(undo.kind).toBe('undo');
    expect(undo.delta).toBe(5);
    expect(undo.undoOf).toBe(st.session.scoreEvents[2].id);
    expect(st.session.scoreEvents[2].undone).toBe(true);

    act(engine, sessionId, { type: 'undo_score' });
    st = ctrl(engine, sessionId);
    expect(st.session.teams.find((t) => t.id === beta)!.totalScore).toBe(0);
    expect(st.session.teams.find((t) => t.id === alpha)!.totalScore).toBe(10);

    act(engine, sessionId, { type: 'undo_score' });
    st = ctrl(engine, sessionId);
    expect(st.session.teams.find((t) => t.id === alpha)!.totalScore).toBe(0);
    expect(() => act(engine, sessionId, { type: 'undo_score' })).toThrow(/no score change/i);
  });

  it('rejects invalid scores and unknown teams', () => {
    const { engine } = makeEngine();
    const { sessionId } = setupSession(engine, { teams: ['Alpha'], playersPerTeam: 0 });
    const alpha = findTeamByName(engine, sessionId, 'Alpha');
    expect(() => act(engine, sessionId, { type: 'award_score', teamId: alpha, delta: 0 })).toThrow(GameError);
    expect(() => act(engine, sessionId, { type: 'award_score', teamId: alpha, delta: 5000 })).toThrow(GameError);
    expect(() => act(engine, sessionId, { type: 'award_score', teamId: alpha, delta: 2.5 })).toThrow(GameError);
    expect(() => act(engine, sessionId, { type: 'award_score', teamId: 'missing', delta: 5 })).toThrow(/not found/i);
  });

  it('ignores duplicate action ids so a double tap cannot award twice', () => {
    const { engine } = makeEngine();
    const { sessionId } = setupSession(engine, { teams: ['Alpha'], playersPerTeam: 0 });
    const alpha = findTeamByName(engine, sessionId, 'Alpha');
    act(engine, sessionId, { type: 'award_score', teamId: alpha, delta: 10 }, 'action-1');
    act(engine, sessionId, { type: 'award_score', teamId: alpha, delta: 10 }, 'action-1');
    act(engine, sessionId, { type: 'award_score', teamId: alpha, delta: 10 }, 'action-1');
    const st = ctrl(engine, sessionId);
    expect(st.session.teams.find((t) => t.id === alpha)!.totalScore).toBe(10);
    expect(st.session.scoreEvents).toHaveLength(1);
  });

  it('calculates positions with ties', () => {
    const { engine } = makeEngine();
    const { sessionId } = setupSession(engine, { teams: ['Alpha', 'Beta', 'Gamma', 'Delta'], playersPerTeam: 0 });
    act(engine, sessionId, { type: 'award_score', teamId: findTeamByName(engine, sessionId, 'Alpha'), delta: 20 });
    act(engine, sessionId, { type: 'award_score', teamId: findTeamByName(engine, sessionId, 'Beta'), delta: 20 });
    act(engine, sessionId, { type: 'award_score', teamId: findTeamByName(engine, sessionId, 'Gamma'), delta: 10 });
    const p = pub(engine, sessionId);
    expect(p.teams.map((t) => `${t.name}:${t.position}`)).toEqual(['Alpha:1', 'Beta:1', 'Gamma:3', 'Delta:4']);
  });

  it('resets scores and history only when asked', () => {
    const { engine } = makeEngine();
    const { sessionId } = setupSession(engine, { teams: ['Alpha'], playersPerTeam: 0 });
    const alpha = findTeamByName(engine, sessionId, 'Alpha');
    act(engine, sessionId, { type: 'award_score', teamId: alpha, delta: 15 });
    act(engine, sessionId, { type: 'reset_scores' });
    const st = ctrl(engine, sessionId);
    expect(st.session.teams[0].totalScore).toBe(0);
    expect(st.session.teams[0].championshipScore).toBe(0);
    expect(st.session.scoreEvents).toHaveLength(0);
  });
});

describe('persistence and session recovery', () => {
  it('restores teams, players and scores after a server restart', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gn-test-'));
    const dbPath = path.join(dir, 'night.db');
    let content = new ContentStore();
    content.loadFromDir(CONTENT_DIR);
    let store = new Store(dbPath);
    let engine = new SessionEngine({ store, content });
    const { session, controllerKey } = engine.createSession({ format: 'teams', name: 'Persisted Night' });
    for (const name of ['Legends', 'Brainiacs', 'Wizards', 'Underdogs']) act(engine, session.id, { type: 'add_team', name });
    const st0 = ctrl(engine, session.id).session;
    const legends = st0.teams[0].id;
    act(engine, session.id, { type: 'add_player', name: 'Craig', teamId: legends });
    act(engine, session.id, { type: 'award_score', teamId: st0.teams[0].id, delta: 10, reason: 'Quiz Night' });
    act(engine, session.id, { type: 'award_score', teamId: st0.teams[1].id, delta: 5, reason: 'Charades' });
    act(engine, session.id, { type: 'award_score', teamId: st0.teams[2].id, delta: -2, reason: 'Correction' });
    engine.dispose();
    store.close();

    // New process, same database file.
    content = new ContentStore();
    content.loadFromDir(CONTENT_DIR);
    store = new Store(dbPath);
    engine = new SessionEngine({ store, content });
    expect(engine.verifyController(session.id, controllerKey)).not.toBeNull();
    const st = ctrl(engine, session.id);
    expect(st.session.teams.map((t) => t.name)).toEqual(['Legends', 'Brainiacs', 'Wizards', 'Underdogs']);
    expect(st.session.players.map((p) => p.name)).toEqual(['Craig']);
    expect(st.session.teams.map((t) => t.totalScore)).toEqual([10, 5, -2, 0]);
    expect(st.session.scoreEvents).toHaveLength(3);
    expect(pub(engine, session.id).teams[0].totalScore).toBe(10);

    // The session is still usable after recovery.
    act(engine, session.id, { type: 'award_score', teamId: legends, delta: 5 });
    expect(ctrl(engine, session.id).session.teams[0].totalScore).toBe(15);
    engine.dispose();
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('rejects a wrong controller key and allows secure transfer with a recovery code', () => {
    const { engine } = makeEngine();
    const { session, controllerKey } = engine.createSession({ format: 'teams' });
    expect(engine.verifyController(session.id, 'wrong-key-wrong-key-wrong-key')).toBeNull();
    expect(engine.verifyController(session.id, controllerKey)).not.toBeNull();

    act(engine, session.id, { type: 'create_recovery' });
    const code = ctrl(engine, session.id).session.recovery!.code;
    expect(code).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(engine.recoverController('AAAA-AAAA')).toBeNull();
    const recovered = engine.recoverController(code)!;
    expect(recovered).not.toBeNull();
    expect(recovered.controllerKey).not.toBe(controllerKey);
    expect(engine.verifyController(session.id, recovered.controllerKey)).not.toBeNull();
    expect(engine.verifyController(session.id, controllerKey)).toBeNull();
    // Recovery codes are one-time.
    expect(engine.recoverController(code)).toBeNull();
  });

  it('expired recovery codes are rejected', () => {
    let now = 1_000_000;
    const { engine } = makeEngine({ now: () => now });
    const { session } = engine.createSession({ format: 'teams' });
    act(engine, session.id, { type: 'create_recovery' });
    const code = ctrl(engine, session.id).session.recovery!.code;
    now += 25 * 60 * 60 * 1000;
    expect(engine.recoverController(code)).toBeNull();
    expect(ctrl(engine, session.id).session.recovery).toBeNull();
  });
});
