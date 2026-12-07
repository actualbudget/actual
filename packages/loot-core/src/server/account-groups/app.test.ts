import { app } from '#server/account-groups/app';
import { app as accountsApp } from '#server/accounts/app';
import * as db from '#server/db';
import { loadMappings } from '#server/db/mappings';

beforeEach(async () => {
  await global.emptyDatabase()();
  await loadMappings();
});

describe('account groups app', () => {
  describe('account-group-create / account-groups-get', () => {
    it('creates groups and returns them in creation order', async () => {
      const savingsId = await app.handlers['account-group-create']({
        name: 'Savings',
      });
      const currentId = await app.handlers['account-group-create']({
        name: 'Current Accounts',
      });

      const groups = await app.handlers['account-groups-get']();
      expect(groups.map(group => group.id)).toEqual([savingsId, currentId]);
      expect(groups.map(group => group.name)).toEqual([
        'Savings',
        'Current Accounts',
      ]);
      expect(groups[0].sort_order).toBeLessThan(groups[1].sort_order);
    });

    it('rejects duplicate names case-insensitively', async () => {
      await app.handlers['account-group-create']({ name: 'Savings' });

      await expect(
        app.handlers['account-group-create']({ name: 'savings' }),
      ).rejects.toThrow(/already exists/);
    });

    it('allows reusing the name of a deleted group', async () => {
      const id = await app.handlers['account-group-create']({
        name: 'Savings',
      });
      await app.handlers['account-group-delete']({ id });

      const newId = await app.handlers['account-group-create']({
        name: 'Savings',
      });
      expect(newId).not.toBe(id);

      const groups = await app.handlers['account-groups-get']();
      expect(groups.map(group => group.id)).toEqual([newId]);
    });
  });

  describe('account-group-update', () => {
    it('renames a group', async () => {
      const id = await app.handlers['account-group-create']({
        name: 'Savings',
      });
      await app.handlers['account-group-update']({ id, name: 'ISAs' });

      const groups = await app.handlers['account-groups-get']();
      expect(groups.map(group => group.name)).toEqual(['ISAs']);
    });

    it('rejects renaming to an existing name but allows renaming itself', async () => {
      await app.handlers['account-group-create']({ name: 'Savings' });
      const id = await app.handlers['account-group-create']({
        name: 'Cards',
      });

      await expect(
        app.handlers['account-group-update']({ id, name: 'SAVINGS' }),
      ).rejects.toThrow(/already exists/);

      await app.handlers['account-group-update']({ id, name: 'CARDS' });
      const groups = await app.handlers['account-groups-get']();
      expect(groups.map(group => group.name)).toEqual(['Savings', 'CARDS']);
    });
  });

  describe('account-group-move', () => {
    it('moves a group before a target and appends with a null target', async () => {
      const aId = await app.handlers['account-group-create']({ name: 'A' });
      const bId = await app.handlers['account-group-create']({ name: 'B' });
      const cId = await app.handlers['account-group-create']({ name: 'C' });

      await app.handlers['account-group-move']({ id: cId, targetId: aId });
      let groups = await app.handlers['account-groups-get']();
      expect(groups.map(group => group.id)).toEqual([cId, aId, bId]);

      await app.handlers['account-group-move']({ id: cId, targetId: null });
      groups = await app.handlers['account-groups-get']();
      expect(groups.map(group => group.id)).toEqual([aId, bId, cId]);
    });
  });

  describe('account-group-delete', () => {
    it('tombstones the group and clears member account refs only', async () => {
      const cardsId = await app.handlers['account-group-create']({
        name: 'Cards',
      });
      const otherId = await app.handlers['account-group-create']({
        name: 'Other',
      });

      await db.insertAccount({ id: 'acct1', name: 'Amex' });
      await db.insertAccount({ id: 'acct2', name: 'Checking' });
      await accountsApp.handlers['account-update']({
        id: 'acct1',
        name: 'Amex',
        account_group_id: cardsId,
      });
      await accountsApp.handlers['account-update']({
        id: 'acct2',
        name: 'Checking',
        account_group_id: otherId,
      });

      await app.handlers['account-group-delete']({ id: cardsId });

      const groups = await app.handlers['account-groups-get']();
      expect(groups.map(group => group.id)).toEqual([otherId]);

      const accounts = await accountsApp.handlers['accounts-get']();
      expect(
        accounts.find(account => account.id === 'acct1')?.account_group_id,
      ).toBeNull();
      expect(
        accounts.find(account => account.id === 'acct2')?.account_group_id,
      ).toBe(otherId);
    });
  });

  describe('account-update', () => {
    it('persists, keeps and clears the account group', async () => {
      const groupId = await app.handlers['account-group-create']({
        name: 'Savings',
      });
      await db.insertAccount({ id: 'acct1', name: 'Marcus' });

      await accountsApp.handlers['account-update']({
        id: 'acct1',
        account_group_id: groupId,
      });
      let accounts = await accountsApp.handlers['accounts-get']();
      expect(accounts[0].account_group_id).toBe(groupId);
      expect(accounts[0].name).toBe('Marcus');

      await accountsApp.handlers['account-update']({
        id: 'acct1',
        name: 'Marcus Savings',
      });
      accounts = await accountsApp.handlers['accounts-get']();
      expect(accounts[0].name).toBe('Marcus Savings');
      expect(accounts[0].account_group_id).toBe(groupId);

      await accountsApp.handlers['account-update']({
        id: 'acct1',
        name: 'Marcus Savings',
        account_group_id: null,
      });
      accounts = await accountsApp.handlers['accounts-get']();
      expect(accounts[0].account_group_id).toBeNull();
    });
  });

  describe('account-create', () => {
    it('assigns the account group when one is given', async () => {
      const groupId = await app.handlers['account-group-create']({
        name: 'Savings',
      });

      const groupedId = await accountsApp.handlers['account-create']({
        name: 'Marcus',
        accountGroupId: groupId,
      });
      const ungroupedId = await accountsApp.handlers['account-create']({
        name: 'Checking',
      });

      const accounts = await accountsApp.handlers['accounts-get']();
      expect(
        accounts.find(account => account.id === groupedId)?.account_group_id,
      ).toBe(groupId);
      expect(
        accounts.find(account => account.id === ungroupedId)?.account_group_id,
      ).toBeNull();
    });

    it('creates a new group and assigns it when a group name is given', async () => {
      const accountId = await accountsApp.handlers['account-create']({
        name: 'Marcus',
        newAccountGroupName: '  Savings  ',
      });

      const groups = await app.handlers['account-groups-get']();
      expect(groups.map(group => group.name)).toEqual(['Savings']);
      const accounts = await accountsApp.handlers['accounts-get']();
      expect(
        accounts.find(account => account.id === accountId)?.account_group_id,
      ).toBe(groups[0].id);
    });

    it('creates neither the group nor the account when the group name is taken', async () => {
      await app.handlers['account-group-create']({ name: 'Savings' });

      await expect(
        accountsApp.handlers['account-create']({
          name: 'Marcus',
          newAccountGroupName: 'savings',
        }),
      ).rejects.toThrow(/already exists/);

      expect(await app.handlers['account-groups-get']()).toHaveLength(1);
      expect(await accountsApp.handlers['accounts-get']()).toHaveLength(0);
    });

    it('creates neither the group nor the account when a later write fails', async () => {
      const insertPayee = vi
        .spyOn(db, 'insertPayee')
        .mockRejectedValueOnce(new Error('write failed'));

      await expect(
        accountsApp.handlers['account-create']({
          name: 'Rainy day',
          balance: 100,
          newAccountGroupName: 'Savings',
        }),
      ).rejects.toThrow('write failed');
      insertPayee.mockRestore();

      expect(await app.handlers['account-groups-get']()).toEqual([]);
      expect(await db.getAccounts()).toEqual([]);
    });
  });

  describe('account-move', () => {
    it('reorders and reassigns the group in one undoable move', async () => {
      const groupId = await app.handlers['account-group-create']({
        name: 'Savings',
      });
      await db.insertAccount({ id: 'acct1', name: 'Checking' });
      await db.insertAccount({ id: 'acct2', name: 'Marcus' });
      await db.insertAccount({ id: 'acct3', name: 'Premium Saver' });
      await accountsApp.handlers['account-update']({
        id: 'acct3',
        account_group_id: groupId,
      });

      await accountsApp.handlers['account-move']({
        id: 'acct1',
        targetId: 'acct3',
        accountGroupId: groupId,
      });

      let accounts = await accountsApp.handlers['accounts-get']();
      expect(accounts.map(account => account.id)).toEqual([
        'acct2',
        'acct1',
        'acct3',
      ]);
      expect(
        accounts.find(account => account.id === 'acct1')?.account_group_id,
      ).toBe(groupId);

      await accountsApp.handlers['account-move']({
        id: 'acct1',
        targetId: 'acct2',
        accountGroupId: null,
      });
      accounts = await accountsApp.handlers['accounts-get']();
      expect(accounts.map(account => account.id)).toEqual([
        'acct1',
        'acct2',
        'acct3',
      ]);
      expect(
        accounts.find(account => account.id === 'acct1')?.account_group_id,
      ).toBeNull();

      await accountsApp.handlers['account-move']({
        id: 'acct2',
        targetId: null,
      });
      accounts = await accountsApp.handlers['accounts-get']();
      expect(accounts.map(account => account.id)).toEqual([
        'acct1',
        'acct3',
        'acct2',
      ]);
      expect(
        accounts.find(account => account.id === 'acct2')?.account_group_id,
      ).toBeNull();

      await accountsApp.handlers['account-move']({
        id: 'acct3',
        targetId: 'acct1',
      });
      accounts = await accountsApp.handlers['accounts-get']();
      expect(accounts.map(account => account.id)).toEqual([
        'acct3',
        'acct1',
        'acct2',
      ]);
      expect(
        accounts.find(account => account.id === 'acct3')?.account_group_id,
      ).toBe(groupId);
    });
  });
});
