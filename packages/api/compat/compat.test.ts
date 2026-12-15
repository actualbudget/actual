import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';

import { compareVersions } from 'compare-versions';
import { describe, expect, inject, it } from 'vitest';

import { cleanEnv } from './env';

// Runs published releases of `@actual-app/api` against the current build, to
// catch changes (migrations above all) that break clients which have not
// upgraded yet. Every client is a separate process (see worker.mjs) with its
// own data directory, and they share budgets through the current sync server,
// the way a user's devices and scripts do.

// The first release that opens a budget file holding migrations it does not
// know (see `checkDatabaseValidity` in loot-core). Older releases refuse such
// a file by design, so they are only tested on budgets they created.
const OPENS_NEWER_BUDGETS_SINCE = '26.10.0';

const RESULT_MARKER = '__ACTUAL_COMPAT_RESULT__';
const workerPath = resolve(__dirname, 'worker.mjs');

const { serverURL, password, dataRoot, currentApiPath, releases } =
  inject('compat');

type Snapshot = {
  transactions: Array<{ notes: string | null }>;
  [key: string]: unknown;
};

type Step =
  | { action: 'seed'; budgetName: string }
  | { action: 'open'; syncId: string }
  | { action: 'write'; label: string }
  | { action: 'snapshot' };

type Client = { apiPath: string; dataDir: string };

async function createClient(apiPath: string, name: string): Promise<Client> {
  const dataDir = join(dataRoot, name);
  await mkdir(dataDir, { recursive: true });
  return { apiPath, dataDir };
}

function runSteps(client: Client, steps: Step[]): Promise<unknown[]> {
  return new Promise((resolveSteps, reject) => {
    const worker = spawn(
      process.execPath,
      [workerPath, JSON.stringify({ ...client, serverURL, password, steps })],
      {
        // Older releases write temporary files to ACTUAL_DATA_DIR, whatever
        // `dataDir` they were given
        env: { ...cleanEnv(), ACTUAL_DATA_DIR: client.dataDir },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );

    let output = '';
    worker.stdout.on('data', chunk => (output += chunk));
    worker.stderr.on('data', chunk => (output += chunk));
    worker.on('error', reject);
    worker.on('close', () => {
      const log = output.split('\n').slice(-40).join('\n');
      const resultLine = output
        .split('\n')
        .find(line => line.startsWith(RESULT_MARKER));
      if (!resultLine) {
        reject(new Error(`The API process died without a result:\n${log}`));
        return;
      }

      const result: { results?: unknown[]; error?: { message: string } } =
        JSON.parse(resultLine.slice(RESULT_MARKER.length));
      if (result.results) {
        resolveSteps(result.results);
      } else {
        reject(new Error(`${result.error?.message}\n${log}`));
      }
    });
  });
}

async function seed(client: Client, budgetName: string) {
  const [seeded, snapshot] = await runSteps(client, [
    { action: 'seed', budgetName },
    { action: 'snapshot' },
  ]);
  return {
    syncId: (seeded as { syncId: string }).syncId,
    snapshot: snapshot as Snapshot,
  };
}

// Syncs the budget, downloading it first if the client does not have it yet,
// and returns what the client then sees
async function sync(client: Client, syncId: string) {
  const [, snapshot] = await runSteps(client, [
    { action: 'open', syncId },
    { action: 'snapshot' },
  ]);
  return snapshot as Snapshot;
}

// Edits the budget, syncs, and returns what the client then sees
async function write(client: Client, syncId: string, label: string) {
  const [, , snapshot] = await runSteps(client, [
    { action: 'open', syncId },
    { action: 'write', label },
    { action: 'snapshot' },
  ]);
  const written = snapshot as Snapshot;
  expect(notes(written)).toContain(`added-by-${label}`);
  return written;
}

function notes(snapshot: Snapshot) {
  return snapshot.transactions.map(transaction => transaction.notes);
}

describe.concurrent.each(releases)(
  '@actual-app/api $version',
  ({ version, apiPath }) => {
    it('keeps syncing its own budget once the current version has migrated it', async () => {
      const release = await createClient(apiPath, `${version}-own-release`);
      const current = await createClient(
        currentApiPath,
        `${version}-own-current`,
      );
      const freshRelease = await createClient(
        apiPath,
        `${version}-own-fresh-release`,
      );

      const { syncId, snapshot: seeded } = await seed(
        release,
        `own-${version}`,
      );

      // The current version downloads the budget and migrates it
      expect(await sync(current, syncId)).toEqual(seeded);
      const writtenByCurrent = await write(current, syncId, 'current');

      // The release, whose copy is not migrated, receives those edits and
      // makes its own
      expect(await sync(release, syncId)).toEqual(writtenByCurrent);
      const writtenByRelease = await write(release, syncId, 'release');

      expect(await sync(current, syncId)).toEqual(writtenByRelease);

      // A new install of the release still gets everything
      expect(await sync(freshRelease, syncId)).toEqual(writtenByRelease);
    });

    it.skipIf(compareVersions(version, OPENS_NEWER_BUDGETS_SINCE) < 0)(
      'opens and syncs a budget created by the current version',
      async () => {
        const current = await createClient(
          currentApiPath,
          `${version}-newer-current`,
        );
        const release = await createClient(apiPath, `${version}-newer-release`);

        const { syncId, snapshot: seeded } = await seed(
          current,
          `newer-${version}`,
        );

        // The release downloads a file that holds every current migration
        expect(await sync(release, syncId)).toEqual(seeded);
        const writtenByRelease = await write(release, syncId, 'release');

        expect(await sync(current, syncId)).toEqual(writtenByRelease);
        const writtenByCurrent = await write(current, syncId, 'current');

        expect(await sync(release, syncId)).toEqual(writtenByCurrent);
      },
    );
  },
);
