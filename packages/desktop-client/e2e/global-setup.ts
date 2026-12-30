import { rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { chromium } from '@playwright/test';
import type { FullConfig } from '@playwright/test';

const MIGRATED_DB_PATH = path.join(
  __dirname,
  '../build/data/e2e-migrated-db.sqlite',
);

/**
 * Has the app create an empty budget and saves its migrated database, which
 * serve-build.mjs then hands to the tests in place of the unmigrated one.
 * Only for the prebuilt bundle, and not on the previous storage engine, where
 * migrating costs next to nothing.
 */
// Playwright's globalSetup contract requires a default export.
// oxlint-disable-next-line import/no-default-export
export default async function globalSetup(config: FullConfig) {
  // One left by an earlier run may lack new migrations
  await rm(MIGRATED_DB_PATH, { force: true });

  if (
    !process.env.E2E_USE_BUILD ||
    process.env.E2E_START_URL ||
    process.env.E2E_STORAGE_BACKEND === 'legacy'
  ) {
    return;
  }

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      userAgent: 'playwright',
      serviceWorkers: 'block',
    });
    // This storage keeps the database as plain bytes in IndexedDB
    await page.goto(`${config.projects[0].use.baseURL}/?storage=memory-idb`);
    await page.getByRole('button', { name: 'Start budgeting' }).waitFor();

    const base64 = await page.evaluate(async () => {
      const result = await window.$send('create-budget', {
        budgetName: 'Migrated',
        avoidUpload: true,
      });
      if (result.error) {
        throw new Error(`Could not create a budget: ${result.error}`);
      }
      // Closing the budget saves it
      await window.$send('close-budget');

      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('actual');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const row = await new Promise<{ contents: Uint8Array<ArrayBuffer> }>(
        (resolve, reject) => {
          const request = db
            .transaction(['files'], 'readonly')
            .objectStore('files')
            .get(`/documents/Actual/${result.id}/db.sqlite`);
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        },
      );
      db.close();
      return row.contents.toBase64();
    });
    await writeFile(MIGRATED_DB_PATH, Buffer.from(base64, 'base64'));
  } finally {
    await browser.close();
  }

  // Each budget makes its own clock and cache
  const db = new DatabaseSync(MIGRATED_DB_PATH);
  db.exec(
    'DELETE FROM messages_clock; DELETE FROM kvcache; DELETE FROM kvcache_key;',
  );
  db.close();
}
