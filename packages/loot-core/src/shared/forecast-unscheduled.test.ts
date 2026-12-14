import { describe, expect, it } from 'vitest';

import {
  MAX_LOOKBACK_MONTHS,
  normalizeUnscheduledEstimate,
  resolveUnscheduledEstimate,
  spreadMonthlyAmount,
} from './forecast-unscheduled';
import * as monthUtils from './months';

function sumValues(values: Record<string, number>) {
  return Object.values(values).reduce((sum, value) => sum + value, 0);
}

describe('normalizeUnscheduledEstimate', () => {
  it('rounds manual amounts and clamps look-back months', () => {
    expect(
      normalizeUnscheduledEstimate({ mode: 'manual', monthlyAmount: -1000.4 }),
    ).toEqual({ mode: 'manual', monthlyAmount: -1000 });
    expect(
      normalizeUnscheduledEstimate({ mode: 'lookback', months: 0 }),
    ).toEqual({ mode: 'lookback', months: 1 });
    expect(
      normalizeUnscheduledEstimate({ mode: 'lookback', months: 100 }),
    ).toEqual({ mode: 'lookback', months: MAX_LOOKBACK_MONTHS });
  });

  it('drops missing or invalid settings', () => {
    expect(normalizeUnscheduledEstimate(undefined)).toBeUndefined();
    expect(
      normalizeUnscheduledEstimate({ mode: 'manual', monthlyAmount: NaN }),
    ).toBeUndefined();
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
  it('passes a manual amount through', () => {
    expect(
      resolveUnscheduledEstimate({
        estimate: { mode: 'manual', monthlyAmount: -50_000 },
        transactions: [],
        scheduleLinkedIds: new Set(),
        currentMonth: '2024-03',
      }),
    ).toEqual({ monthlyAmount: -50_000 });
  });

  it('averages unscheduled activity over complete months before today', () => {
    const result = resolveUnscheduledEstimate({
      estimate: { mode: 'lookback', months: 2 },
      transactions: [
        { id: 'old', amount: -999_999, date: '2023-12-31' },
        { id: 'jan', amount: -30_000, date: '2024-01-15' },
        { id: 'feb', amount: -50_000, date: '2024-02-10' },
        { id: 'current-month', amount: -999_999, date: '2024-03-02' },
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
      currentMonth: '2024-03',
    });

    expect(result).toEqual({
      monthlyAmount: -40_000,
      lookback: { months: 2, fromMonth: '2024-01', toMonth: '2024-02' },
    });
  });

  it('only averages months that have history', () => {
    const result = resolveUnscheduledEstimate({
      estimate: { mode: 'lookback', months: 6 },
      transactions: [
        { id: 'jan', amount: -30_000, date: '2024-01-15' },
        { id: 'feb', amount: -50_000, date: '2024-02-10' },
      ],
      scheduleLinkedIds: new Set(),
      currentMonth: '2024-03',
    });

    expect(result).toEqual({
      monthlyAmount: -40_000,
      lookback: { months: 2, fromMonth: '2024-01', toMonth: '2024-02' },
    });
  });

  it('resolves to zero without any complete month of history', () => {
    expect(
      resolveUnscheduledEstimate({
        estimate: { mode: 'lookback', months: 3 },
        transactions: [{ id: 'now', amount: -100, date: '2024-03-02' }],
        scheduleLinkedIds: new Set(),
        currentMonth: '2024-03',
      }),
    ).toMatchObject({ monthlyAmount: 0, lookback: { months: 0 } });
  });
});
