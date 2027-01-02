import MockDate from 'mockdate';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createAllBudgets } from '#server/budget/base';
import * as db from '#server/db';
import { loadMappings } from '#server/db/mappings';
import {
  createSchedule as createScheduleBase,
  getRuleForSchedule,
} from '#server/schedules/app';
import * as sheet from '#server/sheet';
import {
  insertRule,
  loadRules,
  updateRule,
} from '#server/transactions/transaction-rules';
import { summarizeForecastContributors } from '#shared/forecast-contributors';
import type { RuleConditionEntity } from '#types/models';

import { generateForecast } from './app';
import { FORECAST_UNASSIGNED_ACCOUNT_ID } from './forecast-schedules';

const { emptyDatabase } = global as typeof globalThis & {
  emptyDatabase: () => () => Promise<void>;
};
const createSchedule = createScheduleBase as (args: {
  conditions: RuleConditionEntity[];
}) => Promise<string>;

async function createForecastWithPostedMonthlySchedule({
  txId,
  txDate,
}: {
  txId: string;
  txDate: string;
}) {
  const accountId = await db.insertAccount({ id: 'acct', name: 'Checking' });
  const salaryAmount = 500_000;

  const scheduleId = await createSchedule({
    conditions: [
      { op: 'is', field: 'account', value: accountId },
      { op: 'is', field: 'amount', value: salaryAmount },
      {
        op: 'is',
        field: 'date',
        value: {
          start: '2024-03-10',
          frequency: 'monthly',
        },
      },
    ] satisfies RuleConditionEntity[],
  });

  await db.insertTransaction({
    id: txId,
    account: accountId,
    amount: salaryAmount,
    date: txDate,
    schedule: scheduleId,
  });

  const result = await generateForecast({
    accountIds: [accountId],
    startDate: '2024-03-01',
    endDate: '2024-04-30',
  });

  return {
    salaryAmount,
    balanceByDate: Object.fromEntries(
      result.dataPoints.map(({ date, balance }) => [date, balance]),
    ),
    dataPointByDate: Object.fromEntries(
      result.dataPoints.map(dataPoint => [dataPoint.date, dataPoint]),
    ),
  };
}

async function createForecastWithPostedDailySchedule({
  txId,
  txDate,
}: {
  txId: string;
  txDate: string;
}) {
  const accountId = await db.insertAccount({ id: 'acct', name: 'Checking' });
  const amount = -5_000;

  const scheduleId = await createSchedule({
    conditions: [
      { op: 'is', field: 'account', value: accountId },
      { op: 'is', field: 'amount', value: amount },
      {
        op: 'is',
        field: 'date',
        value: {
          start: '2024-03-10',
          frequency: 'daily',
        },
      },
    ] satisfies RuleConditionEntity[],
  });

  await db.insertTransaction({
    id: txId,
    account: accountId,
    amount,
    date: txDate,
    schedule: scheduleId,
  });

  const result = await generateForecast({
    accountIds: [accountId],
    startDate: '2024-03-10',
    endDate: '2024-03-12',
  });

  return {
    amount,
    balanceByDate: Object.fromEntries(
      result.dataPoints.map(({ date, balance }) => [date, balance]),
    ),
    dataPointByDate: Object.fromEntries(
      result.dataPoints.map(dataPoint => [dataPoint.date, dataPoint]),
    ),
  };
}

beforeEach(async () => {
  await emptyDatabase()();
  await loadMappings();
  await loadRules();
  MockDate.set(new Date(2024, 2, 10, 12));
});

afterEach(() => {
  MockDate.reset();
});

describe('forecast app', () => {
  it('does not project a recorded occurrence that report filters exclude', async () => {
    const account = await db.insertAccount({ id: 'acct', name: 'Checking' });
    const scheduleId = await createSchedule({
      conditions: [
        { op: 'is', field: 'account', value: account },
        { op: 'is', field: 'amount', value: -10_000 },
        {
          op: 'is',
          field: 'date',
          value: { start: '2024-03-10', frequency: 'monthly' },
        },
      ],
    });
    await db.insertTransaction({
      id: 'recorded',
      account,
      amount: -10_000,
      date: '2024-03-10',
      schedule: scheduleId,
      cleared: true,
    });
    const result = await generateForecast({
      accountIds: [account],
      startDate: '2024-03-01',
      endDate: '2024-04-30',
      conditions: [{ op: 'is', field: 'cleared', value: false }],
    });
    expect(
      summarizeForecastContributors(
        result.dataPoints,
        '2024-03-01',
        '2024-04-30',
      ),
    ).toMatchObject({
      recordedNet: 0,
      scheduledNet: -10_000,
      endingBalance: -10_000,
      outflows: [{ scheduleId, amount: -10_000, count: 1 }],
    });
  });

  it('reconciles projected and recorded occurrences without double counting', async () => {
    const account = await db.insertAccount({ id: 'acct', name: 'Checking' });
    const scheduleId = await createSchedule({
      conditions: [
        { op: 'is', field: 'account', value: account },
        { op: 'is', field: 'amount', value: 500_000 },
        {
          op: 'is',
          field: 'date',
          value: { start: '2024-03-10', frequency: 'monthly' },
        },
      ],
    });
    await db.insertTransaction({
      id: 'opening',
      account,
      amount: 100_000,
      date: '2024-02-01',
    });
    await db.insertTransaction({
      id: 'recorded',
      account,
      amount: 500_000,
      date: '2024-03-10',
      schedule: scheduleId,
    });
    const result = await generateForecast({
      accountIds: [account],
      startDate: '2024-03-01',
      endDate: '2024-04-30',
    });
    expect(
      summarizeForecastContributors(
        result.dataPoints,
        '2024-03-01',
        '2024-04-30',
      ),
    ).toMatchObject({
      openingBalance: 100_000,
      recordedNet: 500_000,
      scheduledNet: 500_000,
      endingBalance: 1_100_000,
      inflows: [{ scheduleId, amount: 500_000, count: 1 }],
    });
  });

  it('recognizes a schedule recorded on a split parent', async () => {
    const account = await db.insertAccount({ id: 'acct', name: 'Checking' });
    const scheduleId = await createSchedule({
      conditions: [
        { op: 'is', field: 'account', value: account },
        { op: 'is', field: 'amount', value: -100 },
        { op: 'is', field: 'date', value: '2024-03-10' },
      ],
    });
    await db.insertTransaction({
      id: 'parent',
      account,
      amount: -100,
      date: '2024-03-10',
      schedule: scheduleId,
      is_parent: true,
    });
    await db.insertTransaction({
      id: 'child-1',
      account,
      amount: -60,
      date: '2024-03-10',
      is_child: true,
      parent_id: 'parent',
    });
    await db.insertTransaction({
      id: 'child-2',
      account,
      amount: -40,
      date: '2024-03-10',
      is_child: true,
      parent_id: 'parent',
    });
    const result = await generateForecast({
      accountIds: [account],
      startDate: '2024-03-01',
      endDate: '2024-03-31',
    });
    expect(
      summarizeForecastContributors(
        result.dataPoints,
        '2024-03-01',
        '2024-03-31',
      ),
    ).toMatchObject({
      recordedNet: -100,
      scheduledNet: 0,
      endingBalance: -100,
      outflows: [],
    });
  });
  it('carries the opening balance into an inclusive range starting today', async () => {
    const accountId = await db.insertAccount({ id: 'acct', name: 'Checking' });
    for (const [id, date, amount] of [
      ['opening', '2024-03-01', 100_000],
      ['earlier-spending', '2024-03-09', -20_000],
      ['today', '2024-03-10', -5_000],
      ['last-day', '2024-09-09', -7_000],
      ['outside-range', '2024-09-10', -50_000],
    ] as const) {
      await db.insertTransaction({ id, account: accountId, date, amount });
    }
    await createSchedule({
      conditions: [
        { op: 'is', field: 'account', value: accountId },
        { op: 'is', field: 'amount', value: -1_000 },
        {
          op: 'is',
          field: 'date',
          value: { start: '2024-03-10', frequency: 'monthly' },
        },
      ],
    });

    const result = await generateForecast({
      accountIds: [accountId],
      startDate: '2024-03-10',
      endDate: '2024-09-09',
    });
    expect(result.dataPoints[0]).toMatchObject({
      date: '2024-03-10',
      balance: 74_000,
    });
    expect(result.dataPoints.at(-1)).toMatchObject({
      date: '2024-09-09',
      balance: 62_000,
    });
    expect(result.dataPoints.flatMap(point => point.transactions)).toHaveLength(
      6,
    );
    expect(
      result.dataPoints.every(
        point => point.date >= '2024-03-10' && point.date <= '2024-09-09',
      ),
    ).toBe(true);
  });

  it('shows the real running balance for historical months', async () => {
    const accountId = await db.insertAccount({ id: 'acct', name: 'Checking' });

    await db.insertTransaction({
      id: 'starting-deposit',
      account: accountId,
      amount: 1000,
      date: '2024-01-05',
    });
    await db.insertTransaction({
      id: 'march-spend',
      account: accountId,
      amount: -200,
      date: '2024-03-20',
    });

    const result = await generateForecast({
      accountIds: [accountId],
      startDate: '2024-01-01',
      endDate: '2024-04-30',
    });

    const balanceByDate = Object.fromEntries(
      result.dataPoints.map(({ date, balance }) => [date, balance]),
    );

    expect(balanceByDate['2024-01-01']).toBe(0);
    expect(balanceByDate['2024-01-05']).toBe(1000);
    expect(balanceByDate['2024-03-19']).toBe(1000);
    expect(balanceByDate['2024-03-20']).toBe(800);
    expect(balanceByDate['2024-04-30']).toBe(800);
    expect(result.dataPoints).toHaveLength(121);
    expect(result.lowestBalance).toEqual({
      date: '2024-01-01',
      balance: 0,
      accountId: '',
      accountName: '',
    });
  });

  it('limits the forecast to the accounts in a filtered account group', async () => {
    const groupId = await db.insertAccountGroup({ name: 'Everyday' });
    const checking = await db.insertAccount({ id: 'acct', name: 'Checking' });
    const savings = await db.insertAccount({ id: 'savings', name: 'Savings' });
    await db.updateAccount({ id: checking, account_group_id: groupId });
    await db.insertTransaction({
      id: 'checking-opening',
      account: checking,
      date: '2024-03-01',
      amount: 100_000,
    });
    await db.insertTransaction({
      id: 'savings-opening',
      account: savings,
      date: '2024-03-01',
      amount: 900_000,
    });
    for (const [account, amount] of [
      [checking, -1_000],
      [savings, -5_000],
    ] as const) {
      await createSchedule({
        conditions: [
          { op: 'is', field: 'account', value: account },
          { op: 'is', field: 'amount', value: amount },
          {
            op: 'is',
            field: 'date',
            value: { start: '2024-03-15', frequency: 'monthly' },
          },
        ],
      });
    }

    const inGroup = await generateForecast({
      conditions: [{ op: 'is', field: 'account_group', value: groupId }],
      startDate: '2024-03-10',
      endDate: '2024-04-09',
    });
    expect(inGroup.dataPoints[0]).toMatchObject({ balance: 100_000 });
    expect(inGroup.dataPoints.at(-1)).toMatchObject({ balance: 99_000 });

    const notInGroup = await generateForecast({
      conditions: [{ op: 'isNot', field: 'account_group', value: groupId }],
      startDate: '2024-03-10',
      endDate: '2024-04-09',
    });
    expect(notInGroup.dataPoints[0]).toMatchObject({ balance: 900_000 });
    expect(notInGroup.dataPoints.at(-1)).toMatchObject({ balance: 895_000 });
  });

  it('ignores a named account group condition', async () => {
    const groupId = await db.insertAccountGroup({ name: 'Everyday' });
    const checking = await db.insertAccount({ id: 'acct', name: 'Checking' });
    const savings = await db.insertAccount({ id: 'savings', name: 'Savings' });
    await db.updateAccount({ id: checking, account_group_id: groupId });

    const forecast = await generateForecast({
      conditions: [
        {
          op: 'is',
          field: 'account_group',
          value: groupId,
          customName: 'Everyday accounts',
        },
      ],
      startDate: '2024-03-10',
      endDate: '2024-04-09',
    });

    expect(new Set(forecast.dataPoints.map(point => point.accountId))).toEqual(
      new Set([checking, savings]),
    );
  });

  it('treats an explicit empty account selection as no accounts', async () => {
    const accountId = await db.insertAccount({ id: 'acct', name: 'Checking' });

    await db.insertTransaction({
      id: 'starting-deposit',
      account: accountId,
      amount: 1000,
      date: '2024-01-05',
    });

    const result = await generateForecast({
      accountIds: [],
      startDate: '2024-01-01',
      endDate: '2024-01-31',
    });

    expect(result.dataPoints).toEqual([]);
    expect(result.lowestBalance).toEqual({
      date: '2024-01-01',
      balance: 0,
      accountId: '',
      accountName: '',
    });
  });

  it('generates tracking budget forecasts only for tracking budget files', async () => {
    await expect(
      generateForecast({
        source: 'tracking-budget',
        startDate: '2024-03-01',
        endDate: '2024-03-31',
      }),
    ).rejects.toThrow(
      'Tracking budget forecasts require a Tracking Budget file.',
    );

    await sheet.loadSpreadsheet(db);
    sheet.get().meta().budgetType = 'tracking';
    await db.update('preferences', { id: 'budgetType', value: 'tracking' });
    await db.insertCategoryGroup({ id: 'expenses', name: 'Expenses' });
    await db.insertCategoryGroup({
      id: 'income',
      name: 'Income',
      is_income: 1,
    });
    await createAllBudgets();
    await db.insertAccount({ id: 'acct', name: 'Checking' });
    await db.insertTransaction({
      id: 'starting-deposit',
      account: 'acct',
      amount: 1000,
      date: '2024-01-05',
    });

    const result = await generateForecast({
      source: 'tracking-budget',
      startDate: '2024-03-01',
      endDate: '2024-03-31',
    });

    expect(result.dataPoints).toMatchObject([
      {
        date: '2024-03-31',
        balance: 1000,
        accountId: 'tracking-budget',
        accountName: 'Tracking Budget',
        transactions: [],
      },
    ]);
  });

  it('ignores reconstructed schedule occurrences before today', async () => {
    const accountId = await db.insertAccount({ id: 'acct', name: 'Checking' });
    const scheduleConditions = [
      { op: 'is', field: 'account', value: accountId },
      { op: 'is', field: 'amount', value: -100 },
      {
        op: 'is',
        field: 'date',
        value: {
          start: '2024-01-15',
          frequency: 'monthly',
        },
      },
    ] satisfies RuleConditionEntity[];

    await createSchedule({ conditions: scheduleConditions });

    const result = await generateForecast({
      accountIds: [accountId],
      startDate: '2024-01-01',
      endDate: '2024-04-30',
    });

    const dataPointByDate = Object.fromEntries(
      result.dataPoints.map(dataPoint => [dataPoint.date, dataPoint]),
    );

    expect(dataPointByDate['2024-03-14']).toMatchObject({
      balance: 0,
      transactions: [],
    });
    expect(dataPointByDate['2024-03-15']).toMatchObject({
      balance: -100,
      transactions: [{ amount: -100 }],
    });
    expect(dataPointByDate['2024-04-14']).toMatchObject({
      balance: -100,
      transactions: [],
    });
    expect(dataPointByDate['2024-04-15']).toMatchObject({
      balance: -200,
      transactions: [{ amount: -100 }],
    });
  });

  it('forecasts transfer schedules for both source and destination accounts', async () => {
    const checkingId = await db.insertAccount({
      id: 'checking',
      name: 'Checking',
    });
    const savingsId = await db.insertAccount({
      id: 'savings',
      name: 'Savings',
    });
    const transferPayeeId = await db.insertPayee({
      id: 'transfer-payee',
      name: 'Transfer to savings',
      transfer_acct: savingsId,
    });

    await createSchedule({
      conditions: [
        { op: 'is', field: 'account', value: checkingId },
        { op: 'is', field: 'payee', value: transferPayeeId },
        { op: 'is', field: 'amount', value: -250 },
        {
          op: 'is',
          field: 'date',
          value: {
            start: '2024-03-20',
            frequency: 'monthly',
          },
        },
      ] satisfies RuleConditionEntity[],
    });

    const combinedResult = await generateForecast({
      accountIds: [checkingId, savingsId],
      startDate: '2024-03-01',
      endDate: '2024-04-30',
    });
    const savingsOnlyResult = await generateForecast({
      accountIds: [savingsId],
      startDate: '2024-03-01',
      endDate: '2024-04-30',
    });

    const combinedDataPointByAccountAndDate = new Map(
      combinedResult.dataPoints.map(dataPoint => [
        `${dataPoint.accountId}:${dataPoint.date}`,
        dataPoint,
      ]),
    );
    const savingsOnlyDataPointByDate = Object.fromEntries(
      savingsOnlyResult.dataPoints.map(dataPoint => [
        dataPoint.date,
        dataPoint,
      ]),
    );

    expect(
      combinedDataPointByAccountAndDate.get('checking:2024-03-20'),
    ).toMatchObject({
      balance: -250,
      transactions: [{ amount: -250, scheduleId: expect.any(String) }],
    });
    expect(
      combinedDataPointByAccountAndDate.get('savings:2024-03-20'),
    ).toMatchObject({
      balance: 250,
      transactions: [{ amount: 250, scheduleId: expect.any(String) }],
    });
    expect(combinedResult.lowestBalance.balance).toBe(0);
    expect(savingsOnlyDataPointByDate['2024-03-20']).toMatchObject({
      balance: 250,
      transactions: [{ amount: 250, scheduleId: expect.any(String) }],
    });
    expect(
      combinedResult.dataPoints.every(dataPoint =>
        [checkingId, savingsId].includes(dataPoint.accountId),
      ),
    ).toBe(true);
    expect(
      savingsOnlyResult.dataPoints.every(
        dataPoint => dataPoint.accountId === savingsId,
      ),
    ).toBe(true);
  });

  it('forecasts each part of a scheduled split, including transfers', async () => {
    const checkingId = await db.insertAccount({
      id: 'checking',
      name: 'Checking',
    });
    const mortgageId = await db.insertAccount({
      id: 'mortgage',
      name: 'Mortgage',
      offbudget: 1,
    });
    const mortgagePayeeId = await db.insertPayee({
      id: 'mortgage-payee',
      name: 'Mortgage',
      transfer_acct: mortgageId,
    });
    const groupId = await db.insertCategoryGroup({ name: 'Bills' });
    const interestId = await db.insertCategory({
      name: 'Interest',
      cat_group: groupId,
    });

    const scheduleId = await createSchedule({
      conditions: [
        { op: 'is', field: 'account', value: checkingId },
        { op: 'is', field: 'amount', value: -1000 },
        {
          op: 'is',
          field: 'date',
          value: { start: '2024-03-20', frequency: 'monthly' },
        },
      ] satisfies RuleConditionEntity[],
    });
    const scheduleRule = await getRuleForSchedule(scheduleId);
    await updateRule({
      ...scheduleRule.serialize(),
      actions: [
        { op: 'link-schedule', value: scheduleId },
        {
          op: 'set-split-amount',
          value: -300,
          options: { splitIndex: 1, method: 'fixed-amount' },
        },
        {
          op: 'set',
          field: 'category',
          value: interestId,
          options: { splitIndex: 1 },
        },
        {
          op: 'set-split-amount',
          value: null,
          options: { splitIndex: 2, method: 'remainder' },
        },
        {
          op: 'set',
          field: 'payee',
          value: mortgagePayeeId,
          options: { splitIndex: 2 },
        },
      ],
    });
    await loadRules();

    const range = { startDate: '2024-03-01', endDate: '2024-04-30' };
    const balancesOn = async (
      date: string,
      params: Parameters<typeof generateForecast>[0],
    ) => {
      const { dataPoints } = await generateForecast({ ...range, ...params });
      return Object.fromEntries(
        dataPoints
          .filter(point => point.date === date)
          .map(point => [point.accountId, point.balance]),
      );
    };

    expect(await balancesOn('2024-04-30', {})).toEqual({
      [checkingId]: -2000,
      [mortgageId]: 1400,
    });
    expect(
      await balancesOn('2024-04-30', { accountIds: [mortgageId] }),
    ).toEqual({ [mortgageId]: 1400 });
    expect(
      await balancesOn('2024-04-30', {
        accountIds: [checkingId],
        conditions: [{ op: 'is', field: 'category', value: interestId }],
      }),
    ).toEqual({ [checkingId]: -600 });

    // The parts of one payment are still a single occurrence
    const { dataPoints } = await generateForecast(range);
    expect(
      summarizeForecastContributors(dataPoints, range.startDate, range.endDate),
    ).toMatchObject({
      scheduledNet: -600,
      inflows: [],
      outflows: [{ scheduleId, amount: -600, count: 2, isTransfer: true }],
    });
  });

  it('forecasts split transfers the way they are posted', async () => {
    const checkingId = await db.insertAccount({
      id: 'checking',
      name: 'Checking',
    });
    const savingsId = await db.insertAccount({
      id: 'savings',
      name: 'Savings',
    });
    await db.insertPayee({
      id: 'checking-payee',
      name: 'Checking',
      transfer_acct: checkingId,
    });
    const savingsPayeeId = await db.insertPayee({
      id: 'savings-payee',
      name: 'Savings',
      transfer_acct: savingsId,
    });
    const groupId = await db.insertCategoryGroup({ name: 'Goals' });
    const categoryId = await db.insertCategory({
      name: 'Holiday',
      cat_group: groupId,
    });

    const scheduleId = await createSchedule({
      conditions: [
        { op: 'is', field: 'account', value: checkingId },
        { op: 'is', field: 'amount', value: -1000 },
        { op: 'is', field: 'date', value: '2024-03-20' },
      ] satisfies RuleConditionEntity[],
    });
    const scheduleRule = await getRuleForSchedule(scheduleId);
    await updateRule({
      ...scheduleRule.serialize(),
      actions: [
        { op: 'link-schedule', value: scheduleId },
        {
          op: 'set-split-amount',
          value: -300,
          options: { splitIndex: 1, method: 'fixed-amount' },
        },
        {
          op: 'set-split-amount',
          value: null,
          options: { splitIndex: 2, method: 'remainder' },
        },
        {
          op: 'set',
          field: 'payee',
          value: savingsPayeeId,
          options: { splitIndex: 2 },
        },
        {
          op: 'set',
          field: 'category',
          value: categoryId,
          options: { splitIndex: 2 },
        },
      ],
    });
    await insertRule({
      stage: null,
      conditionsOp: 'and',
      conditions: [{ op: 'is', field: 'account', value: savingsId }],
      actions: [{ op: 'set', field: 'amount', value: 50 }],
    });
    await loadRules();

    const range = { startDate: '2024-03-01', endDate: '2024-03-31' };

    // Rules on the other account do not change the transferred amount
    const savings = await generateForecast({
      ...range,
      accountIds: [savingsId],
    });
    expect(savings.dataPoints.at(-1)?.balance).toBe(700);

    // Transfers between on-budget accounts have no category, even when the
    // other account is not in the report
    const filtered = await generateForecast({
      ...range,
      accountIds: [checkingId],
      conditions: [{ op: 'is', field: 'category', value: categoryId }],
    });
    expect(filtered.dataPoints.at(-1)?.balance).toBe(0);
  });

  it('forecasts split parts on the final date of the payment', async () => {
    const checkingId = await db.insertAccount({
      id: 'checking',
      name: 'Checking',
    });
    const scheduleId = await createSchedule({
      conditions: [
        { op: 'is', field: 'account', value: checkingId },
        { op: 'is', field: 'amount', value: -1000 },
        { op: 'is', field: 'date', value: '2024-03-20' },
      ] satisfies RuleConditionEntity[],
    });
    const scheduleRule = await getRuleForSchedule(scheduleId);
    await updateRule({
      ...scheduleRule.serialize(),
      actions: [
        { op: 'link-schedule', value: scheduleId },
        {
          op: 'set-split-amount',
          value: -300,
          options: { splitIndex: 1, method: 'fixed-amount' },
        },
        {
          op: 'set-split-amount',
          value: null,
          options: { splitIndex: 2, method: 'remainder' },
        },
      ],
    });
    // Runs after the schedule's own rule has made the split
    await insertRule({
      stage: 'post',
      conditionsOp: 'and',
      conditions: [{ op: 'is', field: 'account', value: checkingId }],
      actions: [{ op: 'set', field: 'date', value: '2024-03-21' }],
    });
    await loadRules();

    const { dataPoints } = await generateForecast({
      startDate: '2024-03-01',
      endDate: '2024-03-31',
    });
    const balanceOn = (date: string) =>
      dataPoints.find(point => point.date === date)?.balance;
    expect(balanceOn('2024-03-20')).toBe(0);
    expect(balanceOn('2024-03-21')).toBe(-1000);
  });

  it.each([
    { offbudget: 0, balance: -300 },
    { offbudget: 1, balance: 0 },
  ])(
    'only keeps categories of split parts on budget (offbudget: $offbudget)',
    async ({ offbudget, balance }) => {
      const accountId = await db.insertAccount({
        id: 'account',
        name: 'Account',
        offbudget,
      });
      const groupId = await db.insertCategoryGroup({ name: 'Bills' });
      const categoryId = await db.insertCategory({
        name: 'Interest',
        cat_group: groupId,
      });
      const scheduleId = await createSchedule({
        conditions: [
          { op: 'is', field: 'account', value: accountId },
          { op: 'is', field: 'amount', value: -1000 },
          { op: 'is', field: 'date', value: '2024-03-20' },
        ] satisfies RuleConditionEntity[],
      });
      const scheduleRule = await getRuleForSchedule(scheduleId);
      await updateRule({
        ...scheduleRule.serialize(),
        actions: [
          { op: 'link-schedule', value: scheduleId },
          {
            op: 'set-split-amount',
            value: -300,
            options: { splitIndex: 1, method: 'fixed-amount' },
          },
          {
            op: 'set',
            field: 'category',
            value: categoryId,
            options: { splitIndex: 1 },
          },
          {
            op: 'set-split-amount',
            value: null,
            options: { splitIndex: 2, method: 'remainder' },
          },
        ],
      });
      await loadRules();

      const { dataPoints } = await generateForecast({
        startDate: '2024-03-01',
        endDate: '2024-03-31',
        accountIds: [accountId],
        conditions: [{ op: 'is', field: 'category', value: categoryId }],
      });
      expect(dataPoints.at(-1)?.balance).toBe(balance);
    },
  );

  it('matches payee filters for destination-only transfer forecasts', async () => {
    const checkingId = await db.insertAccount({
      id: 'checking',
      name: 'Checking',
    });
    const savingsId = await db.insertAccount({
      id: 'savings',
      name: 'Savings',
    });
    const transferToSavingsPayeeId = await db.insertPayee({
      id: 'transfer-to-savings',
      name: 'Transfer to savings',
      transfer_acct: savingsId,
    });
    const transferToCheckingPayeeId = await db.insertPayee({
      id: 'transfer-to-checking',
      name: 'Transfer to checking',
      transfer_acct: checkingId,
    });

    await createSchedule({
      conditions: [
        { op: 'is', field: 'account', value: checkingId },
        { op: 'is', field: 'payee', value: transferToSavingsPayeeId },
        { op: 'is', field: 'amount', value: -250 },
        {
          op: 'is',
          field: 'date',
          value: {
            start: '2024-03-20',
            frequency: 'monthly',
          },
        },
      ] satisfies RuleConditionEntity[],
    });

    const result = await generateForecast({
      accountIds: [savingsId],
      startDate: '2024-03-01',
      endDate: '2024-04-30',
      conditions: [
        { op: 'is', field: 'payee', value: transferToCheckingPayeeId },
      ],
    });

    const dataPointByDate = Object.fromEntries(
      result.dataPoints.map(dataPoint => [dataPoint.date, dataPoint]),
    );

    expect(dataPointByDate['2024-03-20']).toMatchObject({
      accountId: savingsId,
      balance: 250,
      transactions: [
        {
          amount: 250,
          payee: 'Checking',
          scheduleId: expect.any(String),
        },
      ],
    });
    expect(dataPointByDate['2024-04-20']).toMatchObject({
      accountId: savingsId,
      balance: 500,
      transactions: [
        {
          amount: 250,
          payee: 'Checking',
          scheduleId: expect.any(String),
        },
      ],
    });
  });

  it('applies standard historical report filters to posted transactions', async () => {
    const accountId = await db.insertAccount({ id: 'acct', name: 'Checking' });
    const groceryPayeeId = await db.insertPayee({
      id: 'payee-grocery',
      name: 'Grocery Store',
    });
    const rentPayeeId = await db.insertPayee({
      id: 'payee-rent',
      name: 'Landlord',
    });

    await db.insertTransaction({
      id: 'grocery',
      account: accountId,
      payee: groceryPayeeId,
      amount: -25,
      date: '2024-03-10',
    });
    await db.insertTransaction({
      id: 'rent',
      account: accountId,
      payee: rentPayeeId,
      amount: -100,
      date: '2024-03-11',
    });

    const result = await generateForecast({
      startDate: '2024-03-01',
      endDate: '2024-03-31',
      conditions: [{ op: 'is', field: 'payee', value: groceryPayeeId }],
    });

    const balanceByDate = Object.fromEntries(
      result.dataPoints.map(({ date, balance }) => [date, balance]),
    );

    expect(balanceByDate['2024-03-09']).toBe(0);
    expect(balanceByDate['2024-03-10']).toBe(-25);
    expect(balanceByDate['2024-03-11']).toBe(-25);
    expect(balanceByDate['2024-03-31']).toBe(-25);
  });

  it('does not double-count split parents in posted transaction balances', async () => {
    const accountId = await db.insertAccount({ id: 'acct', name: 'Checking' });

    const parentId = await db.insertTransaction({
      id: 'split-parent',
      account: accountId,
      amount: 100,
      date: '2024-03-10',
      is_parent: true,
      category: null,
    });

    await db.insertTransaction({
      id: 'split-child-1',
      account: accountId,
      amount: 60,
      date: '2024-03-10',
      is_child: true,
      parent_id: parentId,
    });
    await db.insertTransaction({
      id: 'split-child-2',
      account: accountId,
      amount: 40,
      date: '2024-03-10',
      is_child: true,
      parent_id: parentId,
    });

    const result = await generateForecast({
      accountIds: [accountId],
      startDate: '2024-03-01',
      endDate: '2024-03-31',
    });

    const balanceByDate = Object.fromEntries(
      result.dataPoints.map(({ date, balance }) => [date, balance]),
    );

    expect(balanceByDate['2024-03-09']).toBe(0);
    expect(balanceByDate['2024-03-10']).toBe(100);
    expect(balanceByDate['2024-03-31']).toBe(100);
  });

  it('does not double-count schedule occurrences already posted on the due date', async () => {
    const { salaryAmount, balanceByDate, dataPointByDate } =
      await createForecastWithPostedMonthlySchedule({
        txId: 'posted-salary',
        txDate: '2024-03-10',
      });

    expect(balanceByDate['2024-03-09']).toBe(0);
    expect(balanceByDate['2024-03-10']).toBe(salaryAmount);
    expect(balanceByDate['2024-04-09']).toBe(salaryAmount);
    expect(balanceByDate['2024-04-10']).toBe(salaryAmount * 2);
    expect(dataPointByDate['2024-03-10'].transactions).toEqual([]);
  });

  it('does not double-count daily recurring schedule occurrences with op is posted on the due date', async () => {
    const { amount, balanceByDate, dataPointByDate } =
      await createForecastWithPostedDailySchedule({
        txId: 'posted-daily',
        txDate: '2024-03-10',
      });

    expect(balanceByDate['2024-03-10']).toBe(amount);
    expect(dataPointByDate['2024-03-10'].transactions).toEqual([]);
    expect(dataPointByDate['2024-03-11']).toMatchObject({
      balance: amount * 2,
      transactions: [{ amount }],
    });
    expect(dataPointByDate['2024-03-12']).toMatchObject({
      balance: amount * 3,
      transactions: [{ amount }],
    });
  });

  it('filters future schedule occurrences using rule-derived fields like category', async () => {
    const accountId = await db.insertAccount({ id: 'acct', name: 'Checking' });
    const groupId = await db.insertCategoryGroup({ name: 'Bills' });
    const categoryId = await db.insertCategory({
      name: 'Utilities',
      cat_group: groupId,
    });

    const scheduleId = await createSchedule({
      conditions: [
        { op: 'is', field: 'account', value: accountId },
        { op: 'is', field: 'amount', value: -75 },
        {
          op: 'is',
          field: 'date',
          value: {
            start: '2024-03-15',
            frequency: 'monthly',
          },
        },
      ] satisfies RuleConditionEntity[],
    });

    const scheduleRule = await getRuleForSchedule(scheduleId);
    await updateRule({
      ...scheduleRule.serialize(),
      actions: [
        { op: 'link-schedule', value: scheduleId },
        { op: 'set', field: 'category', value: categoryId },
      ],
    });
    await loadRules();

    const result = await generateForecast({
      startDate: '2024-03-01',
      endDate: '2024-04-30',
      conditions: [{ op: 'is', field: 'category', value: categoryId }],
    });

    const dataPointByDate = Object.fromEntries(
      result.dataPoints.map(dataPoint => [dataPoint.date, dataPoint]),
    );

    expect(dataPointByDate['2024-03-15']).toMatchObject({
      balance: -75,
      transactions: [{ amount: -75, scheduleId }],
    });
    expect(dataPointByDate['2024-04-15']).toMatchObject({
      balance: -150,
      transactions: [{ amount: -75, scheduleId }],
    });
  });

  it('does not over-restrict accounts when filters use mixed OR conditions', async () => {
    const checkingId = await db.insertAccount({
      id: 'checking',
      name: 'Checking',
    });
    const savingsId = await db.insertAccount({
      id: 'savings',
      name: 'Savings',
    });
    const groceryPayeeId = await db.insertPayee({
      id: 'payee-grocery',
      name: 'Grocery Store',
    });
    const salaryPayeeId = await db.insertPayee({
      id: 'payee-salary',
      name: 'Employer',
    });

    await db.insertTransaction({
      id: 'checking-grocery',
      account: checkingId,
      payee: groceryPayeeId,
      amount: -30,
      date: '2024-03-10',
    });
    await db.insertTransaction({
      id: 'savings-salary',
      account: savingsId,
      payee: salaryPayeeId,
      amount: 200,
      date: '2024-03-11',
    });

    const result = await generateForecast({
      startDate: '2024-03-01',
      endDate: '2024-03-31',
      conditionsOp: 'or',
      conditions: [
        { op: 'is', field: 'account', value: savingsId },
        { op: 'is', field: 'payee', value: groceryPayeeId },
      ],
    });

    const balanceByAccountAndDate = new Map(
      result.dataPoints.map(dataPoint => [
        `${dataPoint.accountId}:${dataPoint.date}`,
        dataPoint.balance,
      ]),
    );

    expect(balanceByAccountAndDate.get('checking:2024-03-10')).toBe(-30);
    expect(balanceByAccountAndDate.get('savings:2024-03-11')).toBe(200);
  });

  it('uses the requested range for empty-account results', async () => {
    const result = await generateForecast({
      accountIds: ['missing-account'],
      startDate: '2024-03-01',
      endDate: '2024-03-31',
    });

    expect(result).toEqual({
      dataPoints: [],
      lowestBalance: {
        date: '2024-03-01',
        balance: 0,
        accountId: '',
        accountName: '',
      },
      forecastStartDate: '2024-03-01',
      forecastEndDate: '2024-03-31',
    });
  });

  it('includes account-less schedules when includeAccountlessSchedules is true', async () => {
    const accountId = await db.insertAccount({ id: 'acct', name: 'Checking' });

    await createSchedule({
      conditions: [
        { op: 'is', field: 'amount', value: -75 },
        {
          op: 'is',
          field: 'date',
          value: {
            start: '2024-03-15',
            frequency: 'monthly',
          },
        },
      ] satisfies RuleConditionEntity[],
    });

    const result = await generateForecast({
      accountIds: [accountId],
      startDate: '2024-03-01',
      endDate: '2024-03-31',
      includeAccountlessSchedules: true,
    });

    const combinedBalance = (date: string) =>
      result.dataPoints
        .filter(dataPoint => dataPoint.date === date)
        .reduce((sum, dataPoint) => sum + dataPoint.balance, 0);

    expect(combinedBalance('2024-03-15')).toBe(-75);
    expect(result.lowestBalance).toMatchObject({
      date: '2024-03-15',
      balance: -75,
    });
    expect(
      result.dataPoints.some(
        dataPoint => dataPoint.accountId === FORECAST_UNASSIGNED_ACCOUNT_ID,
      ),
    ).toBe(true);
  });

  it('excludes account-less schedules when includeAccountlessSchedules is false', async () => {
    const accountId = await db.insertAccount({ id: 'acct', name: 'Checking' });

    await createSchedule({
      conditions: [
        { op: 'is', field: 'amount', value: -75 },
        {
          op: 'is',
          field: 'date',
          value: {
            start: '2024-03-15',
            frequency: 'monthly',
          },
        },
      ] satisfies RuleConditionEntity[],
    });

    const result = await generateForecast({
      accountIds: [accountId],
      startDate: '2024-03-01',
      endDate: '2024-03-31',
      includeAccountlessSchedules: false,
    });

    const combinedBalance = (date: string) =>
      result.dataPoints
        .filter(dataPoint => dataPoint.date === date)
        .reduce((sum, dataPoint) => sum + dataPoint.balance, 0);

    expect(combinedBalance('2024-03-15')).toBe(0);
    expect(
      result.dataPoints.every(
        dataPoint => dataPoint.accountId !== FORECAST_UNASSIGNED_ACCOUNT_ID,
      ),
    ).toBe(true);
  });
});
