// Fails when a package.json `imports`/`exports` entry, or a path mentioned in
// the contributor and agent docs, points at something that no longer exists.

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  findDocPaths,
  findManifestPaths,
  matchesRepoFile,
} from '../src/dead-paths/check';

const repoRoot = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..',
);

const DOCS = [
  'AGENTS.md',
  'CODE_REVIEW_GUIDELINES.md',
  '.github/agents',
  '.claude/skills',
  'packages/docs/docs/contributing',
];

function git(args: string[], input?: string): string[] {
  const { status, stdout, stderr } = spawnSync('git', args, {
    cwd: repoRoot,
    encoding: 'utf8',
    input,
    maxBuffer: 64 * 1024 * 1024,
  });
  // `check-ignore` exits with 1 when nothing is ignored
  if (status !== 0 && !(args[0] === 'check-ignore' && status === 1)) {
    throw new Error(`git ${args.join(' ')} failed: ${stderr}`);
  }
  return stdout.split('\n').filter(Boolean);
}

function read(file: string): string {
  return readFileSync(path.join(repoRoot, file), 'utf8');
}

const files = git(['ls-files']);

const references = [
  ...git(['ls-files', 'package.json', 'packages/*/package.json']).flatMap(
    source =>
      findManifestPaths(source, JSON.parse(read(source))).map(target => ({
        source,
        target,
      })),
  ),
  ...git(['ls-files', ...DOCS])
    .filter(source => /\.mdx?$/.test(source))
    .flatMap(source =>
      findDocPaths(read(source)).map(target => ({ source, target })),
    ),
];

const missing = references.filter(
  ({ target }) => !matchesRepoFile(target, files),
);

const packageDirs = [
  ...new Set(files.map(file => file.match(/^packages\/[^/]+(?=\/)/)?.[0])),
].filter(dir => dir !== undefined);

function expandPackages(target: string): string[] {
  return target.startsWith('packages/*/')
    ? packageDirs.map(dir => target.replace('packages/*', dir))
    : [target];
}

// Build output is referenced on purpose but never committed
const ignored = new Set(
  git(
    ['check-ignore', '--stdin'],
    missing.flatMap(({ target }) => expandPackages(target)).join('\n'),
  ),
);
const dead = missing.filter(
  ({ target }) => !expandPackages(target).some(dir => ignored.has(dir)),
);

for (const { source, target } of dead) {
  console.log(`::error file=${source}::${target} does not exist`);
}
if (dead.length > 0) {
  process.exit(1);
}
console.log(`All ${references.length} referenced paths exist.`);
