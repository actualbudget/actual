import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { reconcileTransactions } from '#server/accounts/sync';
import { aqlQuery } from '#server/aql';
import * as db from '#server/db';
import { loadMappings } from '#server/db/mappings';
import { runHandler, runMutator } from '#server/mutators';
import { batchUpdateTransactions } from '#server/transactions';
import {
  getRules,
  insertRule,
  loadRules,
  runRules,
} from '#server/transactions/transaction-rules';
import { clearUndo, redo, undo } from '#server/undo';
import type { InstallmentOptions } from '#shared/installments';
import * as months from '#shared/months';
import { q } from '#shared/query';
import { makeChild, splitTransaction } from '#shared/transactions';
import type {
  RuleConditionEntity,
  ScheduleEntity,
  TransactionEntity,
} from '#types/models';

import { advanceSchedulesService, app } from './app';
import { insertSchedule } from './insert-schedule';
import { getScheduleDates } from './occurrences';

const purchase: TransactionEntity = {
  id: 'purchase',
  account: 'card',
  payee: 'store',
  category: 'electronics',
  notes: 'Headphones',
  date: '2024-01-31',
  amount: -10000,
};

function create(
  fields: Partial<TransactionEntity> = {},
  options: Partial<InstallmentOptions> = {},
) {
  return runHandler(app.handlers['schedule/create-installments'], {
    transaction: { ...purchase, ...fields },
    options: { firstMonth: 'current', count: 3, day: 31, ...options },
  });
}

async function transactions(): Promise<TransactionEntity[]> {
  return (
    await aqlQuery(q('transactions').select('*').orderBy({ date: 'asc' }))
  ).data;
}

async function schedules(): Promise<ScheduleEntity[]> {
  return (
    await aqlQuery(q('schedules').select('*').orderBy({ next_date: 'asc' }))
  ).data;
}

describe('schedule/create-installments', () => {
  beforeEach(async () => {
    vi.spyOn(months, 'currentDay').mockReturnValue('2024-01-31');
    await global.emptyDatabase()();
    await loadMappings();
    await loadRules();
    app.startServices();
    clearUndo();
    await db.insertAccount({ id: 'card', name: 'Credit card' });
    await db.insertPayee({ id: 'store', name: 'Store' });
    await db.insertCategoryGroup({ id: 'expenses', name: 'Expenses' });
    await db.insertCategory({
      id: 'electronics',
      name: 'Electronics',
      cat_group: 'expenses',
    });
  });

  afterEach(async () => {
    await app.stopServices();
    vi.restoreAllMocks();
    clearUndo();
  });

  it('posts only the due amount and catches up future payments exactly once', async () => {
    await create();
    expect(await transactions()).toMatchObject([
      { id: purchase.id, date: '2024-01-31', amount: -3334 },
    ]);
    const pending = await schedules();
    expect(pending).toMatchObject([
      {
        next_date: '2024-02-29',
        posts_transaction: true,
        _amount: -3333,
        _date: {
          frequency: 'monthly',
          patterns: [{ type: 'day', value: 31 }],
          endMode: 'after_n_occurrences',
          endOccurrences: 2,
        },
      },
    ]);

    vi.mocked(months.currentDay).mockReturnValue('2024-05-01');
    await advanceSchedulesService(true);
    await advanceSchedulesService(true);
    const posted = await transactions();
    expect(posted).toMatchObject([
      { date: '2024-01-31', amount: -3334 },
      { date: '2024-02-29', amount: -3333, schedule: pending[0].id },
      { date: '2024-03-31', amount: -3333, schedule: pending[0].id },
    ]);
    for (const transaction of posted) {
      expect(transaction).toMatchObject({
        account: purchase.account,
        payee: purchase.payee,
        category: purchase.category,
        notes: purchase.notes,
      });
    }
  });

  it('groups future installments by amount and ignores a second confirmation', async () => {
    const submit = () => create({}, { firstMonth: 'next' });
    await Promise.all([submit(), submit()]);
    expect(await transactions()).toEqual([]);
    const pending = await schedules();
    expect(pending).toMatchObject([
      { id: purchase.id, _date: '2024-02-29', _amount: -3334 },
      { next_date: '2024-03-31', _amount: -3333 },
    ]);
    expect(
      getScheduleDates(pending[1]._date, { start: purchase.date }),
    ).toEqual(['2024-03-31', '2024-04-30']);
  });

  it.each(['current', 'next'] as const)(
    'only acknowledges a retry of the same active plan starting %s month',
    async firstMonth => {
      const options = { firstMonth, count: 2 };
      await create({}, options);
      const posted = await transactions();
      const pending = await schedules();

      // A lost acknowledgement can be retried after another payment came due.
      vi.mocked(months.currentDay).mockReturnValue('2024-05-01');
      await create({}, options);
      await expect(create({}, { ...options, count: 3 })).rejects.toThrow();
      await expect(create({ notes: 'Other' }, options)).rejects.toThrow();
      await expect(create({ amount: -12000 }, options)).rejects.toThrow();
      expect(await transactions()).toEqual(posted);
      expect(await schedules()).toEqual(pending);

      await runMutator(undo);
      await expect(create({}, options)).rejects.toThrow();
      expect(await transactions()).toEqual([]);
      expect(await schedules()).toEqual([]);
      await runMutator(redo);
      await create({}, options);
      expect(await transactions()).toEqual(posted);
      expect(await schedules()).toEqual(pending);
    },
  );

  it('detects a changed plan even if the first posted amount is identical', async () => {
    vi.mocked(months.currentDay).mockReturnValue('2024-05-01');
    await create({ amount: -9000 });
    await create({ amount: -9000 });
    await expect(create({ amount: -6000 }, { count: 2 })).rejects.toThrow();
    expect(await transactions()).toHaveLength(3);
    expect(await schedules()).toHaveLength(0);
  });

  it('posts overlapping purchases independently, including the one-cent change', async () => {
    const options = {
      firstMonth: 'next',
      count: 4,
    } satisfies Partial<InstallmentOptions>;
    for (const item of ['Headphones', 'Speakers']) {
      await create({ id: item, notes: item, amount: -10002 }, options);
    }
    expect(await schedules()).toHaveLength(4);

    vi.mocked(months.currentDay).mockReturnValue('2024-06-01');
    await advanceSchedulesService(true);
    await advanceSchedulesService(true);
    const posted = await transactions();
    expect(posted).toHaveLength(8);
    for (const item of ['Headphones', 'Speakers']) {
      expect(posted.filter(t => t.notes === item)).toMatchObject([
        { date: '2024-02-29', amount: -2501 },
        { date: '2024-03-31', amount: -2501 },
        { date: '2024-04-30', amount: -2500 },
        { date: '2024-05-31', amount: -2500 },
      ]);
    }
  });

  it('keeps a first payment delayed until the purchase separate from its regular day', async () => {
    await create({ date: '2024-02-25', amount: -9000 }, { day: 5 });
    expect(await transactions()).toEqual([]);
    expect(await schedules()).toMatchObject([
      { _date: '2024-02-25' },
      { next_date: '2024-03-05', _date: { endOccurrences: 2 } },
    ]);
  });

  it('does not auto-post a payment already matched by an import', async () => {
    await create({}, { count: 2 });
    const [schedule] = await schedules();
    vi.mocked(months.currentDay).mockReturnValue('2024-02-29');
    await reconcileTransactions('card', [
      {
        date: '2024-02-29',
        amount: -5000,
        payee: 'store',
        imported_id: 'bank',
      },
    ]);
    await advanceSchedulesService(true);
    expect(await transactions()).toMatchObject([
      { id: purchase.id },
      { imported_id: 'bank', schedule: schedule.id, category: 'electronics' },
    ]);
  });

  it.each([1, 2])(
    'leaves %i indistinguishable bank payment(s) for manual linking without posting duplicates',
    async count => {
      for (const notes of ['Headphones', 'Speakers']) {
        await create({ id: notes, notes }, { count: 2 });
      }
      const pending = await schedules();
      vi.mocked(months.currentDay).mockReturnValue('2024-02-29');
      await reconcileTransactions(
        'card',
        Array.from({ length: count }, (_, index) => ({
          date: '2024-02-29',
          amount: -5000,
          payee: 'store',
          imported_id: `bank-${index}`,
          notes: 'Card payment',
        })),
      );
      const imports = (await transactions()).filter(t => t.imported_id);
      expect(imports).toHaveLength(count);
      for (const payment of imports) {
        expect(payment.schedule).toBeFalsy();
        expect(payment.category).toBeFalsy();
        expect(payment.notes).toBe('Card payment');
      }

      await advanceSchedulesService(true);
      expect(await transactions()).toHaveLength(2 + count);
      expect(await schedules()).toEqual(pending);

      for (const [index, payment] of imports.entries()) {
        await db.updateTransaction({
          id: payment.id,
          schedule: pending[index].id,
        });
      }
      await advanceSchedulesService(true);
      const posted = await transactions();
      expect(posted).toHaveLength(4);
      for (const { id } of pending) {
        expect(posted.filter(t => t.schedule === id)).toHaveLength(1);
      }
    },
  );

  it.each([true, false])(
    'does not merge an ambiguous import into a posted installment (strict IDs: %s)',
    async strictIdChecking => {
      for (const notes of ['Headphones', 'Speakers']) {
        await create({ id: notes, notes, amount: -9000 });
      }
      const [first] = await schedules();
      vi.mocked(months.currentDay).mockReturnValue('2024-02-28');
      await runHandler(app.handlers['schedule/post-transaction'], {
        id: first.id,
      });
      const posted = (await transactions()).find(t => t.schedule === first.id);
      vi.mocked(months.currentDay).mockReturnValue('2024-02-29');
      const payment = {
        date: '2024-02-29',
        amount: -3000,
        payee: 'store',
        imported_id: 'bank',
        notes: 'Bank payment',
      };
      await reconcileTransactions('card', [payment], { strictIdChecking });
      await advanceSchedulesService(true);

      const february = (await transactions()).filter(
        t => t.date === payment.date,
      );
      expect(february).toHaveLength(2);
      expect(february).toContainEqual(posted);
      const imported = february.find(
        t => t.imported_id === payment.imported_id,
      );
      expect(imported).toMatchObject(payment);
      expect(imported?.schedule).toBeFalsy();
    },
  );

  it.each([
    { counts: [2, 2], split: false },
    { counts: [3, 3], split: false },
    { counts: [2, 3], split: false },
    { counts: [3, 3], split: true },
    { counts: [3, 2], split: true },
  ])(
    'reconciles posted installments without adding expenses (counts $counts, split $split)',
    async ({ counts, split }) => {
      for (const [index, notes] of ['Headphones', 'Speakers'].entries()) {
        const count = counts[index];
        await create({ id: notes, notes, amount: -3000 * count }, { count });
      }
      vi.mocked(months.currentDay).mockReturnValue('2024-02-29');
      await advanceSchedulesService(true);
      const before = await transactions();
      expect(before).toHaveLength(4);
      if (split) {
        for (const payment of before.filter(t => t.schedule)) {
          const { diff } = splitTransaction(before, payment.id, parent => [
            makeChild(parent, { amount: -1000 }),
            makeChild(parent, { amount: -2000 }),
          ]);
          await batchUpdateTransactions(diff);
        }
      }
      const payments = ['bank-1', 'bank-2'].map(imported_id => ({
        date: '2024-02-29',
        amount: -3000,
        payee: 'store',
        imported_id,
      }));
      await reconcileTransactions('card', payments);
      await advanceSchedulesService(true);

      const { data: after }: { data: TransactionEntity[] } = await aqlQuery(
        q('transactions').options({ splits: 'grouped' }).select('*'),
      );
      expect(after).toHaveLength(4);
      for (const { id, schedule, notes } of before) {
        expect(after.find(t => t.id === id)).toMatchObject({ schedule, notes });
      }
      if (split) {
        for (const row of after.filter(t => t.schedule)) {
          expect(
            row.subtransactions?.map(t => t.amount).sort((a, b) => a - b),
          ).toEqual([-2000, -1000]);
        }
      }
      expect(
        after
          .filter(t => t.schedule)
          .map(t => t.imported_id)
          .sort(),
      ).toEqual(['bank-1', 'bank-2']);
    },
  );

  async function setupAmountChange(stage: 'post' | null) {
    const conditions = (
      amount: number,
      recurring = false,
    ): RuleConditionEntity[] => [
      { op: 'is', field: 'account', value: 'card' },
      { op: 'is', field: 'payee', value: 'store' },
      {
        op: 'is',
        field: 'date',
        value: recurring
          ? {
              frequency: 'monthly',
              start: purchase.date,
              patterns: [{ type: 'day', value: 31 }],
              endMode: 'after_n_occurrences',
              endOccurrences: 2,
            }
          : purchase.date,
      },
      { op: 'is', field: 'amount', value: amount },
    ];
    // Four "is" conditions give rules in the same stage equal rank, ordered by ID.
    const amounts = { a: -3000, b: -3000, d: -4000 };
    const plans = stage === 'post' ? { ...amounts, e: -4000 } : amounts;
    for (const [id, amount] of Object.entries(plans)) {
      await insertSchedule({
        schedule: { id, posts_transaction: true },
        ruleId: id,
        conditions: conditions(amount, stage === 'post'),
        nextDate: purchase.date,
      });
    }
    await insertRule({
      id: 'c',
      stage,
      conditionsOp: 'and',
      conditions: conditions(-3000),
      actions: [{ op: 'set', field: 'amount', value: -4000 }],
    });
  }

  it('rechecks schedule matches when an intervening rule changes the payment', async () => {
    await setupAmountChange(null);
    const ambiguous = vi.fn();
    const result = await runRules({ ...purchase, amount: -3000 }, null, {
      onAmbiguousScheduleMatch: ambiguous,
    });
    expect(result).toMatchObject({ amount: -4000, schedule: 'd' });
    expect(ambiguous).not.toHaveBeenCalled();
  });

  it.each([true, false])(
    'keeps an import separate after a post-stage amount change (initial matches: %s)',
    async initialMatches => {
      await setupAmountChange('post');
      if (!initialMatches) {
        for (const id of ['a', 'b']) {
          await runHandler(app.handlers['schedule/delete'], { id });
        }
      }
      await db.insertTransaction({ ...purchase, amount: -4000, schedule: 'd' });
      const [posted] = await transactions();
      const payment = {
        date: purchase.date,
        amount: -3000,
        payee: purchase.payee,
        imported_id: 'bank',
        notes: 'Bank payment',
      };
      const ambiguous = vi.fn();
      const result = await runRules(
        { ...purchase, ...payment, id: 'bank' },
        null,
        { onAmbiguousScheduleMatch: ambiguous },
      );
      expect(result.amount).toBe(-4000);
      expect(result.schedule).toBeFalsy();
      expect.soft(ambiguous).toHaveBeenCalledOnce();

      await reconcileTransactions('card', [payment]);
      const rows = await transactions();
      expect(rows).toHaveLength(2);
      expect(rows).toContainEqual(posted);
      const imported = rows.find(t => t.imported_id === 'bank');
      expect(imported).toMatchObject({ ...payment, amount: -4000 });
      expect(imported?.schedule).toBeFalsy();
    },
  );

  it('links a deferred import by ID when the competing schedule is removed', async () => {
    for (const notes of ['Headphones', 'Speakers']) {
      await create({ id: notes, notes }, { count: 2 });
    }
    const [first, second] = await schedules();
    vi.mocked(months.currentDay).mockReturnValue('2024-02-29');
    const payment = {
      date: '2024-02-29',
      amount: -5000,
      payee: 'store',
      imported_id: 'bank',
      notes: 'Bank payment',
    };
    await reconcileTransactions('card', [payment]);
    await advanceSchedulesService(true);
    const [, , deferred] = await transactions();
    expect(deferred).toMatchObject(payment);
    expect(deferred.schedule).toBeFalsy();
    await runHandler(app.handlers['schedule/delete'], { id: first.id });
    await reconcileTransactions('card', [payment]);
    await advanceSchedulesService(true);

    const posted = await transactions();
    expect(posted).toHaveLength(3);
    expect(posted[2]).toMatchObject({
      ...payment,
      id: deferred.id,
      schedule: second.id,
    });
  });

  it('preserves a manual link when a reimport would match the other purchase', async () => {
    await create({}, { count: 2 });
    const [first] = await schedules();
    await create({ id: 'other', notes: 'Speakers' }, { count: 2 });
    vi.mocked(months.currentDay).mockReturnValue('2024-02-29');
    const payment = {
      date: '2024-02-29',
      amount: -5000,
      payee: 'store',
      imported_id: 'bank',
    };
    await reconcileTransactions('card', [payment]);
    const [, , deferred] = await transactions();
    await db.updateTransaction({ id: deferred.id, schedule: first.id });
    await reconcileTransactions('card', [payment]);
    await advanceSchedulesService(true);

    const posted = await transactions();
    expect(posted).toHaveLength(4);
    expect(posted.find(t => t.id === deferred.id)).toMatchObject({
      schedule: first.id,
      imported_id: 'bank',
      notes: 'Headphones',
    });
    expect(
      posted.filter(t => t.schedule && t.notes === 'Speakers'),
    ).toHaveLength(1);
  });

  it.each(['standalone', 'split child'])(
    'excludes a paid final occurrence linked to a %s when another purchase is due',
    async link => {
      for (const notes of ['Headphones', 'Speakers']) {
        await create({ id: notes, notes, amount: -9000 });
      }
      vi.mocked(months.currentDay).mockReturnValue('2024-03-01');
      await advanceSchedulesService(true);
      const [first, second] = await schedules();
      expect(first.next_date).toBe('2024-03-31');
      vi.mocked(months.currentDay).mockReturnValue('2024-03-31');
      if (link === 'split child') {
        const payment = { ...purchase, date: '2024-03-31', amount: -5000 };
        await db.insertTransaction(payment);
        const { diff } = splitTransaction([payment], payment.id, parent => [
          makeChild(parent, { amount: -3000, schedule: first.id }),
          makeChild(parent, { amount: -2000 }),
        ]);
        await batchUpdateTransactions(diff);
      } else {
        await runHandler(app.handlers['schedule/post-transaction'], {
          id: first.id,
        });
      }
      expect(
        (await schedules()).find(s => s.id === first.id)?.completed,
      ).toBeFalsy();
      await reconcileTransactions('card', [
        {
          date: '2024-03-31',
          amount: -3000,
          payee: 'store',
          imported_id: 'bank',
        },
      ]);
      await advanceSchedulesService(true);
      const march = (await transactions()).filter(t => t.date === '2024-03-31');
      expect(march).toHaveLength(link === 'split child' ? 3 : 2);
      const paid = march.find(t => t.schedule === first.id);
      expect(paid).toMatchObject({
        amount: -3000,
        is_child: link === 'split child',
      });
      expect(paid?.imported_id).toBeFalsy();
      expect(march.find(t => t.schedule === second.id)).toMatchObject({
        imported_id: 'bank',
      });
    },
  );

  it('keeps an unrelated import separate from an installment without a payee', async () => {
    await create({ payee: null }, { count: 2 });
    const [schedule] = await schedules();
    vi.mocked(months.currentDay).mockReturnValue('2024-02-29');
    await reconcileTransactions('card', [
      {
        date: '2024-02-29',
        amount: -5000,
        payee: 'store',
        imported_id: 'unrelated',
      },
    ]);
    await advanceSchedulesService(true);
    const posted = await transactions();
    expect(posted).toHaveLength(3);
    expect(
      posted.find(t => t.imported_id === 'unrelated')?.schedule,
    ).toBeFalsy();
    expect(posted.find(t => t.schedule === schedule.id)).toMatchObject({
      date: '2024-02-29',
      amount: -5000,
      notes: 'Headphones',
    });
  });

  it('undoes and redoes past payments, schedules and rules together', async () => {
    vi.mocked(months.currentDay).mockReturnValue('2024-02-29');
    await create();
    const posted = await transactions();
    const pending = await schedules();
    expect(posted).toHaveLength(2);
    expect(pending).toMatchObject([{ _date: '2024-03-31' }]);
    await runMutator(undo);
    expect(await transactions()).toEqual([]);
    expect(await schedules()).toEqual([]);
    expect(getRules()).toEqual([]);
    await runMutator(redo);
    expect(await transactions()).toEqual(posted);
    expect(await schedules()).toEqual(pending);
    expect(getRules()).toHaveLength(1);
  });

  it('rolls back due payments and rules if the schedule cannot be saved', async () => {
    db.execQuery(`CREATE TRIGGER fail_schedule BEFORE INSERT ON schedules
      BEGIN SELECT RAISE(ABORT, 'failed schedule'); END;`);
    await expect(create()).rejects.toThrow();
    expect(await transactions()).toEqual([]);
    expect(await schedules()).toEqual([]);
    expect(await db.all('SELECT id FROM rules')).toEqual([]);
    expect(await db.all('SELECT id FROM schedules_next_date')).toEqual([]);
  });

  it('posts a missed installment even when a later payment was imported', async () => {
    await create();
    const [schedule] = await schedules();
    vi.mocked(months.currentDay).mockReturnValue('2024-04-01');
    await reconcileTransactions('card', [
      {
        date: '2024-03-31',
        amount: -3333,
        payee: 'store',
        imported_id: 'march',
      },
    ]);

    await advanceSchedulesService(true);
    await runHandler(app.handlers['schedule/force-run-service']);
    expect(await transactions()).toMatchObject([
      { date: '2024-01-31', amount: -3334 },
      { date: '2024-02-29', amount: -3333, schedule: schedule.id },
      { date: '2024-03-31', imported_id: 'march', schedule: schedule.id },
    ]);
  });

  it('rejects invalid purchases before creating any records', async () => {
    await db.insertAccount({ id: 'savings', name: 'Savings', offbudget: 1 });
    await db.insertPayee({
      id: 'transfer',
      name: 'Transfer',
      transfer_acct: 'savings',
    });
    for (const fields of [
      { id: 'temp' },
      { amount: 100 },
      { is_parent: true },
      { is_child: true },
      { reconciled: true },
      { schedule: 'existing' },
      { transfer_id: 'other' },
      { payee: 'transfer' },
      { account: 'savings' },
      { account: 'missing' },
    ]) {
      await expect(create(fields)).rejects.toThrow();
    }
    await expect(create({}, { count: 0 })).rejects.toThrow();
    expect(await transactions()).toEqual([]);
    expect(await schedules()).toEqual([]);
    expect(getRules()).toEqual([]);
  });
});
