import path from 'node:path';
import { createApp } from './app';

// GAME_NIGHT_PORT wins for local runs; cloud hosts that inject PORT are supported too.
const port = Number(process.env.GAME_NIGHT_PORT || process.env.PORT || 8790);
const host = process.env.HOST || '127.0.0.1';
const dbPath = process.env.GAME_NIGHT_DB || path.resolve(process.cwd(), 'data', 'game-night.db');

const gn = createApp({
  dbPath,
  contentDir: process.env.CONTENT_DIR || path.resolve(process.cwd(), 'content'),
  adminKey: process.env.ADMIN_KEY,
});

gn
  .listen(port, host)
  .then((actualPort) => {
    console.log(`🎉 Game Night server listening on http://${host}:${actualPort} (ws at /ws)`);
    console.log(`   Database: ${dbPath}`);
    console.log(`   Admin content API: ${process.env.ADMIN_KEY ? 'enabled' : 'disabled (set ADMIN_KEY to enable)'}`);
  })
  .catch((err) => {
    console.error('Failed to start Game Night server:', err);
    process.exit(1);
  });

const shutdown = () => {
  gn.close().finally(() => process.exit(0));
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
