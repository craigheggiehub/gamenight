import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { WebSocketServer } from 'ws';
import { GAME_CATALOG } from '../shared/gameCatalog';
import type { GameLibraryEntry, GameLibraryResponse, PublicSessionInfo } from '../shared/protocol';
import type { ContentItem, GameplayFormat } from '../shared/types';
import { ContentStore, validateContentItem, validateContentItems } from './content';
import { Store } from './db';
import { SessionEngine } from './engine/session';
import { GameError } from './engine/types';
import { assertCatalogMatchesRegistry } from './games';
import { RealtimeHub } from './realtime';
import { cleanText, newId, newToken, sha256 } from './security';

export interface AppOptions {
  dbPath?: string;
  contentDir?: string;
  adminKey?: string;
  rng?: () => number;
  now?: () => number;
  serveStatic?: boolean;
  staticDir?: string;
}

export interface GameNightApp {
  app: express.Express;
  httpServer: http.Server;
  engine: SessionEngine;
  hub: RealtimeHub;
  store: Store;
  content: ContentStore;
  listen(port?: number, host?: string): Promise<number>;
  close(): Promise<void>;
}

function defaultContentDir(): string {
  return process.env.CONTENT_DIR || path.resolve(process.cwd(), 'content');
}

function isPersistentStorage(dbPath: string): boolean {
  if (dbPath === ':memory:') return false;
  const explicit = (process.env.GAME_NIGHT_PERSISTENT ?? '').trim().toLowerCase();
  if (['true', '1', 'yes'].includes(explicit)) return true;
  if (['false', '0', 'no'].includes(explicit)) return false;
  return true;
}

function createRateLimiter() {
  const buckets = new Map<string, { count: number; resetAt: number }>();
  const cleanup = () => {
    const now = Date.now();
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(key);
    }
  };
  const limit = (name: string, max: number, windowMs: number) => {
    return (req: Request, res: Response, next: NextFunction) => {
      const now = Date.now();
      const ip = req.ip || req.socket.remoteAddress || 'unknown';
      const key = `${name}:${ip}`;
      const bucket = buckets.get(key);
      if (!bucket || bucket.resetAt <= now) {
        buckets.set(key, { count: 1, resetAt: now + windowMs });
        next();
        return;
      }
      if (bucket.count >= max) {
        res.setHeader('Retry-After', String(Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))));
        res.status(429).json({ error: 'Too many requests. Wait a minute and try again.' });
        return;
      }
      bucket.count++;
      next();
    };
  };
  return { limit, cleanup, buckets };
}

function contentCountFor(content: ContentStore, contentTypes: string[]): number {
  const stats = content.stats();
  return contentTypes.reduce((sum, t) => sum + (stats[t] ?? 0), 0);
}

export function createApp(opts: AppOptions = {}): GameNightApp {
  assertCatalogMatchesRegistry();
  const content = new ContentStore();
  content.loadFromDir(opts.contentDir ?? defaultContentDir());
  const dbPath = opts.dbPath ?? ':memory:';
  const persistentStorage = isPersistentStorage(dbPath);
  const store = new Store(dbPath);
  const adminData = store.loadAdminContent();
  content.setAdminData(adminData.items, adminData.overrides);

  const engine = new SessionEngine({ store, content, rng: opts.rng, now: opts.now });
  // Re-arm timers and load any persisted sessions (session recovery after restart).
  for (const id of store.listSessionIds()) engine.get(id);
  engine.cleanupOldSessions();
  const sessionCleanupTimer = setInterval(() => {
    try {
      engine.cleanupOldSessions();
    } catch (err) {
      console.error('[cleanup] session cleanup failed', err);
    }
  }, 60 * 60 * 1000);
  sessionCleanupTimer.unref?.();
  const rateLimiter = createRateLimiter();
  const rateCleanupTimer = setInterval(() => rateLimiter.cleanup(), 10 * 60 * 1000);
  rateCleanupTimer.unref?.();
  const hub = new RealtimeHub(engine, store);

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  const adminKey = opts.adminKey ?? process.env.ADMIN_KEY ?? '';

  const reloadContent = () => {
    const data = store.loadAdminContent();
    content.setAdminData(data.items, data.overrides);
  };

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      name: 'Game Night',
      time: Date.now(),
      persistentStorage,
      commit: process.env.RENDER_GIT_COMMIT || process.env.GIT_COMMIT || null,
    });
  });

  app.get('/api/games', (_req, res) => {
    const stats = content.stats();
    const verifiedSurveyCount = content.verifiedSurveyCount();
    const games: GameLibraryEntry[] = GAME_CATALOG.map((meta) => ({
      ...meta,
      contentCount: contentCountFor(content, meta.contentTypes),
      verifiedSurveyCount: meta.id === 'blankety-blank' ? verifiedSurveyCount : undefined,
    }));
    const categories: Record<string, string[]> = {};
    for (const meta of GAME_CATALOG) {
      for (const type of meta.contentTypes) {
        for (const item of content.byType(type)) {
          const list = (categories[meta.id] ??= []);
          if (!list.includes(item.category)) list.push(item.category);
        }
      }
    }
    for (const list of Object.values(categories)) list.sort((a, b) => a.localeCompare(b));
    const response: GameLibraryResponse = { games, contentStats: stats, categories };
    res.json(response);
  });

  app.post('/api/sessions', rateLimiter.limit('create', 30, 10 * 60 * 1000), (req, res) => {
    try {
      const body = req.body ?? {};
      const { session, controllerKey } = engine.createSession({
        format: body.format as GameplayFormat | undefined,
        name: typeof body.name === 'string' ? body.name : undefined,
        playMode: body.playMode === 'all-playing' ? 'all-playing' : body.playMode === 'controller' ? 'controller' : undefined,
      });
      res.status(201).json({ sessionId: session.id, controllerKey, code: session.code, pairCode: session.pairCode });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Could not create the session.' });
    }
  });

  app.post('/api/sessions/recover', rateLimiter.limit('recover', 30, 10 * 60 * 1000), (req, res) => {
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    const result = engine.recoverController(code);
    if (!result) {
      res.status(404).json({ error: 'That recovery code is not valid or has expired.' });
      return;
    }
    res.json({ sessionId: result.session.id, controllerKey: result.controllerKey });
  });

  app.get('/api/sessions/code/:code', (req, res) => {
    const session = engine.getByCode(String(req.params.code ?? ''));
    if (!session) {
      const info: PublicSessionInfo = { exists: false };
      res.status(404).json(info);
      return;
    }
    const info: PublicSessionInfo = {
      exists: true,
      sessionId: session.id,
      name: session.name,
      status: session.status,
      format: session.format,
      teams: session.teams
        .sort((a, b) => a.order - b.order)
        .map((t) => ({ id: t.id, name: t.name, color: t.color, icon: t.icon, playerCount: t.playerIds.length })),
    };
    res.json(info);
  });

  app.post('/api/sessions/join', rateLimiter.limit('join', 100, 10 * 60 * 1000), (req, res) => {
    try {
      const body = req.body ?? {};
      const name = cleanText(body.name, 24);
      const teamId = typeof body.teamId === 'string' ? body.teamId : '';
      const { session, player } = engine.joinPlayer(String(body.code ?? ''), name, teamId, body.kind, body.ageGroup);
      const token = newToken();
      store.addDevice({
        id: newId('dev'),
        sessionId: session.id,
        role: 'player',
        tokenHash: sha256(token),
        playerId: player.id,
        label: player.name,
        createdAt: Date.now(),
      });
      res.status(201).json({ sessionId: session.id, playerId: player.id, playerToken: token, playerName: player.name });
    } catch (err) {
      const status = err instanceof GameError && err.code === 'not_found' ? 404 : 400;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Could not join the session.' });
    }
  });

  app.post('/api/sessions/leave', rateLimiter.limit('leave', 100, 60 * 1000), (req, res) => {
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId : '';
    const playerId = typeof req.body?.playerId === 'string' ? req.body.playerId : '';
    const playerToken = typeof req.body?.playerToken === 'string' ? req.body.playerToken : '';
    const session = sessionId ? engine.get(sessionId) : null;
    const device = playerToken ? store.findDeviceByToken(sha256(playerToken)) : null;
    if (!session || !device || device.role !== 'player' || device.sessionId !== sessionId || device.playerId !== playerId) {
      res.status(403).json({ error: 'That player device is no longer valid for this session.' });
      return;
    }
    try {
      engine.leavePlayer(sessionId, playerId);
      store.deleteDevice(device.id);
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Could not leave the session.' });
    }
  });

  // ---------------------------------------------------------------------
  // Content administration (protected by ADMIN_KEY; never exposed to players)
  // ---------------------------------------------------------------------

  const requireAdmin = (req: Request, res: Response, next: NextFunction) => {
    if (!adminKey) {
      res.status(403).json({ error: 'Content administration is disabled. Set the ADMIN_KEY environment variable on the server to enable it.' });
      return;
    }
    const provided = String(req.header('x-admin-key') ?? req.query.key ?? '');
    if (!provided || provided !== adminKey) {
      res.status(403).json({ error: 'Invalid admin key.' });
      return;
    }
    next();
  };

  app.get('/api/admin/content', requireAdmin, (_req, res) => {
    const overrides = content.getOverrides();
    const deactivatedIds = new Set(overrides.filter((o) => o.deactivated).map((o) => o.id));
    res.json({
      items: content.allItems(),
      deactivatedItems: content.allItemsIncludingDeactivated().filter((i) => deactivatedIds.has(i.id)),
      overrides,
      stats: content.stats(),
    });
  });

  app.post('/api/admin/content/validate', requireAdmin, (req, res) => {
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    const { accepted, rejected } = validateContentItems(items);
    res.json({ acceptedCount: accepted.length, accepted, rejected });
  });

  app.post('/api/admin/content/import', requireAdmin, (req, res) => {
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    const commit = req.body?.commit === true;
    const { accepted, rejected } = validateContentItems(items);
    if (commit) {
      const now = Date.now();
      for (const item of accepted) store.saveAdminItem(item, now);
      reloadContent();
    }
    res.json({ committed: commit, acceptedCount: accepted.length, rejectedCount: rejected.length, accepted, rejected });
  });

  app.post('/api/admin/content/item', requireAdmin, (req, res) => {
    const item = req.body?.item as ContentItem | undefined;
    const commit = req.body?.commit === true;
    const issues = validateContentItem(item);
    if (issues.length > 0) {
      res.status(400).json({ ok: false, rejected: issues });
      return;
    }
    if (commit && item) {
      store.saveAdminItem(item, Date.now());
      reloadContent();
    }
    res.json({ ok: true, committed: commit, item });
  });

  app.post('/api/admin/content/override', requireAdmin, (req, res) => {
    const id = cleanText(req.body?.id, 80);
    if (!id || !content.getAny(id)) {
      res.status(404).json({ error: 'Content item not found.' });
      return;
    }
    const existing = content.getOverrides().find((o) => o.id === id);
    store.saveOverride({
      id,
      deactivated: req.body?.deactivated !== undefined ? !!req.body.deactivated : (existing?.deactivated ?? false),
      flagged: req.body?.flagged !== undefined ? !!req.body.flagged : (existing?.flagged ?? false),
      note: typeof req.body?.note === 'string' ? req.body.note.slice(0, 200) : existing?.note,
      updatedAt: Date.now(),
    });
    reloadContent();
    res.json({ ok: true });
  });

  app.get('/api/admin/content/export', requireAdmin, (_req, res) => {
    res.json({ pack: 'game-night-export', version: '1.0.0', items: content.allItems() });
  });

  // ---------------------------------------------------------------------
  // Static web app (production build)
  // ---------------------------------------------------------------------

  const staticDir = opts.staticDir ?? path.resolve(process.cwd(), 'dist');
  const shouldServeStatic = opts.serveStatic ?? true;
  if (shouldServeStatic && fs.existsSync(path.join(staticDir, 'index.html'))) {
    app.use(
      express.static(staticDir, {
        index: false,
        setHeaders(res, filePath) {
          // The app shell and service worker must refresh so new builds load at once.
          if (filePath.endsWith('index.html') || filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      }),
    );
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      if (req.path.startsWith('/api') || req.path.startsWith('/ws')) return next();
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(staticDir, 'index.html'));
    });
  } else if (shouldServeStatic) {
    app.get('/', (_req, res) => {
      res
        .type('text/plain')
        .send('Game Night server is running. Start the web app with "npm run dev" (Vite on http://127.0.0.1:5173) or build it with "npm run build".');
    });
  }

  // API 404 for unknown API routes
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: '/ws', maxPayload: 64 * 1024 });
  hub.attach(wss);

  return {
    app,
    httpServer,
    engine,
    hub,
    store,
    content,
    listen(port = 0, host = '127.0.0.1') {
      return new Promise((resolve, reject) => {
        httpServer.once('error', reject);
        httpServer.listen(port, host, () => {
          const addr = httpServer.address();
          resolve(typeof addr === 'object' && addr ? addr.port : port);
        });
      });
    },
    close() {
      return new Promise((resolve) => {
        clearInterval(sessionCleanupTimer);
        clearInterval(rateCleanupTimer);
        rateLimiter.buckets.clear();
        hub.closeAll();
        engine.dispose();
        wss.close();
        httpServer.close(() => {
          try {
            store.close();
          } catch {
            /* already closed */
          }
          resolve();
        });
        // Force-close idle keep-alive sockets so tests do not hang.
        httpServer.closeAllConnections?.();
      });
    },
  };
}
