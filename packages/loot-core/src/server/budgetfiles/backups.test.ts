import * as nodeFs from 'fs';
import { tmpdir } from 'os';
import * as path from 'path';

import * as dateFns from 'date-fns';

import * as fs from '#platform/server/fs';
import * as db from '#server/db';
import * as prefs from '#server/prefs';

import {
  getAvailableBackups,
  loadBackup,
  makeBackup,
  stopBackupService,
  updateBackups,
} from './backups';

type TestBackup = { id: string; date: Date };

describe('Backups', () => {
  test('backups work', async () => {
    async function getUpdatedBackups(backups: TestBackup[]) {
      const toRemove = await updateBackups(backups);
      return backups.filter(b => !toRemove.includes(b.id));
    }

    function cleanDates(backups: TestBackup[]) {
      return backups.map(backup => ({
        id: backup.id,
        date: dateFns.format(backup.date, 'yyyy-MM-dd'),
      }));
    }

    // Should keep 3 backups on the current day
    expect(
      cleanDates(
        await getUpdatedBackups([
          { id: 'backup1', date: dateFns.parseISO('2017-01-01') },
          { id: 'backup2', date: dateFns.parseISO('2017-01-01') },
          { id: 'backup3', date: dateFns.parseISO('2017-01-01') },
          { id: 'backup4', date: dateFns.parseISO('2017-01-01') },
        ]),
      ),
    ).toMatchSnapshot();

    // Should not delete any since up to 3 are allowed on the current
    // day
    expect(
      cleanDates(
        await getUpdatedBackups([
          { id: 'backup1', date: dateFns.parseISO('2017-01-01') },
          { id: 'backup2', date: dateFns.parseISO('2017-01-01') },
          { id: 'backup3', date: dateFns.parseISO('2016-12-30') },
          { id: 'backup4', date: dateFns.parseISO('2016-12-29') },
        ]),
      ),
    ).toMatchSnapshot();

    // Should delete any additional backups on other days (keep the
    // two on the current day but delete copies on other days)
    expect(
      cleanDates(
        await getUpdatedBackups([
          { id: 'backup1', date: dateFns.parseISO('2017-01-01') },
          { id: 'backup2', date: dateFns.parseISO('2017-01-01') },
          { id: 'backup3', date: dateFns.parseISO('2016-12-29') },
          { id: 'backup4', date: dateFns.parseISO('2016-12-29') },
          { id: 'backup5', date: dateFns.parseISO('2016-12-29') },
        ]),
      ),
    ).toMatchSnapshot();

    // Should only keep up to 10 backups
    expect(
      cleanDates(
        await getUpdatedBackups([
          { id: 'backup1', date: dateFns.parseISO('2017-01-01') },
          { id: 'backup2', date: dateFns.parseISO('2017-01-01') },
          { id: 'backup3', date: dateFns.parseISO('2016-12-29') },
          { id: 'backup4', date: dateFns.parseISO('2016-12-28') },
          { id: 'backup5', date: dateFns.parseISO('2016-12-27') },
          { id: 'backup6', date: dateFns.parseISO('2016-12-26') },
          { id: 'backup7', date: dateFns.parseISO('2016-12-25') },
          { id: 'backup8', date: dateFns.parseISO('2016-12-24') },
          { id: 'backup9', date: dateFns.parseISO('2016-12-23') },
          { id: 'backup10', date: dateFns.parseISO('2016-12-22') },
          { id: 'backup11', date: dateFns.parseISO('2016-12-21') },
          { id: 'backup12', date: dateFns.parseISO('2016-12-20') },
        ]),
      ),
    ).toMatchSnapshot();
  });

  test('loading a backup detaches the budget from sync', async () => {
    const documentDir = nodeFs.mkdtempSync(path.join(tmpdir(), 'backups-'));
    const budgetDir = path.join(documentDir, 'budget');
    const metadataPath = path.join(budgetDir, 'metadata.json');
    const setAccountName = async (name: string) => {
      await db.openDatabase('budget');
      db.runQuery(
        "INSERT OR REPLACE INTO accounts (id, name) VALUES ('account', ?)",
        [name],
      );
      db.closeDatabase();
    };

    global.stepForwardInTime(Date.parse('2017-01-01'));
    vi.stubEnv('NODE_ENV', 'production');
    fs._setDocumentDir(documentDir);
    try {
      nodeFs.mkdirSync(budgetDir);
      nodeFs.copyFileSync(
        fs.bundledDatabasePath,
        path.join(budgetDir, 'db.sqlite'),
      );
      nodeFs.writeFileSync(
        metadataPath,
        JSON.stringify({
          id: 'budget',
          budgetName: 'Budget',
          cloudFileId: 'file',
          groupId: 'group',
          lastSyncedTimestamp: 'timestamp',
        }),
      );

      await setAccountName('Before');
      await makeBackup('budget');
      const [backup] = await getAvailableBackups('budget');
      await setAccountName('After');
      await loadBackup('budget', backup.id);

      expect(JSON.parse(nodeFs.readFileSync(metadataPath, 'utf8'))).toEqual(
        expect.objectContaining({
          cloudFileId: 'file',
          groupId: null,
          lastSyncedTimestamp: null,
        }),
      );
      await db.openDatabase('budget');
      expect(
        await db.first("SELECT name FROM accounts WHERE id = 'account'"),
      ).toEqual({ name: 'Before' });
    } finally {
      stopBackupService();
      db.closeDatabase();
      prefs.unloadPrefs();
      global.resetTime();
      vi.unstubAllEnvs();
      nodeFs.rmSync(documentDir, { recursive: true });
    }
  });
});
