import path from 'path';

import { collectEmbeddedAssets } from '@actual-app/core/default-filesystem';
import { trimHolidays } from '@actual-app/core/trim-holiday-data';
import { peggyLoader } from '@actual-app/vite-plugin-peggy';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';
import { nodePolyfills } from 'vite-plugin-node-polyfills';

const distDir = path.resolve(__dirname, 'dist');

// Embed loot-core's default filesystem (SQLite wasm + default DB + migrations) into
// the worker as a virtual module, so the browser build performs no PUBLIC_URL
// asset fetches and consumers serve no extra files. loot-core owns the bytes
// and the wire format; this just inlines them.
function embeddedAssets(): Plugin {
  const id = 'virtual:actual-embedded-assets';
  const resolved = '\0' + id;
  return {
    name: 'actual-embedded-assets',
    resolveId(source) {
      return source === id ? resolved : undefined;
    },
    load(thisId) {
      if (thisId !== resolved) return undefined;
      const { wasmBase64, dataFiles, index } = collectEmbeddedAssets();
      return [
        `export const wasmBase64 = ${JSON.stringify(wasmBase64)};`,
        `export const dataIndex = ${JSON.stringify(index)};`,
        `export const dataFiles = ${JSON.stringify(dataFiles)};`,
      ].join('\n');
    },
  };
}

// The worker is an IIFE, where Rolldown replaces `import.meta` with `{}`.
// The sqlite-wasm glue (pulled in by the storage layer) reads
// `import.meta.url` to locate its script, and inside a blob-URL worker
// `self.location.href` is that script. Rewriting it before Vite's own
// analysis also stops Vite from inlining a base64 copy of the wasm and
// from bundling the glue's helper workers (the Worker1 API and the
// SharedArrayBuffer OPFS proxy), which Actual never starts; anything still
// emitted for them is dropped so the package stays a single file.
function sqliteWasmInWorker(): Plugin {
  return {
    name: 'actual-sqlite-wasm-in-worker',
    enforce: 'pre',
    transform(code, id) {
      if (!/@sqlite\.org\/sqlite-wasm\//.test(id)) return undefined;
      return {
        code: code.replace(/\bimport\.meta\.url\b/g, 'self.location.href'),
        map: null,
      };
    },
    generateBundle(_options, bundle) {
      for (const fileName of Object.keys(bundle)) {
        if (/sqlite3-(worker1|opfs-async-proxy)/.test(fileName)) {
          delete bundle[fileName];
        }
      }
    },
  };
}

// Main-thread facade bundle. The worker (browser-worker.ts) is imported with
// `?worker&inline`, so Vite builds it as an IIFE sub-bundle and inlines it as a
// Blob URL inside browser.js — consumer bundlers never see a worker entry to
// re-bundle. `nodePolyfills` sits at the top level so its node-stdlib aliases
// and (via our patch) its global-shim injection reach the worker sub-build.
export default defineConfig({
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
  plugins: [
    nodePolyfills({
      include: [
        'process',
        'buffer',
        'stream',
        'path',
        'crypto',
        'timers',
        'util',
        'zlib',
        'fs',
        'assert',
      ],
      globals: {
        process: true,
        Buffer: true,
        global: true,
      },
    }),
  ],
  worker: {
    format: 'iife',
    plugins: () => [
      sqliteWasmInWorker(),
      embeddedAssets(),
      peggyLoader(),
      trimHolidays(),
    ],
  },
  build: {
    target: 'esnext',
    outDir: distDir,
    emptyOutDir: false,
    sourcemap: true,
    lib: {
      entry: path.resolve(__dirname, 'index.browser.ts'),
      formats: ['es'],
      fileName: () => 'browser.js',
    },
    rollupOptions: {
      output: {
        codeSplitting: false,
      },
    },
  },
});
