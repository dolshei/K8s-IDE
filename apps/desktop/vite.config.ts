import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  clearScreen: false,
  resolve: {
    alias: [
      // monaco-yaml's worker (via monaco-worker-manager) imports the pre-0.53
      // monaco-editor path. monaco-editor 0.53+ exports it without the
      // `esm/vs` prefix, so the old path no longer resolves.
      {
        find: /^monaco-editor\/esm\/vs\/editor\/editor\.worker\.js$/,
        replacement: 'monaco-editor/editor/editor.worker.js',
      },
    ],
  },
  optimizeDeps: {
    // The monaco-yaml worker is only reached through a `?worker` import, which
    // the dev dependency scan does not follow. Pre-bundle its CommonJS
    // dependency so the worker loads in `vite dev` ("module is not defined").
    include: ['monaco-yaml > path-browserify'],
  },
  server: {
    port: 1420,
    strictPort: true,
    watch: {
      ignored: ['**/src-tauri/**'],
    },
  },
  envPrefix: ['VITE_', 'TAURI_ENV_*'],
  build: {
    target: process.env.TAURI_ENV_PLATFORM === 'windows' ? 'chrome105' : 'safari15',
    minify: !process.env.TAURI_ENV_DEBUG ? 'oxc' : false,
    sourcemap: !!process.env.TAURI_ENV_DEBUG,
  },
});
