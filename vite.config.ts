import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// The API/WebSocket server runs on 8790 by default (override with GAME_NIGHT_PORT).
// The web dev server runs on 5183 by default (override with GAME_NIGHT_WEB_PORT).
const apiPort = process.env.GAME_NIGHT_PORT || '8790';
const webPort = Number(process.env.GAME_NIGHT_WEB_PORT || 5183);

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: '127.0.0.1',
    port: webPort,
    proxy: {
      '/api': { target: `http://127.0.0.1:${apiPort}`, changeOrigin: true },
      '/ws': { target: `ws://127.0.0.1:${apiPort}`, ws: true },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
