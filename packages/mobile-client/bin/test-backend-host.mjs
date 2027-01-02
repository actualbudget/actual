// Checks the iOS app's native backend host on a Mac, without a simulator
// (see ios/BackendHostTest/main.swift). Needs the mobile web build, which
// holds the backend bundle and its data files: `yarn build:browser --mobile`.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const webBuildDir = path.join(
  path.dirname(require.resolve('@actual-app/web/package.json')),
  'build-mobile',
);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const backendDir = path.join(root, 'ios/App/App/Backend');
const binary = path.join(root, 'build/backend-host-test');

// Everything but the parts that need the app itself: its plugin and UIKit
const sources = [
  'BackendJS',
  'BackendSQLite',
  'BackendRuntime',
  'BackendHost',
  'ServerCertificates',
].map(name => path.join(backendDir, `${name}.swift`));

mkdirSync(path.dirname(binary), { recursive: true });
execFileSync(
  'xcrun',
  [
    'swiftc',
    '-O',
    '-o',
    binary,
    ...sources,
    path.join(root, 'ios/BackendHostTest/main.swift'),
    '-lsqlite3',
  ],
  { stdio: 'inherit' },
);
execFileSync(
  binary,
  [path.join(webBuildDir, 'backend.jsc.js'), path.join(webBuildDir, 'data')],
  { stdio: 'inherit' },
);
