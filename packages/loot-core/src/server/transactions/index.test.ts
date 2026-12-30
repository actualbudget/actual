import { beforeEach, describe, expect, it } from 'vitest';

import * as db from '#server/db';
import { createSchedule } from '#server/schedules/app';

import { app } from './app';
import { loadRules } from './transaction-rules';

import { batchUpdateTransactions } from './index';

beforeEach(global.emptyDatabase());

describe('batchUpdateTransactions', () => {
  it('returns the added, updated and deleted transactions separately', async () => {
    await db.insertAccount({ id: 'one', name: 'one' });
    await db.insertTransaction({
      id: 'to-update',
      account: 'one',
      amount: 100,
      date: '2024-01-01',
    });
    await db.insertTransaction({
      id: 'to-delete',
      account: 'one',
      amount: 200,
      date: '2024-01-02',
    });

    const result = await batchUpdateTransactions({
      added: [{ id: 'added', account: 'one', amount: 300, date: '2024-01-03' }],
      updated: [{ id: 'to-update', amount: 150 }],
      deleted: [{ id: 'to-delete' }],
      // With transfers enabled the returned updates only carry
      // transfer changes; this test is about the partitioning
      runTransfers: false,
    });

    expect(result.added.map(transaction => transaction.id)).toEqual(['added']);
    expect(result.updated.map(transaction => transaction?.id)).toEqual([
      'to-update',
    ]);
    expect(result.deleted.map(transaction => transaction.id)).toEqual([
      'to-delete',
    ]);
    expect(result.errors).toEqual([]);

    const remaining = await db.all<{ id: string; amount: number }>(
      'SELECT id, amount FROM v_transactions_internal WHERE tombstone = 0 ORDER BY id',
    );
    expect(remaining).toEqual([
      { id: 'added', amount: 300 },
      { id: 'to-update', amount: 150 },
    ]);
  });

  it('does not add any transactions when only editing a field', async () => {
    await db.insertAccount({ id: 'one', name: 'one' });
    await db.insertTransaction({
      id: 't1',
      account: 'one',
      amount: 100,
      date: '2024-01-01',
    });

    const result = await batchUpdateTransactions({
      updated: [{ id: 't1', notes: 'hello' }],
      runTransfers: false,
    });

    expect(result.added).toEqual([]);
    expect(result.deleted).toEqual([]);
    expect(result.updated.map(transaction => transaction?.id)).toEqual(['t1']);
    const updated = await db.first<{ notes: string }>(
      'SELECT notes FROM transactions WHERE id = ?',
      ['t1'],
    );
    expect(updated?.notes).toBe('hello');
  });

  describe('adding a transfer whose other side matches a schedule', () => {
    async function addMatchingTransfer(options: { linkSchedules?: boolean }) {
      await loadRules();
      await db.insertAccount({ id: 'checking', name: 'checking' });
      await db.insertAccount({ id: 'savings', name: 'savings' });
      const toChecking = await db.insertPayee({
        name: '',
        transfer_acct: 'checking',
      });
      const toSavings = await db.insertPayee({
        name: '',
        transfer_acct: 'savings',
      });
      const scheduleId = await createSchedule({
        conditions: [
          { op: 'is', field: 'account', value: 'checking' },
          { op: 'is', field: 'payee', value: toSavings },
          { op: 'is', field: 'amount', value: -5000 },
          { op: 'is', field: 'date', value: '2024-01-01' },
        ],
      });

      // The receiving side, so only the generated side matches the schedule
      await app.handlers['transactions-batch-update']({
        added: [
          {
            id: 'received',
            account: 'savings',
            payee: toChecking,
            amount: 5000,
            date: '2024-01-01',
            notes: 'Monthly saving',
          },
        ],
        ...options,
      });

      const rows = await db.all<
        Pick<db.DbViewTransaction, 'account' | 'amount' | 'notes' | 'schedule'>
      >(
        'SELECT account, amount, notes, schedule FROM v_transactions ORDER BY account',
      );
      return { rows, scheduleId };
    }

    it('links both sides to the schedule by default', async () => {
      const { rows, scheduleId } = await addMatchingTransfer({});

      expect(rows.map(row => row.schedule)).toEqual([scheduleId, scheduleId]);
    });

    it('creates the other side without a schedule when linking is off', async () => {
      const { rows } = await addMatchingTransfer({ linkSchedules: false });

      expect(rows).toEqual([
        {
          account: 'checking',
          amount: -5000,
          notes: 'Monthly saving',
          schedule: null,
        },
        {
          account: 'savings',
          amount: 5000,
          notes: 'Monthly saving',
          schedule: null,
        },
      ]);
    });
  });
});
