// Stages the mobile web build (`yarn build:browser --mobile`) into `www/` for
// Capacitor to copy into the native apps. Source maps are left out: nothing
// on a phone reads them and they are around 70% of the web build, so shipping
// them more than triples the installed app size.
import { cpSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const webBuildDir = path.join(
  path.dirname(require.resolve('@actual-app/web/package.json')),
  'build-mobile',
);
const wwwDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'www',
);

// The web build also holds the backend bundle the iOS app runs natively,
// outside the web view. Android runs the backend in the web view and has no
// use for it.
const isIOS = process.argv[2] === 'ios';

rmSync(wwwDir, { recursive: true, force: true });
cpSync(webBuildDir, wwwDir, {
  recursive: true,
  filter: src =>
    !src.endsWith('.map') && (isIOS || !src.endsWith('backend.jsc.js')),
});
