import path from 'path';

import { peggyLoader } from '@actual-app/vite-plugin-peggy';
import { defineConfig } from 'vite';
import { nodePolyfills } from 'vite-plugin-node-polyfills';

import { nodePolyfillOptions } from './vite.config.mts';

// The backend as one classic script for the mobile apps, which run it in a
// JavaScript engine of their own outside the web view (see
// src/platform/server/jsc/main.ts). It is the browser build with the `jsc`
// condition: sqlite, the filesystem, preferences and encryption go to the
// native host instead of wasm, OPFS, IndexedDB and Web Crypto.
// Always a production build: the mobile web build is its only caller.
export default defineConfig({
  resolve: {
    conditions: ['jsc'],
  },
  build: {
    target: 'es2020',
    outDir: path.resolve(__dirname, 'lib-dist/jsc'),
    emptyOutDir: true,
    lib: {
      entry: path.resolve(__dirname, 'src/platform/server/jsc/main.ts'),
      name: 'backend',
      formats: ['iife'],
      fileName: () => 'backend.jsc.js',
    },
    rolldownOptions: {
      output: {
        // One file: the host has no module loader
        codeSplitting: false,
        // Stack traces are read raw, so never mangle identifiers
        minify: { compress: true, mangle: false, codegen: true },
      },
    },
    sourcemap: false,
    minify: 'oxc',
  },
  define: {
    'process.env.IS_DEV': 'false',
    'process.env.PUBLIC_URL': JSON.stringify('/'),
    // Known only at runtime: the app's container moves between installs
    'process.env.ACTUAL_DOCUMENT_DIR': 'globalThis.__actualNative.documentDir',
    'process.env': '{}',
  },
  plugins: [peggyLoader(), nodePolyfills(nodePolyfillOptions)],
});
