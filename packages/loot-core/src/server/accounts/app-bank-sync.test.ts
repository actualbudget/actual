// @ts-strict-ignore
import * as asyncStorage from '#platform/server/asyncStorage';
import * as db from '#server/db';
import { loadMappings } from '#server/db/mappings';
import { isMutating, runHandler, runMutator } from '#server/mutators';

import { app } from './app';
import * as bankSync from './sync';

vi.mock('./sync', async () => ({
  ...(await vi.importActual('./sync')),
  simpleFinBatchSync: vi.fn(),
  syncAccount: vi.fn(),
}));

const simpleFinBatchSyncHandler = app.handlers['simplefin-batch-sync'];
const accountsBankSyncHandler = app.handlers['accounts-bank-sync'];

function insertBank(bank: {
  id: string;
  bank_id: string | null;
  name: string;
}) {
  db.runQuery(
    'INSERT INTO banks (id, bank_id, name, tombstone) VALUES (?, ?, ?, 0)',
    [bank.id, bank.bank_id, bank.name],
  );
}

async function setupSimpleFinAccounts(
  accounts: Array<{
    id: string;
    name: string;
    accountId: string;
  }>,
) {
  insertBank({ id: 'bank1', bank_id: 'sfin-bank', name: 'SimpleFin' });
  for (const acct of accounts) {
    await db.insertAccount({
      id: acct.id,
      name: acct.name,
      bank: 'bank1',
      account_id: acct.accountId,
      account_sync_source: 'simpleFin',
    });
  }
}

beforeEach(async () => {
  vi.resetAllMocks();
  vi.mocked(asyncStorage.multiGet).mockResolvedValue({
    'user-id': 'user-1',
    'user-key': 'key-1',
  });
  await global.emptyDatabase()();
  await loadMappings();
});

describe('simpleFinBatchSync', () => {
  describe('when batch sync throws an error', () => {
    it('each account gets its own isolated errors array', async () => {
      await setupSimpleFinAccounts([
        { id: 'acct1', name: 'Checking', accountId: 'ext-1' },
        { id: 'acct2', name: 'Savings', accountId: 'ext-2' },
        { id: 'acct3', name: 'Credit Card', accountId: 'ext-3' },
      ]);

      vi.mocked(bankSync.simpleFinBatchSync).mockRejectedValue(
        new Error('connection timeout'),
      );

      const result = await simpleFinBatchSyncHandler({ ids: [] });

      expect(result).toHaveLength(3);

      // Each account must have its own errors array (not shared references)
      expect(result[0].res.errors).not.toBe(result[1].res.errors);
      expect(result[1].res.errors).not.toBe(result[2].res.errors);
      expect(result[0].res.errors).not.toBe(result[2].res.errors);

      // Each account must have exactly 1 error, not N errors
      expect(result[0].res.errors).toHaveLength(1);
      expect(result[1].res.errors).toHaveLength(1);
      expect(result[2].res.errors).toHaveLength(1);
    });

    it('each error references its own account', async () => {
      await setupSimpleFinAccounts([
        { id: 'acct1', name: 'Checking', accountId: 'ext-1' },
        { id: 'acct2', name: 'Savings', accountId: 'ext-2' },
      ]);

      vi.mocked(bankSync.simpleFinBatchSync).mockRejectedValue(
        new Error('server error'),
      );

      const result = await simpleFinBatchSyncHandler({ ids: [] });

      expect(result).toHaveLength(2);

      // Each error must reference only the account it belongs to
      expect(result[0].res.errors).toHaveLength(1);
      expect(result[0].res.errors[0].accountId).toBe('acct1');

      expect(result[1].res.errors).toHaveLength(1);
      expect(result[1].res.errors[0].accountId).toBe('acct2');
    });
  });

  describe('when individual accounts have errors in the response', () => {
    it('per-account error_code only affects that account', async () => {
      await setupSimpleFinAccounts([
        { id: 'acct1', name: 'Checking', accountId: 'ext-1' },
        { id: 'acct2', name: 'Savings', accountId: 'ext-2' },
      ]);

      vi.mocked(bankSync.simpleFinBatchSync).mockResolvedValue([
        {
          accountId: 'acct1',
          res: {
            error_code: 'ITEM_ERROR',
            error_type: 'Connection',
          },
        },
        {
          accountId: 'acct2',
          res: {
            added: [],
            updated: [],
          },
        },
      ]);

      const result = await simpleFinBatchSyncHandler({ ids: [] });

      expect(result).toHaveLength(2);

      // Account 1 should have an error
      const acct1Result = result.find(r => r.accountId === 'acct1');
      expect(acct1Result!.res.errors).toHaveLength(1);
      expect(acct1Result!.res.errors[0].accountId).toBe('acct1');

      // Account 2 should have no errors
      const acct2Result = result.find(r => r.accountId === 'acct2');
      expect(acct2Result!.res.errors).toHaveLength(0);
    });
  });
});

describe('accountsBankSync', () => {
  it('persists ok status after a successful sync', async () => {
    insertBank({ id: 'bank1', bank_id: 'gc-bank', name: 'GoCardless' });
    await db.insertAccount({
      id: 'acct1',
      name: 'Checking',
      bank: 'bank1',
      account_id: 'ext-1',
      account_sync_source: 'goCardless',
    });

    vi.mocked(bankSync.syncAccount).mockResolvedValue({
      added: [],
      updated: [],
      updatedPreview: [],
    });

    const result = await accountsBankSyncHandler({ ids: ['acct1'] });

    expect(result.errors).toEqual([]);

    const account = await db.first<db.DbAccount>(
      'SELECT * FROM accounts WHERE id = ?',
      ['acct1'],
    );
    expect(account!.bank_sync_status).toBe('ok');
  });

  it('syncs an account whose bank has a null bank_id', async () => {
    insertBank({ id: 'bank1', bank_id: null, name: 'No Identifier Bank' });
    await db.insertAccount({
      id: 'acct1',
      name: 'Checking',
      bank: 'bank1',
      account_id: 'ext-1',
      account_sync_source: 'goCardless',
    });

    vi.mocked(bankSync.syncAccount).mockResolvedValue({
      added: [],
      updated: [],
      updatedPreview: [],
    });

    const result = await accountsBankSyncHandler({ ids: ['acct1'] });

    expect(result.errors).toEqual([]);
    expect(bankSync.syncAccount).toHaveBeenCalledWith(
      'user-1',
      'key-1',
      'acct1',
      'ext-1',
      null,
      undefined,
      undefined,
      undefined,
    );
  });

  it('persists reauth-required status after a reauth error', async () => {
    insertBank({ id: 'bank1', bank_id: 'gc-bank', name: 'GoCardless' });
    await db.insertAccount({
      id: 'acct1',
      name: 'Checking',
      bank: 'bank1',
      account_id: 'ext-1',
      account_sync_source: 'goCardless',
    });

    vi.mocked(bankSync.syncAccount).mockRejectedValue({
      type: 'BankSyncError',
      reason: 'login required',
      category: 'ITEM_ERROR',
      code: 'ITEM_LOGIN_REQUIRED',
      message: 'login required',
    });

    await accountsBankSyncHandler({ ids: ['acct1'] });

    const account = await db.first<db.DbAccount>(
      'SELECT * FROM accounts WHERE id = ?',
      ['acct1'],
    );
    expect(account!.bank_sync_status).toBe('reauth-required');
  });

  it('persists rate-limit-exceeded status after a rate limit error', async () => {
    insertBank({ id: 'bank1', bank_id: 'gc-bank', name: 'GoCardless' });
    await db.insertAccount({
      id: 'acct1',
      name: 'Checking',
      bank: 'bank1',
      account_id: 'ext-1',
      account_sync_source: 'goCardless',
    });

    vi.mocked(bankSync.syncAccount).mockRejectedValue({
      type: 'BankSyncError',
      reason: 'rate limit exceeded',
      category: 'RATE_LIMIT_EXCEEDED',
      code: 'NORDIGEN_ERROR',
      message: 'rate limit exceeded',
    });

    await accountsBankSyncHandler({ ids: ['acct1'] });

    const account = await db.first<db.DbAccount>(
      'SELECT * FROM accounts WHERE id = ?',
      ['acct1'],
    );
    expect(account!.bank_sync_status).toBe('rate-limit-exceeded');
  });

  it('persists timed-out status after a timeout error', async () => {
    insertBank({ id: 'bank1', bank_id: 'sfin-bank', name: 'SimpleFin' });
    await db.insertAccount({
      id: 'acct1',
      name: 'Checking',
      bank: 'bank1',
      account_id: 'ext-1',
      account_sync_source: 'simpleFin',
    });

    vi.mocked(bankSync.syncAccount).mockRejectedValue({
      type: 'BankSyncError',
      reason: 'timed out',
      category: 'TIMED_OUT',
      code: 'TIMED_OUT',
      message: 'timed out',
    });

    await accountsBankSyncHandler({ ids: ['acct1'] });

    const account = await db.first<db.DbAccount>(
      'SELECT * FROM accounts WHERE id = ?',
      ['acct1'],
    );
    expect(account!.bank_sync_status).toBe('timed-out');
  });

  it('persists server-down status when the bank sync provider is down', async () => {
    insertBank({ id: 'bank1', bank_id: 'sfin-bank', name: 'SimpleFin' });
    await db.insertAccount({
      id: 'acct1',
      name: 'Checking',
      bank: 'bank1',
      account_id: 'ext-1',
      account_sync_source: 'simpleFin',
    });

    vi.mocked(bankSync.syncAccount).mockRejectedValue({
      type: 'BankSyncError',
      reason: 'There was an error communicating with SimpleFIN.',
      category: 'SERVER_DOWN',
      code: 'SERVER_DOWN',
      message: 'There was an error communicating with SimpleFIN.',
    });

    await accountsBankSyncHandler({ ids: ['acct1'] });

    const account = await db.first<db.DbAccount>(
      'SELECT * FROM accounts WHERE id = ?',
      ['acct1'],
    );
    expect(account!.bank_sync_status).toBe('server-down');
  });

  it('persists failed status after an operational sync error', async () => {
    insertBank({ id: 'bank1', bank_id: 'gc-bank', name: 'GoCardless' });
    await db.insertAccount({
      id: 'acct1',
      name: 'Checking',
      bank: 'bank1',
      account_id: 'ext-1',
      account_sync_source: 'goCardless',
    });

    vi.mocked(bankSync.syncAccount).mockRejectedValue(
      new Error('connection timeout'),
    );

    await accountsBankSyncHandler({ ids: ['acct1'] });

    const account = await db.first<db.DbAccount>(
      'SELECT * FROM accounts WHERE id = ?',
      ['acct1'],
    );
    expect(account!.bank_sync_status).toBe('failed');
  });

  it('persists not-configured status after a missing credentials error', async () => {
    insertBank({ id: 'bank1', bank_id: 'gc-bank', name: 'GoCardless' });
    await db.insertAccount({
      id: 'acct1',
      name: 'Checking',
      bank: 'bank1',
      account_id: 'ext-1',
      account_sync_source: 'goCardless',
    });

    vi.mocked(bankSync.syncAccount).mockRejectedValue({
      type: 'BankSyncError',
      reason: 'credentials missing',
      category: 'GOCARDLESS_NOT_CONFIGURED',
      code: 'GOCARDLESS_NOT_CONFIGURED',
      message: 'GoCardless credentials are missing',
    });

    await accountsBankSyncHandler({ ids: ['acct1'] });

    const account = await db.first<db.DbAccount>(
      'SELECT * FROM accounts WHERE id = ?',
      ['acct1'],
    );
    expect(account!.bank_sync_status).toBe('not-configured');
  });
});

describe('simplefin-accounts-link', () => {
  const linkHandler = app.handlers['simplefin-accounts-link'];
  const externalAccount = {
    account_id: 'ext-2',
    name: 'Savings',
    institution: 'Demo Bank',
    orgDomain: 'demo.example',
    orgId: 'demo',
    balance: 0,
  };

  async function setupSyncedAccount() {
    await setupSimpleFinAccounts([
      { id: 'acct1', name: 'Checking', accountId: 'ext-1' },
    ]);
    await db.update('accounts', {
      id: 'acct1',
      last_sync: '1765000000000',
      bank_sync_status: 'ok',
    });
  }

  async function statusOf(id: string) {
    const acct = await db.first<db.DbAccount>(
      'SELECT * FROM accounts WHERE id = ?',
      [id],
    );
    return acct.bank_sync_status;
  }

  it('replaces the old ok status with the failure when a link to a new external account fails to sync', async () => {
    await setupSyncedAccount();
    vi.mocked(bankSync.syncAccount).mockRejectedValue(new Error('timeout'));

    await expect(
      linkHandler({ externalAccount, upgradingId: 'acct1' }),
    ).rejects.toThrow('timeout');

    const acct = await db.first<db.DbAccount>(
      'SELECT * FROM accounts WHERE id = ?',
      ['acct1'],
    );
    expect(acct.account_id).toBe('ext-2');
    expect(acct.bank_sync_status).toBe('failed');
  });

  it('keeps a failure status when retrying a failed link fails again', async () => {
    await setupSyncedAccount();
    await db.update('accounts', {
      id: 'acct1',
      bank_sync_status: 'rate-limit-exceeded',
    });
    vi.mocked(bankSync.syncAccount).mockRejectedValue({
      type: 'BankSyncError',
      reason: 'rate limit exceeded',
      category: 'RATE_LIMIT_EXCEEDED',
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'rate limit exceeded',
    });

    await expect(
      linkHandler({
        externalAccount: { ...externalAccount, account_id: 'ext-1' },
        upgradingId: 'acct1',
      }),
    ).rejects.toMatchObject({ category: 'RATE_LIMIT_EXCEEDED' });

    expect(await statusOf('acct1')).toBe('rate-limit-exceeded');
  });

  it('records the failure when the first sync of a new account fails', async () => {
    vi.mocked(bankSync.syncAccount).mockRejectedValue(new Error('timeout'));

    await expect(linkHandler({ externalAccount })).rejects.toThrow('timeout');

    const acct = await db.first<db.DbAccount>(
      'SELECT * FROM accounts WHERE account_id = ?',
      ['ext-2'],
    );
    expect(acct.bank_sync_status).toBe('failed');
  });

  it('sets the status to ok when the link syncs', async () => {
    await setupSyncedAccount();
    vi.mocked(bankSync.syncAccount).mockResolvedValue({
      added: [],
      updated: [],
      updatedPreview: [],
    });

    await linkHandler({ externalAccount, upgradingId: 'acct1' });

    const acct = await db.first<db.DbAccount>(
      'SELECT * FROM accounts WHERE id = ?',
      ['acct1'],
    );
    expect(acct.account_id).toBe('ext-2');
    expect(acct.bank_sync_status).toBe('ok');
  });
});

describe('bank sync handlers must not nest mutators', () => {
  it('does not register the sync handlers as mutating methods', () => {
    expect(isMutating(app.handlers['accounts-bank-sync'])).toBe(false);
    expect(isMutating(app.handlers['simplefin-batch-sync'])).toBe(false);
  });

  it('completes when run through runHandler even though the sync runs its own mutator', async () => {
    insertBank({ id: 'bank1', bank_id: 'gc-bank', name: 'GoCardless' });
    await db.insertAccount({
      id: 'acct1',
      name: 'Checking',
      bank: 'bank1',
      account_id: 'ext-1',
      account_sync_source: 'goCardless',
    });

    vi.mocked(bankSync.syncAccount).mockImplementation(async () => {
      await runMutator(async () => undefined);
      return { added: [], updated: [], updatedPreview: [] };
    });

    let timer: ReturnType<typeof setTimeout> | undefined;
    const result = await Promise.race([
      runHandler(app.handlers['accounts-bank-sync'], { ids: ['acct1'] }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error('bank sync deadlocked')),
          2000,
        );
      }),
    ]);
    clearTimeout(timer);

    expect(result.errors).toEqual([]);
  });
});
