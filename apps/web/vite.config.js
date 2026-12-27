import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Stamp the service worker with a unique build id after the bundle is written,
// so sw.js bytes change on every deploy. That lets the browser detect the new
// worker (reg.update) and take over, which triggers the one-time auto-reload in
// main.jsx — the latest deploy shows without a manual refresh.
function stampServiceWorker() {
  const buildId = String(Date.now());
  return {
    name: 'stamp-service-worker',
    apply: 'build',
    closeBundle() {
      const swPath = resolve(process.cwd(), 'dist/sw.js');
      try {
        const src = readFileSync(swPath, 'utf8').replace(/__BUILD_ID__/g, buildId);
        writeFileSync(swPath, src);
      } catch {
        // No sw.js in dist (shouldn't happen) — skip stamping.
      }
    },
  };
}

// Dev server proxies /api to the backend so the browser talks to one origin.
export default defineConfig({
  plugins: [react(), stampServiceWorker()],
  resolve: {
    // One React instance across the app and the linked @social-platform/ui package.
    dedupe: ['react', 'react-dom'],
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api/, ''),
      },
      // Socket.IO signalling shares the backend origin; ws:true upgrades the socket.
      '/socket.io': {
        target: 'http://localhost:4000',
        ws: true,
        changeOrigin: true,
      },
    },
  },
});
