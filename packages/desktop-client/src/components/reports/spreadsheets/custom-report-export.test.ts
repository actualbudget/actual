import type {
  DataEntity,
  GroupedEntity,
  IntervalEntity,
} from '@actual-app/core/types/models';
import { describe, expect, it } from 'vitest';

import { buildCustomReportCsv } from './custom-report-export';

function makeInterval(
  date: string,
  totalAssets: number,
  totalDebts: number,
): IntervalEntity {
  return {
    date,
    totalAssets,
    totalDebts,
    netAssets: Math.max(totalAssets + totalDebts, 0),
    netDebts: Math.min(totalAssets + totalDebts, 0),
    totalTotals: totalAssets + totalDebts,
    totalBudgeted: 0,
  };
}

function sumIntervals(intervalData: IntervalEntity[]) {
  const totalAssets = intervalData.reduce((sum, i) => sum + i.totalAssets, 0);
  const totalDebts = intervalData.reduce((sum, i) => sum + i.totalDebts, 0);
  return {
    totalAssets,
    totalDebts,
    netAssets: Math.max(totalAssets + totalDebts, 0),
    netDebts: Math.min(totalAssets + totalDebts, 0),
    totalTotals: totalAssets + totalDebts,
    totalBudgeted: 0,
  };
}

function makeGroup(
  name: string,
  intervalData: IntervalEntity[],
  categories?: GroupedEntity[],
): GroupedEntity {
  return {
    id: name,
    name,
    intervalData,
    ...sumIntervals(intervalData),
    ...(categories && { categories }),
  };
}

const food = makeGroup('Food', [
  makeInterval('Jan', 0, -30000),
  makeInterval('Feb', 0, -50000),
]);
const salary = makeGroup('Salary', [
  makeInterval('Jan', 200000, 0),
  makeInterval('Feb', 200000, 0),
]);
const totalIntervals = [
  makeInterval('Jan', 200000, -30000),
  makeInterval('Feb', 200000, -50000),
];

const data: DataEntity = {
  data: [food, salary],
  groupedData: [
    makeGroup('Usual Expenses', food.intervalData, [food]),
    makeGroup('Income', salary.intervalData, [salary]),
  ],
  intervalData: totalIntervals,
  ...sumIntervals(totalIntervals),
};

const baseOptions = {
  data,
  graphType: 'TableGraph',
  groupBy: 'Payee',
  mode: 'total',
  balanceTypeOp: 'totalDebts',
  interval: 'Monthly',
  intervalsCount: 2,
} as const;

describe('buildCustomReportCsv', () => {
  const lines = (csv: string) =>
    csv
      .replace(/^\uFEFF/, '')
      .trimEnd()
      .split('\n');

  it('starts with one UTF-8 byte order mark', () => {
    expect(buildCustomReportCsv(baseOptions).lastIndexOf('\uFEFF')).toBe(0);
  });

  it('exports one row per item plus the totals row in total mode', () => {
    expect(lines(buildCustomReportCsv(baseOptions))).toEqual([
      'Payee,Totals,Average',
      'Food,-800,-400',
      'Salary,0,0',
      'Totals,-800,-400',
    ]);
  });

  it('adds deposits and payments columns for the net balance type', () => {
    expect(
      lines(
        buildCustomReportCsv({ ...baseOptions, balanceTypeOp: 'totalTotals' }),
      ),
    ).toEqual([
      'Payee,Deposits,Payments,Totals,Average',
      'Food,0,-800,-800,-400',
      'Salary,4000,0,4000,2000',
      'Totals,4000,-800,3200,1600',
    ]);
  });

  it('exports one column per interval in time mode', () => {
    expect(
      lines(buildCustomReportCsv({ ...baseOptions, mode: 'time' })),
    ).toEqual([
      'Payee,Jan,Feb,Totals,Average',
      'Food,-300,-500,-800,-400',
      'Salary,0,0,0,0',
      'Totals,-300,-500,-800,-400',
    ]);
  });

  it('lists each category under its group when the table is split by category', () => {
    expect(
      lines(buildCustomReportCsv({ ...baseOptions, groupBy: 'Category' })),
    ).toEqual([
      'Group,Category,Totals,Average',
      'Usual Expenses,,-800,-400',
      'Usual Expenses,Food,-800,-400',
      'Income,,0,0',
      'Income,Salary,0,0',
      'Totals,,-800,-400',
    ]);
  });

  it('exports only the categories when a chart is split by category', () => {
    expect(
      lines(
        buildCustomReportCsv({
          ...baseOptions,
          graphType: 'BarGraph',
          groupBy: 'Category',
        }),
      ),
    ).toEqual([
      'Category,Totals,Average',
      'Food,-800,-400',
      'Salary,0,0',
      'Totals,-800,-400',
    ]);
  });

  it('totals each group from its categories for the category and group split', () => {
    const groceries = makeGroup('Groceries', [makeInterval('Jan', 0, -10000)]);
    const dining = makeGroup('Dining', [makeInterval('Jan', 4000, 0)]);
    const mixedSignData: DataEntity = {
      ...data,
      groupedData: [
        makeGroup(
          'Food',
          [makeInterval('Jan', 4000, -10000)],
          [groceries, dining],
        ),
      ],
    };
    expect(
      lines(
        buildCustomReportCsv({
          ...baseOptions,
          data: mixedSignData,
          graphType: 'DonutGraph',
          groupBy: 'CategoryGroup',
          balanceTypeOp: 'netDebts',
        }),
      ).slice(0, 4),
    ).toEqual([
      'Group,Category,Totals,Average',
      'Food,,-100,-50',
      'Food,Groceries,-100,-50',
      'Food,Dining,0,0',
    ]);
  });

  it('exports one row per interval when grouped by interval', () => {
    expect(
      lines(
        buildCustomReportCsv({
          ...baseOptions,
          groupBy: 'Interval',
          balanceTypeOp: 'totalTotals',
        }),
      ),
    ).toEqual([
      'Month,Deposits,Payments,Totals,Average',
      'Jan,2000,-300,1700,850',
      'Feb,2000,-500,1500,750',
      'Totals,4000,-800,3200,1600',
    ]);
  });

  it('exports a zero average when no intervals are counted', () => {
    expect(
      lines(buildCustomReportCsv({ ...baseOptions, intervalsCount: 0 }))[1],
    ).toBe('Food,-800,0');
  });

  it('exports the header and totals row when the report has no items', () => {
    const emptyData: DataEntity = {
      data: [],
      intervalData: [],
      ...sumIntervals([]),
    };
    expect(
      lines(buildCustomReportCsv({ ...baseOptions, data: emptyData })),
    ).toEqual(['Payee,Totals,Average', 'Totals,0,0']);
  });

  it('neutralises names that a spreadsheet would run as a formula', () => {
    const formulaData: DataEntity = {
      ...data,
      data: [makeGroup('=HYPERLINK("http://example.com")', food.intervalData)],
    };
    expect(
      lines(buildCustomReportCsv({ ...baseOptions, data: formulaData }))[1],
    ).toMatch(/^"'=HYPERLINK/);
  });

  it.each(['\uFF1D', '\uFF0B', '\uFF0D', '\uFF20'])(
    'neutralises names starting with the full-width character %s',
    trigger => {
      const formulaData: DataEntity = {
        ...data,
        data: [makeGroup(`${trigger}SUM(A1)`, food.intervalData)],
      };
      expect(
        lines(buildCustomReportCsv({ ...baseOptions, data: formulaData }))[1],
      ).toBe(`'${trigger}SUM(A1),-800,-400`);
    },
  );
});
