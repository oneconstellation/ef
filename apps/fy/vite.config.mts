import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { nxReadySignal } from '@nx/vite/plugins/nx-ready-signal.plugin';

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  root: import.meta.dirname,
  cacheDir: '../../node_modules/.vite/apps/f-demo',

  server: {
    port: 4200,
    host: 'localhost',
    hmr: false,
  },

  preview: {
    port: 4300,
    host: 'localhost',
  },
  optimizeDeps: {
    include: ['@tabler/icons-react'],
  },
  plugins: [react(), nxReadySignal()],

  build: {
    outDir: '../../dist/apps/f-demo',
    emptyOutDir: true,
    reportCompressedSize: true,
  },
});
