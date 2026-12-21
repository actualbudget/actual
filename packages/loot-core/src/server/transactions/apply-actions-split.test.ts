import { aqlQuery } from '#server/aql';
import * as db from '#server/db';
import { loadMappings } from '#server/db/mappings';
import { q } from '#shared/query';
import type { RuleActionEntity, TransactionEntity } from '#types/models';

import { applyActions, loadRules } from './transaction-rules';

import { batchUpdateTransactions } from '.';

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

  test('removes the other side of a transfer when deleting a split', async () => {
    await db.insertPayee({ id: 'to-acc', name: '', transfer_acct: 'acc' });
    await db.insertPayee({ id: 'to-other', name: '', transfer_acct: 'other' });
    await batchUpdateTransactions({
      updated: [{ id: 'child1', payee: 'to-other' }],
    });
    expect(await getTransactions('all')).toHaveLength(4);

    const parent = (await getTransactions('none')).filter(t => t.is_parent);
    await applyActions(parent, [{ op: 'delete-transaction', value: '' }]);

    expect(await getTransactions('all')).toEqual([]);
  });

  test('only writes what the rule changed', async () => {
    await db.insertPayee({ id: 'payee', name: 'Payee' });
    await db.updateTransaction({ id: 'parent', payee: 'payee' });
    const parents = await getTransactions('none');

    // Edited after the preview was loaded
    await db.updateTransaction({ id: 'parent', amount: -900 });
    await db.updateTransaction({ id: 'child2', amount: -600 });

    const update = vi.spyOn(db, 'updateTransaction');
    await applyActions(parents, [
      { op: 'set', field: 'notes', value: 'updated', type: 'string' },
    ]);
    const updatedIds = update.mock.calls.map(([{ id }]) => id);
    update.mockRestore();

    expect(updatedIds).not.toContain('child1');
    expect(updatedIds).not.toContain('child2');
    const transactions = await getTransactions('all');
    expect(transactions.find(t => t.id === 'parent')).toMatchObject({
      amount: -900,
      notes: 'updated',
      error: null,
    });
    expect(transactions.find(t => t.id === 'child1')?.payee).toBe(null);
  });

  test('does not report an unbalanced split when only some children are passed', async () => {
    const transactions = (await getTransactions('all')).filter(
      t => t.id !== 'child2',
    );
    await applyActions(transactions, [
      { op: 'set', field: 'notes', value: 'updated', type: 'string' },
    ]);

    const [parent] = await getTransactions('none');
    expect(parent.error).toBe(null);
  });

  test('reports an unbalanced split when the parent amount changes', async () => {
    await applyActions(await getTransactions('none'), [
      { op: 'set', field: 'amount', value: -1200, type: 'number' },
    ]);

    const [parent] = await getTransactions('none');
    expect(parent).toMatchObject({
      amount: -1200,
      error: { type: 'SplitTransactionError', difference: -200 },
    });
  });

  test('does not set a category on the parent', async () => {
    await db.insertCategoryGroup({ id: 'group', name: 'Group' });
    await db.insertCategory({ id: 'cat', name: 'Cat', cat_group: 'group' });
    await applyActions(await getTransactions('none'), [
      { op: 'set', field: 'category', value: 'cat', type: 'id' },
    ]);

    const [parent] = await getTransactions('none');
    expect(parent.category).toBe(null);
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
