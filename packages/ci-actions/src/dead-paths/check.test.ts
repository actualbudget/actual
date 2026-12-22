import { describe, expect, it } from 'vitest';

import { findDocPaths, findManifestPaths, matchesRepoFile } from './check';

const files = [
  'packages/core/src/server/main.ts',
  'packages/core/src/shared/util.ts',
];

describe('findManifestPaths', () => {
  it('collects conditional targets and skips package names', () => {
    const paths = findManifestPaths('packages/core/package.json', {
      imports: {
        '#log': { electron: './src/log.electron.ts', default: 'log' },
      },
      exports: { './server/*': './src/server/*.ts' },
    });

    expect(paths).toEqual([
      'packages/core/src/log.electron.ts',
      'packages/core/src/server/*.ts',
    ]);
  });
});

describe('findDocPaths', () => {
  it('finds repo paths in backticks and ignores other code', () => {
    const paths = findDocPaths(
      'See `packages/core/src/`, `/scripts/run.sh` and `yarn test`.',
    );

    expect(paths).toEqual(['packages/core/src/', 'scripts/run.sh']);
  });
});

describe('matchesRepoFile', () => {
  it.each([
    'packages/core/src/server/main.ts',
    'packages/core/src/server/main.js',
    'packages/core/src/server/',
    'packages/core/src/*.ts',
    'packages/*/src',
  ])('accepts %s', repoPath => {
    expect(matchesRepoFile(repoPath, files)).toBe(true);
  });

  it.each([
    'packages/core/src/client/',
    'packages/core/src/client/*.ts',
    'packages/core/src/serv',
  ])('rejects %s', repoPath => {
    expect(matchesRepoFile(repoPath, files)).toBe(false);
  });
});
