import * as db from '#server/db';
import * as prefs from '#server/prefs';
import * as sheet from '#server/sheet';
import { q } from '#shared/query';

import { app } from './app';

describe('create-query', () => {
  const query = q('transactions').calculate({ $count: '$id' }).serialize();

  beforeEach(global.emptyDatabase());
  beforeEach(async () => {
    await prefs.loadPrefs();
    await sheet.loadSpreadsheet(db);
  });

  it('creates the query cell for the open budget', async () => {
    await app.handlers['create-query']({
      sheetName: '__global',
      name: 'count',
      query,
      budgetId: prefs.getPrefs()?.id,
    });
    expect(sheet.get().hasCell('__global!count')).toBe(true);
  });

  it('does nothing while no spreadsheet is open', async () => {
    sheet.unloadSpreadsheet();
    await expect(
      app.handlers['create-query']({
        sheetName: '__global',
        name: 'count',
        query,
      }),
    ).resolves.toBe('no-spreadsheet');
  });

  it('ignores a query meant for another budget', async () => {
    await app.handlers['create-query']({
      sheetName: '__global',
      name: 'count',
      query,
      budgetId: 'another-budget',
    });
    expect(sheet.get().hasCell('__global!count')).toBe(false);
  });
});
