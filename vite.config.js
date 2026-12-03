import { defineConfig } from 'vite';

export default defineConfig({
  // Relative paths keep the built app valid on the Vercel domain and inside WebView.
  base: './',
  publicDir: 'public',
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
