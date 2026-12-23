import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContentStore } from '../src/server/content';
import { Store } from '../src/server/db';
import { SessionEngine } from '../src/server/engine/session';
import { act, ctrl, gact, makeEngine, pub, setupSession, CONTENT_DIR } from './helpers';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-23T20:00:00.000Z'));
});

afterEach(() => {
  vi.useRealTimers();
});

function startQuiz(engine: SessionEngine, sessionId: string, timerSeconds = 30, formats = ['multiple-choice'], playMode?: 'controller' | 'all-playing') {
  if (playMode) act(engine, sessionId, { type: 'update_settings', settings: { playMode } });
  act(engine, sessionId, { type: 'start_game', gameId: 'quiz-night', config: { rounds: 1, formats, timerSeconds } });
  gact(engine, sessionId, { type: 'start' });
}

describe('server-authoritative timers', () => {
  it('All Playing: expires on time, closes answers, reveals the answer and waits for assignment', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine, { teams: ['Alpha', 'Beta'], playersPerTeam: 0 });
    startQuiz(engine, fx.sessionId, 30, ['multiple-choice'], 'all-playing');
    const started = ctrl(engine, fx.sessionId);
    expect(started.game!.timer.status).toBe('running');
    expect(started.game!.timer.endsAt! - started.game!.timer.startedAt!).toBe(30000);
    const active = started.game!.activeTeamId!;
    expect((started.game!.view as any).secret.correctAnswer).toBeUndefined();

    vi.advanceTimersByTime(10_000);
    let c = ctrl(engine, fx.sessionId);
    expect(c.game!.phase).toBe('question');
    expect(c.game!.timer.status).toBe('running');

    vi.advanceTimersByTime(20_010);
    c = ctrl(engine, fx.sessionId);
    expect(c.game!.phase).toBe('revealed');
    expect(c.game!.timer.status).toBe('expired');
    expect((c.game!.view as any).revealed).toBe(true);
    expect((c.game!.view as any).awaitingAssignment).toBe(true);
    expect((c.game!.view as any).scored).toBe(false);
    expect((c.game!.view as any).skipped).toBe(false);
    expect(c.session.teams.find((t) => t.id === active)!.totalScore).toBe(0);
    expect((pub(engine, fx.sessionId).game!.view as any).revealed).toBe(true);
    const correct = (c.game!.view as any).correctAnswer;

    // Late answers are rejected after expiry. In All Playing the host assigns points (or closes the question).
    expect(() => gact(engine, fx.sessionId, { type: 'answer', choice: correct })).toThrow(/closed/i);
    expect(() => gact(engine, fx.sessionId, { type: 'verdict', result: 'correct' })).toThrow(/assign|no one/i);
    gact(engine, fx.sessionId, { type: 'no_answer' });
    c = ctrl(engine, fx.sessionId);
    expect((c.game!.view as any).skipped).toBe(true);
    expect((c.game!.view as any).scored).toBe(true);
    expect(() => gact(engine, fx.sessionId, { type: 'verdict', result: 'correct' })).toThrow(/skipped/i);

    // Refreshing or re-reading state does not reset the expired timer or restart it.
    const endsAt = c.game!.timer.endsAt;
    const revision = c.revision;
    vi.advanceTimersByTime(60_000);
    const again = ctrl(engine, fx.sessionId);
    const refreshed = pub(engine, fx.sessionId);
    expect(again.game!.phase).toBe('revealed');
    expect(again.game!.timer.status).toBe('expired');
    expect(again.game!.timer.endsAt).toBe(endsAt);
    expect(again.revision).toBe(revision);
    expect(refreshed.game!.timer.status).toBe('expired');
  });

  it('pause stops the countdown, resume continues it and extend adds only the requested time', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine, { teams: ['Alpha', 'Beta'], playersPerTeam: 0 });
    startQuiz(engine, fx.sessionId, 30, ['multiple-choice'], 'all-playing');
    const startEndsAt = ctrl(engine, fx.sessionId).game!.timer.endsAt!;

    vi.advanceTimersByTime(10_000);
    gact(engine, fx.sessionId, { type: 'pause_timer' });
    let t = ctrl(engine, fx.sessionId).game!.timer;
    expect(t.status).toBe('paused');
    expect(t.remainingMs).toBe(20_000);

    // Time passes while paused: the timer must not expire and remaining time must not change.
    vi.advanceTimersByTime(120_000);
    let c = ctrl(engine, fx.sessionId);
    expect(c.game!.phase).toBe('question');
    expect(c.game!.timer.status).toBe('paused');
    expect(c.game!.timer.remainingMs).toBe(20_000);
    expect(c.game!.timer.endsAt).toBeUndefined();

    gact(engine, fx.sessionId, { type: 'extend_timer', seconds: 15 });
    t = ctrl(engine, fx.sessionId).game!.timer;
    expect(t.status).toBe('paused');
    expect(t.remainingMs).toBe(35_000);

    const pausedAt = Date.now();
    gact(engine, fx.sessionId, { type: 'resume_timer' });
    t = ctrl(engine, fx.sessionId).game!.timer;
    expect(t.status).toBe('running');
    expect(t.endsAt! - pausedAt).toBe(35_000);
    // The original deadline plus the pause gap and the extension: 10s elapsed, 35s remaining.
    expect(t.endsAt! - startEndsAt).toBe(120_000 + 15_000);

    vi.advanceTimersByTime(34_000);
    expect(ctrl(engine, fx.sessionId).game!.phase).toBe('question');
    vi.advanceTimersByTime(1_100);
    c = ctrl(engine, fx.sessionId);
    expect(c.game!.phase).toBe('revealed');
    expect(c.game!.timer.status).toBe('expired');
  });

  it('rejects invalid timer actions', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine, { teams: ['Alpha', 'Beta'], playersPerTeam: 0 });
    startQuiz(engine, fx.sessionId, 30);
    expect(() => gact(engine, fx.sessionId, { type: 'resume_timer' })).toThrow(/not paused/i);
    expect(() => gact(engine, fx.sessionId, { type: 'extend_timer', seconds: 0 })).toThrow(/1 to 300/i);
    gact(engine, fx.sessionId, { type: 'pause_timer' });
    expect(() => gact(engine, fx.sessionId, { type: 'pause_timer' })).toThrow(/No timer/i);
  });

  it('fairly rotates turns across teams with rotating order', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine);
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'quiz-night', config: { rounds: 8, formats: ['multiple-choice'], timerSeconds: 30 } });
    gact(engine, fx.sessionId, { type: 'start' });
    const order: string[] = [];
    for (let i = 0; i < 8; i++) {
      const c = ctrl(engine, fx.sessionId);
      order.push(c.game!.activeTeamId!);
      gact(engine, fx.sessionId, { type: 'reveal', skip: true });
      gact(engine, fx.sessionId, { type: 'next' });
    }
    // Each team appears exactly twice, in a repeating cycle.
    const counts: Record<string, number> = {};
    for (const id of order) counts[id] = (counts[id] ?? 0) + 1;
    expect(Object.values(counts)).toEqual([2, 2, 2, 2]);
    expect(order.slice(4)).toEqual(order.slice(0, 4));
    expect(new Set(order.slice(0, 4)).size).toBe(4);
    expect(ctrl(engine, fx.sessionId).game!.phase).toBe('game_complete');
  });

  it('expires charades timers automatically, advances telephone actors on time and closes 5 Second Challenge', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine, { teams: ['Alpha', 'Beta'], playersPerTeam: 2 });
    // Reverse charades
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'reverse-charades', config: { rounds: 1, timerSeconds: 20 } });
    gact(engine, fx.sessionId, { type: 'start' });
    gact(engine, fx.sessionId, { type: 'open_prompt' });
    gact(engine, fx.sessionId, { type: 'close_prompt' });
    gact(engine, fx.sessionId, { type: 'begin_turn' });
    gact(engine, fx.sessionId, { type: 'correct' });
    vi.advanceTimersByTime(20_010);
    let c = ctrl(engine, fx.sessionId);
    expect(c.game!.phase).toBe('result');
    expect((c.game!.view as any).points).toBe(1);
    act(engine, fx.sessionId, { type: 'abort_game' });

    // Telephone charades: acting turns advance by themselves when time runs out.
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'telephone-charades', config: { rounds: 1, timerSeconds: 10, finalGuessSeconds: 10 } });
    gact(engine, fx.sessionId, { type: 'start' });
    gact(engine, fx.sessionId, { type: 'open_prompt' });
    gact(engine, fx.sessionId, { type: 'close_prompt' });
    expect((pub(engine, fx.sessionId).game!.view as any).actorIndex).toBe(0);
    vi.advanceTimersByTime(10_010);
    expect((pub(engine, fx.sessionId).game!.view as any).actorIndex).toBe(1);
    vi.advanceTimersByTime(10_010);
    expect((pub(engine, fx.sessionId).game!.view as any).actorIndex).toBe(2);
    vi.advanceTimersByTime(10_010);
    expect(pub(engine, fx.sessionId).game!.phase).toBe('final_guess');
    vi.advanceTimersByTime(10_010);
    expect(pub(engine, fx.sessionId).game!.phase).toBe('result');
    act(engine, fx.sessionId, { type: 'abort_game' });

    // 5 Second Challenge: a short reading pause runs first, then the 5 second answer timer, then the host judges.
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'five-second-challenge', config: { rounds: 1 } });
    gact(engine, fx.sessionId, { type: 'start' });
    gact(engine, fx.sessionId, { type: 'begin' });
    c = ctrl(engine, fx.sessionId);
    expect(c.game!.phase).toBe('reading');
    expect(c.game!.timer.durationMs).toBe(2000);
    expect(c.game!.timer.label).toBe('Reading time');
    expect((pub(engine, fx.sessionId).game!.view as any).stage).toBe('reading');
    expect((pub(engine, fx.sessionId).game!.view as any).prompt).toBeTruthy();
    vi.advanceTimersByTime(2_010);
    c = ctrl(engine, fx.sessionId);
    expect(c.game!.phase).toBe('playing');
    expect(c.game!.timer.durationMs).toBe(5000);
    expect(c.game!.timer.status).toBe('running');
    vi.advanceTimersByTime(5_010);
    c = ctrl(engine, fx.sessionId);
    expect(c.game!.phase).toBe('result');
    expect(c.game!.timer.status).toBe('expired');
    expect((c.game!.view as any).judged).toBe(false);
    gact(engine, fx.sessionId, { type: 'judge', success: true });
    expect(c.session.teams.reduce((sum, t) => sum + t.totalScore, 0) + 2).toBe(
      ctrl(engine, fx.sessionId).session.teams.reduce((sum, t) => sum + t.totalScore, 0),
    );
  });

  it('gives 5 Second Challenge a 3 second reading pause when a child is playing', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine, { teams: ['Alpha', 'Beta'], playersPerTeam: 1 });
    act(engine, fx.sessionId, { type: 'update_player', playerId: fx.playerIds[0], kind: 'child', ageGroup: '8-10' });
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'five-second-challenge', config: { rounds: 1 } });
    gact(engine, fx.sessionId, { type: 'start' });
    gact(engine, fx.sessionId, { type: 'begin' });
    let c = ctrl(engine, fx.sessionId);
    expect(c.game!.phase).toBe('reading');
    expect(c.game!.timer.durationMs).toBe(3000);
    vi.advanceTimersByTime(2_500);
    expect(ctrl(engine, fx.sessionId).game!.phase).toBe('reading');
    vi.advanceTimersByTime(600);
    c = ctrl(engine, fx.sessionId);
    expect(c.game!.phase).toBe('playing');
    expect(c.game!.timer.durationMs).toBe(5000);
  });

  it('human sculptures prep timer moves to the guessing timer automatically', () => {
    const { engine } = makeEngine();
    const fx = setupSession(engine, { teams: ['Alpha', 'Beta', 'Gamma'], playersPerTeam: 0 });
    act(engine, fx.sessionId, { type: 'start_game', gameId: 'human-sculptures', config: { rounds: 1, prepSeconds: 15, guessSeconds: 15 } });
    gact(engine, fx.sessionId, { type: 'start' });
    gact(engine, fx.sessionId, { type: 'open_prompt' });
    gact(engine, fx.sessionId, { type: 'close_prompt' });
    gact(engine, fx.sessionId, { type: 'begin_turn' });
    expect(ctrl(engine, fx.sessionId).game!.phase).toBe('prep');
    vi.advanceTimersByTime(15_010);
    let c = ctrl(engine, fx.sessionId);
    expect(c.game!.phase).toBe('guess');
    expect(c.game!.timer.status).toBe('running');
    vi.advanceTimersByTime(15_010);
    c = ctrl(engine, fx.sessionId);
    expect(c.game!.phase).toBe('result');
    expect((c.game!.view as any).points).toBe(0);
  });

  it('keeps counting down a persisted timer across a server restart without granting extra time', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gn-timer-'));
    const dbPath = path.join(dir, 'night.db');
    const content = new ContentStore();
    content.loadFromDir(CONTENT_DIR);
    let store = new Store(dbPath);
    let engine = new SessionEngine({ store, content });
    const fx = setupSession(engine, { teams: ['Alpha', 'Beta'], playersPerTeam: 0 });
    startQuiz(engine, fx.sessionId, 30, ['multiple-choice'], 'all-playing');
    const endsAt = ctrl(engine, fx.sessionId).game!.timer.endsAt!;
    vi.advanceTimersByTime(12_000);
    engine.dispose();
    store.close(); // simulate the server process stopping

    vi.advanceTimersByTime(5_000); // downtime

    store = new Store(dbPath);
    engine = new SessionEngine({ store, content });
    const reloaded = engine.get(fx.sessionId)!;
    expect(reloaded.game!.timer.endsAt).toBe(endsAt);
    expect(engine.verifyController(fx.sessionId, fx.controllerKey)).not.toBeNull();
    vi.advanceTimersByTime(13_100); // 12 + 5 + 13.1 = 30.1 seconds total
    const c = ctrl(engine, fx.sessionId);
    expect(c.game!.phase).toBe('revealed');
    expect(c.game!.timer.status).toBe('expired');
    expect((c.game!.view as any).revealed).toBe(true);
    expect((c.game!.view as any).awaitingAssignment).toBe(true);
    engine.dispose();
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
