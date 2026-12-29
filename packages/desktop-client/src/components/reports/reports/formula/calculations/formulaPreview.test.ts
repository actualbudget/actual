import { getCurrency } from '@actual-app/core/shared/currencies';
import { renderHook, waitFor } from '@testing-library/react';
import { createInstance } from 'i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { QueryConfig } from '#components/formula/QueryManager';
import { defaultFormulaReport } from '#components/reports/reports/formula/defaultFormulaReport';
import { useFormulaExecution } from '#hooks/useFormulaExecution';
import { TestProviders } from '#mocks';
import { clearServer, initServer } from '#mocks/connection';

import { earlierCalculations, parseAssignments } from './formulaAssignments';
import { loadBalanceHistory } from './formulaBalances';
import {
  balanceRequest,
  categoryRows,
  evaluateBudgetPreview,
  evaluatePreview,
  loadPreviewData,
  previewBounds,
} from './formulaPreview';
import type { PreviewData } from './formulaPreview';

vi.mock(
  '@actual-app/core/platform/client/connection',
  () => import('#mocks/connection'),
);

const i18n = createInstance();
await i18n.init({ lng: 'en', resources: {} });
const data: PreviewData = new Map([
  ['income', new Map([['jan', { key: 'jan', total: 2500000, count: 2 }]])],
  [
    'expenses',
    new Map([
      ['jan', { key: 'jan', total: -2000000, count: 4 }],
      ['feb', { key: 'feb', total: -9000, count: 1 }],
    ]),
  ],
]);
function singleCalculation(formula: string) {
  return parseAssignments('Result' + formula, i18n.t);
}
function preview(formula: string) {
  return evaluatePreview(
    singleCalculation(formula),
    data,
    'month',
    ['jan', 'feb', 'mar'].map(key => ({ key, label: key })),
    'en-US',
    i18n.t,
  )[0];
}

describe('Formula report', () => {
  it('isolates division errors and fills empty groups with zero', () => {
    const { rows } = preview(
      '=(QUERY("income")+QUERY("expenses"))/QUERY("income")',
    );
    expect(
      rows.map(row => row.result.value ?? row.result.error?.message),
    ).toEqual([0.2, '#DIV/0!', '#DIV/0!']);
    expect(rows[2].inputs['sum:expenses']).toBe(0);
  });
  it('shows both inputs when one query supplies sums and counts', () => {
    const { columns, rows } = preview(
      '=QUERY("expenses")/QUERY_COUNT("expenses")',
    );
    expect(columns.map(c => c.id)).toEqual([
      'group',
      'sum:income',
      'sum:expenses',
      'count:expenses',
      'result',
    ]);
    expect(
      rows.map(row => row.result.value ?? row.result.error?.message),
    ).toEqual([-5000, -90, '#DIV/0!']);
  });
  it('distinguishes missing queries from no matches', () => {
    expect(() => preview('=QUERY_COUNT("typo")')).toThrow(/Unknown query/);
    expect(preview('=QUERY_COUNT("income")').rows[1].result.value).toBe(0);
  });
  it('reports syntax and nonnumeric results separately', () => {
    expect(() => preview('=SUM(')).toThrow(/Unclosed/);
    expect(() => preview('=1+')).toThrow(/Invalid formula/);
    expect(preview('="hello"').rows[0].result.error?.code).toBe('NON_NUMERIC');
  });
});

it('groups 120 months in one database request per query and keeps OR filters within the report dates', async () => {
  const filters = [{ category: 'food' }, { payee: 'store' }];
  const query = vi.fn(() => ({
    data: [{ key: '2026-01', total: 570, count: 3 }],
  }));
  initServer({ 'make-filters-from-conditions': () => ({ filters }), query });
  try {
    const data = await loadPreviewData(
      { a: { conditionsOp: 'or' }, b: {}, c: {}, d: {}, e: {} },
      'month',
      '2017-01-15',
      '2026-12-10',
    );
    expect(query).toHaveBeenCalledTimes(5);
    expect(query).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        groupExpressions: [{ $month: '$date' }],
        filterExpressions: [
          { $or: filters },
          {
            $and: [
              { date: { $gte: '2017-01-15' } },
              { date: { $lte: '2026-12-10' } },
            ],
          },
        ],
      }),
    );
    expect(data.get('a')?.get('2026-01')).toMatchObject({
      total: 570,
      count: 3,
    });
  } finally {
    await clearServer();
  }
});

it('keeps errors out of numeric data and preserves group identity', () => {
  const report = preview('=QUERY("expenses") / QUERY("income")');
  expect(report.columns[0]).toMatchObject({
    source: 'group',
    type: 'temporal',
  });
  expect(report.rows[1]).toMatchObject({
    group: { key: 'feb' },
    result: { value: null, error: { code: 'DIV_BY_ZERO' } },
  });
});

type Example = {
  source: string;
  grouping: 'month' | 'category';
  queries: Record<string, QueryConfig>;
};

const cashFlow: Example = {
  grouping: 'month',
  queries: { inflows: {}, outflows: {} },
  source: `Inflows = QUERY("inflows")
Outflows = -QUERY("outflows")
NetFlow = Inflows - Outflows`,
};

const savingsRate: Example = {
  grouping: 'month',
  queries: { income: {}, expenses: {} },
  source: `Income = QUERY("income")
Spending = -QUERY("expenses")
Savings = Income - Spending
SavingsRate = IF(Income = 0, NA(), 100 * Savings / Income)`,
};

const purchases: Example = {
  grouping: 'category',
  queries: { outflows: {} },
  source: `Spending = -QUERY("outflows")
Purchases = QUERY_COUNT("outflows")
AveragePayment = IF(Purchases = 0, 0, Spending / Purchases)`,
};

const monthlyBudget: Example = {
  grouping: 'month',
  queries: {
    expenses: {
      conditions: [{ field: 'category', type: 'id', op: 'is', value: 'food' }],
      conditionsOp: 'and',
    },
  },
  source: `Budgeted = BUDGET_QUERY("budgeted",
  QUERY_EXTRACT_CATEGORIES("expenses"),
  QUERY_EXTRACT_TIMEFRAME_START("expenses"),
  QUERY_EXTRACT_TIMEFRAME_END("expenses"))
Spending = -QUERY("expenses")
Remaining = Budgeted - Spending`,
};

const balanceChange: Example = {
  grouping: 'month',
  queries: {},
  source: `Closing = BALANCE_OF("Savings")
Previous = BALANCE_OF("Savings", -1)
Change = Closing - Previous`,
};

it.each([cashFlow, savingsRate, purchases])(
  'loads $source with its own queries and grouping',
  async example => {
    const aggregates: PreviewData = new Map(
      Object.keys(example.queries).map(name => [name, new Map()]),
    );
    initServer({
      'get-categories': () => ({ list: [], grouped: [] }),
      'envelope-budget-month': () => [],
    });
    const [report] = await evaluateBudgetPreview(
      parseAssignments(example.source, i18n.t),
      aggregates,
      example.grouping,
      [{ key: null, label: 'Uncategorized' }],
      'en-US',
      i18n.t,
      undefined,
      example.queries,
      '2026-01-01',
      '2026-01-31',
    ).finally(clearServer);
    expect(report.columns[0]).toMatchObject({
      grouping: example.grouping,
      type: example.grouping === 'month' ? 'temporal' : 'categorical',
    });
    expect(report.columns.at(-1)).toMatchObject({
      source: 'formula',
      type: 'numeric',
    });
    expect(report.rows[0].group).toEqual({ key: null, label: 'Uncategorized' });
  },
);

it('compares January with December without adding a December row', () => {
  const values: PreviewData = new Map([
    [
      'income',
      new Map([
        ['2025-12', { key: '2025-12', total: 10000, count: 2 }],
        ['2026-01', { key: '2026-01', total: 15000, count: 4 }],
      ]),
    ],
  ]);
  const groups = ['2026-01', '2026-02', '2026-03'].map(key => ({
    key,
    label: key,
  }));
  const compare = (formula: string) =>
    evaluatePreview(
      singleCalculation(formula),
      values,
      'month',
      groups,
      'en',
      i18n.t,
    )[0];
  const report = compare('=QUERY("income") - QUERY("income", -1)');
  expect(report.rows.map(row => row.result.value)).toEqual([50, -150, 0]);
  expect(report.columns[2]).toMatchObject({ query: 'income', offset: -1 });
  expect(
    compare('=QUERY_COUNT("income",-1)').rows.map(row => row.result.value),
  ).toEqual([2, 4, 0]);
});

it('extends both ends for full adjacent months and leaves zero offsets clipped', () => {
  expect(
    previewBounds(
      '=QUERY("a",-1)+QUERY_COUNT("b",2)',
      'month',
      '2026-01-15',
      '2026-03-10',
    ),
  ).toEqual({ start: '2025-12-01', end: '2026-05-31' });
  expect(
    previewBounds('=QUERY("a",0)', 'month', '2026-01-15', '2026-03-10'),
  ).toEqual({ start: '2026-01-15', end: '2026-03-10' });
});

it('treats zero as current and rejects fractional offsets and unknown queries', () => {
  expect(preview('=QUERY("income",0)').rows[0].result.value).toBe(25000);
  expect(() => preview('=QUERY_COUNT("income",0.5)')).toThrow(/integer/);
  expect(() => preview('=QUERY("missing",-1)')).toThrow(/Unknown query/);
});

it.each(['=QUERY("income",0)', '=QUERY_COUNT("income",-1)'])(
  'rejects category offsets in %s',
  formula => {
    expect(() =>
      evaluatePreview(
        singleCalculation(formula),
        data,
        'category',
        [],
        'en',
        i18n.t,
      ),
    ).toThrow(/grouping by month/);
  },
);

describe('historical balances', () => {
  const accounts = [{ id: 's', name: 'Savings' }];
  const groups = ['2026-01', '2026-02', '2026-03'].map(key => ({
    key,
    label: key,
  }));
  it('uses opening history and carries balances across inactive months', async () => {
    const formula = '=BALANCE_OF("Savings") - BALANCE_OF("Savings",-1)';
    const request = balanceRequest(formula, 'month', '2026-03-10');
    expect(request).toEqual({ names: ['Savings'], through: '2026-03-10' });
    const query = vi.fn(() => ({
      data: [
        { key: '2026-03', total: -500 },
        { key: '2025-12', total: 10000 },
        { key: '2026-01', total: 1250 },
      ],
    }));
    initServer({ query });
    try {
      const history = await loadBalanceHistory(
        request.names,
        accounts,
        '2026-03-10',
        request.through,
        i18n.t,
      );
      expect(query).toHaveBeenCalledTimes(1);
      expect(query).toHaveBeenCalledWith(
        expect.objectContaining({
          filterExpressions: [
            { account: 's' },
            { date: { $lte: '2026-03-10' } },
          ],
        }),
      );
      const report = evaluatePreview(
        singleCalculation(formula),
        new Map(),
        'month',
        groups,
        'en',
        i18n.t,
        history,
      )[0];
      expect(report.rows.map(row => row.result.value)).toEqual([12.5, 0, -5]);
      expect(report.rows.map(row => row.inputs['balance:Savings'])).toEqual([
        112.5, 112.5, 107.5,
      ]);
      expect(history.get('Savings')?.('2025-11')).toBe(0);
    } finally {
      await clearServer();
    }
  });
  it('keeps the selected cutoff while including later transactions in future balances', async () => {
    const formula = '=BALANCE_OF("s",1)-BALANCE_OF("s")';
    const { names, through } = balanceRequest(formula, 'month', '2026-03-10');
    expect(through).toBe('2026-04-30');
    const query = vi
      .fn()
      .mockReturnValueOnce({
        data: [
          { key: '2026-03', total: 2500 },
          { key: '2026-04', total: 500 },
        ],
      })
      .mockReturnValueOnce({ data: 2000 });
    initServer({ query });
    try {
      const history = await loadBalanceHistory(
        names,
        accounts,
        '2026-03-10',
        through,
        i18n.t,
      );
      expect(
        evaluatePreview(
          singleCalculation(formula),
          new Map(),
          'month',
          groups,
          'en',
          i18n.t,
          history,
        )[0].rows[2].result.value,
      ).toBe(10);
    } finally {
      await clearServer();
    }
  });
  it('rejects categories, missing accounts and ambiguous names', async () => {
    expect(() =>
      evaluatePreview(
        singleCalculation('=BALANCE_OF("s")'),
        new Map(),
        'category',
        [],
        'en',
        i18n.t,
      ),
    ).toThrow(/grouping by month/);
    await expect(
      loadBalanceHistory(
        ['missing'],
        accounts,
        '2026-03-10',
        '2026-03-10',
        i18n.t,
      ),
    ).rejects.toThrow(/Unknown account/);
    await expect(
      loadBalanceHistory(
        ['Savings'],
        [...accounts, { id: 's2', name: 'Savings' }],
        '2026-03-10',
        '2026-03-10',
        i18n.t,
      ),
    ).rejects.toThrow(/Multiple accounts/);
  });
});

describe('Formula card parity', () => {
  const queries = {
    food: {
      conditions: [{ field: 'category', type: 'id', op: 'is', value: 'food' }],
      timeFrame: { mode: 'static', start: '2026-01', end: '2026-01' },
    },
  } satisfies Parameters<typeof useFormulaExecution>[1];
  const budgetMonth = vi.fn((args: unknown) => {
    if (!args || typeof args !== 'object' || !('month' in args)) {
      throw new Error('Missing month');
    }
    const { month } = args;
    return [
      { name: 'budget-food', value: 10000 },
      { name: 'sum-amount-food', value: -4500 },
      { name: 'goal-food', value: 12000 },
      { name: 'leftover-food', value: month === '2025-12' ? -500 : 5000 },
      { name: 'carryover-food', value: true },
      { name: 'budget-other', value: 70000 },
    ];
  });
  beforeEach(() => {
    budgetMonth.mockClear();
    initServer({
      'formula-load-user-preferences': () => ({
        currency: getCurrency('USD'),
        numberFormat: 'comma-dot',
        decimalPlaces: 2,
        thousandsSeparator: ',',
        decimalSeparator: '.',
        locale: 'en-US',
        currencySymbolPosition: 'before',
        currencySpaceBetweenAmountAndSymbol: false,
      }),
      'get-categories': () => ({
        list: [
          { id: 'food', name: 'Food' },
          { id: 'other', name: 'Other' },
        ],
        grouped: [],
      }),
      'envelope-budget-month': budgetMonth,
    });
  });
  afterEach(async () => {
    await clearServer();
  });
  function budget(dimension: string) {
    return `=BUDGET_QUERY("${dimension}",QUERY_EXTRACT_CATEGORIES("food"),QUERY_EXTRACT_TIMEFRAME_START("food"),QUERY_EXTRACT_TIMEFRAME_END("food"))`;
  }
  async function calculate(
    formula: string,
    grouping: 'month' | 'category' = 'month',
    keys: Array<string | null> = ['2026-01'],
  ) {
    const [report] = await evaluateBudgetPreview(
      singleCalculation(formula),
      new Map([['food', new Map()]]),
      grouping,
      keys.map(key => ({ key, label: key ?? 'Uncategorized' })),
      'en-US',
      i18n.t,
      undefined,
      queries,
      '2026-01-15',
      '2026-01-31',
    );
    return report;
  }
  it.each([
    ['budgeted', 100],
    ['spent', -45],
    ['balance_start', -5],
    ['balance_end', 50],
    ['goal', 120],
  ] as const)(
    'matches a full-month Formula card for %s',
    async (dimension, expected) => {
      const formula = budget(dimension);
      const { result } = renderHook(
        () => useFormulaExecution(formula, queries),
        { wrapper: TestProviders },
      );
      await waitFor(() => expect(result.current.result).toBe(expected));
      const report = await calculate(formula);
      expect(report.rows[0].result.value).toBe(result.current.result);
    },
  );
  it.each([
    ['=IFERROR(1/0,42)', 42],
    ['=IF(REGEXMATCH("Food","^Fo"),INTEGER_TO_AMOUNT(1250),0)', 12.5],
    ['=YEAR(DATE(2026,1,1))', 2026],
    ['=LEN(FORMATNUMBER(12.5,2))', 5],
    ['=LEN(FORMATCURRENCY(12.5))', 6],
  ] as const)('matches a card for %s', async (formula, expected) => {
    const { result } = renderHook(() => useFormulaExecution(formula, {}), {
      wrapper: TestProviders,
    });
    await waitFor(() => expect(result.current.result).toBe(expected));
    const report = await calculate(formula);
    expect(report.rows[0].result.value).toBe(result.current.result);
  });
  it('resolves a budget dimension chosen by an earlier calculation', async () => {
    const source = `Planned ${budget('budgeted')}
Actual ${budget('spent').replace('"spent"', 'IF(Planned>0,"spent","goal")')}`;
    const [, actual] = await evaluateBudgetPreview(
      parseAssignments(source, i18n.t),
      new Map([['food', new Map()]]),
      'month',
      [{ key: '2026-01', label: 'January' }],
      'en',
      i18n.t,
      undefined,
      queries,
      '2026-01-01',
      '2026-01-31',
    );
    expect(actual.rows[0].result.value).toBe(-45);
    expect(budgetMonth).toHaveBeenCalledTimes(1);
  });
  it('mixes signed activity and the budget for that category month by month', async () => {
    const example = monthlyBudget;
    const groups = ['2026-01', '2026-02', '2026-03'].map(key => ({
      key,
      label: key,
    }));
    const activity: PreviewData = new Map([
      [
        'expenses',
        new Map([
          ['2026-01', { key: '2026-01', total: -4500, count: 1 }],
          ['2026-02', { key: '2026-02', total: -11000, count: 1 }],
        ]),
      ],
    ]);
    const [, , report] = await evaluateBudgetPreview(
      parseAssignments(example.source, i18n.t),
      activity,
      example.grouping,
      groups,
      'en',
      i18n.t,
      undefined,
      example.queries,
      '2026-01-01',
      '2026-03-31',
    );
    expect(report.rows.map(row => row.result.value)).toEqual([55, -10, 100]);
    expect(report.rows[0].inputs).toMatchObject({
      'sum:expenses': -45,
      'budget:budgeted': 100,
    });
    expect(budgetMonth).toHaveBeenCalledTimes(3);
  });
  it('plots monthly budget and spending separately with positive expenses', async () => {
    const example = monthlyBudget;
    const groups = ['2026-01', '2026-02', '2026-03'].map(key => ({
      key,
      label: key,
    }));
    const activity: PreviewData = new Map([
      [
        'expenses',
        new Map([
          ['2026-01', { key: '2026-01', total: -4500, count: 1 }],
          ['2026-02', { key: '2026-02', total: -11000, count: 1 }],
        ]),
      ],
    ]);
    const [budget, spending] = await evaluateBudgetPreview(
      parseAssignments(example.source, i18n.t),
      activity,
      example.grouping,
      groups,
      'en',
      i18n.t,
      undefined,
      example.queries,
      '2026-01-01',
      '2026-03-31',
    );
    expect(budget.rows.map(row => row.result.value)).toEqual([100, 100, 100]);
    expect(spending.rows.map(row => row.result.value)).toEqual([45, 110, 0]);
  });
  it('combines visible category inputs before evaluation and intersects budget filters', async () => {
    const groups = categoryRows(
      'categoryGroup',
      [
        {
          id: 'living',
          name: 'Living',
          categories: [
            { id: 'food', name: 'Food', group: 'living' },
            { id: 'other', name: 'Other', group: 'living' },
            { id: 'hidden', name: 'Hidden', group: 'living', hidden: true },
          ],
        },
        { id: 'empty', name: 'Empty' },
        { id: 'hiddenGroup', name: 'Hidden', hidden: true },
      ],
      i18n.t,
    );
    const activity: PreviewData = new Map([
      [
        'food',
        new Map([
          ['food', { key: 'food', total: -1000, count: 1 }],
          ['other', { key: 'other', total: -500, count: 2 }],
          ['hidden', { key: 'hidden', total: 99999, count: 99 }],
          [null, { key: null, total: -200, count: 1 }],
        ]),
      ],
    ]);
    const [report] = await evaluateBudgetPreview(
      parseAssignments(
        'Result' +
          budget('budgeted') +
          ' + IFERROR(QUERY("food") / QUERY_COUNT("food"),0)',
        i18n.t,
      ),
      activity,
      'categoryGroup',
      groups,
      'en',
      i18n.t,
      undefined,
      queries,
      '2026-01-01',
      '2026-01-31',
    );
    expect(report.columns[0]).toMatchObject({
      grouping: 'categoryGroup',
      type: 'categorical',
    });
    expect(report.rows.map(row => [row.group.key, row.result.value])).toEqual([
      ['living', 95],
      ['empty', 0],
      [null, -2],
    ]);
    expect(budgetMonth).toHaveBeenCalledTimes(1);
  });
  it('intersects category filters with rows and shares month reads', async () => {
    const report = await calculate(budget('budgeted'), 'category', [
      'food',
      'other',
      null,
    ]);
    expect(report.rows.map(row => row.result.value)).toEqual([100, 0, 0]);
    expect(budgetMonth).toHaveBeenCalledTimes(1);
  });
  it('carries negative and positive balances across the year boundary', async () => {
    const report = await calculate(budget('balance_start'), 'month', [
      '2026-01',
      '2026-02',
    ]);
    expect(report.rows.map(row => row.result.value)).toEqual([-5, 50]);
    expect(budgetMonth).toHaveBeenCalledTimes(3);
  });
  it('reports a missing helper query before reading budget data', async () => {
    await expect(
      calculate('=QUERY_EXTRACT_TIMEFRAME_END("missing")'),
    ).rejects.toThrow(/Unknown query/);
    expect(budgetMonth).not.toHaveBeenCalled();
  });
});

describe('Named calculations', () => {
  function calculate(source: string) {
    return evaluateBudgetPreview(
      parseAssignments(source, i18n.t),
      data,
      'month',
      ['jan', 'feb', 'mar'].map(key => ({ key, label: key })),
      'en-US',
      i18n.t,
      undefined,
      {},
      '2026-01-01',
      '2026-03-31',
    );
  }
  it('evaluates earlier names independently for each observation', async () => {
    const reports = await calculate(`
      // Report calculations
      Income = QUERY("income")
      Spending = -QUERY("expenses")

      Savings = (
        income - SPENDING // outflows
      )
      SavingsRate = Savings / Income * 100
      Copy = SavingsRate + 1
      Independent = Spending * 2
    `);
    expect(
      reports.map(report =>
        report.rows.map(({ result }) => result.value ?? result.error?.message),
      ),
    ).toEqual([
      [25000, 0, 0],
      [20000, 90, 0],
      [5000, -90, 0],
      [20, '#DIV/0!', '#DIV/0!'],
      [21, '#DIV/0!', '#DIV/0!'],
      [40000, 180, 0],
    ]);
  });
  it('keeps address-like names separate from functions and quoted text', async () => {
    const reports = await calculate(
      'A1 = 1e2\nSUM = SUM(A1, 2)\nTotal = IF("a//("="a//(", sum, 0)',
    );
    expect(reports[2].rows[0].result.value).toBe(102);
  });
  it.each([
    ['A=1\na=2', /Duplicate.*line 2/],
    ['A=Missing', /Unknown.*Missing.*line 1/],
    ['A=B\nB=2', /Define.*B.*line 1/],
    ['A=a', /itself.*line 1/],
    ['A=(1', /Unclosed/],
    ['1A=2', /Expected/],
  ] as const)('rejects %s', (source, error) => {
    expect(() => parseAssignments(source, i18n.t)).toThrow(error);
  });
});

describe('Calculation autocomplete', () => {
  it('includes earlier assignments and excludes the current multiline expression', () => {
    expect(
      earlierCalculations(`// Example = 2
Income = QUERY("a//(")
Costs = (
  100 + 50
)
Net = (
  Income - Co`),
    ).toEqual(['Income', 'Costs']);
  });
  it('locates broken references after a rename', () => {
    expect(() =>
      parseAssignments('NewName = 1\nTotal = OldName + 1', i18n.t),
    ).toThrow(expect.objectContaining({ line: 2 }));
  });
});

describe('Report example calculations', () => {
  async function run(example: Example) {
    const aggregates: PreviewData = new Map([
      ...data,
      ['inflows', data.get('income') ?? new Map()],
      ['outflows', data.get('expenses') ?? new Map()],
    ]);
    return evaluateBudgetPreview(
      parseAssignments(example.source, i18n.t),
      aggregates,
      example.grouping,
      ['jan', 'feb'].map(key => ({ key, label: key })),
      'en',
      i18n.t,
      undefined,
      example.queries,
      '2026-01-01',
      '2026-02-28',
    );
  }

  it('plots net flow with the correct spending sign', async () => {
    const reports = await run(cashFlow);
    expect(reports.map(report => report.rows[0].result.value)).toEqual([
      25000, 20000, 5000,
    ]);
  });
  it('keeps an undefined savings rate separate from zero savings', async () => {
    const reports = await run(savingsRate);
    expect(reports.map(report => report.rows[0].result.value)).toEqual([
      25000, 20000, 5000, 20,
    ]);
    expect(reports[3].rows[1].result.error?.message).toBe('#N/A');
  });
  it('compares transaction counts, totals and average payments', async () => {
    const reports = await run(purchases);
    expect(reports.map(report => report.rows[0].result.value)).toEqual([
      20000, 4, 5000,
    ]);
  });
  it('computes change from both unplotted balances', async () => {
    const example = balanceChange;
    const reports = await evaluateBudgetPreview(
      parseAssignments(example.source, i18n.t),
      new Map(),
      example.grouping,
      [{ key: '2026-01', label: 'January' }],
      'en',
      i18n.t,
      new Map([['Savings', month => (month === '2025-12' ? 125 : 90)]]),
      example.queries,
      '2026-01-01',
      '2026-01-31',
    );
    expect(reports.map(report => report.rows[0].result.value)).toEqual([
      90, 125, -35,
    ]);
  });
});

it('plots only percentage change and leaves a zero baseline undefined', () => {
  const config = defaultFormulaReport(i18n.t);
  const groups = ['2026-01', '2026-02', '2026-03', '2026-04'].map(key => ({
    key,
    label: key,
  }));
  const values: PreviewData = new Map([
    [
      'expenses',
      new Map(
        groups.map(({ key }, i) => [
          key,
          { key, total: [-20000, -25000, 0, -5000][i], count: 1 },
        ]),
      ),
    ],
  ]);
  const reports = evaluatePreview(
    parseAssignments(config.source, i18n.t),
    values,
    config.grouping,
    groups,
    'en',
    i18n.t,
  );
  expect(reports.map(report => report.rows[1].result.value)).toEqual([
    250, 200, 50, 25,
  ]);
  expect(reports[3].rows.map(row => row.result.value)).toEqual([
    null,
    25,
    -100,
    null,
  ]);
  const { plots } = config.visualization;
  expect(Object.keys(plots).filter(id => plots[id].visible)).toEqual([
    'CHANGEPCT',
  ]);
});
