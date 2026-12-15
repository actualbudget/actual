import { describe, expect, it } from 'vitest';

import {
  countMonthsInRange,
  normalizeUnscheduledEstimate,
  resolveUnscheduledEstimate,
  spreadMonthlyAmount,
} from './forecast-unscheduled';
import * as monthUtils from './months';

function sumValues(values: Record<string, number>) {
  return Object.values(values).reduce((sum, value) => sum + value, 0);
}

describe('normalizeUnscheduledEstimate', () => {
  it('rounds manual amounts and fills in average filter defaults', () => {
    expect(
      normalizeUnscheduledEstimate({ mode: 'manual', monthlyAmount: -1000.4 }),
    ).toEqual({ mode: 'manual', monthlyAmount: -1000 });
    expect(
      normalizeUnscheduledEstimate({
        mode: 'average',
        startDate: '2024-01-01',
        endDate: '2024-02-29',
      }),
    ).toEqual({
      mode: 'average',
      startDate: '2024-01-01',
      endDate: '2024-02-29',
      conditions: [],
      conditionsOp: 'and',
    });
  });

  it('drops missing or invalid settings', () => {
    expect(normalizeUnscheduledEstimate(undefined)).toBeUndefined();
    expect(
      normalizeUnscheduledEstimate({ mode: 'manual', monthlyAmount: NaN }),
    ).toBeUndefined();
    expect(
      normalizeUnscheduledEstimate({
        mode: 'average',
        startDate: '2024-02',
        endDate: '2024-02-29',
      }),
    ).toBeUndefined();
    expect(
      normalizeUnscheduledEstimate({
        mode: 'average',
        startDate: '2024-03-01',
        endDate: '2024-02-01',
      }),
    ).toBeUndefined();
  });
});

describe('countMonthsInRange', () => {
  it('counts complete months as whole months', () => {
    expect(countMonthsInRange('2024-01-01', '2024-06-30')).toBe(6);
  });

  it('counts partial months by their share of days', () => {
    expect(countMonthsInRange('2024-03-01', '2024-03-10')).toBeCloseTo(10 / 31);
    expect(countMonthsInRange('2024-01-17', '2024-02-29')).toBeCloseTo(
      15 / 31 + 1,
    );
  });
});

describe('spreadMonthlyAmount', () => {
  it('books exactly the monthly amount in every full month', () => {
    const days = monthUtils.dayRangeInclusive('2024-02-01', '2024-04-30');
    const spread = spreadMonthlyAmount(-100_000, days, '2024-02-01');

    for (const month of ['2024-02', '2024-03', '2024-04']) {
      const monthTotal = sumValues(
        Object.fromEntries(
          Object.entries(spread).filter(([day]) => day.startsWith(month)),
        ),
      );
      expect(monthTotal).toBe(-100_000);
    }
  });

  it('only covers the remaining days of a partial month', () => {
    const days = monthUtils.dayRangeInclusive('2024-03-01', '2024-03-31');
    const spread = spreadMonthlyAmount(-31_000, days, '2024-03-22');

    expect(spread['2024-03-21']).toBeUndefined();
    expect(spread['2024-03-22']).toBe(-1_000);
    expect(sumValues(spread)).toBe(-10_000);
  });

  it('keeps uneven amounts exact without drifting', () => {
    const days = monthUtils.dayRangeInclusive('2024-03-01', '2024-03-31');
    expect(sumValues(spreadMonthlyAmount(-7, days, '2024-03-01'))).toBe(-7);
    expect(sumValues(spreadMonthlyAmount(12_345, days, '2024-03-01'))).toBe(
      12_345,
    );
  });

  it('returns nothing for a zero amount', () => {
    expect(spreadMonthlyAmount(0, ['2024-03-01'], '2024-03-01')).toEqual({});
  });
});

describe('resolveUnscheduledEstimate', () => {
  const history = [{ date: '2023-01-01' }];
  const base = {
    historyTransactions: history,
    scheduleLinkedIds: new Set<string>(),
    today: '2024-03-10',
  };

  it('passes a manual amount through', () => {
    expect(
      resolveUnscheduledEstimate({
        ...base,
        estimate: { mode: 'manual', monthlyAmount: -50_000 },
        candidates: [],
      }),
    ).toEqual({ monthlyAmount: -50_000 });
  });

  it('averages unscheduled activity over the chosen range', () => {
    const result = resolveUnscheduledEstimate({
      ...base,
      estimate: {
        mode: 'average',
        startDate: '2024-01-01',
        endDate: '2024-02-29',
      },
      candidates: [
        { id: 'before', amount: -999_999, date: '2023-12-31' },
        { id: 'jan', amount: -30_000, date: '2024-01-15' },
        { id: 'feb', amount: -50_000, date: '2024-02-10' },
        { id: 'after', amount: -999_999, date: '2024-03-02' },
        {
          id: 'scheduled',
          amount: -999_999,
          date: '2024-01-03',
          schedule: 's',
        },
        {
          id: 'linked-parent-child',
          amount: -999_999,
          date: '2024-02-05',
          parent_id: 'parent',
        },
        {
          id: 'starting',
          amount: 999_999,
          date: '2024-01-01',
          starting_balance_flag: true,
        },
      ],
      scheduleLinkedIds: new Set(['parent']),
    });

    expect(result).toEqual({
      monthlyAmount: -40_000,
      average: {
        startDate: '2024-01-01',
        endDate: '2024-02-29',
        months: 2,
        total: -80_000,
        transactionIds: ['jan', 'feb'],
      },
    });
  });

  it('stops at today and weighs the partial month by its days', () => {
    const result = resolveUnscheduledEstimate({
      ...base,
      estimate: {
        mode: 'average',
        startDate: '2024-02-01',
        endDate: '2024-03-31',
      },
      candidates: [
        { id: 'feb', amount: -29_000, date: '2024-02-10' },
        { id: 'march', amount: -10_000, date: '2024-03-05' },
        { id: 'future', amount: -999_999, date: '2024-03-20' },
      ],
    });

    expect(result?.average).toMatchObject({
      endDate: '2024-03-10',
      total: -39_000,
      transactionIds: ['feb', 'march'],
    });
    expect(result?.average?.months).toBeCloseTo(1 + 10 / 31);
    expect(result?.monthlyAmount).toBe(Math.round(-39_000 / (1 + 10 / 31)));
  });

  it('starts at the first transaction of the line', () => {
    const result = resolveUnscheduledEstimate({
      ...base,
      historyTransactions: [{ date: '2024-02-01' }, { date: '2024-02-20' }],
      estimate: {
        mode: 'average',
        startDate: '2023-09-01',
        endDate: '2024-02-29',
      },
      candidates: [{ id: 'feb', amount: -50_000, date: '2024-02-20' }],
    });

    expect(result).toMatchObject({
      monthlyAmount: -50_000,
      average: { startDate: '2024-02-01', months: 1 },
    });
  });

  it('resolves to zero without history in the range', () => {
    expect(
      resolveUnscheduledEstimate({
        ...base,
        historyTransactions: [],
        estimate: {
          mode: 'average',
          startDate: '2024-01-01',
          endDate: '2024-02-29',
        },
        candidates: [],
      }),
    ).toMatchObject({ monthlyAmount: 0, average: { months: 0 } });
  });
});
