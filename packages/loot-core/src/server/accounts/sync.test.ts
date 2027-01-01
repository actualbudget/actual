// @ts-strict-ignore
import * as asyncStorage from '#platform/server/asyncStorage';
import * as db from '#server/db';
import { loadMappings } from '#server/db/mappings';
import { post } from '#server/post';
import * as requests from '#server/post';
import { loadPrefs, savePrefs } from '#server/prefs';
import { getServer } from '#server/server-config';
import { setSyncingMode } from '#server/sync';
import { handlers } from '#server/tests/mockSyncServer';
import { insertRule, loadRules } from '#server/transactions/transaction-rules';
import * as monthUtils from '#shared/months';
import type { ImportTransactionsOpts } from '#types/api-handlers';
import type { SyncedPrefs } from '#types/prefs';

import { app as accountsApp } from './app';
import {
  addTransactions,
  compareFuzzyMatchCandidates,
  reconcileTransactions,
  simpleFinBatchSync,
} from './sync';

vi.mock('#shared/months', async () => ({
  ...(await vi.importActual('#shared/months')),
  currentDay: vi.fn(),
  currentMonth: vi.fn(),
}));

beforeEach(async () => {
  vi.resetAllMocks();
  vi.mocked(monthUtils.currentDay).mockReturnValue('2017-10-15');
  vi.mocked(monthUtils.currentMonth).mockReturnValue('2017-10');
  await global.emptyDatabase()();
  await loadMappings();
  await loadRules();
});

function getAllTransactions() {
  return db.all<
    db.DbViewTransactionInternal & { payee_name: db.DbPayee['name'] }
  >(
    `SELECT t.*, p.name as payee_name
       FROM v_transactions_internal t
       LEFT JOIN payees p ON p.id = t.payee
       ORDER BY date DESC, amount DESC, id
     `,
  );
}

async function prepareDatabase() {
  await db.insertCategoryGroup({ id: 'group1', name: 'group1', is_income: 1 });
  await db.insertCategory({
    name: 'income',
    cat_group: 'group1',
    is_income: 1,
  });

  const { accounts } = await post(getServer().GOCARDLESS_SERVER + '/accounts', {
    client_id: '',
    group_id: '',
    item_id: '1',
  });
  const acct = accounts[0];

  const id = await db.insertAccount({
    id: 'one',
    account_id: acct.account_id,
    name: acct.official_name,
    balance_current: acct.balances.current,
  });
  await db.insertPayee({
    id: 'transfer-' + id,
    name: '',
    transfer_acct: id,
  });

  return { id, account_id: acct.account_id };
}

async function getAllPayees() {
  return (await db.getPayees()).filter(p => p.transfer_acct == null);
}

describe('Account sync', () => {
  test('reconcile creates payees correctly', async () => {
    const { id } = await prepareDatabase();

    let payees = await getAllPayees();
    expect(payees.length).toBe(0);

    await reconcileTransactions(id, [
      { date: '2020-01-02', payee_name: 'bakkerij', amount: 4133 },
      { date: '2020-01-03', payee_name: 'kroger', amount: 5000 },
    ]);

    payees = await getAllPayees();
    expect(payees.length).toBe(2);

    const transactions = await getAllTransactions();
    expect(transactions.length).toBe(2);
    expect(transactions.find(t => t.amount === 4133).payee).toBe(
      payees.find(p => p.name === 'Bakkerij').id,
    );
    expect(transactions.find(t => t.amount === 5000).payee).toBe(
      payees.find(p => p.name === 'Kroger').id,
    );
  });

  test('reconcile title-cases the payee name by default', async () => {
    const { id } = await prepareDatabase();

    await reconcileTransactions(id, [
      {
        date: '2020-01-02',
        payee_name: 'Nintendo Store New York NY',
        amount: 4133,
      },
    ]);

    const payees = await getAllPayees();
    expect(payees.length).toBe(1);
    expect(payees[0].name).toBe('Nintendo Store New York Ny');

    const transactions = await getAllTransactions();
    expect(transactions[0].imported_payee).toBe('Nintendo Store New York Ny');
  });

  test('transactions-import title-cases the payee name by default', async () => {
    const { id } = await prepareDatabase();

    await accountsApp.handlers['transactions-import']({
      accountId: id,
      transactions: [
        {
          account: id,
          date: '2020-01-02',
          payee_name: 'Nintendo Store New York NY',
          amount: 4133,
        },
      ],
      isPreview: false,
    });

    const payees = await getAllPayees();
    expect(payees.length).toBe(1);
    expect(payees[0].name).toBe('Nintendo Store New York Ny');

    const transactions = await getAllTransactions();
    expect(transactions[0].imported_payee).toBe('Nintendo Store New York Ny');
  });

  test("transactions-import keeps the payee name with payeeNameNormalization 'original'", async () => {
    const { id } = await prepareDatabase();

    await accountsApp.handlers['transactions-import']({
      accountId: id,
      transactions: [
        {
          account: id,
          date: '2020-01-02',
          payee_name: 'Nintendo Store New York NY',
          amount: 4133,
        },
      ],
      isPreview: false,
      opts: { payeeNameNormalization: 'original' },
    });

    const payees = await getAllPayees();
    expect(payees.length).toBe(1);
    expect(payees[0].name).toBe('Nintendo Store New York NY');

    const transactions = await getAllTransactions();
    expect(transactions[0].imported_payee).toBe('Nintendo Store New York NY');
  });

  test("transactions-import trims the payee name with payeeNameNormalization 'original'", async () => {
    const { id } = await prepareDatabase();

    await accountsApp.handlers['transactions-import']({
      accountId: id,
      transactions: [
        {
          account: id,
          date: '2020-01-02',
          payee_name: '  Nintendo Store New York NY  ',
          amount: 4133,
        },
      ],
      isPreview: false,
      opts: { payeeNameNormalization: 'original' },
    });

    const payees = await getAllPayees();
    expect(payees.length).toBe(1);
    expect(payees[0].name).toBe('Nintendo Store New York NY');

    const transactions = await getAllTransactions();
    expect(transactions[0].imported_payee).toBe('Nintendo Store New York NY');
  });

  test('transactions-import rejects an unknown payeeNameNormalization', async () => {
    const { id } = await prepareDatabase();

    await expect(
      accountsApp.handlers['transactions-import']({
        accountId: id,
        transactions: [
          {
            account: id,
            date: '2020-01-02',
            payee_name: 'Nintendo Store New York NY',
            amount: 4133,
          },
        ],
        isPreview: false,
        opts: {
          payeeNameNormalization: 'titlecase',
        } as unknown as ImportTransactionsOpts,
      }),
    ).rejects.toThrow(/payeeNameNormalization/);

    expect(await getAllPayees()).toEqual([]);
  });

  test('reconcile handles transactions with undefined fields', async () => {
    const { id: acctId } = await prepareDatabase();

    await db.insertTransaction({
      id: 'one',
      account: acctId,
      amount: 2948,
      date: '2020-01-01',
    });

    await reconcileTransactions(acctId, [
      { date: '2020-01-02' },
      { date: '2020-01-01', amount: 2948 },
    ]);

    const transactions = await getAllTransactions();
    expect(transactions.length).toBe(2);
    expect(transactions).toMatchSnapshot();

    // No payees should be created
    const payees = await getAllPayees();
    expect(payees.length).toBe(0);

    // Make _at least_ the date is required
    await expect(reconcileTransactions(acctId, [{}])).rejects.toThrow(
      /`date` is required/,
    );
  });

  test('reconcile doesnt rematch deleted transactions if reimport disabled', async () => {
    const { id: acctId } = await prepareDatabase();
    const reimportKey =
      `sync-reimport-deleted-${acctId}` satisfies keyof SyncedPrefs;
    await db.update('preferences', { id: reimportKey, value: 'false' });

    await reconcileTransactions(acctId, [
      { date: '2020-01-01', imported_id: 'finid' },
    ]);

    const transactions1 = await getAllTransactions();
    expect(transactions1.length).toBe(1);

    await db.deleteTransaction(transactions1[0]);

    await reconcileTransactions(acctId, [
      { date: '2020-01-01', imported_id: 'finid' },
    ]);
    const transactions2 = await getAllTransactions();
    expect(transactions2.length).toBe(1);
    expect(transactions2).toMatchSnapshot();
  });

  test('reconcile does rematch deleted transactions by default', async () => {
    const { id: acctId } = await prepareDatabase();

    await reconcileTransactions(acctId, [
      { date: '2020-01-01', imported_id: 'finid' },
    ]);

    const transactions1 = await getAllTransactions();
    expect(transactions1.length).toBe(1);

    await db.deleteTransaction(transactions1[0]);

    await reconcileTransactions(acctId, [
      { date: '2020-01-01', imported_id: 'finid' },
    ]);
    const transactions2 = await getAllTransactions();
    expect(transactions2.length).toBe(2);
    expect(transactions2).toMatchSnapshot();
  });

  test('reconcile doesnt rematch deleted transactions with reimportDeleted override false', async () => {
    const { id: acctId } = await prepareDatabase();

    await reconcileTransactions(acctId, [
      { date: '2020-01-01', imported_id: 'finid-override' },
    ]);

    const transactions1 = await getAllTransactions();
    expect(transactions1.length).toBe(1);

    await db.deleteTransaction(transactions1[0]);

    await reconcileTransactions(
      acctId,
      [{ date: '2020-01-01', imported_id: 'finid-override' }],
      { reimportDeleted: false },
    );
    const transactions2 = await getAllTransactions();
    expect(transactions2.length).toBe(1);
  });

  test('reconcile does rematch deleted transactions with reimportDeleted override true', async () => {
    const { id: acctId } = await prepareDatabase();

    await reconcileTransactions(acctId, [
      { date: '2020-01-01', imported_id: 'finid-override2' },
    ]);

    const transactions1 = await getAllTransactions();
    expect(transactions1.length).toBe(1);

    await db.deleteTransaction(transactions1[0]);

    await reconcileTransactions(
      acctId,
      [{ date: '2020-01-01', imported_id: 'finid-override2' }],
      { reimportDeleted: true },
    );
    const transactions2 = await getAllTransactions();
    expect(transactions2.length).toBe(2);
  });

  test('reimportDeleted override takes precedence over stored preference', async () => {
    const { id: acctId } = await prepareDatabase();
    const reimportKey =
      `sync-reimport-deleted-${acctId}` satisfies keyof SyncedPrefs;
    // Preference says reimport (true), but override says don't (false)
    await db.update('preferences', { id: reimportKey, value: 'true' });

    await reconcileTransactions(acctId, [
      { date: '2020-01-01', imported_id: 'finid-precedence' },
    ]);

    const transactions1 = await getAllTransactions();
    expect(transactions1.length).toBe(1);

    await db.deleteTransaction(transactions1[0]);

    await reconcileTransactions(
      acctId,
      [{ date: '2020-01-01', imported_id: 'finid-precedence' }],
      { reimportDeleted: false },
    );
    const transactions2 = await getAllTransactions();
    expect(transactions2.length).toBe(1);
  });

  test('reconcile run rules with inferred payee', async () => {
    const { id: acctId } = await prepareDatabase();
    await db.insertCategoryGroup({
      id: 'group2',
      name: 'group2',
    });
    const catId = await db.insertCategory({
      name: 'Food',
      cat_group: 'group2',
    });

    const payeeId = await db.insertPayee({ name: 'bakkerij' });

    await insertRule({
      stage: null,
      conditionsOp: 'and',
      conditions: [{ op: 'is', field: 'payee', value: payeeId }],
      actions: [{ op: 'set', field: 'category', value: catId }],
    });

    await reconcileTransactions(acctId, [
      { date: '2020-01-02', payee_name: 'Bakkerij', amount: 4133 },
    ]);

    const transactions = await getAllTransactions();
    // Even though the payee was inferred from the string name (no
    // renaming rules ran), it should match the above rule and set the
    // category
    expect(transactions.length).toBe(1);
    expect(transactions[0].payee).toBe(payeeId);
    expect(transactions[0].category).toBe(catId);

    // It also should not have created a payee
    const payees = await getAllPayees();
    expect(payees.length).toBe(1);
    expect(payees[0].id).toBe(payeeId);
  });

  test('reconcile preview does not create payees from rules', async () => {
    const { id: acctId } = await prepareDatabase();

    await insertRule({
      stage: null,
      conditionsOp: 'and',
      conditions: [{ op: 'is', field: 'imported_payee', value: 'Bakkerij' }],
      actions: [{ op: 'set', field: 'payee_name', value: 'New Payee' }],
    });

    const transactions = [
      { date: '2020-01-02', payee_name: 'bakkerij', amount: 4133 },
    ];

    const preview = await reconcileTransactions(acctId, transactions, {
      isPreview: true,
    });

    expect(preview.added).toHaveLength(1);
    expect(preview.updated).toHaveLength(0);
    // A preview must not persist the payee that the rule resolved.
    expect(await getAllPayees()).toEqual([]);
    expect(await getAllTransactions()).toEqual([]);

    // Repeated previews stay side-effect free too.
    await reconcileTransactions(acctId, transactions, { isPreview: true });
    expect(await getAllPayees()).toEqual([]);
    expect(await getAllTransactions()).toEqual([]);

    // The real import still creates and assigns the payee.
    await reconcileTransactions(acctId, transactions);
    const payees = await getAllPayees();
    expect(payees.map(p => p.name)).toEqual(['New Payee']);
    const imported = await getAllTransactions();
    expect(imported).toHaveLength(1);
    expect(imported[0].payee).toBe(payees[0].id);
  });

  test('reconcile preview keeps payee-based follow-up rules working', async () => {
    const { id: acctId } = await prepareDatabase();
    await db.insertCategoryGroup({ id: 'group2', name: 'group2' });
    const catId = await db.insertCategory({
      name: 'Food',
      cat_group: 'group2',
    });
    const payeeId = await db.insertPayee({ name: 'Existing Payee' });

    await insertRule({
      stage: null,
      conditionsOp: 'and',
      conditions: [{ op: 'is', field: 'imported_payee', value: 'Bakkerij' }],
      actions: [{ op: 'set', field: 'payee_name', value: 'Existing Payee' }],
    });
    await insertRule({
      stage: null,
      conditionsOp: 'and',
      conditions: [{ op: 'is', field: 'payee', value: payeeId }],
      actions: [{ op: 'set', field: 'category', value: catId }],
    });

    await db.insertTransaction({
      id: 'existing',
      account: acctId,
      amount: 4133,
      date: '2020-01-02',
    });

    const preview = await reconcileTransactions(
      acctId,
      [{ date: '2020-01-02', payee_name: 'bakkerij', amount: 4133 }],
      { isPreview: true },
    );

    // The payee resolved by the first rule is visible to the second one.
    expect(preview.updated).toEqual(['existing']);
    expect(preview.updatedPreview[0].transaction.category).toBe(catId);

    // And the preview persisted nothing.
    expect((await getAllPayees()).map(p => p.id)).toEqual([payeeId]);
    const transactions = await getAllTransactions();
    expect(transactions).toHaveLength(1);
    expect(transactions[0].id).toBe('existing');
  });

  test('reconcile avoids creating blank payees', async () => {
    const { id: acctId } = await prepareDatabase();

    await reconcileTransactions(acctId, [
      { date: '2020-01-02', payee_name: '     ', amount: 4133 },
    ]);

    const transactions = await getAllTransactions();
    // Even though the payee was inferred from the string name (no
    // renaming rules ran), it should match the above rule and set the
    // category
    expect(transactions.length).toBe(1);
    expect(transactions[0].payee).toBe(null);
    expect(transactions[0].amount).toBe(4133);
    expect(transactions[0].date).toBe(20200102);

    // It also should not have created a payee
    const payees = await getAllPayees();
    expect(payees.length).toBe(0);
  });

  test('reconcile run rules dont create unnecessary payees', async () => {
    const { id: acctId } = await prepareDatabase();

    const payeeId = await db.insertPayee({ name: 'bakkerij-renamed' });

    await insertRule({
      stage: null,
      conditionsOp: 'and',
      conditions: [{ op: 'is', field: 'imported_payee', value: 'Bakkerij' }],
      actions: [{ op: 'set', field: 'payee', value: payeeId }],
    });

    await reconcileTransactions(acctId, [
      { date: '2020-01-02', payee_name: 'bakkerij', amount: 4133 },
    ]);

    const payees = await getAllPayees();
    expect(payees.length).toBe(1);
    expect(payees[0].id).toBe(payeeId);

    const transactions = await getAllTransactions();
    expect(transactions.length).toBe(1);
    expect(transactions[0].payee).toBe(payeeId);
  });

  const testMapped = version => {
    test(`reconcile matches unmapped and mapped payees (${version})`, async () => {
      const { id: acctId } = await prepareDatabase();

      if (version === 'v1') {
        // This is quite complicated, but important to test. If a payee is
        // merged with another, a rule sets the payee of a transaction to
        // the updated one, make sure it still matches an existing
        // transaction that points to the old merged payee
      } else if (version === 'v2') {
        // This is similar to v1, but inverted: make sure that
        // if a rule sets the payee to an *old* payee, that it still
        // matches to a transaction with the new payee that it was merged
        // to
      }

      const payeeId1 = await db.insertPayee({ name: 'bakkerij2' });
      const payeeId2 = await db.insertPayee({ name: 'bakkerij-renamed' });

      // Insert a rule *before* payees are merged. Not that v2 would
      // fail if we inserted this rule after, because the rule would
      // set to an *old* payee but the matching would take place on a
      // *new* payee. But that's ok - it would fallback to matching
      // amount anyway, so while it loses some fidelity, it's an edge
      // case that we don't need to worry much about because the user
      // shouldn't be able able to create rules for a merged payee.
      // Unless they sync in a rule...
      await insertRule({
        stage: null,
        conditionsOp: 'and',
        conditions: [{ op: 'is', field: 'imported_payee', value: 'Bakkerij' }],
        actions: [{ op: 'set', field: 'payee', value: payeeId2 }],
      });

      if (version === 'v1') {
        await db.mergePayees(payeeId2, [payeeId1]);
      } else if (version === 'v2') {
        await db.mergePayees(payeeId1, [payeeId2]);
      }

      await db.insertTransaction({
        id: 'one',
        account: acctId,
        amount: -2947,
        date: '2017-10-15',
        payee: payeeId1,
      });
      // It will try to match to this one first, make sure it matches
      // the above transaction though
      await db.insertTransaction({
        id: 'two',
        account: acctId,
        amount: -2947,
        date: '2017-10-17',
        payee: null,
      });

      const { updated } = await reconcileTransactions(acctId, [
        {
          date: '2017-10-17',
          payee_name: 'bakkerij',
          amount: -2947,
          imported_id: 'imported1',
        },
      ]);

      const payees = await getAllPayees();
      expect(payees.length).toBe(1);
      expect(payees[0].id).toBe(version === 'v1' ? payeeId2 : payeeId1);

      expect(updated.length).toBe(1);
      expect(updated[0]).toBe('one');

      const transactions = await getAllTransactions();
      expect(transactions.length).toBe(2);
      expect(transactions.find(t => t.id === 'one').imported_id).toBe(
        'imported1',
      );
    });
  };

  testMapped('v1');
  testMapped('v2');

  test('addTransactions simply adds transactions', async () => {
    const { id: acctId } = await prepareDatabase();

    const payeeId = await db.insertPayee({ name: 'bakkerij-renamed' });

    // Make sure it still runs rules
    await insertRule({
      stage: null,
      conditionsOp: 'and',
      conditions: [{ op: 'is', field: 'imported_payee', value: 'Bakkerij' }],
      actions: [{ op: 'set', field: 'payee', value: payeeId }],
    });

    const transactions = [
      {
        date: '2017-10-17',
        payee_name: 'BAKKerij',
        amount: -2947,
      },
      {
        date: '2017-10-18',
        payee_name: 'bakkERIj2',
        amount: -2947,
      },
      {
        date: '2017-10-19',
        payee_name: 'bakkerij3',
        amount: -2947,
      },
      {
        date: '2017-10-20',
        payee_name: 'BakkeriJ3',
        amount: -2947,
      },
    ];

    const added = await addTransactions(acctId, transactions);
    expect(added.length).toBe(transactions.length);

    const payees = await getAllPayees();
    expect(payees.length).toBe(3);

    const getName = id => payees.find(p => p.id === id).name;

    const allTransactions = await getAllTransactions();
    expect(allTransactions.length).toBe(4);
    expect(allTransactions.map(t => getName(t.payee))).toEqual([
      'bakkerij3',
      'bakkerij3',
      'bakkERIj2',
      'bakkerij-renamed',
    ]);
  });

  test('reconcile matches a skipped transaction but does not import it', async () => {
    const { id } = await prepareDatabase();
    await reconcileTransactions(id, [
      { date: '2024-04-05', amount: -899, payee_name: 'Netflix' },
    ]);

    // The Netflix row matches the existing transaction and is skipped (the
    // user unchecked it). It must still take the match, so the coffee row
    // with the same amount is added and not merged into Netflix.
    const { added, updated } = await reconcileTransactions(id, [
      {
        date: '2024-04-05',
        amount: -899,
        payee_name: 'Netflix',
        notes: 'Subscription',
        skipTransaction: true,
      },
      { date: '2024-04-03', amount: -899, payee_name: 'Corner Coffee' },
    ]);

    expect(added).toHaveLength(1);
    expect(updated).toHaveLength(0);
    expect(
      (await getAllTransactions()).map(t => [t.date, t.payee_name, t.notes]),
    ).toEqual([
      [20240405, 'Netflix', null],
      [20240403, 'Corner Coffee', null],
    ]);
  });

  test("reconcile does not merge transactions with different 'imported_id' values", async () => {
    const { id } = await prepareDatabase();

    let payees = await getAllPayees();
    expect(payees.length).toBe(0);

    // Add first transaction
    await reconcileTransactions(id, [
      {
        date: '2024-04-05',
        amount: -1239,
        imported_payee: 'Acme Inc.',
        payee_name: 'Acme Inc.',
        imported_id: 'b85cdd57-5a1c-4ca5-bd54-12e5b56fa02c',
        notes: 'TEST TRANSACTION',
        cleared: true,
      },
    ]);

    payees = await getAllPayees();
    expect(payees.length).toBe(1);

    let transactions = await getAllTransactions();
    expect(transactions.length).toBe(1);

    // Add second transaction
    await reconcileTransactions(id, [
      {
        date: '2024-04-06',
        amount: -1239,
        imported_payee: 'Acme Inc.',
        payee_name: 'Acme Inc.',
        imported_id: 'ca1589b2-7bc3-4587-a157-476170b383a7',
        notes: 'TEST TRANSACTION',
        cleared: true,
      },
    ]);

    payees = await getAllPayees();
    expect(payees.length).toBe(1);

    transactions = await getAllTransactions();
    expect(transactions.length).toBe(2);

    expect(
      transactions.find(
        t => t.imported_id === 'b85cdd57-5a1c-4ca5-bd54-12e5b56fa02c',
      ).amount,
    ).toBe(-1239);
    expect(
      transactions.find(
        t => t.imported_id === 'ca1589b2-7bc3-4587-a157-476170b383a7',
      ).amount,
    ).toBe(-1239);
  });

  test('an import without a bank ID preserves the identity of a matched purchase', async () => {
    const { id } = await prepareDatabase();
    const purchase = {
      date: '2024-04-05',
      amount: -1234,
      payee_name: 'Grocer',
    };
    await reconcileTransactions(id, [{ ...purchase, imported_id: 'bank-A' }]);
    await reconcileTransactions(id, [purchase]);

    // A second purchase at the same shop can have the same date and amount.
    await reconcileTransactions(id, [{ ...purchase, imported_id: 'bank-B' }]);

    const transactions = await getAllTransactions();
    expect(transactions.map(t => t.imported_id).sort()).toEqual([
      'bank-A',
      'bank-B',
    ]);
  });

  describe('compareFuzzyMatchCandidates', () => {
    const transDate = '2024-04-05';
    const alreadyImported = {
      date: db.toDateRepr('2024-04-05'),
      imported_id: 'existing-import-id',
    };
    const notYetImported = {
      date: db.toDateRepr('2024-04-05'),
      imported_id: null,
    };

    test(
      'breaks a same-distance tie by preferring the unlinked candidate, ' +
        'regardless of which candidate is passed in first',
      () => {
        // Feed the comparator the already-imported candidate first -- the
        // pre-fix comparator (`aDistance - bDistance`, which never returns 0
        // for equal distances) would have kept it first. The sort must
        // still put the unlinked candidate ahead of it either way.
        expect(
          [alreadyImported, notYetImported].sort((a, b) =>
            compareFuzzyMatchCandidates(transDate, a, b),
          ),
        ).toEqual([notYetImported, alreadyImported]);

        expect(
          [notYetImported, alreadyImported].sort((a, b) =>
            compareFuzzyMatchCandidates(transDate, a, b),
          ),
        ).toEqual([notYetImported, alreadyImported]);
      },
    );

    test('prefers the closer date over imported_id status', () => {
      const fartherButUnlinked = {
        date: db.toDateRepr('2024-04-08'),
        imported_id: null,
      };

      expect(
        [fartherButUnlinked, alreadyImported].sort((a, b) =>
          compareFuzzyMatchCandidates(transDate, a, b),
        ),
      ).toEqual([alreadyImported, fartherButUnlinked]);
    });
  });

  test(
    'given two equally-dated candidates, an unlinked one is preferred over ' +
      'one that already has its own imported_id',
    async () => {
      const { id } = await prepareDatabase();

      // Both candidates are tied on date-distance to the incoming
      // transaction, so which one wins depends on the comparator's
      // imported_id tie-break, verified directly (independent of DB read
      // order) in the compareFuzzyMatchCandidates tests above. This test
      // covers the same scenario end-to-end through reconcileTransactions.
      await db.insertTransaction({
        id: 'already-imported',
        account: id,
        amount: -1239,
        date: '2024-04-05',
        imported_id: 'existing-import-id',
      });
      await db.insertTransaction({
        id: 'not-yet-imported',
        account: id,
        amount: -1239,
        date: '2024-04-05',
      });

      // Neither candidate's date matches the incoming transaction's date
      // any more closely than the other, so the two are tied on distance --
      // the tie should be broken in favor of the row that isn't already
      // linked to some other bank transaction.
      await reconcileTransactions(
        id,
        [
          {
            date: '2024-04-05',
            amount: -1239,
            payee_name: 'Acme Inc.',
            imported_id: 'new-import-id',
          },
        ],
        { strictIdChecking: false },
      );

      const transactions = await getAllTransactions();
      expect(transactions.length).toBe(2);

      const alreadyImported = transactions.find(
        t => t.id === 'already-imported',
      );
      expect(alreadyImported.imported_id).toBe('existing-import-id');

      const notYetImported = transactions.find(
        t => t.id === 'not-yet-imported',
      );
      expect(notYetImported.imported_id).toBe('new-import-id');
    },
  );
  test('bank sync does not fuzzy-match children of an exactly matched split', async () => {
    const { id } = await prepareDatabase();

    await db.insertTransaction({
      id: 'split-parent',
      account: id,
      amount: -1000,
      date: '2024-04-05',
      imported_id: 'parent-provider-id',
      is_parent: true,
    });
    await db.insertTransaction({
      id: 'split-child-1',
      account: id,
      amount: -299,
      date: '2024-04-05',
      is_child: true,
      parent_id: 'split-parent',
    });
    await db.insertTransaction({
      id: 'split-child-2',
      account: id,
      amount: -701,
      date: '2024-04-05',
      is_child: true,
      parent_id: 'split-parent',
    });

    const result = await reconcileTransactions(
      id,
      [
        {
          transactionId: 'new-provider-id',
          transactionAmount: { amount: '-2.99' },
          date: '2024-04-07',
          payeeName: 'New merchant',
          booked: true,
        },
        {
          transactionId: 'parent-provider-id',
          transactionAmount: { amount: '-10.00' },
          date: '2024-04-05',
          payeeName: 'Split merchant',
          booked: true,
        },
      ],
      { isBankSyncAccount: true, strictIdChecking: false },
    );

    expect(result.added).toHaveLength(1);

    const transactions = await getAllTransactions();
    expect(
      transactions.find(transaction => transaction.id === 'split-child-1')
        .imported_id,
    ).toBeNull();
    expect(
      transactions.find(
        transaction => transaction.imported_id === 'new-provider-id',
      ),
    ).toMatchObject({ amount: -299, parent_id: null });
  });

  test('bank sync can fuzzy-match children of an unmatched split', async () => {
    const { id } = await prepareDatabase();

    await db.insertTransaction({
      id: 'split-parent',
      account: id,
      amount: -1000,
      date: '2024-04-05',
      is_parent: true,
    });
    await db.insertTransaction({
      id: 'split-child-1',
      account: id,
      amount: -299,
      date: '2024-04-05',
      is_child: true,
      parent_id: 'split-parent',
    });
    await db.insertTransaction({
      id: 'split-child-2',
      account: id,
      amount: -701,
      date: '2024-04-05',
      is_child: true,
      parent_id: 'split-parent',
    });

    const result = await reconcileTransactions(
      id,
      [
        {
          transactionId: 'child-provider-id',
          transactionAmount: { amount: '-2.99' },
          date: '2024-04-07',
          payeeName: 'Child merchant',
          booked: true,
        },
      ],
      { isBankSyncAccount: true, strictIdChecking: false },
    );

    expect(result.added).toHaveLength(0);

    const transactions = await getAllTransactions();
    expect(
      transactions.find(transaction => transaction.id === 'split-child-1')
        .imported_id,
    ).toBe('child-provider-id');
  });

  async function insertUnclearedSplit(accountId: string) {
    await db.insertTransaction({
      id: 'split-parent',
      account: accountId,
      amount: -1000,
      date: '2024-04-05',
      is_parent: true,
      cleared: false,
    });
    await db.insertTransaction({
      id: 'split-child-1',
      account: accountId,
      amount: -299,
      date: '2024-04-05',
      is_child: true,
      parent_id: 'split-parent',
      cleared: false,
    });
    await db.insertTransaction({
      id: 'split-child-2',
      account: accountId,
      amount: -701,
      date: '2024-04-05',
      is_child: true,
      parent_id: 'split-parent',
      cleared: false,
    });
  }

  function getCleared(
    transactions: Awaited<ReturnType<typeof getAllTransactions>>,
    id: string,
  ) {
    return transactions.find(transaction => transaction.id === id).cleared;
  }

  test('reconcile clears a split parent when the import clears all its children', async () => {
    const { id } = await prepareDatabase();
    await insertUnclearedSplit(id);

    const result = await reconcileTransactions(id, [
      { date: '2024-04-06', amount: -299, payee_name: 'Shop', cleared: true },
      { date: '2024-04-06', amount: -701, payee_name: 'Shop', cleared: true },
    ]);

    expect(result.added).toHaveLength(0);

    const transactions = await getAllTransactions();
    expect(getCleared(transactions, 'split-child-1')).toBe(1);
    expect(getCleared(transactions, 'split-child-2')).toBe(1);
    expect(getCleared(transactions, 'split-parent')).toBe(1);
  });

  test('reconcile clears a split parent when a later import clears its last child', async () => {
    const { id } = await prepareDatabase();
    await insertUnclearedSplit(id);

    await reconcileTransactions(id, [
      { date: '2024-04-06', amount: -299, payee_name: 'Shop', cleared: true },
    ]);

    let transactions = await getAllTransactions();
    expect(getCleared(transactions, 'split-child-1')).toBe(1);
    expect(getCleared(transactions, 'split-parent')).toBe(0);

    await reconcileTransactions(id, [
      { date: '2024-04-06', amount: -701, payee_name: 'Shop', cleared: true },
    ]);

    transactions = await getAllTransactions();
    expect(getCleared(transactions, 'split-child-2')).toBe(1);
    expect(getCleared(transactions, 'split-parent')).toBe(1);
  });

  test('reconcile queues a split parent only once when the import also matches it', async () => {
    const { id } = await prepareDatabase();
    await insertUnclearedSplit(id);

    const result = await reconcileTransactions(id, [
      { date: '2024-04-06', amount: -1000, payee_name: 'Shop', cleared: true },
      { date: '2024-04-06', amount: -299, payee_name: 'Shop', cleared: true },
      { date: '2024-04-06', amount: -701, payee_name: 'Shop', cleared: true },
    ]);

    expect(result.added).toHaveLength(0);
    expect(result.updated.filter(id => id === 'split-parent')).toHaveLength(1);

    const transactions = await getAllTransactions();
    expect(getCleared(transactions, 'split-parent')).toBe(1);
  });

  test('reconcile uses the last queued cleared value of a child', async () => {
    const { id } = await prepareDatabase();
    await insertUnclearedSplit(id);
    await db.updateTransaction({ id: 'split-child-1', imported_id: 'child-1' });
    await db.updateTransaction({ id: 'split-child-2', imported_id: 'child-2' });

    await reconcileTransactions(id, [
      {
        date: '2024-04-06',
        amount: -299,
        payee_name: 'Shop',
        imported_id: 'child-1',
        cleared: true,
      },
      {
        date: '2024-04-06',
        amount: -299,
        payee_name: 'Other shop',
        imported_id: 'child-1',
        cleared: false,
      },
      {
        date: '2024-04-06',
        amount: -701,
        payee_name: 'Shop',
        imported_id: 'child-2',
        cleared: true,
      },
    ]);

    const transactions = await getAllTransactions();
    expect(getCleared(transactions, 'split-child-1')).toBe(0);
    expect(getCleared(transactions, 'split-parent')).toBe(0);
  });

  test('reconcile does not clear a split parent in the import preview', async () => {
    const { id } = await prepareDatabase();
    await insertUnclearedSplit(id);

    await reconcileTransactions(
      id,
      [
        { date: '2024-04-06', amount: -299, payee_name: 'Shop', cleared: true },
        { date: '2024-04-06', amount: -701, payee_name: 'Shop', cleared: true },
      ],
      { isPreview: true },
    );

    const transactions = await getAllTransactions();
    expect(getCleared(transactions, 'split-parent')).toBe(0);
  });

  test(
    'given an imported tx with no imported_id, ' +
      'when using fuzzy search V2, existing transaction has an imported_id, matches amount, and is within 7 days of imported tx, ' +
      'then imported tx should reconcile with existing transaction from fuzzy match',
    async () => {
      const { id } = await prepareDatabase();

      let payees = await getAllPayees();
      expect(payees.length).toBe(0);

      const existingTx = {
        date: '2024-04-05',
        amount: -1239,
        imported_payee: 'Acme Inc.',
        payee_name: 'Acme Inc.',
        imported_id: 'b85cdd57-5a1c-4ca5-bd54-12e5b56fa02c',
        notes: 'TEST TRANSACTION',
        cleared: true,
      };

      // Add transaction to represent existing transaction with imoprted_id
      await reconcileTransactions(id, [existingTx]);

      payees = await getAllPayees();
      expect(payees.length).toBe(1);

      let transactions = await getAllTransactions();
      expect(transactions.length).toBe(1);

      // Import transaction similar to existing but with different date and no imported_id
      await reconcileTransactions(id, [
        {
          ...existingTx,
          date: '2024-04-06',
          imported_id: null,
        },
      ]);

      payees = await getAllPayees();
      expect(payees.length).toBe(1);

      transactions = await getAllTransactions();
      expect(transactions.length).toBe(1);

      expect(transactions[0].amount).toBe(-1239);
    },
  );

  test(
    'given an imported tx has an imported_id, ' +
      'when not using fuzzy search V2, existing transaction has an imported_id, matches amount, and is within 7 days of imported tx, ' +
      'then imported tx should reconcile with existing transaction from fuzzy match',
    async () => {
      const { id } = await prepareDatabase();

      let payees = await getAllPayees();
      expect(payees.length).toBe(0);

      const existingTx = {
        date: '2024-04-05',
        amount: -1239,
        imported_payee: 'Acme Inc.',
        payee_name: 'Acme Inc.',
        imported_id: 'b85cdd57-5a1c-4ca5-bd54-12e5b56fa02c',
        notes: 'TEST TRANSACTION',
        cleared: true,
      };

      // Add transaction to represent existing transaction with imoprted_id
      await reconcileTransactions(id, [existingTx]);

      payees = await getAllPayees();
      expect(payees.length).toBe(1);

      let transactions = await getAllTransactions();
      expect(transactions.length).toBe(1);

      // Import transaction similar to existing but with different date and imported_id
      await reconcileTransactions(
        id,
        [
          {
            ...existingTx,
            date: '2024-04-06',
            imported_id: 'something-else-entirely',
          },
        ],
        { strictIdChecking: false },
      );

      payees = await getAllPayees();
      expect(payees.length).toBe(1);

      transactions = await getAllTransactions();
      expect(transactions.length).toBe(1);

      expect(transactions[0].amount).toBe(-1239);
    },
  );
});

describe('SimpleFin batch sync', () => {
  let previousGoCardlessTransactionsHandler;

  function mockSimpleFinTransactions(response) {
    vi.mocked(asyncStorage.getItem).mockResolvedValue('test-token');
    handlers['/simplefin/transactions'] = () => response;
  }

  afterEach(() => {
    delete handlers['/simplefin/transactions'];
    if (previousGoCardlessTransactionsHandler) {
      handlers['/gocardless/transactions'] =
        previousGoCardlessTransactionsHandler;
    } else {
      delete handlers['/gocardless/transactions'];
    }
  });

  test.each(['individual', 'batch'])(
    'sends the budget ID for %s sync',
    async mode => {
      await loadPrefs();
      await savePrefs({ cloudFileId: 'simplefin-budget' });
      vi.mocked(asyncStorage.multiGet).mockResolvedValue({});
      db.runQuery(
        'INSERT INTO banks (id, bank_id, name, tombstone) VALUES (?, ?, ?, 0)',
        ['sf-bank', 'sf-bank', 'Bank'],
      );
      const id = await db.insertAccount({
        id: 'sf-account',
        bank: 'sf-bank',
        account_id: 'external-account',
        name: 'Checking',
        account_sync_source: 'simpleFin',
      });
      mockSimpleFinTransactions({
        error_type: 'INVALID_ACCESS_TOKEN',
        error_code: 'INVALID_ACCESS_TOKEN',
      });
      const request = vi.spyOn(requests, 'post');
      try {
        const handler =
          mode === 'batch' ? 'simplefin-batch-sync' : 'accounts-bank-sync';
        await accountsApp.handlers[handler]({ ids: [id] });
        expect(request).toHaveBeenCalledWith(
          getServer().SIMPLEFIN_SERVER + '/transactions',
          expect.objectContaining({
            accountId:
              mode === 'batch' ? ['external-account'] : 'external-account',
          }),
          expect.objectContaining({ 'X-Actual-File-Id': 'simplefin-budget' }),
          expect.any(Number),
        );
      } finally {
        request.mockRestore();
        await loadPrefs();
      }
    },
  );

  test('derives the opening balance from amounts without two decimal places', async () => {
    const providerAccountId = 'sf-account-decimals';
    const acctId = await db.insertAccount({
      id: 'acct-decimals',
      account_id: providerAccountId,
      name: 'Checking',
      account_sync_source: 'simpleFin',
    });

    const transactions = [
      {
        booked: true,
        date: '2017-10-03',
        payeeName: 'Coffee Shop',
        transactionAmount: { amount: '-25.5' },
        transactionId: 'provider-tx-1',
      },
      {
        booked: true,
        date: '2017-10-02',
        payeeName: 'Bookstore',
        transactionAmount: { amount: '-10' },
        transactionId: 'provider-tx-2',
      },
    ];
    mockSimpleFinTransactions({
      [providerAccountId]: {
        transactions: { all: transactions, booked: transactions, pending: [] },
        balances: [],
        startingBalance: 10000,
      },
      errors: {},
    });

    const result = await accountsApp.handlers['simplefin-batch-sync']({
      ids: [acctId],
    });
    expect(result[0].res.errors).toHaveLength(0);

    const imported = await getAllTransactions();
    const openingBalance = imported.find(t => t.starting_balance_flag);
    expect(openingBalance?.amount).toBe(13550);
    expect(
      imported
        .filter(t => !t.starting_balance_flag)
        .map(t => t.amount)
        .sort((a, b) => a - b),
    ).toEqual([-2550, -1000]);
  });

  test('does not emit transaction CRDT messages when provider category appears later', async () => {
    const providerAccountId = 'sf-account-1';
    const acctId = await db.insertAccount({
      id: 'acct-1',
      account_id: providerAccountId,
      name: 'Account 1',
      account_sync_source: 'simpleFin',
    });

    const syncTransaction = category => {
      mockSimpleFinTransactions({
        [providerAccountId]: {
          transactions: {
            all: [
              {
                booked: true,
                ...(category ? { category } : {}),
                date: '2017-10-02',
                payeeName: 'Coffee Shop',
                transactionAmount: {
                  amount: '-12.34',
                },
                transactionId: 'provider-tx-1',
              },
            ],
            booked: [],
            pending: [],
          },
          balances: [],
          startingBalance: 0,
        },
        errors: {},
      });

      return accountsApp.handlers['simplefin-batch-sync']({ ids: [acctId] });
    };

    setSyncingMode('offline');
    try {
      const firstResult = await syncTransaction(null);
      expect(firstResult[0].res.errors).toHaveLength(0);
      expect(firstResult[0].res.newTransactions).toHaveLength(2);

      const { count: crdtMessageCount } = await db.first<{ count: number }>(
        'SELECT COUNT(*) as count FROM messages_crdt',
      );
      expect(crdtMessageCount).toBeGreaterThan(0);

      global.stepForwardInTime();
      const secondResult = await syncTransaction('provider-category');
      expect(secondResult[0].res.errors).toHaveLength(0);
      expect(secondResult[0].res.newTransactions).toHaveLength(0);
      expect(secondResult[0].res.matchedTransactions).toHaveLength(0);

      const secondSyncMessages = await db.all<db.DbCrdtMessage>(
        'SELECT * FROM messages_crdt WHERE id > ? ORDER BY id',
        [crdtMessageCount],
      );

      expect(secondSyncMessages).toHaveLength(3);
      expect(secondSyncMessages.map(message => message.dataset)).toEqual([
        'accounts',
        'accounts',
        'accounts',
      ]);
      expect(secondSyncMessages.map(message => message.column).sort()).toEqual([
        'balance_current',
        'bank_sync_status',
        'last_sync',
      ]);
      expect(
        secondSyncMessages.some(message => message.dataset === 'transactions'),
      ).toBe(false);

      const transactions = await getAllTransactions();
      const syncedTransaction = transactions.find(
        transaction => transaction.imported_id === 'provider-tx-1',
      );
      expect(syncedTransaction).toBeDefined();
      expect(syncedTransaction.category).toBeNull();
    } finally {
      setSyncingMode('disabled');
    }
  });

  test('returns ACCOUNT_MISSING error when an account is not in the response', async () => {
    const presentAccountId = 'sf-account-1';
    const missingAccountId = 'sf-account-2';

    // Mock SimpleFin response that only returns data for one of two accounts
    mockSimpleFinTransactions({
      [presentAccountId]: {
        transactions: { all: [], booked: [], pending: [] },
        balances: [],
        startingBalance: 0,
      },
      errors: {},
    });

    // Insert two accounts linked to SimpleFin
    const acct1Id = await db.insertAccount({
      id: 'acct-1',
      account_id: presentAccountId,
      name: 'Account 1',
      account_sync_source: 'simpleFin',
    });
    await db.insertPayee({
      id: 'transfer-' + acct1Id,
      name: '',
      transfer_acct: acct1Id,
    });

    const acct2Id = await db.insertAccount({
      id: 'acct-2',
      account_id: missingAccountId,
      name: 'Account 2',
      account_sync_source: 'simpleFin',
    });
    await db.insertPayee({
      id: 'transfer-' + acct2Id,
      name: '',
      transfer_acct: acct2Id,
    });

    const results = await simpleFinBatchSync([
      { id: 'acct-1', account_id: presentAccountId },
      { id: 'acct-2', account_id: missingAccountId },
    ]);

    // The present account should succeed (no error_code)
    const presentResult = results.find(r => r.accountId === 'acct-1');
    expect(presentResult).toBeDefined();
    expect(presentResult.res.error_code).toBeUndefined();

    // The missing account should have ACCOUNT_MISSING error
    const missingResult = results.find(r => r.accountId === 'acct-2');
    expect(missingResult).toBeDefined();
    expect(missingResult.res.error_code).toBe('ACCOUNT_MISSING');
    expect(missingResult.res.error_type).toBe('ACCOUNT_MISSING');
  });

  test('propagates ACCOUNT_MISSING error from SimpleFin response errors', async () => {
    const presentAccountId = 'sf-account-1';
    const missingAccountId = 'sf-account-2';

    // Mock SimpleFin response with error entry for missing account
    mockSimpleFinTransactions({
      [presentAccountId]: {
        transactions: { all: [], booked: [], pending: [] },
        balances: [],
        startingBalance: 0,
      },
      errors: {
        [missingAccountId]: [
          {
            error_type: 'ACCOUNT_MISSING',
            error_code: 'ACCOUNT_MISSING',
            reason: 'Account not found',
          },
        ],
      },
    });

    const acct1Id = await db.insertAccount({
      id: 'acct-1',
      account_id: presentAccountId,
      name: 'Account 1',
      account_sync_source: 'simpleFin',
    });
    await db.insertPayee({
      id: 'transfer-' + acct1Id,
      name: '',
      transfer_acct: acct1Id,
    });

    const acct2Id = await db.insertAccount({
      id: 'acct-2',
      account_id: missingAccountId,
      name: 'Account 2',
      account_sync_source: 'simpleFin',
    });
    await db.insertPayee({
      id: 'transfer-' + acct2Id,
      name: '',
      transfer_acct: acct2Id,
    });

    const results = await simpleFinBatchSync([
      { id: 'acct-1', account_id: presentAccountId },
      { id: 'acct-2', account_id: missingAccountId },
    ]);

    // The missing account should get the ACCOUNT_MISSING error from the errors map
    const missingResult = results.find(r => r.accountId === 'acct-2');
    expect(missingResult).toBeDefined();
    expect(missingResult.res.error_code).toBe('ACCOUNT_MISSING');
    expect(missingResult.res.error_type).toBe('ACCOUNT_MISSING');
  });

  test('preserves GOCARDLESS_NOT_CONFIGURED error through bank sync pipeline', async () => {
    vi.mocked(asyncStorage.getItem).mockResolvedValue('test-token');
    vi.mocked(asyncStorage.multiGet).mockResolvedValue({
      'user-id': 'user-1',
      'user-key': 'key-1',
    });

    db.runQuery(
      'INSERT INTO banks (id, bank_id, name, tombstone) VALUES (?, ?, ?, 0)',
      ['bank-1', 'gc-bank', 'GoCardless Bank'],
    );

    const acctId = await db.insertAccount({
      id: 'acct-gc-1',
      account_id: 'ext-gc-1',
      name: 'GoCardless Checking',
      bank: 'bank-1',
      account_sync_source: 'goCardless',
    });
    await db.insertPayee({
      id: 'transfer-' + acctId,
      name: '',
      transfer_acct: acctId,
    });

    previousGoCardlessTransactionsHandler =
      handlers['/gocardless/transactions'];
    handlers['/gocardless/transactions'] = () => ({
      error_type: 'GOCARDLESS_NOT_CONFIGURED',
      error_code: 'GOCARDLESS_NOT_CONFIGURED',
      reason: 'GoCardless credentials are missing',
    });

    const result = await accountsApp.handlers['accounts-bank-sync']({
      ids: [acctId],
    });

    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toMatchObject({
      type: 'SyncError',
      accountId: acctId,
      category: 'GOCARDLESS_NOT_CONFIGURED',
      code: 'GOCARDLESS_NOT_CONFIGURED',
    });

    const account = await db.first<db.DbAccount>(
      'SELECT * FROM accounts WHERE id = ?',
      [acctId],
    );
    expect(account!.bank_sync_status).toBe('not-configured');
  });
});

describe('Enable Banking sync', () => {
  afterEach(() => {
    delete handlers['/enablebanking/transactions'];
  });

  async function prepareEnableBankingAccount() {
    vi.mocked(asyncStorage.getItem).mockResolvedValue('test-token');
    vi.mocked(asyncStorage.multiGet).mockResolvedValue({
      'user-id': 'user-1',
      'user-key': 'key-1',
    });

    db.runQuery(
      'INSERT INTO banks (id, bank_id, name, tombstone) VALUES (?, ?, ?, 0)',
      ['bank-eb', 'eb-acct-1', 'Enable Bank'],
    );
    const acctId = await db.insertAccount({
      id: 'acct-eb-1',
      account_id: 'eb-acct-1',
      name: 'Checking',
      bank: 'bank-eb',
      account_sync_source: 'enableBanking',
    });
    await db.insertPayee({
      id: 'transfer-' + acctId,
      name: '',
      transfer_acct: acctId,
    });
    return acctId;
  }

  test.each([
    ['reports no balance', null],
    ['omits the balance field', undefined],
  ])(
    'imports transactions without an opening balance when the bank %s',
    async (_case, startingBalance) => {
      const acctId = await prepareEnableBankingAccount();

      const transaction = {
        transactionId: 'eb-tx-1',
        date: '2017-10-02',
        payeeName: 'Coffee Shop',
        transactionAmount: { amount: '-12.34', currency: 'EUR' },
        booked: true,
      };
      // The sync server reports `null` when the bank's balance request failed.
      handlers['/enablebanking/transactions'] = () => ({
        transactions: {
          all: [transaction],
          booked: [transaction],
          pending: [],
        },
        balances: [],
        startingBalance,
      });

      const result = await accountsApp.handlers['accounts-bank-sync']({
        ids: [acctId],
      });
      expect(result.errors).toHaveLength(0);

      const transactions = await getAllTransactions();
      expect(transactions.map(t => t.imported_id)).toEqual(['eb-tx-1']);
      expect(transactions.some(t => t.starting_balance_flag)).toBe(false);

      const account = await db.first<db.DbAccount>(
        'SELECT * FROM accounts WHERE id = ?',
        [acctId],
      );
      expect(account!.balance_current).toBeNull();
    },
  );

  test.each([
    ['is off', 'false', false],
    ['is not set', undefined, true],
  ])(
    'tells the server whether to fetch pending transactions when the setting %s',
    async (_case, pref, expected) => {
      const acctId = await prepareEnableBankingAccount();
      if (pref !== undefined) {
        db.runQuery('INSERT INTO preferences (id, value) VALUES (?, ?)', [
          `sync-import-pending-${acctId}`,
          pref,
        ]);
      }

      let sent: { importPending?: boolean } = {};
      handlers['/enablebanking/transactions'] = body => {
        sent = body;
        return {
          transactions: { all: [], booked: [], pending: [] },
          balances: [],
          startingBalance: null,
        };
      };

      await accountsApp.handlers['accounts-bank-sync']({ ids: [acctId] });

      expect(sent.importPending).toBe(expected);
    },
  );
});

describe('First sync with repeated imported identities', () => {
  afterEach(() => {
    delete handlers['/simplefin/transactions'];
    delete handlers['/pluggyai/transactions'];
    delete handlers['/akahu/transactions'];
    delete handlers['/enablebanking/transactions'];
  });

  function repeatedObservations(amount: unknown) {
    const observation = {
      booked: true,
      date: '2017-10-02',
      payeeName: 'Coffee Shop',
      transactionAmount: { amount },
      transactionId: 'provider-tx-1',
    };
    return [observation, observation];
  }

  // The download reports a current balance of 10000 and contains two
  // observations of the same -10.00 transaction. Reconciliation imports
  // only the first observation, so the opening balance must be derived
  // from that one observation as well: 10000 - (-1000) = 11000, and the
  // resulting ledger must add up to the reported balance.
  async function expectLedgerToMatchReportedBalance() {
    const transactions = await getAllTransactions();
    const opening = transactions.find(t => t.starting_balance_flag);
    const imported = transactions.filter(t => !t.starting_balance_flag);
    expect(imported.map(t => t.amount)).toEqual([-1000]);
    expect(opening?.amount).toBe(11000);
    expect(transactions.reduce((total, t) => total + t.amount, 0)).toBe(10000);
  }

  test('simpleFin derives the opening balance from the first observation only', async () => {
    const providerAccountId = 'sf-account-repeat';
    const acctId = await db.insertAccount({
      id: 'acct-sf-repeat',
      account_id: providerAccountId,
      name: 'Checking',
      account_sync_source: 'simpleFin',
    });

    vi.mocked(asyncStorage.getItem).mockResolvedValue('test-token');
    const transactions = repeatedObservations('-10.00');
    handlers['/simplefin/transactions'] = () => ({
      [providerAccountId]: {
        transactions: { all: transactions, booked: transactions, pending: [] },
        balances: [],
        startingBalance: 10000,
      },
      errors: {},
    });

    const result = await accountsApp.handlers['simplefin-batch-sync']({
      ids: [acctId],
    });
    expect(result[0].res.errors).toHaveLength(0);
    await expectLedgerToMatchReportedBalance();
  });

  test('pluggyai derives the opening balance from the first observation only', async () => {
    vi.mocked(asyncStorage.getItem).mockResolvedValue('test-token');
    vi.mocked(asyncStorage.multiGet).mockResolvedValue({
      'user-id': 'user-1',
      'user-key': 'key-1',
    });
    db.runQuery(
      'INSERT INTO banks (id, bank_id, name, tombstone) VALUES (?, ?, ?, 0)',
      ['bank-pluggy-repeat', 'pluggy-repeat', 'Pluggy Bank'],
    );
    const acctId = await db.insertAccount({
      id: 'acct-pluggy-repeat',
      account_id: 'pluggy-repeat',
      name: 'Checking',
      bank: 'bank-pluggy-repeat',
      account_sync_source: 'pluggyai',
    });

    const transactions = repeatedObservations(-10);
    handlers['/pluggyai/transactions'] = () => ({
      transactions: { all: transactions, booked: transactions, pending: [] },
      balances: [],
      startingBalance: 10000,
    });

    const result = await accountsApp.handlers['accounts-bank-sync']({
      ids: [acctId],
    });
    expect(result.errors).toHaveLength(0);
    await expectLedgerToMatchReportedBalance();
  });

  test('akahu derives the opening balance from the first observation only', async () => {
    vi.mocked(asyncStorage.getItem).mockResolvedValue('test-token');
    vi.mocked(asyncStorage.multiGet).mockResolvedValue({
      'user-id': 'user-1',
      'user-key': 'key-1',
    });
    db.runQuery(
      'INSERT INTO banks (id, bank_id, name, tombstone) VALUES (?, ?, ?, 0)',
      ['bank-akahu-repeat', 'akahu-repeat', 'Akahu Bank'],
    );
    const acctId = await db.insertAccount({
      id: 'acct-akahu-repeat',
      account_id: 'akahu-repeat',
      name: 'Checking',
      bank: 'bank-akahu-repeat',
      account_sync_source: 'akahu',
    });

    const transactions = repeatedObservations('-10.00');
    handlers['/akahu/transactions'] = () => ({
      transactions: { all: transactions, booked: transactions, pending: [] },
      balances: [],
      startingBalance: 10000,
    });

    const result = await accountsApp.handlers['accounts-bank-sync']({
      ids: [acctId],
    });
    expect(result.errors).toHaveLength(0);
    await expectLedgerToMatchReportedBalance();
  });

  test('simpleFin does not fuzzy-match a repeated observation onto the opening entry', async () => {
    const providerAccountId = 'sf-account-collision';
    const acctId = await db.insertAccount({
      id: 'acct-sf-collision',
      account_id: providerAccountId,
      name: 'Checking',
      account_sync_source: 'simpleFin',
    });

    vi.mocked(asyncStorage.getItem).mockResolvedValue('test-token');
    // The reported balance is -20000 and the download holds two
    // observations of one -100.00 transaction. Deriving the opening
    // balance from the first observation gives -10000 — the same
    // amount as the downloaded transaction, dated the same day. The
    // opening entry must not absorb the bank transaction through
    // fuzzy matching: the ledger needs both entries to total -20000.
    const observation = {
      booked: true,
      date: '2017-10-02',
      payeeName: 'Coffee Shop',
      transactionAmount: { amount: '-100.00' },
      transactionId: 'BANK-001',
    };
    const transactions = [observation, observation];
    handlers['/simplefin/transactions'] = () => ({
      [providerAccountId]: {
        transactions: { all: transactions, booked: transactions, pending: [] },
        balances: [],
        startingBalance: -20000,
      },
      errors: {},
    });

    const result = await accountsApp.handlers['simplefin-batch-sync']({
      ids: [acctId],
    });
    expect(result[0].res.errors).toHaveLength(0);

    const all = await getAllTransactions();
    const opening = all.find(t => t.starting_balance_flag);
    const imported = all.filter(t => !t.starting_balance_flag);
    expect(opening?.amount).toBe(-10000);
    expect(opening?.imported_id).toBeNull();
    expect(imported.map(t => t.amount)).toEqual([-10000]);
    expect(imported[0]?.imported_id).toBe('BANK-001');
    expect(all.reduce((total, t) => total + t.amount, 0)).toBe(-20000);
  });

  test('simpleFin does not fuzzy-match a single observation onto the opening entry', async () => {
    const providerAccountId = 'sf-account-single-collision';
    const acctId = await db.insertAccount({
      id: 'acct-sf-single-collision',
      account_id: providerAccountId,
      name: 'Checking',
      account_sync_source: 'simpleFin',
    });

    vi.mocked(asyncStorage.getItem).mockResolvedValue('test-token');
    // A single -100.00 transaction against a reported balance of
    // -20000 also derives an opening entry of -100.00's amount on the
    // same date. No repetition is involved: the opening entry must
    // never be a fuzzy-match candidate.
    const observation = {
      booked: true,
      date: '2017-10-02',
      payeeName: 'Coffee Shop',
      transactionAmount: { amount: '-100.00' },
      transactionId: 'BANK-001',
    };
    handlers['/simplefin/transactions'] = () => ({
      [providerAccountId]: {
        transactions: {
          all: [observation],
          booked: [observation],
          pending: [],
        },
        balances: [],
        startingBalance: -20000,
      },
      errors: {},
    });

    const result = await accountsApp.handlers['simplefin-batch-sync']({
      ids: [acctId],
    });
    expect(result[0].res.errors).toHaveLength(0);

    const all = await getAllTransactions();
    const opening = all.find(t => t.starting_balance_flag);
    const imported = all.filter(t => !t.starting_balance_flag);
    expect(opening?.amount).toBe(-10000);
    expect(opening?.imported_id).toBeNull();
    expect(imported.map(t => t.amount)).toEqual([-10000]);
    expect(imported[0]?.imported_id).toBe('BANK-001');
    expect(all.reduce((total, t) => total + t.amount, 0)).toBe(-20000);
  });

  test('a transaction with a NULL starting_balance_flag remains fuzzy-matchable', async () => {
    const { id } = await prepareDatabase();

    await db.insertTransaction({
      id: 'null-flag',
      account: id,
      amount: -1000,
      date: '2024-04-05',
    });
    // The column is nullable and every read path treats a NULL flag as
    // an ordinary transaction, so such a row must stay eligible for
    // fuzzy matching; only flag = 1 marks the opening entry.
    db.runQuery(
      'UPDATE transactions SET starting_balance_flag = NULL WHERE id = ?',
      ['null-flag'],
    );

    const result = await reconcileTransactions(
      id,
      [
        {
          transactionId: 'OBS-NULL-FLAG',
          transactionAmount: { amount: '-10.00' },
          date: '2024-04-05',
          payeeName: 'Merchant',
          booked: true,
        },
      ],
      { isBankSyncAccount: true, strictIdChecking: false },
    );

    expect(result.added).toHaveLength(0);
    const transactions = await getAllTransactions();
    expect(transactions.find(t => t.id === 'null-flag')?.imported_id).toBe(
      'OBS-NULL-FLAG',
    );
  });

  test('a transaction with a NULL starting_balance_flag remains fuzzy-matchable with strict ID checking', async () => {
    const { id } = await prepareDatabase();

    await db.insertTransaction({
      id: 'null-flag',
      account: id,
      amount: -1000,
      date: '2024-04-05',
    });
    db.runQuery(
      'UPDATE transactions SET starting_balance_flag = NULL WHERE id = ?',
      ['null-flag'],
    );

    const result = await reconcileTransactions(
      id,
      [
        {
          transactionId: 'OBS-NULL-FLAG',
          transactionAmount: { amount: '-10.00' },
          date: '2024-04-05',
          payeeName: 'Merchant',
          booked: true,
        },
      ],
      { isBankSyncAccount: true, strictIdChecking: true },
    );

    expect(result.added).toHaveLength(0);
    const transactions = await getAllTransactions();
    expect(transactions.find(t => t.id === 'null-flag')?.imported_id).toBe(
      'OBS-NULL-FLAG',
    );
  });

  test('enableBanking derives the opening balance from the first observation only', async () => {
    vi.mocked(asyncStorage.getItem).mockResolvedValue('test-token');
    vi.mocked(asyncStorage.multiGet).mockResolvedValue({
      'user-id': 'user-1',
      'user-key': 'key-1',
    });
    db.runQuery(
      'INSERT INTO banks (id, bank_id, name, tombstone) VALUES (?, ?, ?, 0)',
      ['bank-eb-repeat', 'eb-repeat', 'Enable Bank'],
    );
    const acctId = await db.insertAccount({
      id: 'acct-eb-repeat',
      account_id: 'eb-repeat',
      name: 'Checking',
      bank: 'bank-eb-repeat',
      account_sync_source: 'enableBanking',
    });
    await db.insertPayee({
      id: 'transfer-' + acctId,
      name: '',
      transfer_acct: acctId,
    });

    const observation = {
      booked: true,
      date: '2017-10-02',
      payeeName: 'Coffee Shop',
      transactionAmount: { amount: '-10.00', currency: 'EUR' },
      transactionId: 'provider-tx-1',
    };
    handlers['/enablebanking/transactions'] = () => ({
      transactions: {
        all: [observation, observation],
        booked: [observation, observation],
        pending: [],
      },
      balances: [],
      startingBalance: 10000,
    });

    const result = await accountsApp.handlers['accounts-bank-sync']({
      ids: [acctId],
    });
    expect(result.errors).toHaveLength(0);
    await expectLedgerToMatchReportedBalance();
  });
});

describe('First sync with pending observations and pending import off', () => {
  afterEach(() => {
    delete handlers['/simplefin/transactions'];
    delete handlers['/pluggyai/transactions'];
    delete handlers['/akahu/transactions'];
  });

  function setImportPendingOff(acctId: string) {
    db.runQuery('INSERT INTO preferences (id, value) VALUES (?, ?)', [
      `sync-import-pending-${acctId}`,
      'false',
    ]);
  }

  // With pending import off, reconciliation skips pending rows, so
  // the opening balance must be derived from the booked rows only —
  // the same treatment the Enable Banking branch already applies.
  // Each scenario reports a balance of 10000 and imports one booked
  // -10.00 transaction, so the ledger must total 10000 with an
  // opening entry of 11000.
  async function expectLedgerToMatchReportedBalance() {
    const transactions = await getAllTransactions();
    const opening = transactions.find(t => t.starting_balance_flag);
    const imported = transactions.filter(t => !t.starting_balance_flag);
    expect(imported.map(t => t.amount)).toEqual([-1000]);
    expect(opening?.amount).toBe(11000);
    expect(transactions.reduce((total, t) => total + t.amount, 0)).toBe(10000);
  }

  const bookedObservation = {
    booked: true,
    date: '2017-10-02',
    payeeName: 'Coffee Shop',
    transactionAmount: { amount: '-10.00' },
    transactionId: 'tx-booked',
  };
  const pendingObservation = {
    booked: false,
    date: '2017-10-02',
    payeeName: 'Coffee Shop',
    transactionAmount: { amount: '-5.00' },
    transactionId: 'tx-pending',
  };

  test('simpleFin derives the opening balance from booked rows only', async () => {
    const providerAccountId = 'sf-account-pending';
    const acctId = await db.insertAccount({
      id: 'acct-sf-pending',
      account_id: providerAccountId,
      name: 'Checking',
      account_sync_source: 'simpleFin',
    });
    setImportPendingOff(acctId);

    vi.mocked(asyncStorage.getItem).mockResolvedValue('test-token');
    const transactions = [bookedObservation, pendingObservation];
    handlers['/simplefin/transactions'] = () => ({
      [providerAccountId]: {
        transactions: { all: transactions, booked: [], pending: [] },
        balances: [],
        startingBalance: 10000,
      },
      errors: {},
    });

    const result = await accountsApp.handlers['simplefin-batch-sync']({
      ids: [acctId],
    });
    expect(result[0].res.errors).toHaveLength(0);
    await expectLedgerToMatchReportedBalance();
  });

  test('simpleFin derives the opening balance from the booked twin of a pending pair', async () => {
    const providerAccountId = 'sf-account-pending-pair';
    const acctId = await db.insertAccount({
      id: 'acct-sf-pending-pair',
      account_id: providerAccountId,
      name: 'Checking',
      account_sync_source: 'simpleFin',
    });
    setImportPendingOff(acctId);

    vi.mocked(asyncStorage.getItem).mockResolvedValue('test-token');
    // The pending row comes first and shares the booked row's
    // transactionId. Deduplication must not keep the pending row in
    // place of the booked one reconciliation will import.
    const transactions = [
      { ...pendingObservation, transactionId: 'tx-pair' },
      { ...bookedObservation, transactionId: 'tx-pair' },
    ];
    handlers['/simplefin/transactions'] = () => ({
      [providerAccountId]: {
        transactions: { all: transactions, booked: [], pending: [] },
        balances: [],
        startingBalance: 10000,
      },
      errors: {},
    });

    const result = await accountsApp.handlers['simplefin-batch-sync']({
      ids: [acctId],
    });
    expect(result[0].res.errors).toHaveLength(0);
    await expectLedgerToMatchReportedBalance();
  });

  test('pluggyai derives the opening balance from booked rows only', async () => {
    vi.mocked(asyncStorage.getItem).mockResolvedValue('test-token');
    vi.mocked(asyncStorage.multiGet).mockResolvedValue({
      'user-id': 'user-1',
      'user-key': 'key-1',
    });
    db.runQuery(
      'INSERT INTO banks (id, bank_id, name, tombstone) VALUES (?, ?, ?, 0)',
      ['bank-pluggy-pending', 'pluggy-pending', 'Pluggy Bank'],
    );
    const acctId = await db.insertAccount({
      id: 'acct-pluggy-pending',
      account_id: 'pluggy-pending',
      name: 'Checking',
      bank: 'bank-pluggy-pending',
      account_sync_source: 'pluggyai',
    });
    setImportPendingOff(acctId);

    const transactions = [
      { ...bookedObservation, transactionAmount: { amount: -10 } },
      { ...pendingObservation, transactionAmount: { amount: -5 } },
    ];
    handlers['/pluggyai/transactions'] = () => ({
      transactions: { all: transactions, booked: [], pending: [] },
      balances: [],
      startingBalance: 10000,
    });

    const result = await accountsApp.handlers['accounts-bank-sync']({
      ids: [acctId],
    });
    expect(result.errors).toHaveLength(0);
    await expectLedgerToMatchReportedBalance();
  });

  test('akahu derives the opening balance from booked rows only', async () => {
    vi.mocked(asyncStorage.getItem).mockResolvedValue('test-token');
    vi.mocked(asyncStorage.multiGet).mockResolvedValue({
      'user-id': 'user-1',
      'user-key': 'key-1',
    });
    db.runQuery(
      'INSERT INTO banks (id, bank_id, name, tombstone) VALUES (?, ?, ?, 0)',
      ['bank-akahu-pending', 'akahu-pending', 'Akahu Bank'],
    );
    const acctId = await db.insertAccount({
      id: 'acct-akahu-pending',
      account_id: 'akahu-pending',
      name: 'Checking',
      bank: 'bank-akahu-pending',
      account_sync_source: 'akahu',
    });
    setImportPendingOff(acctId);

    // The Akahu server gives pending rows no transactionId; they
    // still reach the download and must not enter the derivation.
    const { transactionId: _dropped, ...pendingWithoutId } = pendingObservation;
    const transactions = [bookedObservation, pendingWithoutId];
    handlers['/akahu/transactions'] = () => ({
      transactions: { all: transactions, booked: [], pending: [] },
      balances: [],
      startingBalance: 10000,
    });

    const result = await accountsApp.handlers['accounts-bank-sync']({
      ids: [acctId],
    });
    expect(result.errors).toHaveLength(0);
    await expectLedgerToMatchReportedBalance();
  });
});
