import type { SyncResponseWithErrors } from '#server/accounts/app';
import * as db from '#server/db';
import { loadMappings } from '#server/db/mappings';
import * as sheet from '#server/sheet';
import { getBankSyncError } from '#shared/errors';
import type { ServerHandlers } from '#types/server-handlers';

import { app as accountGroupsApp } from './account-groups/app';
import { app as accountsApp } from './accounts/app';
import { installAPI } from './api';
import { app as budgetApp } from './budget/app';
import { createAllBudgets, createBudget } from './budget/base';
import * as prefs from './prefs';
import { app as schedulesApp } from './schedules/app';
import { app as transactionsApp } from './transactions/app';
import { loadRules } from './transactions/transaction-rules';

vi.mock('#shared/errors', () => ({
  getBankSyncError: vi.fn(error => `Bank sync error: ${error.message}`),
}));

describe('API handlers', () => {
  const handlers = installAPI({} as unknown as ServerHandlers);

  describe('api/get-server-version', () => {
    beforeEach(() => {
      prefs.unloadPrefs();
    });

    it('does not require an open budget', async () => {
      handlers['get-server-version'] = vi
        .fn()
        .mockResolvedValue({ version: '26.6.0' });

      await expect(handlers['api/get-server-version']()).resolves.toEqual({
        version: '26.6.0',
      });
    });
  });

  describe('api/bank-sync', () => {
    const syncResult = ({
      newTransactions = [],
      matchedTransactions = [],
      updatedAccounts = [],
      errors = [],
    }: Partial<SyncResponseWithErrors> = {}): SyncResponseWithErrors => ({
      newTransactions,
      matchedTransactions,
      updatedAccounts,
      errors,
    });

    // A real sync error is an object, and the handler reads two fields off it:
    // getBankSyncError(errors[0]) for the message and errors[0].code for the
    // code it attaches. A bare string satisfies neither.
    const syncError = {
      type: 'SyncError' as const,
      accountId: 'account2',
      message: 'connection-failed',
      category: 'ACCOUNT_NEEDS_ATTENTION',
      code: 'ACCOUNT_NEEDS_ATTENTION',
    };

    it('should sync a single account when accountId is provided', async () => {
      handlers['accounts-bank-sync'] = vi.fn().mockResolvedValue(syncResult());

      await handlers['api/bank-sync']({ accountId: 'account1' });
      expect(handlers['accounts-bank-sync']).toHaveBeenCalledWith({
        ids: ['account1'],
      });
    });

    it('should handle errors in non batch sync', async () => {
      handlers['accounts-bank-sync'] = vi
        .fn()
        .mockResolvedValue(syncResult({ errors: [syncError] }));

      await expect(
        handlers['api/bank-sync']({ accountId: 'account2' }),
      ).rejects.toThrow('Bank sync error: connection-failed');

      expect(getBankSyncError).toHaveBeenCalledWith(syncError);
    });

    it('attaches the error code to the thrown error', async () => {
      handlers['accounts-bank-sync'] = vi
        .fn()
        .mockResolvedValue(syncResult({ errors: [syncError] }));

      await expect(
        handlers['api/bank-sync']({ accountId: 'account2' }),
      ).rejects.toMatchObject({ code: 'ACCOUNT_NEEDS_ATTENTION' });
    });

    it('returns what the sync reconciled for a single account', async () => {
      handlers['accounts-bank-sync'] = vi.fn().mockResolvedValue(
        syncResult({
          newTransactions: ['t1', 't2'],
          matchedTransactions: ['t3'],
          updatedAccounts: ['account1'],
        }),
      );

      await expect(
        handlers['api/bank-sync']({ accountId: 'account1' }),
      ).resolves.toEqual({
        newTransactions: ['t1', 't2'],
        matchedTransactions: ['t3'],
        updatedAccounts: ['account1'],
      });
    });

    it('returns empty arrays when a sync reconciled nothing', async () => {
      handlers['accounts-bank-sync'] = vi.fn().mockResolvedValue(syncResult());

      // The caller has to be able to tell this apart from a sync that imported
      // something; both are successful, so an error is not the signal.
      await expect(
        handlers['api/bank-sync']({ accountId: 'account1' }),
      ).resolves.toEqual({
        newTransactions: [],
        matchedTransactions: [],
        updatedAccounts: [],
      });
    });

    it('merges results across both paths of a batch sync', async () => {
      handlers['accounts-get'] = vi.fn().mockResolvedValue([
        { id: 'simplefin1', account_sync_source: 'simpleFin' },
        { id: 'gocardless1', account_sync_source: 'goCardless' },
      ]);
      handlers['simplefin-batch-sync'] = vi.fn().mockResolvedValue([
        {
          accountId: 'simplefin1',
          res: syncResult({
            newTransactions: ['sf1'],
            updatedAccounts: ['simplefin1'],
          }),
        },
      ]);
      handlers['accounts-bank-sync'] = vi.fn().mockResolvedValue(
        syncResult({
          newTransactions: ['gc1'],
          matchedTransactions: ['gc2'],
          updatedAccounts: ['gocardless1'],
        }),
      );

      await expect(handlers['api/bank-sync']()).resolves.toEqual({
        newTransactions: ['sf1', 'gc1'],
        matchedTransactions: ['gc2'],
        updatedAccounts: ['simplefin1', 'gocardless1'],
      });

      // SimpleFIN accounts go through their own batch endpoint and must not be
      // synced a second time by the generic path.
      expect(handlers['accounts-bank-sync']).toHaveBeenCalledWith({
        ids: ['gocardless1'],
      });
    });

    it('still throws on error rather than returning partial results', async () => {
      handlers['accounts-get'] = vi
        .fn()
        .mockResolvedValue([
          { id: 'gocardless1', account_sync_source: 'goCardless' },
        ]);
      handlers['accounts-bank-sync'] = vi.fn().mockResolvedValue(
        syncResult({
          newTransactions: ['gc1'],
          errors: [syncError],
        }),
      );

      await expect(handlers['api/bank-sync']()).rejects.toThrow(
        'Bank sync error: connection-failed',
      );
    });

    describe('accountIds and perAccount', () => {
      const linked = (id: string, source: string, extra = {}) => ({
        id,
        account_sync_source: source,
        closed: 0,
        tombstone: 0,
        account_id: `remote-${id}`,
        bankId: 'bank',
        ...extra,
      });
      const errorFor = (accountId: string, fields = {}) => ({
        ...syncError,
        accountId,
        ...fields,
      });
      const byId = <T extends { accountId: string }>(accounts: T[]) =>
        Object.fromEntries(accounts.map(a => [a.accountId, a]));

      beforeEach(() => {
        handlers['accounts-get'] = vi
          .fn()
          .mockResolvedValue([
            linked('a', 'simpleFin'),
            linked('b', 'simpleFin'),
            linked('c', 'simpleFin'),
            linked('g1', 'goCardless'),
            linked('g2', 'goCardless'),
          ]);
        handlers['simplefin-batch-sync'] = vi.fn();
        handlers['accounts-bank-sync'] = vi.fn();
      });

      it('returns a result for each SimpleFIN account instead of throwing', async () => {
        handlers['simplefin-batch-sync'] = vi.fn().mockResolvedValue([
          { accountId: 'a', res: syncResult({ newTransactions: ['t1'] }) },
          { accountId: 'b', res: syncResult() },
          { accountId: 'c', res: syncResult({ errors: [errorFor('c')] }) },
        ]);

        const res = await handlers['api/bank-sync']({
          accountIds: ['a', 'b', 'c'],
          perAccount: true,
        });

        expect(handlers['simplefin-batch-sync']).toHaveBeenCalledTimes(1);
        expect(handlers['simplefin-batch-sync']).toHaveBeenCalledWith({
          ids: ['a', 'b', 'c'],
        });
        const accounts = byId(res.accounts);
        expect(Object.keys(accounts).sort()).toEqual(['a', 'b', 'c']);
        expect(accounts.a.newTransactions).toEqual(['t1']);
        expect(accounts.b.errors).toEqual([]);
        expect(accounts.c.errors).toEqual([
          {
            accountId: 'c',
            message: 'connection-failed',
            category: 'ACCOUNT_NEEDS_ATTENTION',
            code: 'ACCOUNT_NEEDS_ATTENTION',
          },
        ]);
        expect(res.newTransactions).toEqual(['t1']);
      });

      it('still throws on the first error without perAccount', async () => {
        handlers['simplefin-batch-sync'] = vi.fn().mockResolvedValue([
          { accountId: 'a', res: syncResult({ newTransactions: ['t1'] }) },
          { accountId: 'c', res: syncResult({ errors: [errorFor('c')] }) },
        ]);

        await expect(
          handlers['api/bank-sync']({ accountIds: ['a', 'b', 'c'] }),
        ).rejects.toMatchObject({ code: 'ACCOUNT_NEEDS_ATTENTION' });
      });

      it('syncs only the given accounts of a mixed budget', async () => {
        handlers['simplefin-batch-sync'] = vi
          .fn()
          .mockResolvedValue([{ accountId: 'a', res: syncResult() }]);
        handlers['accounts-bank-sync'] = vi
          .fn()
          .mockResolvedValue(syncResult());

        const res = await handlers['api/bank-sync']({
          accountIds: ['a', 'g1'],
          perAccount: true,
        });

        expect(handlers['simplefin-batch-sync']).toHaveBeenCalledWith({
          ids: ['a'],
        });
        expect(handlers['accounts-bank-sync']).toHaveBeenCalledTimes(1);
        expect(handlers['accounts-bank-sync']).toHaveBeenCalledWith({
          ids: ['g1'],
        });
        expect(Object.keys(byId(res.accounts)).sort()).toEqual(['a', 'g1']);
      });

      it('does not call accounts-bank-sync when only SimpleFIN accounts are given', async () => {
        // An empty ids list would make accounts-bank-sync sync every account.
        handlers['simplefin-batch-sync'] = vi
          .fn()
          .mockResolvedValue([{ accountId: 'a', res: syncResult() }]);

        const res = await handlers['api/bank-sync']({
          accountIds: ['a'],
          perAccount: true,
        });

        expect(handlers['accounts-bank-sync']).not.toHaveBeenCalled();
        expect(res.accounts.map(a => a.accountId)).toEqual(['a']);
      });

      it('syncs nothing for an empty accountIds list', async () => {
        const res = await handlers['api/bank-sync']({
          accountIds: [],
          perAccount: true,
        });

        expect(handlers['simplefin-batch-sync']).not.toHaveBeenCalled();
        expect(handlers['accounts-bank-sync']).not.toHaveBeenCalled();
        expect(res).toEqual({
          newTransactions: [],
          matchedTransactions: [],
          updatedAccounts: [],
          accounts: [],
        });
      });

      it('skips closed, deleted and unlinked accounts', async () => {
        handlers['accounts-get'] = vi
          .fn()
          .mockResolvedValue([
            linked('closed', 'goCardless', { closed: 1 }),
            linked('deleted', 'simpleFin', { tombstone: 1 }),
            linked('unlinked', 'goCardless', { account_id: null }),
            linked('nobank', 'simpleFin', { bankId: null }),
            linked('g1', 'goCardless'),
          ]);
        handlers['accounts-bank-sync'] = vi
          .fn()
          .mockResolvedValue(syncResult());

        const res = await handlers['api/bank-sync']({
          accountIds: ['closed', 'deleted', 'unlinked', 'nobank', 'g1', 'gone'],
          perAccount: true,
        });

        expect(handlers['simplefin-batch-sync']).not.toHaveBeenCalled();
        expect(handlers['accounts-bank-sync']).toHaveBeenCalledTimes(1);
        expect(handlers['accounts-bank-sync']).toHaveBeenCalledWith({
          ids: ['g1'],
        });
        expect(res.accounts.map(a => a.accountId)).toEqual(['g1']);
      });

      it('syncs a repeated id once', async () => {
        handlers['simplefin-batch-sync'] = vi
          .fn()
          .mockResolvedValue([{ accountId: 'a', res: syncResult() }]);

        const res = await handlers['api/bank-sync']({
          accountIds: ['a', 'a'],
          perAccount: true,
        });

        expect(handlers['simplefin-batch-sync']).toHaveBeenCalledWith({
          ids: ['a'],
        });
        expect(res.accounts).toHaveLength(1);
      });

      it('rejects accountId together with accountIds', async () => {
        await expect(
          handlers['api/bank-sync']({ accountId: 'a', accountIds: ['a'] }),
        ).rejects.toThrow('Pass accountId or accountIds, not both');
        expect(handlers['accounts-bank-sync']).not.toHaveBeenCalled();
      });

      it('attributes results of other providers to their own account', async () => {
        handlers['accounts-bank-sync'] = vi.fn(async ({ ids: [id] }) =>
          id === 'g1'
            ? syncResult({
                errors: [
                  errorFor('g1', {
                    category: 'ITEM_ERROR',
                    code: 'ITEM_LOGIN_REQUIRED',
                  }),
                ],
              })
            : syncResult({ newTransactions: ['g2-t'] }),
        );

        const res = await handlers['api/bank-sync']({
          accountIds: ['g1', 'g2'],
          perAccount: true,
        });

        const accounts = byId(res.accounts);
        expect(accounts.g1.errors).toMatchObject([
          { category: 'ITEM_ERROR', code: 'ITEM_LOGIN_REQUIRED' },
        ]);
        expect(accounts.g1.newTransactions).toEqual([]);
        expect(accounts.g2.newTransactions).toEqual(['g2-t']);
        expect(accounts.g2.errors).toEqual([]);
      });

      it('returns internal errors without their stack', async () => {
        const internalError = {
          accountId: 'a',
          message:
            'There was an internal error. Please get in touch https://actualbudget.org/contact for support.',
          internal: 'Error: boom\n    at simpleFinBatchSync',
        };
        handlers['simplefin-batch-sync'] = vi.fn().mockResolvedValue([
          { accountId: 'a', res: syncResult({ errors: [internalError] }) },
          {
            accountId: 'b',
            res: syncResult({ errors: [{ ...internalError, accountId: 'b' }] }),
          },
        ]);

        const res = await handlers['api/bank-sync']({
          accountIds: ['a', 'b'],
          perAccount: true,
        });

        for (const account of res.accounts) {
          expect(account.errors).toEqual([
            { accountId: account.accountId, message: internalError.message },
          ]);
        }
      });

      it('merges two SimpleFIN entries for one account', async () => {
        handlers['simplefin-batch-sync'] = vi.fn().mockResolvedValue([
          { accountId: 'a', res: syncResult({ newTransactions: ['t1'] }) },
          { accountId: 'a', res: syncResult({ errors: [errorFor('a')] }) },
        ]);

        const res = await handlers['api/bank-sync']({
          accountIds: ['a'],
          perAccount: true,
        });

        expect(res.accounts).toHaveLength(1);
        expect(res.accounts[0].newTransactions).toEqual(['t1']);
        expect(res.accounts[0].errors).toHaveLength(1);
      });

      it('perAccount with accountId returns one entry for a linked account', async () => {
        handlers['accounts-bank-sync'] = vi
          .fn()
          .mockResolvedValue(syncResult({ newTransactions: ['t1'] }));

        const res = await handlers['api/bank-sync']({
          accountId: 'a',
          perAccount: true,
        });

        expect(handlers['accounts-bank-sync']).toHaveBeenCalledWith({
          ids: ['a'],
        });
        expect(handlers['simplefin-batch-sync']).not.toHaveBeenCalled();
        expect(res.accounts).toMatchObject([
          { accountId: 'a', errors: [], newTransactions: ['t1'] },
        ]);
      });

      it('perAccount with an unlinked accountId syncs nothing', async () => {
        const res = await handlers['api/bank-sync']({
          accountId: 'gone',
          perAccount: true,
        });

        expect(handlers['accounts-bank-sync']).not.toHaveBeenCalled();
        expect(res.accounts).toEqual([]);
      });

      it('syncs other providers in one call without perAccount', async () => {
        handlers['simplefin-batch-sync'] = vi
          .fn()
          .mockResolvedValue([
            { accountId: 'a', res: syncResult({ newTransactions: ['sf-t'] }) },
          ]);
        handlers['accounts-bank-sync'] = vi
          .fn()
          .mockResolvedValue(syncResult({ newTransactions: ['g-t'] }));

        const res = await handlers['api/bank-sync']({
          accountIds: ['a', 'g1', 'g2'],
        });

        expect(handlers['accounts-bank-sync']).toHaveBeenCalledTimes(1);
        expect(handlers['accounts-bank-sync']).toHaveBeenCalledWith({
          ids: ['g1', 'g2'],
        });
        expect(res).toEqual({
          newTransactions: ['sf-t', 'g-t'],
          matchedTransactions: [],
          updatedAccounts: [],
        });
      });

      it('perAccount without accountIds covers every linked account', async () => {
        handlers['simplefin-batch-sync'] = vi.fn().mockResolvedValue(
          ['a', 'b', 'c'].map(accountId => ({
            accountId,
            res: syncResult(),
          })),
        );
        handlers['accounts-bank-sync'] = vi
          .fn()
          .mockResolvedValue(syncResult());

        const res = await handlers['api/bank-sync']({ perAccount: true });

        expect(handlers['accounts-bank-sync']).toHaveBeenCalledTimes(2);
        expect(Object.keys(byId(res.accounts)).sort()).toEqual([
          'a',
          'b',
          'c',
          'g1',
          'g2',
        ]);
      });
    });
  });

  describe('api/account-groups', () => {
    beforeEach(global.emptyDatabase());

    beforeEach(async () => {
      await prefs.loadPrefs();

      handlers['account-groups-get'] =
        accountGroupsApp.handlers['account-groups-get'];
      handlers['account-group-create'] =
        accountGroupsApp.handlers['account-group-create'];
      handlers['account-group-update'] =
        accountGroupsApp.handlers['account-group-update'];
      handlers['account-group-delete'] =
        accountGroupsApp.handlers['account-group-delete'];
      handlers['accounts-get'] = accountsApp.handlers['accounts-get'];
    });

    it('round-trips account groups and exposes account_group_id on accounts', async () => {
      const id = await handlers['api/account-group-create']({
        group: { name: 'Savings' },
      });
      await expect(handlers['api/account-groups-get']()).resolves.toEqual([
        { id, name: 'Savings' },
      ]);

      await handlers['api/account-group-update']({
        id,
        fields: { name: 'ISAs' },
      });
      await expect(handlers['api/account-groups-get']()).resolves.toEqual([
        { id, name: 'ISAs' },
      ]);

      await db.insertAccount({ id: 'acct1', name: 'Marcus' });
      await handlers['api/account-update']({
        id: 'acct1',
        fields: { account_group_id: id },
      });
      const accounts = await handlers['api/accounts-get']();
      expect(accounts[0]).toMatchObject({ id: 'acct1', account_group_id: id });

      await handlers['api/account-group-delete']({ id });
      await expect(handlers['api/account-groups-get']()).resolves.toEqual([]);
      const after = await handlers['api/accounts-get']();
      expect(after[0].account_group_id).toBeNull();
    });
  });

  describe('api/budget-month', () => {
    beforeEach(global.emptyDatabase());

    beforeEach(async () => {
      global.currentMonth = '2026-01';

      await sheet.loadSpreadsheet(db);
      await prefs.loadPrefs();

      await db.insertCategoryGroup({
        id: 'income-group',
        name: 'Income',
        is_income: 1,
      });
      await db.insertCategory({
        id: 'income-cat',
        name: 'Salary',
        cat_group: 'income-group',
        is_income: 1,
      });

      await db.insertAccount({ id: 'acct1', name: 'Checking' });

      handlers['get-budget-bounds'] = vi
        .fn()
        .mockResolvedValue({ start: '2026-01', end: '2026-12' });
    });

    afterEach(() => {
      global.currentMonth = null;
    });

    it('envelope budget: income group returns only received', async () => {
      await createBudget(['2026-02', '2026-03']);
      await db.insertTransaction({
        id: 'tx1',
        date: '2026-03-15',
        account: 'acct1',
        amount: 5000,
        category: 'income-cat',
      });
      await sheet.waitOnSpreadsheet();

      const result = await handlers['api/budget-month']({ month: '2026-03' });
      const group = result.categoryGroups.find(g => g.is_income);
      assert(group, 'Expected income category group to exist');

      expect(group).toHaveProperty('received', 5000);
      expect(group).not.toHaveProperty('budgeted');
      expect(group).not.toHaveProperty('balance');
      expect(group?.categories?.[0]).toHaveProperty('received', 5000);
      expect(group?.categories?.[0]).not.toHaveProperty('budgeted');
      expect(group?.categories?.[0]).not.toHaveProperty('balance');
    });

    it('tracking budget: income group returns budgeted, received, and balance', async () => {
      sheet.get().meta().budgetType = 'tracking';
      await db.update('preferences', { id: 'budgetType', value: 'tracking' });

      await createBudget(['2026-02', '2026-03']);
      sheet.get().set('budget202603!budget-income-cat', 6000);
      await db.insertTransaction({
        id: 'tx1',
        date: '2026-03-15',
        account: 'acct1',
        amount: 5000,
        category: 'income-cat',
      });
      await sheet.waitOnSpreadsheet();

      const result = await handlers['api/budget-month']({ month: '2026-03' });
      const group = result.categoryGroups.find(g => g.is_income);
      assert(group, 'Expected income category group to exist');

      expect(group).toHaveProperty('budgeted', 6000);
      expect(group).toHaveProperty('received', 5000);
      expect(group).toHaveProperty('balance', 1000);
      expect(group?.categories?.[0]).toHaveProperty('budgeted', 6000);
      expect(group?.categories?.[0]).toHaveProperty('received', 5000);
      expect(group?.categories?.[0]).toHaveProperty('balance', 1000);
      expect(group?.categories?.[0]).toHaveProperty('carryover', false);
    });
  });

  describe('the last month of the budget range', () => {
    beforeEach(global.emptyDatabase());

    beforeEach(async () => {
      global.currentMonth = '2026-12';

      await sheet.loadSpreadsheet(db);
      await prefs.loadPrefs();

      await db.insertCategoryGroup({
        id: 'income-group',
        name: 'Income',
        is_income: 1,
      });

      // The real bounds: the budget runs to 12 months after the current month
      handlers['get-budget-bounds'] = createAllBudgets;
      handlers['budget/budget-amount'] =
        budgetApp.handlers['budget/budget-amount'];
    });

    afterEach(() => {
      global.currentMonth = null;
    });

    it('api/budget-months includes the last month', async () => {
      const months = await handlers['api/budget-months']();

      expect(months.at(-1)).toBe('2027-12');
    });

    it('api/budget-month returns the last month', async () => {
      const result = await handlers['api/budget-month']({ month: '2027-12' });

      expect(result.month).toBe('2027-12');
    });

    it('api/budget-month rejects the month after it', async () => {
      await expect(
        handlers['api/budget-month']({ month: '2028-01' }),
      ).rejects.toThrow('No budget exists for month: 2028-01');
    });

    it('follows the range when budgeting the last month extends it', async () => {
      await db.insertCategoryGroup({ id: 'expense-group', name: 'Bills' });
      await db.insertCategory({
        id: 'rent',
        name: 'Rent',
        cat_group: 'expense-group',
      });

      await handlers['api/budget-month']({ month: '2027-12' });
      await handlers['api/budget-set-amount']({
        month: '2027-12',
        categoryId: 'rent',
        amount: 5000,
      });
      await sheet.waitOnSpreadsheet();

      const months = await handlers['api/budget-months']();
      expect(months.at(-1)).toBe('2028-03');

      const result = await handlers['api/budget-month']({ month: '2028-03' });
      expect(result.month).toBe('2028-03');
    });
  });

  describe('api/transaction-delete', () => {
    beforeEach(global.emptyDatabase());

    beforeEach(async () => {
      await prefs.loadPrefs();

      await db.insertAccount({ id: 'acct1', name: 'Checking' });
      await db.insertTransaction({
        id: 'tx1',
        date: '2026-03-15',
        account: 'acct1',
        amount: -100,
      });
    });

    it('resolves with the deleted transaction once the delete is applied', async () => {
      handlers['transactions-batch-update'] =
        transactionsApp.handlers['transactions-batch-update'];

      await expect(
        handlers['api/transaction-delete']({ id: 'tx1' }),
      ).resolves.toEqual([expect.objectContaining({ id: 'tx1' })]);
      expect(await db.getTransaction('tx1')).toBeUndefined();
    });

    it('rejects when the batch update fails', async () => {
      handlers['transactions-batch-update'] = vi
        .fn()
        .mockRejectedValue(new Error('batch update failed'));

      await expect(
        handlers['api/transaction-delete']({ id: 'tx1' }),
      ).rejects.toThrow('batch update failed');
    });
  });

  describe('api/rule-create', () => {
    beforeEach(global.emptyDatabase());

    beforeEach(async () => {
      await prefs.loadPrefs();
    });

    test.each(['default', null, 'pre', 'post'] as const)(
      'normalizes %s input at the API boundary',
      async stage => {
        const rule = {
          stage,
          conditionsOp: 'and' as const,
          conditions: [],
          actions: [],
        };
        const internalRule = {
          id: 'rule-id',
          ...rule,
          stage: stage === 'default' ? null : stage,
        };

        handlers['rule-add'] = vi.fn().mockResolvedValue(internalRule);

        await expect(handlers['api/rule-create']({ rule })).resolves.toEqual(
          internalRule,
        );
        expect(handlers['rule-add']).toHaveBeenCalledWith({
          ...rule,
          stage: internalRule.stage,
        });
      },
    );
  });

  describe('api/rule-update', () => {
    beforeEach(global.emptyDatabase());

    beforeEach(async () => {
      await prefs.loadPrefs();
    });

    test('normalizes default input at the API boundary', async () => {
      const rule = {
        id: 'rule-id',
        stage: 'default' as const,
        conditionsOp: 'and' as const,
        conditions: [],
        actions: [],
      };
      const internalRule = { ...rule, stage: null };

      handlers['rule-update'] = vi.fn().mockResolvedValue(internalRule);

      await expect(handlers['api/rule-update']({ rule })).resolves.toEqual(
        internalRule,
      );
      expect(handlers['rule-update']).toHaveBeenCalledWith(internalRule);
    });
  });

  describe('api/get-id-by-name and api/schedule-update with special names', () => {
    // Names the AQL compiler would read as a field reference ($), a named
    // parameter (:) or an escaped $ (\$) if they were passed as a filter value.
    const names = ['$Netflix', ':Netflix', '$name', '\\$Netflix', '\\:Netflix'];

    beforeEach(global.emptyDatabase());

    beforeEach(async () => {
      await prefs.loadPrefs();
      await loadMappings();
      await loadRules();
      handlers['schedule/create'] = schedulesApp.handlers['schedule/create'];
      handlers['schedule/update'] = schedulesApp.handlers['schedule/update'];
    });

    async function createSchedule(name: string) {
      return handlers['api/schedule-create']({
        name,
        posts_transaction: false,
        amount: 1000,
        amountOp: 'is',
        date: '2026-06-13',
      });
    }

    test.each(names)(
      'finds a schedule named %s by its own name',
      async name => {
        const ids: Record<string, string> = {};
        for (const n of names) {
          ids[n] = await createSchedule(n);
        }

        await expect(
          handlers['api/get-id-by-name']({ type: 'schedules', name }),
        ).resolves.toBe(ids[name]);
      },
    );

    test.each(names)('finds a payee named %s by its own name', async name => {
      const ids: Record<string, string> = {};
      for (const n of names) {
        ids[n] = await db.insertPayee({ name: n });
      }

      await expect(
        handlers['api/get-id-by-name']({ type: 'payees', name }),
      ).resolves.toBe(ids[name]);
    });

    it('reports not found for a missing name starting with $ or :', async () => {
      await createSchedule('Hulu');

      await expect(
        handlers['api/get-id-by-name']({ type: 'schedules', name: '$Missing' }),
      ).rejects.toThrow('Not found: schedules with name $Missing');
      await expect(
        handlers['api/get-id-by-name']({ type: 'schedules', name: ':Missing' }),
      ).rejects.toThrow('Not found: schedules with name :Missing');
    });

    test.each(['$Hulu', ':Hulu'])('renames a schedule to %s', async newName => {
      const id = await createSchedule('Hulu');

      await handlers['api/schedule-update']({ id, fields: { name: newName } });

      await expect(
        handlers['api/get-id-by-name']({ type: 'schedules', name: newName }),
      ).resolves.toBe(id);
    });

    it('refuses to rename a schedule to a name another schedule has', async () => {
      await createSchedule('$Netflix');
      const id = await createSchedule('Hulu');

      await expect(
        handlers['api/schedule-update']({ id, fields: { name: '$Netflix' } }),
      ).rejects.toThrow('There is already a schedule named: $Netflix');
    });
  });
});
