import * as db from '#server/db';
import { loadMappings } from '#server/db/mappings';

import { app } from './app';

beforeEach(global.emptyDatabase());

it('clears parent categories and reports only splits with mismatched totals', async () => {
  await loadMappings();
  await db.insertAccount({ id: 'acc', name: 'Checking' });
  const common = { date: '2026-01-05', account: 'acc' };
  await db.insertTransaction({
    ...common,
    id: 'balanced',
    is_parent: true,
    amount: -500,
    category: 'food',
  });
  await db.insertTransaction({
    ...common,
    id: 'first',
    is_child: true,
    parent_id: 'balanced',
    amount: -500,
    category: 'food',
  });
  await db.insertTransaction({
    ...common,
    id: 'mismatch',
    is_parent: true,
    amount: -300,
  });
  await db.insertTransaction({
    ...common,
    id: 'second',
    is_child: true,
    parent_id: 'mismatch',
    amount: -200,
  });

  const result = await app.handlers['tools/fix-split-transactions']();

  expect(result.mismatchedSplits.map(t => t.id)).toEqual(['mismatch']);
  expect(result.numParentTransactionsWithCategoryFixed).toBe(1);
  const categories = await db.all<Pick<db.DbTransaction, 'id' | 'category'>>(
    'SELECT id, category FROM transactions WHERE id IN (?, ?) ORDER BY id',
    ['balanced', 'first'],
  );
  expect(categories).toEqual([
    { id: 'balanced', category: null },
    { id: 'first', category: 'food' },
  ]);
});
