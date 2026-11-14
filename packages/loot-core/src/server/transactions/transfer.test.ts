// @ts-strict-ignore
import { expectSnapshotWithDiffer } from '#mocks/util';
import * as db from '#server/db';

import { app } from './app';
import * as transfer from './transfer';

beforeEach(global.emptyDatabase());

function getAllTransactions() {
  return db.all<db.DbViewTransaction & { payee_name: db.DbPayee['name'] }>(
    `SELECT t.*, p.name as payee_name
       FROM v_transactions t
       LEFT JOIN payees p ON p.id = t.payee
       ORDER BY date DESC, amount DESC, id
     `,
  );
}

async function prepareDatabase() {
  await db.insertCategoryGroup({ id: 'group1', name: 'group1', is_income: 0 });
  await db.insertCategory({
    id: '1',
    name: 'cat1',
    cat_group: 'group1',
    is_income: 0,
  });
  await db.insertAccount({ id: 'one', name: 'one' });
  await db.insertAccount({ id: 'two', name: 'two' });
  await db.insertAccount({ id: 'three', name: 'three', offbudget: 1 });
  await db.insertPayee({ name: '', transfer_acct: 'one' });
  await db.insertPayee({ name: '', transfer_acct: 'two' });
  await db.insertPayee({
    name: '',
    transfer_acct: 'three',
  });
}

type Transaction = {
  account: string;
  amount: number;
  category?: string;
  date: string;
  id?: string;
  notes?: string;
  payee: string;
  transfer_id?: string;
  is_parent?: boolean;
  is_child?: boolean;
  parent_id?: string;
};

describe('Transfer', () => {
  test('transfers are properly inserted/updated/deleted', async () => {
    await prepareDatabase();

    let transaction: Transaction = {
      account: 'one',
      amount: 5000,
      payee: await db.insertPayee({ name: 'Non-transfer' }),
      date: '2017-01-01',
    };
    await db.insertTransaction(transaction);
    await transfer.onInsert(transaction);

    const differ = expectSnapshotWithDiffer(await getAllTransactions());

    const transferTwo = await db.first<db.DbPayee>(
      "SELECT * FROM payees WHERE transfer_acct = 'two'",
    );
    const transferThree = await db.first<db.DbPayee>(
      "SELECT * FROM payees WHERE transfer_acct = 'three'",
    );

    transaction = {
      account: 'one',
      amount: 5000,
      payee: transferTwo.id,
      date: '2017-01-01',
    };
    transaction.id = await db.insertTransaction(transaction);
    await transfer.onInsert(transaction);
    differ.expectToMatchDiff(await getAllTransactions());

    // Fill the transaction out
    transaction = await db.getTransaction(transaction.id);
    expect(transaction.transfer_id).toBeDefined();

    transaction = {
      ...transaction,
      date: '2017-01-05',
      notes: 'This is a note',
    };
    await db.updateTransaction(transaction);
    await transfer.onUpdate(transaction);
    differ.expectToMatchDiff(await getAllTransactions());

    transaction = {
      ...transaction,
      payee: transferThree.id,
    };
    await db.updateTransaction(transaction);
    await transfer.onUpdate(transaction);
    differ.expectToMatchDiff(await getAllTransactions());

    transaction = {
      ...transaction,
      payee: await db.insertPayee({ name: 'Not transferred anymore' }),
    };
    await db.updateTransaction(transaction);
    await transfer.onUpdate(transaction);
    differ.expectToMatchDiff(await getAllTransactions());

    // Make sure it's not a linked transaction anymore
    transaction = await db.getTransaction(transaction.id);
    expect(transaction.transfer_id).toBeNull();

    // Re-transfer it
    transaction = {
      ...transaction,
      payee: transferTwo.id,
    };
    await db.updateTransaction(transaction);
    await transfer.onUpdate(transaction);
    differ.expectToMatchDiff(await getAllTransactions());

    transaction = await db.getTransaction(transaction.id);
    expect(transaction.transfer_id).toBeDefined();

    await db.deleteTransaction(transaction);
    await transfer.onDelete(transaction);
    differ.expectToMatchDiff(await getAllTransactions());
  });

  test('transfers are properly de-categorized', async () => {
    await prepareDatabase();

    const transferTwo = await db.first<db.DbPayee>(
      "SELECT * FROM payees WHERE transfer_acct = 'two'",
    );
    const transferThree = await db.first<db.DbPayee>(
      "SELECT * FROM payees WHERE transfer_acct = 'three'",
    );

    let transaction: Transaction = {
      account: 'one',
      amount: 5000,
      payee: await db.insertPayee({ name: 'Non-transfer' }),
      date: '2017-01-01',
      category: '1',
    };
    transaction.id = await db.insertTransaction(transaction);
    await transfer.onInsert(transaction);

    const differ = expectSnapshotWithDiffer(await getAllTransactions());

    transaction = {
      ...(await db.getTransaction(transaction.id)),
      payee: transferThree.id,
      notes: 'hi',
    };
    await db.updateTransaction(transaction);
    await transfer.onUpdate(transaction);
    differ.expectToMatchDiff(await getAllTransactions());

    transaction = {
      ...(await db.getTransaction(transaction.id)),
      payee: transferTwo.id,
    };
    await db.updateTransaction(transaction);
    await transfer.onUpdate(transaction);
    differ.expectToMatchDiff(await getAllTransactions());
  });

  test('existing transactions are linked as a transfer', async () => {
    await prepareDatabase();
    const payee = await db.insertPayee({ name: 'Bank' });

    const insert = (account: string, amount: number) =>
      db.insertTransaction({
        account,
        amount,
        payee,
        category: '1',
        date: '2017-01-01',
        notes: account,
      });
    const getPayeeOf = (account: string) =>
      db.first<db.DbPayee>('SELECT * FROM payees WHERE transfer_acct = ?', [
        account,
      ]);

    const out = await insert('one', -5000);
    const into = await insert('two', 5000);
    expect(
      await transfer.linkTransfer(
        await db.getTransaction(out),
        await db.getTransaction(into),
      ),
    ).toBe(true);
    expect(await db.getTransaction(out)).toMatchObject({
      payee: (await getPayeeOf('two')).id,
      transfer_id: into,
      category: null,
      notes: 'one',
    });
    expect(await db.getTransaction(into)).toMatchObject({
      payee: (await getPayeeOf('one')).id,
      transfer_id: out,
      category: null,
      notes: 'two',
    });

    // A transfer to an off-budget account keeps its category
    const payment = await insert('one', -7000);
    const received = await insert('three', 7000);
    expect(
      await transfer.linkTransfer(
        await db.getTransaction(payment),
        await db.getTransaction(received),
      ),
    ).toBe(false);
    expect(await db.getTransaction(payment)).toMatchObject({
      transfer_id: received,
      category: '1',
    });
  });

  test('Make transfer rejects a split parent', async () => {
    await prepareDatabase();
    const payee = await db.insertPayee({ name: 'Bank' });
    const parent = await db.insertTransaction({
      account: 'one',
      amount: -5000,
      payee,
      date: '2017-01-01',
      is_parent: true,
    });
    const other = await db.insertTransaction({
      account: 'two',
      amount: 5000,
      payee,
      date: '2017-01-01',
    });

    await expect(
      app.handlers['transactions-link-transfer']({ ids: [parent, other] }),
    ).rejects.toThrow('split parent');

    expect(await db.getTransaction(parent)).toMatchObject({
      transfer_id: null,
    });
    expect(await db.getTransaction(other)).toMatchObject({ transfer_id: null });
  });

  test('a new transfer links to the chosen existing transaction', async () => {
    await prepareDatabase();
    const [transferOne, transferTwo] = await Promise.all([
      db.first<db.DbPayee>("SELECT * FROM payees WHERE transfer_acct = 'one'"),
      db.first<db.DbPayee>("SELECT * FROM payees WHERE transfer_acct = 'two'"),
    ]);
    const bank = await db.insertPayee({ name: 'Bank' });
    const existing = await db.insertTransaction({
      account: 'two',
      amount: 5000,
      payee: bank,
      category: '1',
      date: '2017-01-03',
      notes: 'from the bank',
    });
    const differentAmount = await db.insertTransaction({
      account: 'two',
      amount: 4000,
      payee: bank,
      date: '2017-01-03',
    });

    const transaction: Transaction = {
      account: 'one',
      amount: -5000,
      payee: transferTwo.id,
      date: '2017-01-01',
    };
    transaction.id = await db.insertTransaction(transaction);
    await transfer.onInsert(transaction, existing);

    expect(await db.getTransaction(transaction.id)).toMatchObject({
      transfer_id: existing,
    });
    expect(await db.getTransaction(existing)).toMatchObject({
      payee: transferOne.id,
      transfer_id: transaction.id,
      category: null,
      date: '2017-01-03',
      notes: 'from the bank',
    });
    expect(await getAllTransactions()).toHaveLength(3);

    // A match that no longer fits creates a new transaction instead
    const second: Transaction = {
      account: 'one',
      amount: -5000,
      payee: transferTwo.id,
      date: '2017-01-01',
    };
    second.id = await db.insertTransaction(second);
    await transfer.onInsert(second, differentAmount);

    const created = (await db.getTransaction(second.id)).transfer_id;
    expect(created).not.toBe(differentAmount);
    expect(await db.getTransaction(created)).toMatchObject({
      account: 'two',
      amount: 5000,
    });
    expect(await db.getTransaction(differentAmount)).toMatchObject({
      transfer_id: null,
    });
  });

  test('split transfers are retained on child transactions', async () => {
    // test: first add a txn having a transfer acct payee
    // then mark it as `is_parent` and add a child txn
    // the child txn should have a different transfer acct payee
    // and `is_child` set to true
    await prepareDatabase();

    const [transferOne, transferTwo] = await Promise.all([
      db.first<db.DbPayee>("SELECT * FROM payees WHERE transfer_acct = 'one'"),
      db.first<db.DbPayee>("SELECT * FROM payees WHERE transfer_acct = 'two'"),
    ]);

    let parent: Transaction = {
      account: 'one',
      amount: 5000,
      payee: transferTwo.id,
      date: '2017-01-01',
    };
    parent.id = await db.insertTransaction(parent);
    await transfer.onInsert(parent);
    parent = await db.getTransaction(parent.id);

    const differ = expectSnapshotWithDiffer(await getAllTransactions());

    // mark the txn as parent
    await db.updateTransaction({ id: parent.id, is_parent: true });
    await transfer.onUpdate(parent);
    differ.expectToMatchDiff(await getAllTransactions());

    // add a child txn
    let child: Transaction = {
      account: 'one',
      amount: 2000,
      payee: transferOne.id,
      date: '2017-01-01',
      is_child: true,
      parent_id: parent.id,
    };
    child.id = await db.insertTransaction(child);
    await transfer.onInsert(child);
    differ.expectToMatchDiff(await getAllTransactions());

    // ensure that the child txn has the correct transfer acct payee
    child = await db.getTransaction(child.id);
    expect(child.transfer_id).not.toBe(parent.transfer_id);
    expect(child.payee).toBe(transferOne.id);
  });
});
