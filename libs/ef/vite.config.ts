/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import dts from 'vite-plugin-dts';
import * as path from 'path';
import { copyFileSync, readFileSync } from 'fs';

const root = import.meta.dirname;
const outDir = path.join(root, '../../dist/libs/ef');

const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf-8'));
// Never bundle runtime dependencies or peers (bundling react breaks hooks in consumer apps).
const externalPackages = [...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.peerDependencies ?? {})];
const isExternal = (id: string) => externalPackages.some((name) => id === name || id.startsWith(`${name}/`));

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  root,
  cacheDir: '../../node_modules/.vite/libs/ef',

  plugins: [
    dts({ entryRoot: 'src', tsconfigPath: path.join(root, 'tsconfig.lib.json') }),
    {
      // The removed @nx/vite:build executor copied package.json into the output; nx release publishes from there.
      name: 'copy-package-json',
      apply: 'build',
      closeBundle() {
        copyFileSync(path.join(root, 'package.json'), path.join(outDir, 'package.json'));
      },
    },
  ],

  // See: https://vite.dev/guide/build.html#library-mode
  build: {
    outDir,
    emptyOutDir: true,
    reportCompressedSize: true,
    lib: {
      entry: 'src/index.ts',
      name: 'ef',
      fileName: 'index',
      // Keep in sync with "exports" in package.json.
      formats: ['es', 'cjs'],
    },
    rolldownOptions: {
      external: isExternal,
    },
  },

  test: {
    setupFiles: './tests/setup.ts',
    watch: false,
    globals: true,
    environment: 'jsdom',
    include: ['src/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],

    reporters: ['default'],
    coverage: {
      reportsDirectory: '../../coverage/libs/ef',
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.{test,spec}.{ts,tsx}'],
    },
  },
});
