import {
  clearServer,
  initServer,
} from '@actual-app/core/platform/client/connection';
import type { SummaryContent } from '@actual-app/core/types/models';
import { renderHook } from '@testing-library/react';
import { enUS } from 'date-fns/locale';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { calculateTimeRange } from '#components/reports/reportRanges';
import { SpreadsheetProvider, useSpreadsheet } from '#hooks/useSpreadsheet';

import { summarySpreadsheet } from './summary-spreadsheet';

vi.mock(
  '@actual-app/core/platform/client/connection',
  () => import('#mocks/connection'),
);

// `currentDay()` is 2017-01-01 in tests
const transactions = [
  { date: '2016-01-01', amount: -1000 },
  { date: '2016-01-02', amount: -200 },
  { date: '2016-01-31', amount: -30 },
  { date: '2017-01-01', amount: -4 },
  { date: '2017-01-02', amount: -5 },
];

function isInDateRange(date: string, bounds: unknown) {
  expect(bounds).toEqual([
    { date: { $gte: expect.any(String) } },
    { date: { $lte: expect.any(String) } },
  ]);
  const [{ date: from }, { date: to }] = bounds as [
    { date: { $gte: string } },
    { date: { $lte: string } },
  ];
  return date >= from.$gte && date <= to.$lte;
}

beforeEach(() => {
  initServer({
    'make-filters-from-conditions': async () => ({ filters: [] }),
    query: async query => {
      const matches = transactions.filter(({ date }) =>
        isInDateRange(date, query.filterExpressions[0].$and),
      );
      return {
        data:
          query.groupExpressions.length > 0
            ? matches
            : [
                {
                  amount: matches.reduce((sum, { amount }) => sum + amount, 0),
                  count: matches.length,
                },
              ],
        dependencies: [],
      };
    },
  });
});

afterEach(async () => {
  await clearServer();
});

async function runSummary(
  start: string,
  end: string,
  type: 'sum' | 'avgPerMonth' = 'sum',
) {
  const { result } = renderHook(useSpreadsheet, {
    wrapper: SpreadsheetProvider,
  });
  const setData = vi.fn();
  await summarySpreadsheet(
    start,
    end,
    [],
    'and',
    { type } as SummaryContent,
    enUS,
  )(result.current, setData);
  return setData.mock.lastCall?.[0];
}

describe('summarySpreadsheet date range', () => {
  it('ends "Prior year to date" on the same day last year', async () => {
    const [start, end] = calculateTimeRange({ mode: 'priorYearToDate' });

    await expect(runSummary(start, end)).resolves.toMatchObject({
      total: -1000,
    });
  });

  it('prorates the last month when the range ends partway through it', async () => {
    const { total, divisor } = await runSummary(
      '2016-01',
      '2016-01-02',
      'avgPerMonth',
    );

    expect(divisor).toBeCloseTo(2 / 31);
    expect(total).toBeCloseTo(-1200 / (2 / 31));
  });

  it('includes the whole month when the range ends on a past month', async () => {
    await expect(runSummary('2016-01', '2016-01')).resolves.toMatchObject({
      total: -1230,
    });
  });

  it.each(['2017-01', '2017-01-31'])(
    'stops at today when the range ends in the current month (%s)',
    async end => {
      await expect(runSummary('2017-01', end)).resolves.toMatchObject({
        total: -4,
      });
    },
  );
});
