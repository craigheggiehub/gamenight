import path from 'node:path';
import { ContentStore } from '../src/server/content';
import { Store } from '../src/server/db';
import { SessionEngine } from '../src/server/engine/session';
import type { Action, ControllerState, GameAction, PublicState } from '../src/shared/types';

export const CONTENT_DIR = path.resolve(process.cwd(), 'content');

export function seededRng(seed = 1): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function makeEngine(opts: { rng?: () => number; items?: any[]; dbPath?: string; now?: () => number } = {}) {
  const content = new ContentStore();
  if (opts.items) content.loadItems(opts.items);
  else content.loadFromDir(CONTENT_DIR);
  const store = new Store(opts.dbPath ?? ':memory:');
  const engine = new SessionEngine({ store, content, rng: opts.rng ?? seededRng(7), now: opts.now });
  return { engine, store, content };
}

export function act(engine: SessionEngine, sessionId: string, action: Action, actionId?: string): void {
  engine.applyAction(sessionId, action, 'controller', actionId);
}

export function gact(engine: SessionEngine, sessionId: string, action: GameAction, actionId?: string): void {
  engine.applyAction(sessionId, { type: 'game', action }, 'controller', actionId);
}

export function ctrl(engine: SessionEngine, sessionId: string): ControllerState {
  return engine.buildControllerState(engine.get(sessionId)!);
}

export function pub(engine: SessionEngine, sessionId: string): PublicState {
  return engine.buildPublicState(engine.get(sessionId)!);
}

export interface Fixture {
  sessionId: string;
  controllerKey: string;
  teamIds: string[];
  playerIds: string[];
  playerNames: string[];
}

/** Creates a session with four teams and two players per team. */
export function setupSession(engine: SessionEngine, opts: { teams?: string[]; playersPerTeam?: number } = {}): Fixture {
  const { session, controllerKey } = engine.createSession({ format: 'teams', name: 'Test Night' });
  const teamNames = opts.teams ?? ['Alpha', 'Beta', 'Gamma', 'Delta'];
  const teamIds: string[] = [];
  for (const name of teamNames) {
    act(engine, session.id, { type: 'add_team', name });
  }
  const state = ctrl(engine, session.id);
  for (const t of state.session.teams) teamIds.push(t.id);
  const playerIds: string[] = [];
  const playerNames: string[] = [];
  const per = opts.playersPerTeam ?? 2;
  for (const teamId of teamIds) {
    const t = state.session.teams.find((x) => x.id === teamId)!;
    for (let i = 0; i < per; i++) {
      const name = `${t.name} P${i + 1}`;
      act(engine, session.id, { type: 'add_player', name, teamId });
      const st = ctrl(engine, session.id);
      const p = st.session.players.find((x) => x.name === name)!;
      playerIds.push(p.id);
      playerNames.push(name);
    }
  }
  return { sessionId: session.id, controllerKey, teamIds, playerIds, playerNames };
}

export function findTeamByName(engine: SessionEngine, sessionId: string, name: string): string {
  const t = ctrl(engine, sessionId).session.teams.find((x) => x.name === name);
  if (!t) throw new Error(`Team ${name} not found`);
  return t.id;
}
