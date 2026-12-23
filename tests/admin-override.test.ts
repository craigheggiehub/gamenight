import { describe, expect, it } from 'vitest';
import { createApp } from '../src/server/app';
import { CONTENT_DIR, seededRng } from './helpers';

const ADMIN_KEY = 'test-admin-key';
const headers = { 'content-type': 'application/json', 'x-admin-key': ADMIN_KEY };

describe('content review overrides', () => {
  it('flags, hides and restores an item while keeping the other override flags', async () => {
    const adminApp = createApp({ dbPath: ':memory:', contentDir: CONTENT_DIR, serveStatic: false, adminKey: ADMIN_KEY, rng: seededRng(5) });
    const port = await adminApp.listen(0);
    const base = `http://127.0.0.1:${port}`;
    try {
      const before = await fetch(`${base}/api/admin/content`, { headers }).then((r) => r.json());
      const item = before.items[0] as { id: string; gameType: string };
      const countBefore = before.stats[item.gameType] as number;

      const flagged = await fetch(`${base}/api/admin/content/override`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ id: item.id, flagged: true, note: 'Flagged for review' }),
      });
      expect(flagged.status).toBe(200);

      const afterFlag = await fetch(`${base}/api/admin/content`, { headers }).then((r) => r.json());
      expect(afterFlag.items.some((i: { id: string }) => i.id === item.id)).toBe(true);
      expect(afterFlag.stats[item.gameType]).toBe(countBefore);
      expect(afterFlag.overrides).toContainEqual(expect.objectContaining({ id: item.id, flagged: true, deactivated: false, note: 'Flagged for review' }));

      const hidden = await fetch(`${base}/api/admin/content/override`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ id: item.id, deactivated: true }),
      });
      expect(hidden.status).toBe(200);

      const afterHide = await fetch(`${base}/api/admin/content`, { headers }).then((r) => r.json());
      expect(afterHide.items.some((i: { id: string }) => i.id === item.id)).toBe(false);
      expect(afterHide.deactivatedItems.some((i: { id: string }) => i.id === item.id)).toBe(true);
      expect(afterHide.stats[item.gameType]).toBe(countBefore - 1);
      expect(afterHide.overrides).toContainEqual(expect.objectContaining({ id: item.id, flagged: true, deactivated: true, note: 'Flagged for review' }));

      // Restoring a hidden item must work and keep the flag note.
      const restored = await fetch(`${base}/api/admin/content/override`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ id: item.id, deactivated: false }),
      });
      expect(restored.status).toBe(200);
      const afterRestore = await fetch(`${base}/api/admin/content`, { headers }).then((r) => r.json());
      expect(afterRestore.items.some((i: { id: string }) => i.id === item.id)).toBe(true);
      expect(afterRestore.deactivatedItems.some((i: { id: string }) => i.id === item.id)).toBe(false);
      expect(afterRestore.stats[item.gameType]).toBe(countBefore);
      expect(afterRestore.overrides).toContainEqual(expect.objectContaining({ id: item.id, flagged: true, deactivated: false }));
    } finally {
      await adminApp.close();
    }
  });
});
