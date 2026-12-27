import * as db from '#server/db';

import { applyActions } from './transaction-rules';

beforeEach(global.emptyDatabase());

const date = '2026-01-15';

async function prepareDatabase() {
  await db.insertCategoryGroup({ id: 'group', name: 'group', is_income: 0 });
  await db.insertCategory({
    id: 'food',
    name: 'food',
    cat_group: 'group',
    is_income: 0,
  });
  for (const id of ['a', 'b']) {
    await db.insertAccount({ id, name: id });
    await db.insertPayee({ id: `to-${id}`, name: '', transfer_acct: id });
    await db.insertPayee({ id: `payee-${id}`, name: `payee ${id}` });
  }
  await db.insertTransaction({
    id: 'out',
    account: 'a',
    amount: -2500,
    payee: 'payee-b',
    category: 'food',
    date,
  });
}

async function insertIncoming(id: string, fields = {}) {
  await db.insertTransaction({
    id,
    account: 'b',
    amount: 2500,
    payee: 'payee-a',
    date,
    ...fields,
  });
}

async function makeTransfer(ids: string[]) {
  const transactions = await Promise.all(ids.map(id => db.getTransaction(id)));
  return applyActions(transactions, [
    { op: 'set', field: 'payee', value: 'to-b', options: {} },
  ]);
}

async function getBalance(account: string) {
  const row = await db.first<{ total: number }>(
    'SELECT SUM(amount) AS total FROM v_transactions WHERE account = ?',
    [account],
  );
  return row?.total;
}

describe('applying a rule that makes a transaction a transfer', () => {
  beforeEach(prepareDatabase);

  it('links the transaction that already records the other side', async () => {
    await insertIncoming('in');

    const result = await makeTransfer(['out']);

    expect(result?.updated).toEqual([
      { id: 'out', transfer_id: 'in', category: null },
    ]);
    expect(await db.getTransaction('out')).toMatchObject({
      transfer_id: 'in',
      category: null,
    });
    expect(await db.getTransaction('in')).toMatchObject({
      transfer_id: 'out',
      payee: 'to-a',
    });
    expect(await getBalance('a')).toBe(-2500);
    expect(await getBalance('b')).toBe(2500);
  });

  it.each([
    ['it is on another date', { date: '2026-01-16' }],
    ['the amount differs', { amount: 2400 }],
    ['it is reconciled', { reconciled: true }],
    ['it is a split', { is_parent: true }],
  ])('adds a new transaction when %s', async (_, fields) => {
    await insertIncoming('in', fields);

    await makeTransfer(['out']);

    const { transfer_id: transferId } = await db.getTransaction('out');
    expect(transferId).toBeTruthy();
    expect(transferId).not.toBe('in');
  });

  it('adds a new transaction when more than one could match', async () => {
    await insertIncoming('in-1');
    await insertIncoming('in-2');

    await makeTransfer(['out']);

    const { transfer_id: transferId } = await db.getTransaction('out');
    expect(['in-1', 'in-2']).not.toContain(transferId);
  });

  it('links a transaction to only one of several transfers', async () => {
    await insertIncoming('in');
    await db.insertTransaction({
      id: 'out-2',
      account: 'a',
      amount: -2500,
      payee: 'payee-b',
      date,
    });

    await makeTransfer(['out', 'out-2']);

    const transferIds = [
      (await db.getTransaction('out')).transfer_id,
      (await db.getTransaction('out-2')).transfer_id,
    ];
    expect(new Set(transferIds).size).toBe(2);
    expect(transferIds.filter(id => id === 'in')).toHaveLength(1);
    expect(await getBalance('b')).toBe(5000);
  });
});
