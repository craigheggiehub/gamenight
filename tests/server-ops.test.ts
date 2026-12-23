import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/server/app';
import { CONTENT_DIR } from './helpers';

describe('server operations', () => {
  it('reports storage status, accepts HEAD, rate limits session creation and removes old sessions', async () => {
    let clock = Date.now();
    const staticDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gn-static-'));
    fs.writeFileSync(path.join(staticDir, 'index.html'), '<!doctype html><title>Game Night</title>');
    const gn = createApp({
      dbPath: ':memory:',
      contentDir: CONTENT_DIR,
      serveStatic: true,
      staticDir,
      now: () => clock,
    });
    const port = await gn.listen(0);
    const base = `http://127.0.0.1:${port}`;
    try {
      const health = await fetch(`${base}/api/health`).then((r) => r.json());
      expect(health.ok).toBe(true);
      expect(health.persistentStorage).toBe(false);
      expect(health).toHaveProperty('commit');

      const head = await fetch(`${base}/`, { method: 'HEAD' });
      expect(head.status).toBe(200);

      // The 31st session from one IP inside the window is rate limited.
      for (let i = 0; i < 30; i++) {
        const res = await fetch(`${base}/api/sessions`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ format: 'teams' }),
        });
        expect(res.status).toBe(201);
      }
      const limited = await fetch(`${base}/api/sessions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ format: 'teams' }),
      });
      expect(limited.status).toBe(429);
      expect((await limited.json()).error).toMatch(/Too many requests/i);

      // Inactive sessions are removed with their mirror rows after 24 hours.
      const ids = gn.store.listSessionIds();
      expect(ids.length).toBeGreaterThan(0);
      const id = ids[0];
      clock += 25 * 60 * 60 * 1000;
      expect(gn.engine.cleanupOldSessions()).toBeGreaterThan(0);
      expect(gn.store.loadSession(id)).toBeNull();
      expect(gn.store.listSessionIds()).toEqual([]);
    } finally {
      await gn.close();
      fs.rmSync(staticDir, { recursive: true, force: true });
    }
  });
});
