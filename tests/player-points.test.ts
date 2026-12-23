import { describe, expect, it } from 'vitest';
import { GameError } from '../src/server/engine/types';
import { act, ctrl, findTeamByName, makeEngine, pub, setupSession } from './helpers';

describe('player points and leaderboards', () => {
  it('awards personal player points without changing team scores', () => {
    const { engine } = makeEngine();
    const { sessionId, playerIds, teamIds } = setupSession(engine, { teams: ['Alpha', 'Beta'], playersPerTeam: 2 });
    const [alphaP1, alphaP2, betaP1] = playerIds;

    act(engine, sessionId, { type: 'award_player_score', playerId: alphaP1, delta: 5, reason: 'Best answer' });
    act(engine, sessionId, { type: 'award_player_score', playerId: betaP1, delta: 5, reason: 'Star actor' });
    act(engine, sessionId, { type: 'award_player_score', playerId: alphaP2, delta: -2, reason: 'Lost a point' });

    const st = ctrl(engine, sessionId);
    expect(st.session.teams.every((t) => t.totalScore === 0 && t.championshipScore === 0)).toBe(true);
    expect(st.session.players.find((p) => p.id === alphaP1)!.points).toBe(5);
    expect(st.session.players.find((p) => p.id === betaP1)!.points).toBe(5);
    expect(st.session.players.find((p) => p.id === alphaP2)!.points).toBe(-2);

    const events = st.session.scoreEvents;
    expect(events.map((e) => `${e.kind}:${e.playerId ? 'player' : 'team'}`)).toEqual([
      'player_award:player',
      'player_award:player',
      'player_deduct:player',
    ]);
    expect(events.every((e) => e.teamId === '' || teamIds.includes(e.teamId))).toBe(true);

    // A normal team award still works and does not touch player points.
    const alpha = findTeamByName(engine, sessionId, 'Alpha');
    act(engine, sessionId, { type: 'award_score', teamId: alpha, delta: 10 });
    const after = ctrl(engine, sessionId);
    expect(after.session.teams.find((t) => t.id === alpha)!.totalScore).toBe(10);
    expect(after.session.players.find((p) => p.id === alphaP1)!.points).toBe(5);
  });

  it('publishes a ranked player leaderboard to TV and player phones', () => {
    const { engine } = makeEngine();
    const { sessionId, playerIds } = setupSession(engine, { teams: ['Alpha', 'Beta'], playersPerTeam: 2 });
    const [alphaP1, alphaP2, betaP1] = playerIds;
    act(engine, sessionId, { type: 'award_player_score', playerId: alphaP1, delta: 7 });
    act(engine, sessionId, { type: 'award_player_score', playerId: betaP1, delta: 7 });
    act(engine, sessionId, { type: 'award_player_score', playerId: alphaP2, delta: 3 });

    const publicState = pub(engine, sessionId);
    expect(publicState.players.map((p) => `${p.name}:${p.position}:${p.points}`)).toEqual([
      'Alpha P1:1:7',
      'Beta P1:1:7',
      'Alpha P2:3:3',
      'Beta P2:4:0',
    ]);
    expect(publicState.players[0]).toMatchObject({ teamName: 'Alpha', teamColor: expect.any(String), kind: 'adult' });

    const mine = engine.buildPlayerState(engine.get(sessionId)!, betaP1)!;
    expect(mine.points).toBe(7);
    expect(mine.players.map((p) => p.name)).toEqual(['Alpha P1', 'Beta P1', 'Alpha P2', 'Beta P2']);
    expect(mine.players.find((p) => p.id === betaP1)).toMatchObject({ points: 7, position: 1, teamName: 'Beta' });

    // The TV state still never leaks the private score history.
    expect(JSON.stringify(publicState)).not.toContain('scoreEvents');
  });

  it('undos the last team or player change and clears player points on reset', () => {
    const { engine } = makeEngine();
    const { sessionId, playerIds } = setupSession(engine, { teams: ['Alpha'], playersPerTeam: 2 });
    const [p1, p2] = playerIds;
    const alpha = findTeamByName(engine, sessionId, 'Alpha');

    act(engine, sessionId, { type: 'award_player_score', playerId: p1, delta: 5 });
    act(engine, sessionId, { type: 'award_player_score', playerId: p2, delta: -2 });
    act(engine, sessionId, { type: 'award_score', teamId: alpha, delta: 10 });

    act(engine, sessionId, { type: 'undo_score' });
    let st = ctrl(engine, sessionId);
    expect(st.session.teams.find((t) => t.id === alpha)!.totalScore).toBe(0);
    expect(st.session.players.find((p) => p.id === p2)!.points).toBe(-2);

    act(engine, sessionId, { type: 'undo_score' });
    st = ctrl(engine, sessionId);
    expect(st.session.players.find((p) => p.id === p2)!.points).toBe(0);
    expect(st.session.players.find((p) => p.id === p1)!.points).toBe(5);

    act(engine, sessionId, { type: 'undo_score' });
    st = ctrl(engine, sessionId);
    expect(st.session.players.find((p) => p.id === p1)!.points).toBe(0);
    expect(() => act(engine, sessionId, { type: 'undo_score' })).toThrow(/no score change/i);

    act(engine, sessionId, { type: 'award_player_score', playerId: p1, delta: 9 });
    act(engine, sessionId, { type: 'reset_scores' });
    st = ctrl(engine, sessionId);
    expect(st.session.players.every((p) => p.points === 0)).toBe(true);
    expect(pub(engine, sessionId).players.every((p) => p.points === 0)).toBe(true);
  });

  it('rejects invalid player awards', () => {
    const { engine } = makeEngine();
    const { sessionId, playerIds } = setupSession(engine, { teams: ['Alpha'], playersPerTeam: 1 });
    expect(() => act(engine, sessionId, { type: 'award_player_score', playerId: 'missing', delta: 2 })).toThrow(/not found/i);
    expect(() => act(engine, sessionId, { type: 'award_player_score', playerId: playerIds[0], delta: 0 })).toThrow(GameError);
    expect(() => act(engine, sessionId, { type: 'award_player_score', playerId: playerIds[0], delta: 2.5 })).toThrow(GameError);
    expect(() => act(engine, sessionId, { type: 'award_player_score', playerId: playerIds[0], delta: 2000 })).toThrow(GameError);
  });
});
