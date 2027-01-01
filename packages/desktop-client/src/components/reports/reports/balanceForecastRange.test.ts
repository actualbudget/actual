import * as monthUtils from '@actual-app/core/shared/months';
import type { BalanceForecastWidget } from '@actual-app/core/types/models';
import type { ForecastResult } from '@actual-app/core/types/models/forecast';
import { describe, expect, it } from 'vitest';

import {
  buildBalanceForecastChartData,
  countForecastScheduledOccurrences,
} from './balanceForecastChartData';
import {
  buildForecastPresets,
  getForecastRangeFromToday,
  getForecastRangeMonths,
  resolveBalanceForecastRange,
} from './balanceForecastRange';

describe('forecast ranges from today', () => {
  it.each([
    // Mid-month
    ['2027-01-14', 3, '2027-04-30'],
    ['2027-01-14', 6, '2027-07-31'],
    ['2027-01-14', 12, '2028-01-31'],
    // Only the rest of the current month
    ['2027-01-14', 0, '2027-01-31'],
    ['2026-12-31', 0, '2026-12-31'],
    // First day of the month
    ['2026-10-01', 6, '2027-04-30'],
    // Last day of the month
    ['2026-12-31', 3, '2027-03-31'],
    ['2026-12-31', 6, '2027-06-30'],
    ['2026-12-31', 12, '2027-12-31'],
    // Short months, including leap years
    ['2026-08-31', 6, '2027-02-28'],
    ['2023-08-31', 6, '2024-02-29'],
    ['2024-02-29', 12, '2025-02-28'],
    ['2027-02-28', 3, '2027-05-31'],
  ])(
    'starts on %s and adds %i full months through %s',
    (today, months, end) => {
      expect(getForecastRangeFromToday(months, today)).toEqual([today, end]);
      expect(getForecastRangeMonths(today, end)).toBe(months);
    },
  );

  it.each([
    ['2026-10-21', '2027-04-20', 6],
    ['2026-10-13', '2027-04-12', 6],
    ['2026-10', '2027-04', 6],
    ['2026-12', '2027-03', 3],
    ['2026-12-01', '2027-03-31', 3],
    ['2026-10', '2026-10', 0],
    ['2026-10-21', '2026-10-21', 0],
    ['2026-10-21', '2026-11-19', 1],
  ])(
    'counts the months after the first from %s through %s as %i',
    (start, end, months) => {
      expect(getForecastRangeMonths(start, end)).toBe(months);
    },
  );

  it.each([0, 3, 6, 12])(
    'keeps the %i-month end when switching between Month and Start today',
    months => {
      const [start, end] = getForecastRangeFromToday(months, '2026-12-31');
      const monthStart = monthUtils.getMonth(start);
      const monthEnd = monthUtils.getMonth(end);

      expect(getForecastRangeMonths(monthStart, monthEnd)).toBe(months);
      expect(monthUtils.addMonths(monthStart, months)).toBe(monthEnd);
    },
  );

  it('reopens the same saved widget with a new current date', () => {
    const meta: BalanceForecastWidget['meta'] = {
      timeFrame: {
        start: '2026-10-13',
        end: '2027-04-12',
        mode: 'static',
      },
      monthsFromToday: 6,
    };

    expect(
      resolveBalanceForecastRange(meta, 'schedules', '2026-11-02'),
    ).toEqual({
      start: '2026-11-02',
      end: '2027-05-31',
      startDate: '2026-11-02',
      endDate: '2027-05-31',
      monthsFromToday: 6,
    });
  });

  it('keeps a saved range that covers only the current month', () => {
    expect(
      resolveBalanceForecastRange(
        { monthsFromToday: 0 },
        'schedules',
        '2027-01-14',
      ),
    ).toEqual({
      start: '2027-01-14',
      end: '2027-01-31',
      startDate: '2027-01-14',
      endDate: '2027-01-31',
      monthsFromToday: 0,
    });
  });

  it.each([
    ['2027-01-14', '2027-12-31'],
    ['2027-02-02', '2027-12-31'],
    ['2027-12-31', '2027-12-31'],
    ['2028-01-01', '2028-12-31'],
  ])(
    'keeps a saved current year range ending in December when opened on %s',
    (today, end) => {
      expect(
        resolveBalanceForecastRange(
          { monthsFromToday: 'current-year' },
          'schedules',
          today,
        ),
      ).toEqual({
        start: today,
        end,
        startDate: today,
        endDate: end,
        monthsFromToday: 'current-year',
      });
    },
  );

  it('keeps existing saved month ranges fixed', () => {
    expect(
      resolveBalanceForecastRange(
        { timeFrame: { start: '2025-10', end: '2026-03', mode: 'static' } },
        'schedules',
        '2026-10-13',
      ),
    ).toEqual({
      start: '2025-10',
      end: '2026-03',
      startDate: '2025-10-01',
      endDate: '2026-03-31',
      monthsFromToday: undefined,
    });
  });

  it('uses legacy saved dates when there is no timeFrame', () => {
    expect(
      resolveBalanceForecastRange({ startDate: '2025-11', endDate: '2026-01' }),
    ).toMatchObject({ start: '2025-11', end: '2026-01' });
  });

  it('preserves the whole-month query for existing custom day ranges', () => {
    expect(
      resolveBalanceForecastRange({
        timeFrame: { start: '2026-10-13', end: '2027-04-12', mode: 'static' },
      }),
    ).toMatchObject({
      start: '2026-10-13',
      end: '2027-04-12',
      startDate: '2026-10-01',
      endDate: '2027-04-30',
    });
  });

  it('keeps new forecasts on the existing twelve-calendar-month default', () => {
    expect(
      resolveBalanceForecastRange(null, 'schedules', '2026-10-13'),
    ).toEqual({
      start: '2026-10',
      end: '2027-09',
      startDate: '2026-10-01',
      endDate: '2027-09-30',
      monthsFromToday: undefined,
    });
  });

  it('ignores rolling dates for Tracking Budget forecasts', () => {
    expect(
      resolveBalanceForecastRange(
        {
          timeFrame: { start: '2026-10', end: '2027-03', mode: 'static' },
          monthsFromToday: 6,
        },
        'tracking-budget',
        '2026-10-13',
      ),
    ).toMatchObject({
      startDate: '2026-10-01',
      endDate: '2027-03-31',
      monthsFromToday: undefined,
    });
  });

  it.each([-1, 1.5, Infinity, NaN])(
    'ignores invalid saved durations (%s)',
    monthsFromToday => {
      expect(
        resolveBalanceForecastRange({ monthsFromToday }).monthsFromToday,
      ).toBeUndefined();
    },
  );

  it('starts presets today in day mode and uses whole months in month mode', () => {
    const fromToday: Array<number | 'current-year'> = [];
    const wholeMonths: Array<[string, string]> = [];
    const presets = buildForecastPresets({
      t: text => text,
      onSelectFromToday: months => fromToday.push(months),
      onSelectMonths: (start, end) => wholeMonths.push([start, end]),
    });

    presets.forEach(preset => preset.onSelect('day'));
    expect(fromToday).toEqual([3, 6, 12, 24, 'current-year']);
    expect(wholeMonths).toEqual([]);
    expect(presets[1].getRange('day')).toEqual(getForecastRangeFromToday(6));

    presets.forEach(preset => preset.onSelect('month'));
    expect(fromToday).toHaveLength(5);
    expect(wholeMonths).toEqual([
      ['2017-01', '2017-04'],
      ['2017-01', '2017-07'],
      ['2017-01', '2018-01'],
      ['2017-01', '2019-01'],
      ['2017-01', '2017-12'],
    ]);
    expect(presets[1].getRange('month')).toEqual(['2017-01', '2017-07']);
  });

  it('summarizes partial months without extending the exact forecast request', () => {
    const range = resolveBalanceForecastRange(
      { monthsFromToday: 6 },
      'schedules',
      '2026-10-13',
    );
    const points = [
      ['2026-10-13', 323102],
      ['2026-10-31', 133102],
      ['2027-03-31', -876898],
      ['2027-04-30', -886898],
    ] as const;
    const forecastData: ForecastResult = {
      forecastStartDate: range.startDate,
      forecastEndDate: range.endDate,
      lowestBalance: {
        date: range.endDate,
        balance: -886898,
        accountId: '',
        accountName: '',
      },
      dataPoints: points.map(([date, balance]) => ({
        date,
        balance,
        accountId: 'checking',
        accountName: 'Checking',
        transactions: [
          {
            amount: -10000,
            payee: 'Rent',
            scheduleId: 'rent',
            scheduleName: 'Rent',
          },
        ],
      })),
    };
    const args = { forecastData, start: range.start, end: range.end };
    const daily = buildBalanceForecastChartData({
      ...args,
      granularity: 'Daily',
    });
    const monthly = buildBalanceForecastChartData({
      ...args,
      granularity: 'Monthly',
    });

    expect(daily[0]).toEqual({ date: '2026-10-13', balance: 323102 });
    expect(daily.at(-1)).toEqual({ date: '2027-04-30', balance: -886898 });
    expect(monthly[0]).toEqual({ date: '2026-10', balance: 133102 });
    expect(monthly.at(-1)).toEqual({ date: '2027-04', balance: -886898 });
    expect(monthly).toHaveLength(7);
    expect(
      countForecastScheduledOccurrences({ ...args, granularity: 'Daily' }),
    ).toBe(4);
    expect(
      countForecastScheduledOccurrences({ ...args, granularity: 'Monthly' }),
    ).toBe(4);
  });
});
