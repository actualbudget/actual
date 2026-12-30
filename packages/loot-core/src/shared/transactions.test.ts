import { v4 as uuidv4 } from 'uuid';

import type { TransactionEntity } from '#types/models';

import {
  addSplitTransaction,
  deleteTransaction,
  makeAsNonChildTransactions,
  makeChild,
  makeEmptySplitSubtransactions,
  splitTransaction,
  updateTransaction,
} from './transactions';

function makeTransaction(data: Partial<TransactionEntity>): TransactionEntity {
  return {
    id: uuidv4(),
    amount: 2422,
    date: '2020-01-05',
    account: 'acc-id-1',
    ...data,
  };
}

function makeSplitTransaction(
  data: Partial<TransactionEntity>,
  children: Array<Partial<TransactionEntity>>,
) {
  const parent = makeTransaction({ ...data, is_parent: true });
  return [parent, ...children.map(t => makeChild(parent, t))];
}

function splitError(amount: number): NonNullable<TransactionEntity['error']> {
  return { difference: amount, type: 'SplitTransactionError', version: 1 };
}

describe('Transactions', () => {
  test('updating a transaction works', () => {
    const transactions = [
      makeTransaction({ amount: 5000 }),
      makeTransaction({ id: 't1', amount: 4000 }),
      makeTransaction({ amount: 3000 }),
    ];
    const { data, diff } = updateTransaction(
      transactions,
      makeTransaction({
        id: 't1',
        amount: 5000,
      }),
    );
    expect(data.find(d => d.subtransactions)).toBeFalsy();
    expect(diff).toEqual({
      added: [],
      deleted: [],
      updated: [expect.objectContaining({ id: 't1', amount: 5000 })],
    });
    expect(
      data
        .map(t => ({ id: t.id, amount: t.amount }))
        .sort(
          (a, b) =>
            b.amount - a.amount || String(a.id).localeCompare(String(b.id)),
        ),
    ).toEqual([
      { id: expect.any(String), amount: 5000 },
      { id: 't1', amount: 5000 },
      { id: expect.any(String), amount: 3000 },
    ]);
  });

  test('updating does nothing if value not changed', () => {
    const updatedTransaction = makeTransaction({ id: 't1', amount: 5000 });
    const transactions = [
      updatedTransaction,
      makeTransaction({ amount: 3000 }),
    ];
    const { data, diff } = updateTransaction(transactions, updatedTransaction);
    expect(diff).toEqual({ added: [], deleted: [], updated: [] });
    expect(
      data
        .map(t => ({ id: t.id, amount: t.amount }))
        .sort(
          (a, b) =>
            b.amount - a.amount || String(a.id).localeCompare(String(b.id)),
        ),
    ).toEqual([
      { id: expect.any(String), amount: 5000 },
      { id: expect.any(String), amount: 3000 },
    ]);
  });

  test('deleting a transaction works', () => {
    const transactions = [
      makeTransaction({ amount: 5000 }),
      makeTransaction({ id: 't1', amount: 4000 }),
      makeTransaction({ amount: 3000 }),
    ];
    const { data, diff } = deleteTransaction(transactions, 't1');

    expect(diff).toEqual({
      added: [],
      deleted: [{ id: 't1' }],
      updated: [],
    });
    expect(
      data
        .map(t => ({ id: t.id, amount: t.amount }))
        .sort(
          (a, b) =>
            b.amount - a.amount || String(a.id).localeCompare(String(b.id)),
        ),
    ).toEqual([
      { id: expect.any(String), amount: 5000 },
      { id: expect.any(String), amount: 3000 },
    ]);
  });

  test('splitting a transaction works', () => {
    const transactions = [
      makeTransaction({ id: 't1', amount: 5000, payee: 'payee-id' }),
      makeTransaction({ amount: 3000 }),
    ];
    const { data, diff } = splitTransaction(transactions, 't1');
    expect(data.find(d => d.subtransactions)).toBeFalsy();

    expect(diff).toEqual({
      added: [expect.objectContaining({ amount: 0, parent_id: 't1' })],
      deleted: [],
      updated: [
        {
          id: 't1',
          is_parent: true,
          payee: null,
          error: splitError(5000),
        },
      ],
    });
    expect(data).toEqual([
      expect.objectContaining({
        id: 't1',
        amount: 5000,
        error: splitError(5000),
        payee: null,
      }),
      expect.objectContaining({
        parent_id: 't1',
        amount: 0,
        payee: 'payee-id',
      }),
      expect.objectContaining({ amount: 3000 }),
    ]);
  });

  test('makeEmptySplitSubtransactions assigns distinct descending sort orders', () => {
    const parent = makeTransaction({
      id: 't1',
      amount: 5000,
      sort_order: 1234,
    });
    const children = makeEmptySplitSubtransactions(parent);

    expect(children).toHaveLength(2);
    expect(children.every(c => c.parent_id === 't1')).toBe(true);
    expect(children.map(c => c.sort_order)).toEqual([-1, -2]);
  });

  test('splitting respects explicit child sort orders', () => {
    const transactions = [makeTransaction({ id: 't1', amount: 5000 })];
    const { data } = splitTransaction(transactions, 't1', parent => [
      makeChild(parent, { sort_order: -10 }),
      makeChild(parent, { sort_order: -20 }),
    ]);

    const children = data.filter(t => t.parent_id === 't1');
    expect(children.map(t => t.sort_order)).toEqual([-10, -20]);
  });

  test('adding a split transaction works', () => {
    const transactions = [
      makeTransaction({ amount: 2001 }),
      ...makeSplitTransaction({ id: 't1', amount: 2500 }, [
        { id: 't2', amount: 2000 },
        { id: 't3', amount: 500 },
      ]),
      makeTransaction({ amount: 3002 }),
    ];

    expect(transactions.filter(t => t.parent_id === 't1').length).toBe(2);

    // Should be able to pass in any id from the split trans
    const { data, diff } = addSplitTransaction(transactions, 't1');
    expect(data.find(d => d.subtransactions)).toBeFalsy();

    expect(data.filter(t => t.parent_id === 't1').length).toBe(3);
    expect(diff).toEqual({
      added: [
        expect.objectContaining({
          id: expect.any(String),
          amount: 0,
          parent_id: 't1',
        }),
      ],
      deleted: [],
      updated: [],
    });
    expect(data.length).toBe(6);
  });

  test('adding a split transaction reuses the previous child payee', () => {
    const transactions = [
      ...makeSplitTransaction({ id: 't1', amount: 2500, payee: null }, [
        { id: 't2', amount: 2000, payee: 'payee-id' },
      ]),
    ];

    const { diff } = addSplitTransaction(transactions, 't1');

    expect(diff.added).toEqual([
      expect.objectContaining({
        amount: 0,
        parent_id: 't1',
        payee: 'payee-id',
      }),
    ]);
  });

  test('updating a split transaction works', () => {
    const transactions = [
      makeTransaction({ amount: 2001 }),
      ...makeSplitTransaction({ id: 't1', amount: 2500 }, [
        { id: 't2', amount: 2000 },
        { id: 't3', amount: 500 },
      ]),
      makeTransaction({ amount: 3002 }),
    ];
    const { data, diff } = updateTransaction(
      transactions,
      makeTransaction({
        id: 't2',
        amount: 2200,
      }),
    );
    expect(data.find(d => d.subtransactions)).toBeFalsy();
    expect(diff).toEqual({
      added: [],
      deleted: [],
      updated: [
        { id: 't1', error: splitError(-200) },
        { id: 't2', amount: 2200 },
      ],
    });
    expect(data.length).toBe(5);
  });

  test('partially updating a split parent preserves amount and does not set error', () => {
    const transactions = [
      makeTransaction({ amount: 2001 }),
      ...makeSplitTransaction({ id: 't1', amount: 2500 }, [
        { id: 't2', amount: 2000 },
        { id: 't3', amount: 500 },
      ]),
      makeTransaction({ amount: 3002 }),
    ];

    // Simulate a partial update (only `notes`) on the parent — this is
    // how `api.updateTransaction(id, { notes: '...' })` calls it in
    // `api.ts`: `updateTransaction(transactions, { id, ...fields })`.
    const { data, diff } = updateTransaction(transactions, {
      id: 't1',
      notes: 'updated note',
    } as TransactionEntity);

    // The parent should get the updated notes without an error
    const parent = data.find(d => d.id === 't1');
    expect(parent?.notes).toBe('updated note');
    expect(parent?.amount).toBe(2500);
    expect(parent?.error).toBeNull();

    // Children should be unchanged
    expect(data.filter(t => t.parent_id === 't1').length).toBe(2);

    expect(diff).toEqual({
      added: [],
      deleted: [],
      updated: [expect.objectContaining({ id: 't1', notes: 'updated note' })],
    });
  });

  test('deleting a split transaction works', () => {
    const transactions = [
      makeTransaction({ amount: 2001 }),
      ...makeSplitTransaction({ id: 't1', amount: 2500 }, [
        { id: 't2', amount: 2000 },
        { id: 't3', amount: 500 },
      ]),
      makeTransaction({ amount: 3002 }),
    ];
    const { data, diff } = deleteTransaction(transactions, 't2');

    expect(diff).toEqual({
      added: [],
      deleted: [expect.objectContaining({ id: 't2' })],
      updated: [{ id: 't1', error: splitError(2000) }],
    });
    expect(data).toEqual([
      expect.objectContaining({ amount: 2001 }),
      expect.objectContaining({
        amount: 2500,
        is_parent: true,
        error: splitError(2000),
      }),
      expect.objectContaining({ amount: 500, parent_id: 't1' }),
      expect.objectContaining({ amount: 3002 }),
    ]);
  });

  test('deleting all child split transactions works', () => {
    const transactions = [
      makeTransaction({ amount: 2001 }),
      ...makeSplitTransaction(
        { id: 't1', amount: 2500, error: splitError(500) },
        [{ id: 't2', amount: 2000 }],
      ),
      makeTransaction({ amount: 3002 }),
    ];
    const { data } = deleteTransaction(transactions, 't2');

    expect(data).toEqual([
      expect.objectContaining({ amount: 2001 }),
      // Must delete error if no children
      expect.objectContaining({ amount: 2500, error: null }),
      expect.objectContaining({ amount: 3002 }),
    ]);
  });

  test('unlocking a reconciled split transaction propagates to children', () => {
    const transactions = [
      makeTransaction({ amount: 2001 }),
      ...makeSplitTransaction({ id: 't1', amount: 2500, reconciled: true }, [
        { id: 't2', amount: 2000, reconciled: true },
        { id: 't3', amount: 500, reconciled: true },
      ]),
      makeTransaction({ amount: 3002 }),
    ];

    const { data, diff } = updateTransaction(transactions, {
      ...transactions.find(t => t.id === 't1')!,
      reconciled: false,
    });

    const children = data.filter(t => t.parent_id === 't1');
    expect(children).toHaveLength(2);
    expect(children.every(t => t.reconciled === false)).toBe(true);

    expect(diff.updated).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 't1', reconciled: false }),
        expect.objectContaining({ id: 't2', reconciled: false }),
        expect.objectContaining({ id: 't3', reconciled: false }),
      ]),
    );
  });

  test('unsplitting last remaining child converts parent to regular transaction', () => {
    const [parent, child] = makeSplitTransaction(
      { id: 't1', amount: 2000, category: 'cat1' },
      [{ id: 't2', amount: 0, category: 'cat2' }],
    );

    const transactions = [parent, child];

    const result = makeAsNonChildTransactions([child], transactions);

    expect(result.updated).toHaveLength(1);
    expect(result.deleted).toHaveLength(1);

    expect(result.updated[0]).toMatchObject({
      id: 't1',
      amount: 2000,
      is_parent: false,
      category: 'cat2',
    });

    expect(result.deleted[0]).toMatchObject({
      id: 't2',
    });
  });

  test('unsplitting a split with only empty children restores the parent (#10253)', () => {
    const [parent, child1, child2] = makeSplitTransaction(
      { id: 't1', amount: -10000, payee: null, error: splitError(-10000) },
      [
        { id: 't2', amount: 0, payee: 'payee1', category: 'cat1' },
        { id: 't3', amount: 0, payee: 'payee2', category: 'cat2' },
      ],
    );
    const transactions = [parent, child1, child2];

    for (const [selected, payee, category] of [
      [[child1, child2], 'payee1', 'cat1'],
      [[child2], 'payee2', 'cat2'],
    ] as const) {
      const { updated, deleted } = makeAsNonChildTransactions(
        [...selected],
        transactions,
      );

      expect(updated).toEqual([
        expect.objectContaining({
          id: 't1',
          amount: -10000,
          is_parent: false,
          payee,
          category,
          error: null,
        }),
      ]);
      expect(deleted.map(t => t.id)).toEqual(['t2', 't3']);
    }
  });

  test('unsplitting keeps a transfer child and its amount', () => {
    const [parent, child] = makeSplitTransaction(
      { id: 't1', amount: -10000, payee: null, error: splitError(-7000) },
      [{ id: 't2', amount: -3000, payee: 'transfer1' }],
    );
    const transfer = { ...child, transfer_id: 't9' };

    const { updated, deleted } = makeAsNonChildTransactions(
      [transfer],
      [parent, transfer],
    );

    expect(updated).toEqual([
      expect.objectContaining({ id: 't1', amount: -7000, payee: null }),
      expect.objectContaining({
        id: 't2',
        amount: -3000,
        payee: 'transfer1',
        transfer_id: 't9',
      }),
    ]);
    expect(deleted).toEqual([]);
  });

  test('unsplitting only restores a transfer payee when it moves the same amount', () => {
    for (const [amount, payee] of [
      [-10000, 'transfer1'],
      [0, null],
    ] as const) {
      const [parent, child] = makeSplitTransaction(
        { id: 't1', amount: -10000, payee: null },
        [{ id: 't2', amount, payee: 'transfer1' }],
      );
      const transfer = { ...child, transfer_id: 't9' };

      const { updated, deleted } = makeAsNonChildTransactions(
        [transfer],
        [parent, transfer],
      );

      expect(updated).toEqual([
        expect.objectContaining({ id: 't1', amount: -10000, payee }),
      ]);
      expect(deleted.map(t => t.id)).toEqual(['t2']);
    }
  });

  test('unsplitting keeps empty children that have notes', () => {
    const transactions = makeSplitTransaction({ id: 't1', amount: -10000 }, [
      { id: 't2', amount: 0 },
      { id: 't3', amount: 0, notes: 'refund' },
    ]);

    const { updated, deleted } = makeAsNonChildTransactions(
      [transactions[1]],
      transactions,
    );

    expect(updated).toEqual([
      expect.objectContaining({ id: 't1', amount: -10000, is_parent: false }),
      expect.objectContaining({ id: 't2', amount: 0, is_child: false }),
      expect.objectContaining({ id: 't3', notes: 'refund', is_child: false }),
    ]);
    expect(deleted).toEqual([]);
  });

  test('unsplitting a partly assigned split keeps the unassigned amount', () => {
    const transactions = makeSplitTransaction(
      { id: 't1', amount: -10000, error: splitError(-4000) },
      [
        { id: 't2', amount: -5000 },
        { id: 't3', amount: -1000 },
      ],
    );

    const { updated, deleted } = makeAsNonChildTransactions(
      transactions.slice(1),
      transactions,
    );

    expect(updated).toEqual([
      expect.objectContaining({
        id: 't1',
        amount: -4000,
        is_parent: false,
        error: null,
      }),
      expect.objectContaining({ id: 't2', amount: -5000, is_child: false }),
      expect.objectContaining({ id: 't3', amount: -1000, is_child: false }),
    ]);
    expect(deleted).toEqual([]);
  });

  test('unsplitting one child of a partly assigned split keeps the unassigned amount on the parent', () => {
    const transactions = makeSplitTransaction(
      { id: 't1', amount: -10000, error: splitError(-4000) },
      [
        { id: 't2', amount: -5000 },
        { id: 't3', amount: -1000 },
        { id: 't4', amount: 0 },
      ],
    );

    const { updated, deleted } = makeAsNonChildTransactions(
      [transactions[1]],
      transactions,
    );

    expect(updated).toEqual([
      expect.objectContaining({
        id: 't1',
        amount: -5000,
        is_parent: true,
        error: splitError(-4000),
      }),
      expect.objectContaining({ id: 't2', amount: -5000, is_child: false }),
    ]);
    expect(deleted).toEqual([]);
  });

  test('unsplitting a fully assigned split deletes the parent', () => {
    const transactions = makeSplitTransaction({ id: 't1', amount: -10000 }, [
      { id: 't2', amount: -6000 },
      { id: 't3', amount: -4000 },
    ]);

    const { updated, deleted } = makeAsNonChildTransactions(
      transactions.slice(1),
      transactions,
    );

    expect(updated).toEqual([
      expect.objectContaining({ id: 't2', amount: -6000, is_child: false }),
      expect.objectContaining({ id: 't3', amount: -4000, is_child: false }),
    ]);
    expect(deleted.map(t => t.id)).toEqual(['t1']);
  });

  test('converting a simple transaction into a split stamps children with the parent account (#8207)', () => {
    const transactions = [
      makeTransaction({ amount: 2001 }),
      makeTransaction({ id: 't1', amount: 5000, account: 'acc-id-1' }),
      makeTransaction({ amount: 3002 }),
    ];

    // Mirrors `api.updateTransaction(id, { subtransactions: [...] })`, which
    // reaches this reducer as `updateTransaction(transactions, { ...existing, ...fields })`
    // (see `api/transaction-update` in server/api.ts).
    const { data, diff } = updateTransaction(transactions, {
      id: 't1',
      subtransactions: [{ amount: 4000 }, { amount: 1000 }],
    } as TransactionEntity);

    const parent = data.find(d => d.id === 't1');
    expect(parent?.is_parent).toBe(true);

    const children = data.filter(t => t.parent_id === 't1');
    expect(children).toHaveLength(2);
    // Regression (#8207): children used to be emitted without an account/date,
    // so the DB rejected the insert with
    // `"account" is required for table "transactions"`.
    for (const child of children) {
      expect(child.account).toBe('acc-id-1');
      expect(child.date).toBe('2020-01-05');
      expect(child.is_child).toBe(true);
      expect(child.parent_id).toBe('t1');
    }
    expect(children.map(c => c.amount).sort((a, b) => b - a)).toEqual([
      4000, 1000,
    ]);

    // The new child rows are inserted, and every one must carry the account.
    expect(diff.added).toHaveLength(2);
    expect(diff.added.every(t => t.account === 'acc-id-1')).toBe(true);
  });
});
