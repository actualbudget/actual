import { aqlQuery } from '#server/aql';
import * as db from '#server/db';
import { loadMappings } from '#server/db/mappings';
import { q } from '#shared/query';
import type { RuleActionEntity, TransactionEntity } from '#types/models';

import { applyActions, loadRules } from './transaction-rules';

const splitActions: RuleActionEntity[] = [
  {
    op: 'set-split-amount',
    value: 50,
    options: { splitIndex: 1, method: 'fixed-percent' },
  },
  {
    op: 'set-split-amount',
    value: null,
    options: { splitIndex: 2, method: 'remainder' },
  },
];

async function getTransactions(splits: 'none' | 'all') {
  const { data }: { data: TransactionEntity[] } = await aqlQuery(
    q('transactions').select('*').options({ splits }).serialize(),
  );
  return data;
}

describe('applying a split rule to an existing split', () => {
  beforeEach(async () => {
    await global.emptyDatabase()();
    await loadMappings();
    await loadRules();

    await db.insertAccount({ id: 'acc', name: 'Account' });
    await db.insertAccount({ id: 'other', name: 'Other account' });
    const shared = { account: 'acc', date: '2026-01-01' };
    await db.insertTransaction({
      ...shared,
      id: 'parent',
      amount: -1000,
      is_parent: true,
    });
    await db.insertTransaction({
      ...shared,
      id: 'child1',
      amount: -300,
      notes: 'first',
      is_child: true,
      parent_id: 'parent',
    });
    await db.insertTransaction({
      ...shared,
      id: 'child2',
      amount: -700,
      notes: 'second',
      is_child: true,
      parent_id: 'parent',
    });
  });

  test('keeps the existing split and applies the parent actions', async () => {
    await applyActions(await getTransactions('none'), [
      { op: 'set', field: 'notes', value: 'updated', type: 'string' },
      ...splitActions,
    ]);

    const transactions = await getTransactions('all');
    expect(transactions).toHaveLength(3);
    expect(transactions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'parent',
          amount: -1000,
          notes: 'updated',
          error: null,
        }),
        expect.objectContaining({ id: 'child1', amount: -300, notes: 'first' }),
        expect.objectContaining({
          id: 'child2',
          amount: -700,
          notes: 'second',
        }),
      ]),
    );
  });

  test('deletes the children along with the parent', async () => {
    await applyActions(await getTransactions('none'), [
      { op: 'delete-transaction', value: '' },
    ]);

    expect(await getTransactions('all')).toEqual([]);
  });

  test('moves the children along with the parent', async () => {
    await applyActions(await getTransactions('none'), [
      { op: 'set', field: 'account', value: 'other', type: 'id' },
      ...splitActions,
    ]);

    const transactions = await getTransactions('all');
    expect(transactions.map(t => t.account)).toEqual([
      'other',
      'other',
      'other',
    ]);
  });
});
