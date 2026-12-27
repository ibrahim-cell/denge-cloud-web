import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

function injectBuiltAssetsIntoServiceWorker() {
  let precacheAssets = [];

  return {
    name: 'denge-vite-service-worker-precache',
    apply: 'build',
    generateBundle(_outputOptions, bundle) {
      precacheAssets = [...new Set(
        Object.values(bundle)
          // Precache the entry bundle and static assets. Dynamic-import chunks
          // are cached by the service worker on first use, avoiding eager downloads.
          .filter((item) => (item.type === 'chunk' && item.isEntry)
            || (item.type === 'asset'
              && !/\\.(html|map)$/i.test(item.fileName)))
          .map((item) => './' + item.fileName)
      )].sort();
    },
    closeBundle() {
      const workerPath = resolve(process.cwd(), 'dist/service-worker.js');
      let worker = readFileSync(workerPath, 'utf8');
      const marker = 'const VITE_PRECACHE = [];';

      if (!worker.includes(marker)) {
        throw new Error('Service Worker precache marker is missing.');
      }

      const version = createHash('sha256')
        .update(precacheAssets.join('|'))
        .digest('hex')
        .slice(0, 10);

      worker = worker.replace(
        marker,
        'const VITE_PRECACHE = ' + JSON.stringify(precacheAssets) + ';'
      );
      worker = worker.replace(
        /const CACHE_NAME = '[^']+';/,
        "const CACHE_NAME = 'denge-static-v1.4.7-vite-" + version + "';"
      );

      writeFileSync(workerPath, worker, 'utf8');
    }
  };
}

export default defineConfig({
  // Relative paths keep the built app valid on the Vercel domain and inside WebView.
  base: './',
  publicDir: 'public',
  plugins: [injectBuiltAssetsIntoServiceWorker()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    assetsDir: 'assets',
    target: 'es2020',
    cssCodeSplit: true
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true
  },
  preview: {
    host: '0.0.0.0'
  }
});
