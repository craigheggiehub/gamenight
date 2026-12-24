import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { InternalSession } from './engine/types';
import type { ContentItem } from '../shared/types';
import type { ContentOverride } from './content';

export interface DeviceRecord {
  id: string;
  sessionId: string;
  role: 'display' | 'player';
  tokenHash: string;
  playerId: string | null;
  label: string | null;
  createdAt: number;
}

// Persistence layer. The live session document is stored as JSON (fast,
// atomic recovery) and mirrored into relational read tables for auditing.
export class Store {
  private db: DatabaseSync;

  constructor(filePath: string) {
    if (filePath !== ':memory:') {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
    }
    this.db = new DatabaseSync(filePath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.init();
  }

  private init(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        status TEXT NOT NULL,
        state_json TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS teams (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        name TEXT NOT NULL,
        color TEXT NOT NULL,
        icon TEXT NOT NULL,
        order_index INTEGER NOT NULL,
        total_score INTEGER NOT NULL,
        championship_score INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS players (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        name TEXT NOT NULL,
        team_id TEXT
      );
      CREATE TABLE IF NOT EXISTS score_events (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        seq INTEGER NOT NULL,
        team_id TEXT NOT NULL,
        delta INTEGER NOT NULL,
        kind TEXT NOT NULL,
        reason TEXT NOT NULL,
        game_id TEXT,
        game_instance_id TEXT,
        created_at INTEGER NOT NULL,
        undone INTEGER NOT NULL DEFAULT 0,
        undo_of TEXT
      );
      CREATE TABLE IF NOT EXISTS game_instances (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        game_id TEXT NOT NULL,
        started_at INTEGER NOT NULL,
        completed_at INTEGER,
        result_json TEXT
      );
      CREATE TABLE IF NOT EXISTS session_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id TEXT NOT NULL,
        revision INTEGER NOT NULL,
        type TEXT NOT NULL,
        actor_role TEXT NOT NULL,
        payload_json TEXT,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS devices (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        role TEXT NOT NULL,
        token_hash TEXT NOT NULL,
        player_id TEXT,
        label TEXT,
        created_at INTEGER NOT NULL,
        last_seen_at INTEGER
      );
      CREATE TABLE IF NOT EXISTS content_admin_items (
        id TEXT PRIMARY KEY,
        data_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS content_overrides (
        id TEXT PRIMARY KEY,
        deactivated INTEGER NOT NULL DEFAULT 0,
        flagged INTEGER NOT NULL DEFAULT 0,
        note TEXT,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS content_recent (
        item_id TEXT PRIMARY KEY,
        game_type TEXT NOT NULL,
        used_at INTEGER NOT NULL
      );
    `);
  }

  private tx<T>(fn: () => T): T {
    this.db.exec('BEGIN');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  saveSession(s: InternalSession): void {
    this.tx(() => {
      this.db
        .prepare(
          `INSERT INTO sessions (id, code, name, status, state_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET name = excluded.name, status = excluded.status,
             state_json = excluded.state_json, updated_at = excluded.updated_at`,
        )
        .run(s.id, s.code, s.name, s.status, JSON.stringify(s), s.createdAt, s.updatedAt);

      for (const table of ['teams', 'players', 'score_events', 'game_instances']) {
        this.db.prepare(`DELETE FROM ${table} WHERE session_id = ?`).run(s.id);
      }
      const teamStmt = this.db.prepare(
        `INSERT INTO teams (id, session_id, name, color, icon, order_index, total_score, championship_score) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const t of s.teams) teamStmt.run(t.id, s.id, t.name, t.color, t.icon, t.order, t.totalScore, t.championshipScore);
      const playerStmt = this.db.prepare(`INSERT INTO players (id, session_id, name, team_id) VALUES (?, ?, ?, ?)`);
      for (const p of s.players) playerStmt.run(p.id, s.id, p.name, p.teamId);
      const eventStmt = this.db.prepare(
        `INSERT INTO score_events (id, session_id, seq, team_id, delta, kind, reason, game_id, game_instance_id, created_at, undone, undo_of)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const e of s.scoreEvents) {
        eventStmt.run(e.id, s.id, e.seq, e.teamId, e.delta, e.kind, e.reason, e.gameId ?? null, e.gameInstanceId ?? null, e.createdAt, e.undone ? 1 : 0, e.undoOf ?? null);
      }
      const giStmt = this.db.prepare(
        `INSERT INTO game_instances (id, session_id, game_id, started_at, completed_at, result_json) VALUES (?, ?, ?, ?, ?, ?)`,
      );
      for (const h of s.gameHistory) {
        giStmt.run(h.instanceId, s.id, h.gameId, h.startedAt, h.completedAt, JSON.stringify(h.result));
      }
      if (s.game) {
        this.db
          .prepare(
            `INSERT OR REPLACE INTO game_instances (id, session_id, game_id, started_at, completed_at, result_json) VALUES (?, ?, ?, ?, ?, NULL)`,
          )
          .run(s.game.id, s.id, s.game.gameId, s.game.startedAt, s.game.completedAt ?? null);
      }
    });
  }

  loadSession(id: string): InternalSession | null {
    const row = this.db.prepare('SELECT state_json FROM sessions WHERE id = ?').get(id) as { state_json?: string } | undefined;
    if (!row?.state_json) return null;
    return JSON.parse(row.state_json) as InternalSession;
  }

  loadSessionByCode(code: string): InternalSession | null {
    const row = this.db.prepare('SELECT state_json FROM sessions WHERE code = ?').get(code) as { state_json?: string } | undefined;
    if (!row?.state_json) return null;
    return JSON.parse(row.state_json) as InternalSession;
  }

  listSessionIds(): string[] {
    const rows = this.db.prepare('SELECT id FROM sessions').all() as { id: string }[];
    return rows.map((r) => r.id);
  }

  /** Removes a session and all of its mirror rows. */
  deleteSession(id: string): void {
    this.tx(() => {
      this.db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
      for (const table of ['teams', 'players', 'score_events', 'game_instances', 'session_events', 'devices']) {
        this.db.prepare(`DELETE FROM ${table} WHERE session_id = ?`).run(id);
      }
    });
  }

  appendEvent(sessionId: string, revision: number, type: string, actorRole: string, payload: unknown, createdAt: number): void {
    this.db
      .prepare('INSERT INTO session_events (session_id, revision, type, actor_role, payload_json, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(sessionId, revision, type, actorRole, JSON.stringify(payload ?? null).slice(0, 2000), createdAt);
  }

  addDevice(rec: DeviceRecord): void {
    this.db
      .prepare('INSERT INTO devices (id, session_id, role, token_hash, player_id, label, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(rec.id, rec.sessionId, rec.role, rec.tokenHash, rec.playerId, rec.label, rec.createdAt, rec.createdAt);
  }

  findDeviceByToken(tokenHash: string): DeviceRecord | null {
    const row = this.db
      .prepare('SELECT id, session_id, role, token_hash, player_id, label, created_at FROM devices WHERE token_hash = ?')
      .get(tokenHash) as any;
    if (!row) return null;
    return {
      id: row.id,
      sessionId: row.session_id,
      role: row.role,
      tokenHash: row.token_hash,
      playerId: row.player_id,
      label: row.label,
      createdAt: row.created_at,
    };
  }

  touchDevice(id: string, now: number): void {
    this.db.prepare('UPDATE devices SET last_seen_at = ? WHERE id = ?').run(now, id);
  }

  deleteDevice(id: string): void {
    this.db.prepare('DELETE FROM devices WHERE id = ?').run(id);
  }

  // --- Content administration ---
  loadAdminContent(): { items: ContentItem[]; overrides: ContentOverride[] } {
    const items = (this.db.prepare('SELECT data_json FROM content_admin_items').all() as { data_json: string }[]).map(
      (r) => JSON.parse(r.data_json) as ContentItem,
    );
    const overrides = (this.db.prepare('SELECT id, deactivated, flagged, note, updated_at FROM content_overrides').all() as any[]).map((r) => ({
      id: r.id,
      deactivated: !!r.deactivated,
      flagged: !!r.flagged,
      note: r.note ?? undefined,
      updatedAt: r.updated_at,
    }));
    return { items, overrides };
  }

  saveAdminItem(item: ContentItem, now: number): void {
    this.db
      .prepare('INSERT INTO content_admin_items (id, data_json, updated_at) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at')
      .run(item.id, JSON.stringify(item), now);
  }

  saveOverride(o: ContentOverride): void {
    this.db
      .prepare(
        `INSERT INTO content_overrides (id, deactivated, flagged, note, updated_at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET deactivated = excluded.deactivated, flagged = excluded.flagged, note = excluded.note, updated_at = excluded.updated_at`,
      )
      .run(o.id, o.deactivated ? 1 : 0, o.flagged ? 1 : 0, o.note ?? null, o.updatedAt);
  }

  // --- Recently served content (across sessions) ---
  loadRecentContent(): Record<string, string[]> {
    const rows = this.db.prepare('SELECT game_type, item_id FROM content_recent ORDER BY used_at ASC').all() as { game_type: string; item_id: string }[];
    const out: Record<string, string[]> = {};
    for (const row of rows) {
      if (!out[row.game_type]) out[row.game_type] = [];
      out[row.game_type].push(row.item_id);
    }
    return out;
  }

  recordRecentContent(gameType: string, itemId: string, now: number): void {
    this.db
      .prepare(
        `INSERT INTO content_recent (item_id, game_type, used_at) VALUES (?, ?, ?)
         ON CONFLICT(item_id) DO UPDATE SET game_type = excluded.game_type, used_at = excluded.used_at`,
      )
      .run(itemId, gameType, now);
  }

  close(): void {
    this.db.close();
  }
}
