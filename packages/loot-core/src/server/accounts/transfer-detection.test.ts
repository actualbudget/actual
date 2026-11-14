import { aqlQuery } from '#server/aql';
import * as db from '#server/db';
import { loadMappings } from '#server/db/mappings';
import { batchUpdateTransactions } from '#server/transactions';
import { app as transactionsApp } from '#server/transactions/app';
import { insertRule, loadRules } from '#server/transactions/transaction-rules';
import { q } from '#shared/query';
import type { TransactionEntity } from '#types/models';

import { linkDetectedTransfers } from './transfer-detection';

beforeEach(global.emptyDatabase());

async function prepareDatabase() {
  await db.insertCategoryGroup({ id: 'group', name: 'group', is_income: 0 });
  await db.insertCategory({
    id: 'food',
    name: 'food',
    cat_group: 'group',
    is_income: 0,
  });

  for (const id of ['checking', 'savings', 'card']) {
    await db.insertAccount({ id, name: id });
    await db.insertPayee({
      id: 'transfer-' + id,
      name: '',
      transfer_acct: id,
    });
  }
  await db.insertPayee({ id: 'bank-payee', name: 'Online transfer' });
}

function insertTransaction(
  transaction: Partial<TransactionEntity> &
    Pick<TransactionEntity, 'account' | 'amount'>,
) {
  return db.insertTransaction({
    date: '2024-03-10',
    payee: 'bank-payee',
    ...transaction,
  });
}

async function getTransaction(
  id: TransactionEntity['id'],
): Promise<TransactionEntity> {
  const { data } = await aqlQuery(q('transactions').filter({ id }).select('*'));
  return data[0];
}

async function expectUnlinked(...ids: Array<TransactionEntity['id']>) {
  for (const id of ids) {
    expect(await getTransaction(id)).toMatchObject({
      payee: 'bank-payee',
      transfer_id: null,
    });
  }
}

describe('linkDetectedTransfers', () => {
  beforeEach(prepareDatabase);

  test('links a transaction to the other side of the transfer', async () => {
    const outgoing = await insertTransaction({
      account: 'checking',
      amount: -5000,
      category: 'food',
      imported_payee: 'To savings',
    });
    const incoming = await insertTransaction({
      account: 'savings',
      amount: 5000,
      date: '2024-03-11',
      notes: 'monthly savings',
    });

    expect(await linkDetectedTransfers([incoming])).toEqual([outgoing]);

    expect(await getTransaction(outgoing)).toMatchObject({
      payee: 'transfer-savings',
      transfer_id: incoming,
      category: null,
      imported_payee: 'To savings',
    });
    expect(await getTransaction(incoming)).toMatchObject({
      payee: 'transfer-checking',
      transfer_id: outgoing,
      category: null,
      notes: 'monthly savings',
    });
  });

  test('unlinking keeps both sides with their reported payee and runs the rules', async () => {
    await loadMappings();
    await loadRules();
    await insertRule({
      stage: null,
      conditionsOp: 'and',
      conditions: [{ op: 'is', field: 'imported_payee', value: 'To savings' }],
      actions: [{ op: 'set', field: 'category', value: 'food' }],
    });
    const outgoing = await insertTransaction({
      account: 'checking',
      amount: -5000,
      category: 'food',
      imported_payee: 'To savings',
    });
    const incoming = await insertTransaction({
      account: 'savings',
      amount: 5000,
      imported_payee: 'From checking',
    });
    await linkDetectedTransfers([incoming]);

    await transactionsApp.handlers['transactions-unlink-transfer']({
      id: incoming,
    });

    const outgoingPayee = await db.getPayeeByName('To savings');
    const incomingPayee = await db.getPayeeByName('From checking');
    expect(outgoingPayee).not.toBeNull();
    expect(incomingPayee).not.toBeNull();
    expect(await getTransaction(outgoing)).toMatchObject({
      payee: outgoingPayee?.id,
      transfer_id: null,
      category: 'food',
    });
    expect(await getTransaction(incoming)).toMatchObject({
      payee: incomingPayee?.id,
      transfer_id: null,
      category: null,
    });
  });

  test('links transactions up to four days apart', async () => {
    const friday = await insertTransaction({
      account: 'checking',
      amount: -5000,
      date: '2024-03-08',
    });
    const tuesday = await insertTransaction({
      account: 'savings',
      amount: 5000,
      date: '2024-03-12',
    });
    const tooEarly = await insertTransaction({
      account: 'checking',
      amount: -7500,
      date: '2024-03-08',
    });
    const tooLate = await insertTransaction({
      account: 'savings',
      amount: 7500,
      date: '2024-03-13',
    });

    expect(await linkDetectedTransfers([tuesday, tooLate])).toEqual([friday]);
    expect(await getTransaction(tuesday)).toMatchObject({
      transfer_id: friday,
    });
    await expectUnlinked(tooEarly, tooLate);
  });

  test('does not guess when multiple counterparts or competitors exist', async () => {
    // One incoming transaction with two possible outgoing counterparts
    const incoming = await insertTransaction({
      account: 'savings',
      amount: 5000,
    });
    const fromChecking = await insertTransaction({
      account: 'checking',
      amount: -5000,
    });
    const fromCard = await insertTransaction({
      account: 'card',
      amount: -5000,
      date: '2024-03-12',
    });

    expect(await linkDetectedTransfers([incoming])).toEqual([]);
    await expectUnlinked(incoming, fromChecking, fromCard);

    // Two incoming transactions competing for one outgoing counterpart
    const outgoing = await insertTransaction({
      account: 'checking',
      amount: -8000,
    });
    const first = await insertTransaction({ account: 'savings', amount: 8000 });
    const second = await insertTransaction({
      account: 'savings',
      amount: 8000,
      date: '2024-03-13',
    });

    expect(await linkDetectedTransfers([first])).toEqual([]);
    await expectUnlinked(outgoing, first, second);
  });

  test('links a pair once when both sides are given', async () => {
    const outgoing = await insertTransaction({
      account: 'checking',
      amount: -5000,
    });
    const incoming = await insertTransaction({
      account: 'savings',
      amount: 5000,
    });

    expect(await linkDetectedTransfers([outgoing, incoming])).toHaveLength(1);
    expect(await getTransaction(outgoing)).toMatchObject({
      payee: 'transfer-savings',
      transfer_id: incoming,
    });
    expect(await getTransaction(incoming)).toMatchObject({
      payee: 'transfer-checking',
      transfer_id: outgoing,
    });
  });

  test.each([
    ['same account', { account: 'savings' }],
    ['reconciled transaction', { reconciled: true }],
    ['starting balance', { starting_balance_flag: true }],
    ['deleted transaction', { tombstone: true }],
    ['split parent', { is_parent: true }],
    ['split child', { is_child: true, parent_id: 'some-parent' }],
    [
      'existing transfer',
      { payee: 'transfer-card', transfer_id: 'existing-other' },
    ],
  ])('does not link to a %s', async (_, fields) => {
    await insertTransaction({
      account: 'checking',
      amount: -5000,
      ...fields,
    });
    const incoming = await insertTransaction({
      account: 'savings',
      amount: 5000,
    });

    expect(await linkDetectedTransfers([incoming])).toEqual([]);
    await expectUnlinked(incoming);
  });

  test('does not link to a transaction in a closed account', async () => {
    await db.updateAccount({ id: 'checking', closed: 1 });
    const existing = await insertTransaction({
      account: 'checking',
      amount: -5000,
    });
    const incoming = await insertTransaction({
      account: 'savings',
      amount: 5000,
    });

    expect(await linkDetectedTransfers([incoming])).toEqual([]);
    await expectUnlinked(existing, incoming);
  });

  test('does not link a reimported transaction in either direction after undo', async () => {
    const outgoing = await insertTransaction({
      account: 'checking',
      amount: -5000,
    });
    const incoming = await insertTransaction({
      account: 'savings',
      amount: 5000,
      imported_id: 'bank-id',
    });
    expect(await linkDetectedTransfers([incoming])).toEqual([outgoing]);

    // Changing the payee back deletes the other side, which sync reimports
    await batchUpdateTransactions({
      updated: [{ id: outgoing, payee: 'bank-payee' }],
    });
    const importedAgain = await insertTransaction({
      account: 'savings',
      amount: 5000,
      imported_id: 'bank-id',
    });

    // Reimported side is not linked back to outgoing
    expect(await linkDetectedTransfers([importedAgain])).toEqual([]);
    await expectUnlinked(outgoing, importedAgain);

    // Nor is a new transaction linked to the reimported side as counterpart
    await db.updateTransaction({ id: outgoing, reconciled: true });
    const unrelated = await insertTransaction({
      account: 'card',
      amount: -5000,
      date: '2024-03-11',
    });
    expect(await linkDetectedTransfers([unrelated])).toEqual([]);
    await expectUnlinked(importedAgain, unrelated);
  });
});
