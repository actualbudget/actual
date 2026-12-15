import { execFile, spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';

import type { TestProject } from 'vitest/node';

import { cleanEnv } from './env';
import { pickMonthlyReleases } from './releases';

const execFileAsync = promisify(execFile);

const PACKAGE_NAME = '@actual-app/api';
const RELEASE_COUNT = 12;
const PASSWORD = 'compat-test-password';

const currentApiPath = resolve(__dirname, '../dist/index.js');
const serverPath = resolve(__dirname, '../../sync-server/build/app.js');

// Releases are installed outside the repository, so that they resolve their
// own dependencies and not the workspace's. The directory is kept between
// runs.
const installRoot =
  process.env.ACTUAL_API_COMPAT_DIR || join(tmpdir(), 'actual-api-compat');

export type CompatContext = {
  serverURL: string;
  password: string;
  dataRoot: string;
  currentApiPath: string;
  releases: Array<{ version: string; apiPath: string }>;
};

declare module 'vitest' {
  // oxlint-disable-next-line typescript/consistent-type-definitions -- augments vitest's interface
  interface ProvidedContext {
    compat: CompatContext;
  }
}

async function getReleaseVersions(): Promise<string[]> {
  // ACTUAL_API_COMPAT_VERSIONS=26.10.0,26.11.0 tests exactly those releases
  const override = process.env.ACTUAL_API_COMPAT_VERSIONS;
  if (override) {
    return override.split(',').map(version => version.trim());
  }

  const { stdout } = await execFileAsync(
    'npm',
    ['view', PACKAGE_NAME, 'versions', '--json'],
    { env: cleanEnv() },
  );
  const versions: string[] = JSON.parse(stdout);
  return pickMonthlyReleases(versions, RELEASE_COUNT);
}

async function installRelease(version: string): Promise<string> {
  const dir = join(installRoot, version);
  const apiPath = join(dir, 'node_modules', PACKAGE_NAME);
  const manifestPath = join(apiPath, 'package.json');

  const isInstalled =
    existsSync(manifestPath) &&
    JSON.parse(await readFile(manifestPath, 'utf8')).version === version;

  if (!isInstalled) {
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, 'package.json'), '{"private":true}\n');
    await execFileAsync(
      'npm',
      [
        'install',
        '--no-audit',
        '--no-fund',
        '--no-package-lock',
        '--loglevel=error',
        `${PACKAGE_NAME}@${version}`,
      ],
      { cwd: dir, env: cleanEnv() },
    );
  }

  return apiPath;
}

function getFreePort(): Promise<number> {
  return new Promise((resolvePort, reject) => {
    const server = createServer();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(() => {
        if (address && typeof address !== 'string') {
          resolvePort(address.port);
        } else {
          reject(new Error('Could not find a free port'));
        }
      });
    });
  });
}

async function startServer(
  dataDir: string,
): Promise<{ server: ChildProcess; serverURL: string }> {
  const port = await getFreePort();
  const serverURL = `http://127.0.0.1:${port}`;

  let output = '';
  const server = spawn(process.execPath, [serverPath], {
    env: {
      ...cleanEnv(),
      // Outside development the server limits each address to 500 requests
      // a minute, which the clients here exceed between them. The sync
      // endpoints behave the same in both modes.
      NODE_ENV: 'development',
      ACTUAL_DATA_DIR: dataDir,
      ACTUAL_HOSTNAME: '127.0.0.1',
      ACTUAL_PORT: String(port),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stdout?.on('data', chunk => (output += chunk));
  server.stderr?.on('data', chunk => (output += chunk));

  const deadline = Date.now() + 60_000;
  while (true) {
    if (server.exitCode !== null) {
      throw new Error(`The sync server exited during startup:\n${output}`);
    }
    try {
      if ((await fetch(`${serverURL}/info`)).ok) {
        break;
      }
    } catch {
      // not listening yet
    }
    if (Date.now() > deadline) {
      server.kill();
      throw new Error(`The sync server did not start in time:\n${output}`);
    }
    await new Promise(wait => setTimeout(wait, 250));
  }

  const bootstrap = await fetch(`${serverURL}/account/bootstrap`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: PASSWORD }),
  });
  if (!bootstrap.ok) {
    server.kill();
    throw new Error(`Could not set the server password:\n${output}`);
  }

  return { server, serverURL };
}

let stop: (() => Promise<void>) | undefined;

export async function setup(project: TestProject) {
  for (const builtFile of [currentApiPath, serverPath]) {
    if (!existsSync(builtFile)) {
      throw new Error(
        `${builtFile} is missing. Run \`yarn build:api\` and \`yarn workspace @actual-app/sync-server build\` first.`,
      );
    }
  }

  const versions = await getReleaseVersions();
  const releases = await Promise.all(
    versions.map(async version => ({
      version,
      apiPath: await installRelease(version),
    })),
  );

  const dataRoot = await mkdtemp(join(tmpdir(), 'actual-api-compat-run-'));
  const serverDataDir = join(dataRoot, 'server');
  await mkdir(serverDataDir);
  const { server, serverURL } = await startServer(serverDataDir).catch(
    async error => {
      await rm(dataRoot, { recursive: true, force: true });
      throw error;
    },
  );

  project.provide('compat', {
    serverURL,
    password: PASSWORD,
    dataRoot,
    currentApiPath,
    releases,
  });

  stop = async () => {
    server.kill();
    await rm(dataRoot, { recursive: true, force: true });
  };
}

export async function teardown() {
  await stop?.();
}
