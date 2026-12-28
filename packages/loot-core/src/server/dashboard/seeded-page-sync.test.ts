import { Timestamp } from '@actual-app/crdt';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import * as db from '#server/db';
import { loadMappings } from '#server/db/mappings';
import { runMutator } from '#server/mutators';
import { receiveMessages, setSyncingMode } from '#server/sync';
import type { Message } from '#server/sync';
import { deserializeValueSafe } from '#server/sync/serialization';
import { updateVersion } from '#server/update';

import { app as dashboardApp } from './app';

type Page = Pick<db.DbDashboardPage, 'id' | 'name'>;

const SEEDED_PAGE_MIGRATION = 1798423668000;

// Opens a budget that existed before the default page had a fixed id, then
// upgrades it. The `multiple_dashboards` migration gave the page a random id
// on every device, but uuids are predictable in tests, so set it explicitly.
async function startDevice(
  seededId: string,
  beforeUpgrade?: () => Promise<unknown>,
) {
  await global.emptyDatabase()();
  await loadMappings();
  db.runQuery('UPDATE dashboard_pages SET id = ?', [seededId]);
  db.runQuery('UPDATE dashboard SET dashboard_page_id = ?', [seededId]);
  db.runQuery('DELETE FROM __migrations__ WHERE id = ?', [
    SEEDED_PAGE_MIGRATION,
  ]);
  await beforeUpgrade?.();
  await updateVersion();
}

function getPages() {
  return db.all<Page>(
    'SELECT id, name FROM dashboard_pages WHERE tombstone = 0 ORDER BY sort_order, id',
  );
}

async function getSentMessages(): Promise<Message[]> {
  const rows = await db.all<{
    timestamp: string;
    dataset: string;
    row: string;
    column: string;
    value: string;
  }>(
    'SELECT timestamp, dataset, row, column, CAST(value AS TEXT) AS value FROM messages_crdt ORDER BY timestamp',
  );
  return rows.map(({ timestamp, value, ...message }) => {
    const parsed = Timestamp.parse(timestamp);
    if (parsed === null) {
      throw new Error(`Invalid timestamp: ${timestamp}`);
    }
    return {
      ...message,
      timestamp: parsed,
      value: deserializeValueSafe(value),
    };
  });
}

describe('syncing the dashboard page seeded by the migrations', () => {
  beforeEach(async () => {
    setSyncingMode('enabled');
    await startDevice('seeded-on-laptop');
  });

  afterEach(() => {
    setSyncingMode('disabled');
  });

  it('renames the page on the other device', async () => {
    const [main] = await getPages();
    await runMutator(() =>
      dashboardApp.handlers['dashboard-rename']({
        id: main.id,
        name: 'Retirement',
      }),
    );
    const messages = await getSentMessages();

    await startDevice('seeded-on-phone');
    await receiveMessages(messages);

    expect((await getPages()).map(page => page.name)).toEqual(['Retirement']);
  });

  it('deletes the page on the other device', async () => {
    const [main] = await getPages();
    await runMutator(() =>
      dashboardApp.handlers['dashboard-create']({ name: 'Second' }),
    );
    await runMutator(() => dashboardApp.handlers['dashboard-delete'](main.id));
    const messages = await getSentMessages();

    await startDevice('seeded-on-phone');
    await receiveMessages(messages);

    expect((await getPages()).map(page => page.name)).toEqual(['Second']);
  });

  it('keeps the widgets of the page', async () => {
    const [page] = await getPages();
    const total = await db.first<{ count: number }>(
      'SELECT count(*) AS count FROM dashboard',
    );
    const onPage = await db.first<{ count: number }>(
      'SELECT count(*) AS count FROM dashboard WHERE dashboard_page_id = ?',
      [page.id],
    );

    expect(total?.count).toBeGreaterThan(0);
    expect(onPage).toEqual(total);
  });

  it('merges a rename that was received before upgrading', async () => {
    const [main] = await getPages();
    await runMutator(() =>
      dashboardApp.handlers['dashboard-rename']({
        id: main.id,
        name: 'Retirement',
      }),
    );
    const messages = await getSentMessages();

    await startDevice('seeded-on-phone', () => receiveMessages(messages));

    expect(await getPages()).toEqual([{ id: main.id, name: 'Retirement' }]);
  });

  it('merges a move that was received before upgrading', async () => {
    const [main] = await getPages();
    await runMutator(() =>
      dashboardApp.handlers['dashboard-create']({ name: 'Second' }),
    );
    await runMutator(() =>
      dashboardApp.handlers['dashboard-move']({ id: main.id, targetId: null }),
    );
    const messages = await getSentMessages();

    await startDevice('seeded-on-phone', () => receiveMessages(messages));

    expect((await getPages()).map(page => page.name)).toEqual([
      'Second',
      'Main',
    ]);
  });

  it('does not bring back a page that was deleted before upgrading', async () => {
    await startDevice('seeded-on-phone', async () => {
      await runMutator(() =>
        dashboardApp.handlers['dashboard-create']({ name: 'Second' }),
      );
      await runMutator(() =>
        dashboardApp.handlers['dashboard-delete']('seeded-on-phone'),
      );
    });

    expect((await getPages()).map(page => page.name)).toEqual(['Second']);
  });

  it('leaves the other pages alone', async () => {
    let secondId: string | undefined;
    await startDevice('seeded-on-phone', async () => {
      secondId = await runMutator(() =>
        dashboardApp.handlers['dashboard-create']({ name: 'Second' }),
      );
    });

    const pages = await getPages();
    expect(pages.map(page => page.name)).toEqual(['Main', 'Second']);
    expect(pages[1].id).toBe(secondId);
  });
});
