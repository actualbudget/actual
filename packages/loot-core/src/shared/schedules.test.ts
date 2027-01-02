import MockDate from 'mockdate';

import type {
  RecurConfig,
  RecurPattern,
  RuleConditionEntity,
  ScheduleEntity,
} from '#types/models';

import * as monthUtils from './months';
import {
  computeSchedulePreviewTransactions,
  getDateWithSkippedDays,
  getHasTransactionsQuery,
  getNextDate,
  getNextDateAfter,
  getOccurrencesBetween,
  getScheduleOccurrenceMatchStartDate,
  getStatus,
  getUpcomingDays,
  hasShortMonthFallback,
  indexPostedScheduleTransactions,
  isCustomUpcomingLength,
  isScheduleOccurrencePosted,
  recurConfigToRSchedule,
  UPCOMING_LENGTH_PRESET_LABELS,
  UPCOMING_LENGTH_PRESET_OPTIONS,
  UPCOMING_LENGTH_PRESET_VALUES,
} from './schedules';
import type { ScheduleStatuses } from './schedules';

describe('schedules', () => {
  const today = new Date(2017, 0, 1); // Global date when testing is set to 2017-01-01 per monthUtils.currentDay()
  const dateFormat = 'yyyy-MM-dd';
  const todayString = monthUtils.format(today, dateFormat);

  beforeEach(() => {
    MockDate.set(new Date(2021, 4, 14));
  });
  afterEach(() => {
    MockDate.reset();
  });

  describe('getStatus', () => {
    it('returns completed if completed', () => {
      expect(getStatus(todayString, true, false, '7')).toBe('completed');
    });

    it('returns paid if has transactions', () => {
      expect(getStatus(todayString, false, true, '7')).toBe('paid');
    });

    it('returns due if today', () => {
      expect(getStatus(todayString, false, false, '7')).toBe('due');
    });

    it.each([1, 7, 14, 30])(
      'returns upcoming if within upcoming range %n',
      (upcomingLength: number) => {
        const daysOut = upcomingLength;
        const tomorrow = monthUtils.addDays(today, 1);
        const upcomingDate = monthUtils.addDays(today, daysOut);
        const scheduledDate = monthUtils.addDays(today, daysOut + 1);
        expect(
          getStatus(tomorrow, false, false, upcomingLength.toString()),
        ).toBe('upcoming');
        expect(
          getStatus(upcomingDate, false, false, upcomingLength.toString()),
        ).toBe('upcoming');
        expect(
          getStatus(scheduledDate, false, false, upcomingLength.toString()),
        ).toBe('scheduled');
      },
    );

    it('returns missed if past', () => {
      expect(getStatus(monthUtils.addDays(today, -1), false, false, '7')).toBe(
        'missed',
      );
    });

    it('returns scheduled if not due, upcoming, or missed', () => {
      expect(getStatus(monthUtils.addDays(today, 8), false, false, '7')).toBe(
        'scheduled',
      );
    });
  });

  describe('getUpcomingDays', () => {
    it.each([
      ['1', 1, '2017-01-01'],
      ['7', 7, '2017-01-01'],
      ['14', 14, '2017-01-01'],
      ['oneMonth', 31, '2017-01-01'],
      ['oneMonth', 30, '2017-04-01'],
      ['oneMonth', 30, '2017-04-15'],
      ['oneMonth', 28, '2017-02-01'],
      ['oneMonth', 29, '2020-02-01'], // leap-year
      ['currentMonth', 30, '2017-01-01'],
      ['currentMonth', 27, '2017-02-01'],
      ['currentMonth', 20, '2017-02-08'],
      ['currentMonth', 28, '2020-02-01'], // leap-year
      ['2-day', 2, '2017-01-01'],
      ['5-week', 35, '2017-01-01'],
      ['3-month', 91, '2017-01-01'],
      ['4-year', 1462, '2017-01-01'],
      ['1-year', 366, '2017-06-15'], // Test year from mid-year (Jun 1, 2017 to Jun 1, 2018 + 1)
      ['1-year', 367, '2019-06-15'], // Test year from mid-year with leap year 2020
      ['2-year', 731, '2017-06-15'], // Test 2 years from mid-year (Jun 1, 2017 to Jun 1, 2019 + 1)
    ])(
      'value of %s on returns %i days on %s',
      (value: string, expected: number, date: string) => {
        expect(getUpcomingDays(value, date)).toEqual(expected);
      },
    );
  });

  describe('computeSchedulePreviewTransactions', () => {
    describe('forceUpcoming flag', () => {
      function makeSchedule(
        overrides: Partial<ScheduleEntity> &
          Pick<ScheduleEntity, 'id' | 'next_date' | '_conditions'>,
      ): ScheduleEntity {
        return {
          rule: 'rule-1',
          completed: false,
          posts_transaction: false,
          tombstone: false,
          _payee: 'payee-1',
          _account: 'acct-1',
          _amount: -10000,
          _amountOp: 'is',
          _date: overrides.next_date,
          _actions: [],
          ...overrides,
        };
      }

      it('sets forceUpcoming=false for past dates of a missed recurring schedule', () => {
        const schedule = makeSchedule({
          id: 'sched-1',
          next_date: '2016-12-19',
          _conditions: [
            {
              field: 'date',
              op: 'isapprox',
              value: { start: '2016-12-01', frequency: 'weekly' },
            },
          ],
        });

        const statuses: ScheduleStatuses = new Map([['sched-1', 'missed']]);
        const result = computeSchedulePreviewTransactions(
          [schedule],
          statuses,
          '7',
        );

        const pastEntries = result.filter(r => r.date < '2017-01-01');
        expect(pastEntries.length).toBeGreaterThan(0);
        expect(pastEntries.every(r => r.forceUpcoming === false)).toBe(true);
      });

      it('sets forceUpcoming=true for future dates that differ from next_date', () => {
        const schedule = makeSchedule({
          id: 'sched-1',
          next_date: '2016-12-19',
          _conditions: [
            {
              field: 'date',
              op: 'isapprox',
              value: { start: '2016-12-01', frequency: 'weekly' },
            },
          ],
        });

        const statuses: ScheduleStatuses = new Map([['sched-1', 'missed']]);
        const result = computeSchedulePreviewTransactions(
          [schedule],
          statuses,
          '7',
        );

        const futureEntries = result.filter(r => r.date > '2017-01-01');
        expect(futureEntries.length).toBeGreaterThan(0);
        expect(futureEntries.every(r => r.forceUpcoming === true)).toBe(true);
      });

      it('sets forceUpcoming=false for next_date when not paid', () => {
        const schedule = makeSchedule({
          id: 'sched-1',
          next_date: '2017-01-03',
          _conditions: [{ field: 'date', op: 'is', value: '2017-01-03' }],
        });

        const statuses: ScheduleStatuses = new Map([['sched-1', 'upcoming']]);
        const result = computeSchedulePreviewTransactions(
          [schedule],
          statuses,
          '7',
        );

        expect(result).toHaveLength(1);
        expect(result[0].forceUpcoming).toBe(false);
      });

      it('shifts next_date and forces upcoming for paid schedules', () => {
        const schedule = makeSchedule({
          id: 'sched-1',
          next_date: '2017-01-02',
          _conditions: [
            {
              field: 'date',
              op: 'isapprox',
              value: { start: '2016-12-01', frequency: 'weekly' },
            },
          ],
        });

        const statuses: ScheduleStatuses = new Map([['sched-1', 'paid']]);
        const result = computeSchedulePreviewTransactions(
          [schedule],
          statuses,
          '7',
        );

        expect(result.find(r => r.date === '2017-01-02')).toBeUndefined();
        expect(
          result
            .filter(r => r.date >= '2017-01-01')
            .every(r => r.forceUpcoming === true),
        ).toBe(true);
      });
    });

    it('does not crash when a recurring schedule has an end date in the past', () => {
      function makeSchedule(
        overrides: Partial<ScheduleEntity> &
          Pick<ScheduleEntity, 'id' | 'next_date' | '_conditions'>,
      ): ScheduleEntity {
        return {
          rule: 'rule-1',
          completed: false,
          posts_transaction: false,
          tombstone: false,
          _payee: 'payee-1',
          _account: 'acct-1',
          _amount: -10000,
          _amountOp: 'is',
          _date: overrides.next_date,
          _actions: [],
          ...overrides,
        };
      }

      // Schedule that recurs monthly but ended in the past (2016-08-25)
      // while current date is 2017-01-01
      const schedule = makeSchedule({
        id: 'sched-expired',
        next_date: '2016-08-25',
        _conditions: [
          {
            field: 'date',
            op: 'isapprox',
            value: {
              start: '2016-01-25',
              frequency: 'monthly',
              endMode: 'on_date',
              endDate: '2016-08-25',
            },
          },
        ],
      });

      const statuses: ScheduleStatuses = new Map([['sched-expired', 'missed']]);
      const result = computeSchedulePreviewTransactions(
        [schedule],
        statuses,
        '7',
      );

      // Should not crash; schedule with past end date produces its next_date entry only
      expect(result).toBeDefined();
    });
  });

  describe('getHasTransactionsQuery', () => {
    it('matches nothing when there are no schedules', () => {
      // An empty `$or` compiles away to no constraint at all, which would make
      // this scan every transaction in the budget. It must never do that.
      const filters = getHasTransactionsQuery([]).serialize().filterExpressions;

      expect(filters).toEqual([{ id: null }]);
      expect(filters[0]).not.toHaveProperty('$or');
    });

    it('filters by schedule and date when schedules are given', () => {
      const filters = getHasTransactionsQuery([
        {
          id: 'schedule-1',
          next_date: '2024-03-10',
          _conditions: [{ op: 'is', field: 'date', value: '2024-03-10' }],
        },
      ]).serialize().filterExpressions;

      expect(filters).toEqual([
        {
          $or: [
            { $and: { schedule: 'schedule-1', date: { $gte: '2024-03-10' } } },
          ],
        },
      ]);
    });
  });

  describe('getScheduleOccurrenceMatchStartDate', () => {
    const occurrenceDate = '2024-03-10';

    it('uses exact date for one-time schedules', () => {
      expect(
        getScheduleOccurrenceMatchStartDate(
          {
            _conditions: [{ op: 'is', field: 'date', value: occurrenceDate }],
          },
          occurrenceDate,
        ),
      ).toBe(occurrenceDate);
    });

    it('uses exact date for auto-posted recurring schedules', () => {
      expect(
        getScheduleOccurrenceMatchStartDate(
          { posts_transaction: true },
          occurrenceDate,
        ),
      ).toBe(occurrenceDate);
    });

    it('uses a 2-day lookback for manual recurring schedules', () => {
      expect(
        getScheduleOccurrenceMatchStartDate(
          { posts_transaction: false },
          occurrenceDate,
        ),
      ).toBe('2024-03-08');
    });

    it('uses exact date for recurring schedules with op is', () => {
      expect(
        getScheduleOccurrenceMatchStartDate(
          {
            posts_transaction: false,
            _conditions: [
              {
                op: 'is',
                field: 'date',
                value: { start: occurrenceDate, frequency: 'monthly' },
              },
            ],
          },
          occurrenceDate,
        ),
      ).toBe(occurrenceDate);
    });

    it('uses exact date for daily recurring schedules with op is', () => {
      expect(
        getScheduleOccurrenceMatchStartDate(
          {
            posts_transaction: false,
            _conditions: [
              {
                op: 'is',
                field: 'date',
                value: { start: occurrenceDate, frequency: 'daily' },
              },
            ],
          },
          occurrenceDate,
        ),
      ).toBe(occurrenceDate);
    });

    it('clamps the lookback so a daily isapprox schedule does not hide due/missed occurrences', () => {
      // Regression test for #8558: for a daily `isapprox` schedule the
      // previous occurrence is yesterday, so the 2-day lookback would let a
      // transaction posted yesterday mark today as paid, hiding both the
      // missed days and today's due transaction.
      expect(
        getScheduleOccurrenceMatchStartDate(
          {
            posts_transaction: false,
            _conditions: [
              {
                op: 'isapprox',
                field: 'date',
                value: { start: '2024-03-01', frequency: 'daily' },
              },
            ],
          },
          occurrenceDate,
        ),
      ).toBe(occurrenceDate);
    });

    it('keeps the lookback when the previous occurrence is more than 2 days ago', () => {
      // A transaction may still be posted a couple of days early for a
      // monthly schedule.
      expect(
        getScheduleOccurrenceMatchStartDate(
          {
            posts_transaction: false,
            _conditions: [
              {
                op: 'isapprox',
                field: 'date',
                value: { start: '2024-02-10', frequency: 'monthly' },
              },
            ],
          },
          occurrenceDate,
        ),
      ).toBe('2024-03-08');
    });

    it('clamps the lookback for an every-2-days isapprox schedule', () => {
      expect(
        getScheduleOccurrenceMatchStartDate(
          {
            posts_transaction: false,
            _conditions: [
              {
                op: 'isapprox',
                field: 'date',
                value: { start: '2024-03-02', frequency: 'daily', interval: 2 },
              },
            ],
          },
          occurrenceDate,
        ),
      ).toBe('2024-03-09');
    });

    it('accounts for skipWeekend when clamping the lookback', () => {
      const afterWeekend = {
        posts_transaction: false,
        _conditions: [
          {
            op: 'isapprox' as const,
            field: 'date' as const,
            value: {
              start: '2024-03-01',
              frequency: 'daily' as const,
              skipWeekend: true,
              weekendSolveMode: 'after' as const,
            },
          },
        ],
      };

      // 2024-03-11 is Monday (Sat/Sun moved to Monday), previous occurrence was Friday 2024-03-08.
      expect(
        getScheduleOccurrenceMatchStartDate(afterWeekend, '2024-03-11'),
      ).toBe('2024-03-09');
      // 2024-03-12 is Tuesday, previous occurrence was Monday 2024-03-11.
      expect(
        getScheduleOccurrenceMatchStartDate(afterWeekend, '2024-03-12'),
      ).toBe('2024-03-12');
    });

    it('falls back to the default lookback for an invalid recurring date config', () => {
      const invalidDateValue: RecurConfig = {
        start: '2024-03-01',
        frequency: 'invalid' as RecurConfig['frequency'],
      };
      expect(
        getScheduleOccurrenceMatchStartDate(
          {
            posts_transaction: false,
            _conditions: [
              {
                op: 'isapprox',
                field: 'date',
                value: invalidDateValue,
              },
            ],
          },
          occurrenceDate,
        ),
      ).toBe('2024-03-08');
    });
  });

  describe('indexPostedScheduleTransactions', () => {
    it('groups schedule-linked transactions by schedule id', () => {
      const indexed = indexPostedScheduleTransactions([
        { schedule: 'sched-1', date: '2024-03-09' },
        { schedule: 'sched-2', date: '2024-03-10' },
        { schedule: 'sched-1', date: '2024-04-10' },
        { date: '2024-03-11' },
      ]);

      expect(indexed.get('sched-1')).toEqual([
        { schedule: 'sched-1', date: '2024-03-09' },
        { schedule: 'sched-1', date: '2024-04-10' },
      ]);
      expect(indexed.get('sched-2')).toEqual([
        { schedule: 'sched-2', date: '2024-03-10' },
      ]);
      expect(indexed.has('missing')).toBe(false);
    });
  });

  describe('isScheduleOccurrencePosted', () => {
    const scheduleId = 'sched-1';
    const occurrenceDate = '2024-03-10';
    const manualRecurringSchedule = { posts_transaction: false };
    const autoPostSchedule = { posts_transaction: true };
    const oneTimeSchedule = {
      _conditions: [
        { op: 'is', field: 'date', value: occurrenceDate } as const,
      ],
    };
    const manualRecurringWithIsOp = {
      posts_transaction: false,
      _conditions: [
        {
          op: 'is',
          field: 'date',
          value: { start: occurrenceDate, frequency: 'monthly' },
        },
      ] satisfies RuleConditionEntity[],
    };

    function expectPosted(
      schedule: Parameters<typeof getScheduleOccurrenceMatchStartDate>[0],
      txDate: string,
      expected: boolean,
    ) {
      expect(
        isScheduleOccurrencePosted({
          schedule,
          scheduleId,
          occurrenceDate,
          postedTransactions: [{ schedule: scheduleId, date: txDate }],
        }),
      ).toBe(expected);
    }

    it.each([
      [
        'same-day manual recurring',
        manualRecurringSchedule,
        occurrenceDate,
        true,
      ],
      [
        'early pay day before due for recurring date cond',
        manualRecurringWithIsOp,
        '2024-03-09',
        false,
      ],
      ['early pay within 2 days', manualRecurringSchedule, '2024-03-09', true],
      [
        'early pay outside window',
        manualRecurringSchedule,
        '2024-03-07',
        false,
      ],
      ['auto-post day before due', autoPostSchedule, '2024-03-09', false],
      ['auto-post on due date', autoPostSchedule, occurrenceDate, true],
      ['one-time on due date', oneTimeSchedule, occurrenceDate, true],
      ['one-time day before due', oneTimeSchedule, '2024-03-09', false],
      [
        'later month tx does not satisfy earlier occurrence',
        manualRecurringSchedule,
        '2024-04-10',
        false,
      ],
    ] as const)('%s', (_label, schedule, txDate, expected) => {
      expectPosted(schedule, txDate, expected);
    });
  });

  describe('getNextDate', () => {
    it('returns last occurrence for a recurring schedule with an end date in the past', () => {
      const dateCond = {
        op: 'isapprox',
        value: {
          start: '2016-01-25',
          frequency: 'monthly',
          endMode: 'on_date',
          endDate: '2016-08-25',
        },
      };

      // Current date is 2017-01-01 via MockDate
      const result = getNextDate(dateCond);
      expect(result).not.toBeNull();
      // The last occurrence should be returned (reverse lookup)
      expect(result).toBe('2016-08-25');
    });

    it('returns null when the end date is before the start date', () => {
      const dateCond = {
        op: 'isapprox',
        value: {
          start: '2016-03-25',
          frequency: 'monthly',
          endMode: 'on_date',
          endDate: '2016-01-25',
        },
      };

      const result = getNextDate(dateCond, new Date(2017, 0, 1));
      expect(result).toBeNull();
    });
  });

  describe('getNextDateAfter', () => {
    /* Dec 2020 calendar for reference:
      | Su | Mo | Tu | We | Th | Fr | Sa |
      |    |    | 01 | 02 | 03 | 04 | 05 |
      | 06 | 07 | 08 | 09 | 10 | 11 | 12 |
      | 13 | 14 | 15 | 16 | 17 | 18 | 19 |
      | 20 | 21 | 22 | 23 | 24 | 25 | 26 |
      | 27 | 28 | 29 | 30 | 31 |
      */
    function weeklyOnSaturday(extra = {}) {
      return {
        op: 'isapprox',
        value: {
          start: '2020-12-05',
          frequency: 'weekly',
          patterns: [],
          ...extra,
        },
      };
    }

    it('returns the next occurrence after the given date', () => {
      expect(getNextDateAfter(weeklyOnSaturday(), '2020-12-05')).toBe(
        '2020-12-12',
      );
    });

    it('returns the next occurrence when moving `after` the weekend', () => {
      const dateCond = weeklyOnSaturday({
        skipWeekend: true,
        weekendSolveMode: 'after',
      });

      expect(getNextDateAfter(dateCond, '2020-12-07')).toBe('2020-12-14');
    });

    it('includes a weekend occurrence moved `after` the given date', () => {
      const dateCond = weeklyOnSaturday({
        skipWeekend: true,
        weekendSolveMode: 'after',
      });

      expect(getNextDateAfter(dateCond, '2020-12-13')).toBe('2020-12-14');
    });

    it('does not return the same occurrence when moving `after` the weekend', () => {
      const dateCond = {
        op: 'isapprox',
        value: {
          start: '2020-12-06',
          frequency: 'weekly',
          patterns: [],
          skipWeekend: true,
          weekendSolveMode: 'after',
        },
      };

      expect(getNextDateAfter(dateCond, '2020-12-07')).toBe('2020-12-14');
    });

    it('does not return the same occurrence when moving `before` the weekend', () => {
      const dateCond = weeklyOnSaturday({
        skipWeekend: true,
        weekendSolveMode: 'before',
      });

      expect(getNextDateAfter(dateCond, '2020-12-04')).toBe('2020-12-11');
    });

    it('keeps a Monday occurrence that follows a `before` weekend adjustment', () => {
      const dateCond = {
        op: 'isapprox',
        value: {
          start: '2020-12-04',
          frequency: 'daily',
          patterns: [],
          skipWeekend: true,
          weekendSolveMode: 'before',
        },
      };

      expect(getNextDateAfter(dateCond, '2020-12-04')).toBe('2020-12-07');
    });

    it('walks past every occurrence that resolves on or before the given date', () => {
      /* Aug 2026 calendar for reference:
        | Su | Mo | Tu | We | Th | Fr | Sa |
        | 23 | 24 | 25 | 26 | 27 | 28 | 29 |
        | 30 | 31 |
        */
      const dateCond = {
        op: 'isapprox',
        value: {
          start: '2026-08-24',
          frequency: 'daily',
          patterns: [],
          skipWeekend: true,
          weekendSolveMode: 'before',
        },
      };

      expect(getNextDateAfter(dateCond, '2026-08-28')).toBe('2026-08-31');
    });

    it('returns null when the schedule has no further occurrences', () => {
      const dateCond = weeklyOnSaturday({
        endMode: 'after_n_occurrences',
        endOccurrences: 2,
      });

      expect(getNextDateAfter(dateCond, '2020-12-05')).toBe('2020-12-12');
      expect(getNextDateAfter(dateCond, '2020-12-12')).toBeNull();
    });
  });

  describe('bank holidays', () => {
    // December 24 through 26 are holidays in Texas, and the 27th is Sunday.
    it.each([
      ['US', 'after', true, '2026-12-24'],
      ['US-TX', 'after', true, '2026-12-28'],
      ['US-TX', 'before', true, '2026-12-23'],
      ['US-TX', 'after', false, '2026-12-27'],
    ] as const)(
      'moves the 24th in %s (%s, skipWeekend=%s)',
      (region, weekendSolveMode, skipWeekend, expected) => {
        const value = {
          start: '2026-12-24',
          frequency: 'monthly',
          skipWeekend,
          weekendSolveMode,
          holidayRegions: [region],
        } satisfies RecurConfig;
        expect(
          getNextDate({ op: 'isapprox', value }, new Date(2026, 11, 20)),
        ).toBe(expected);
      },
    );

    // Russia closes for up to ten days in January
    it.each(['before', 'after'] as const)(
      'finds every date moved %s a long run of holidays',
      weekendSolveMode => {
        const config = {
          start: '2026-12-01',
          frequency: 'daily',
          skipWeekend: true,
          weekendSolveMode,
          holidayRegions: ['RU', 'US-TX'],
        } satisfies RecurConfig;
        const dateCond = { op: 'isapprox', value: config };
        const allDates = Array.from({ length: 90 }, (_, i) =>
          monthUtils.dayFromDate(
            getDateWithSkippedDays(new Date(2026, 11, 1 + i), config),
          ),
        );

        for (let i = 0; i < 40; i++) {
          const start = monthUtils.addDays('2026-12-15', i);
          const end = monthUtils.addDays(start, 3);
          expect(getOccurrencesBetween(dateCond, start, end)).toEqual([
            ...new Set(allDates.filter(date => date >= start && date < end)),
          ]);
          expect(getNextDateAfter(dateCond, start)).toBe(
            allDates.find(date => date > start),
          );
        }
      },
    );
  });

  describe('monthly day-of-month clamping', () => {
    type MonthlyRule = {
      byDayOfMonth?: number[];
      byMonthOfYear?: number[];
      byDayOfWeek?: [string, number][];
    };

    function dayConfig(
      start: string,
      patterns: RecurPattern[],
      extra: Partial<RecurConfig> = {},
    ): { op: 'isapprox'; value: RecurConfig } {
      return {
        op: 'isapprox',
        value: { start, frequency: 'monthly', patterns, ...extra },
      };
    }

    function getOccurrences(
      dateCond: { op: 'isapprox'; value: RecurConfig },
      afterDate: string,
      count: number,
    ): string[] {
      const dates: string[] = [];
      let cursor = afterDate;
      for (let i = 0; i < count; i++) {
        const next = getNextDateAfter(dateCond, cursor);
        if (next == null) break;
        dates.push(next);
        cursor = next;
      }
      return dates;
    }

    it('clamps day 31 to the last day of shorter months', () => {
      const dateCond = dayConfig('2024-01-31', [{ value: 31, type: 'day' }]);
      expect(getOccurrences(dateCond, '2024-01-30', 7)).toEqual([
        '2024-01-31',
        '2024-02-29',
        '2024-03-31',
        '2024-04-30',
        '2024-05-31',
        '2024-06-30',
        '2024-07-31',
      ]);
    });

    it('clamps day 31 to Feb 28 in a non-leap year', () => {
      const dateCond = dayConfig('2023-01-31', [{ value: 31, type: 'day' }]);
      expect(getOccurrences(dateCond, '2023-01-30', 2)).toEqual([
        '2023-01-31',
        '2023-02-28',
      ]);
    });

    it('clamps day 30 without overshooting to day 31', () => {
      const dateCond = dayConfig('2024-01-30', [{ value: 30, type: 'day' }]);
      const dates = getOccurrences(dateCond, '2024-01-29', 3);
      expect(dates).toEqual(['2024-01-30', '2024-02-29', '2024-03-30']);
      expect(dates).not.toContain('2024-03-31');
    });

    it('produces a single Feb 29 occurrence for day 29 in a leap year', () => {
      const dateCond = dayConfig('2024-01-29', [{ value: 29, type: 'day' }]);
      expect(getOccurrences(dateCond, '2024-01-28', 3)).toEqual([
        '2024-01-29',
        '2024-02-29',
        '2024-03-29',
      ]);
    });

    it('clamps day 29 to Feb 28 in a non-leap year', () => {
      const dateCond = dayConfig('2023-01-29', [{ value: 29, type: 'day' }]);
      expect(getOccurrences(dateCond, '2023-01-28', 2)).toEqual([
        '2023-01-29',
        '2023-02-28',
      ]);
    });

    it('keeps the exact occurrence count for day 31 with after_n_occurrences', () => {
      const dateCond = dayConfig('2024-01-31', [{ value: 31, type: 'day' }], {
        endMode: 'after_n_occurrences',
        endOccurrences: 3,
      });
      expect(getOccurrences(dateCond, '2024-01-30', 4)).toEqual([
        '2024-01-31',
        '2024-02-29',
        '2024-03-31',
      ]);
    });

    it('clamps short months and keeps the exact count for day 30 with after_n_occurrences', () => {
      const dateCond = dayConfig('2024-01-30', [{ value: 30, type: 'day' }], {
        endMode: 'after_n_occurrences',
        endOccurrences: 12,
      });
      const dates = getOccurrences(dateCond, '2024-01-29', 12);
      expect(dates).toHaveLength(12);
      expect(dates[1]).toBe('2024-02-29');
      expect(dates[11]).toBe('2024-12-30');
    });

    it('bounds the clamped schedule by the end date', () => {
      const dateCond = dayConfig('2024-01-31', [{ value: 31, type: 'day' }], {
        endMode: 'on_date',
        endDate: '2024-06-15',
      });
      expect(getOccurrences(dateCond, '2024-01-30', 6)).toEqual([
        '2024-01-31',
        '2024-02-29',
        '2024-03-31',
        '2024-04-30',
        '2024-05-31',
      ]);
    });

    it('bounds the fallback pair by the combined count for mixed days with after_n_occurrences', () => {
      const rules = recurConfigToRSchedule({
        frequency: 'monthly',
        start: '2024-01-01',
        endMode: 'after_n_occurrences',
        endOccurrences: 3,
        patterns: [
          { value: 15, type: 'day' },
          { value: 31, type: 'day' },
        ],
      }) as MonthlyRule[];
      expect(rules).toHaveLength(2);
      expect(rules[0].byDayOfMonth).toEqual([15, 31]);
      expect(rules[1].byMonthOfYear).toEqual([2, 4, 6, 9, 11]);
      expect(rules[1].byDayOfMonth).toEqual([-1]);

      const dateCond = dayConfig(
        '2024-01-01',
        [
          { value: 15, type: 'day' },
          { value: 31, type: 'day' },
        ],
        { endMode: 'after_n_occurrences', endOccurrences: 3 },
      );
      expect(getOccurrences(dateCond, '2023-12-31', 5)).toEqual([
        '2024-01-15',
        '2024-01-31',
        '2024-02-15',
      ]);
    });

    it('bounds the short-month fallback rule by the end date', () => {
      const dateCond = dayConfig(
        '2024-01-01',
        [
          { value: 30, type: 'day' },
          { value: 31, type: 'day' },
        ],
        { endMode: 'on_date', endDate: '2024-06-15' },
      );
      expect(getOccurrences(dateCond, '2023-12-31', 9)).toEqual([
        '2024-01-30',
        '2024-01-31',
        '2024-02-29',
        '2024-03-30',
        '2024-03-31',
        '2024-04-30',
        '2024-05-30',
        '2024-05-31',
      ]);
    });

    it('combines days 30 and 31 with a single clamped Feb occurrence', () => {
      const dateCond = dayConfig('2024-01-01', [
        { value: 30, type: 'day' },
        { value: 31, type: 'day' },
      ]);
      expect(getOccurrences(dateCond, '2023-12-31', 3)).toEqual([
        '2024-01-30',
        '2024-01-31',
        '2024-02-29',
      ]);
      expect(getOccurrences(dateCond, '2024-03-31', 1)).toEqual(['2024-04-30']);
    });

    it('keeps the last-day (-1) pattern unchanged', () => {
      const rules = recurConfigToRSchedule({
        frequency: 'monthly',
        start: '2023-01-31',
        patterns: [{ value: -1, type: 'day' }],
      }) as MonthlyRule[];
      expect(rules).toHaveLength(1);
      expect(rules[0].byDayOfMonth).toEqual([-1]);

      const nonLeap = dayConfig('2023-01-31', [{ value: -1, type: 'day' }]);
      expect(getOccurrences(nonLeap, '2023-01-30', 2)).toEqual([
        '2023-01-31',
        '2023-02-28',
      ]);

      const leap = dayConfig('2024-01-31', [{ value: -1, type: 'day' }]);
      expect(getOccurrences(leap, '2024-01-30', 2)).toEqual([
        '2024-01-31',
        '2024-02-29',
      ]);
    });

    it('unions day and weekday patterns without duplicates', () => {
      const dateCond = dayConfig('2024-01-29', [
        { value: 29, type: 'day' },
        { value: 1, type: 'FR' },
      ]);
      expect(getOccurrences(dateCond, '2024-01-28', 4)).toEqual([
        '2024-01-29',
        '2024-02-02',
        '2024-02-29',
        '2024-03-01',
      ]);
    });

    it('clamps the first occurrence when the schedule starts mid-month', () => {
      const dateCond = dayConfig('2025-02-15', [{ value: 30, type: 'day' }]);
      expect(getOccurrences(dateCond, '2025-02-14', 1)).toEqual(['2025-02-28']);
    });

    it('clamps day 31 on an every-other-month interval', () => {
      const dateCond = dayConfig('2023-12-31', [{ value: 31, type: 'day' }], {
        interval: 2,
      });
      expect(getOccurrences(dateCond, '2023-12-30', 3)).toEqual([
        '2023-12-31',
        '2024-02-29',
        '2024-04-30',
      ]);
    });

    it('does not add an unreachable fallback rule for day 30 on an every-other-month grid', () => {
      const dateCond = dayConfig('2026-09-30', [{ value: 30, type: 'day' }], {
        interval: 2,
      });
      expect(getOccurrences(dateCond, '2026-09-29', 4)).toEqual([
        '2026-09-30',
        '2026-11-30',
        '2027-01-30',
        '2027-03-30',
      ]);
    });

    it('keeps the Feb fallback when the interval grid visits February', () => {
      const dateCond = dayConfig('2027-02-28', [{ value: 30, type: 'day' }], {
        interval: 2,
      });
      expect(getOccurrences(dateCond, '2027-02-27', 3)).toEqual([
        '2027-02-28',
        '2027-04-30',
        '2027-06-30',
      ]);
    });

    it('clamps day 31 on an every-other-month grid anchored in October', () => {
      const dateCond = dayConfig('2026-10-31', [{ value: 31, type: 'day' }], {
        interval: 2,
      });
      expect(getOccurrences(dateCond, '2026-10-30', 4)).toEqual([
        '2026-10-31',
        '2026-12-31',
        '2027-02-28',
        '2027-04-30',
      ]);
    });

    it('reaches February through year wraparound on a wide interval grid', () => {
      const dateCond = dayConfig('2026-04-30', [{ value: 30, type: 'day' }], {
        interval: 10,
      });
      const dates = getOccurrences(dateCond, '2026-04-29', 4);
      expect(dates).toEqual([
        '2026-04-30',
        '2027-02-28',
        '2027-12-30',
        '2028-10-30',
      ]);
      expect(dates.filter(d => d === '2027-02-28')).toHaveLength(1);
    });

    it('deduplicates the leap-day occurrence shared by the primary and fallback rules', () => {
      const dateCond = dayConfig('2027-04-29', [{ value: 29, type: 'day' }], {
        interval: 10,
      });
      const dates = getOccurrences(dateCond, '2027-04-28', 3);
      expect(dates[0]).toBe('2027-04-29');
      expect(dates[1]).toBe('2028-02-29');
      expect(dates.filter(d => d === '2028-02-29')).toHaveLength(1);
    });

    it('clamps a bare monthly schedule starting on day 31', () => {
      const dateCond = dayConfig('2026-10-31', []);
      expect(getOccurrences(dateCond, '2026-10-30', 4)).toEqual([
        '2026-10-31',
        '2026-11-30',
        '2026-12-31',
        '2027-01-31',
      ]);
    });

    it('clamps a bare monthly schedule starting on day 30 without overshooting', () => {
      const dateCond = dayConfig('2024-01-30', []);
      const dates = getOccurrences(dateCond, '2024-01-29', 3);
      expect(dates).toEqual(['2024-01-30', '2024-02-29', '2024-03-30']);
      expect(dates).not.toContain('2024-03-31');
    });

    it('keeps the legacy path for a bare monthly schedule on day 28', () => {
      const dateCond = dayConfig('2023-02-28', []);
      expect(getOccurrences(dateCond, '2023-02-27', 3)).toEqual([
        '2023-02-28',
        '2023-03-28',
        '2023-04-28',
      ]);
    });

    it('clamps short months and keeps the exact count for a bare monthly schedule on day 30 with after_n_occurrences', () => {
      const dateCond = dayConfig('2024-01-30', [], {
        endMode: 'after_n_occurrences',
        endOccurrences: 3,
      });
      expect(getOccurrences(dateCond, '2024-01-29', 4)).toEqual([
        '2024-01-30',
        '2024-02-29',
        '2024-03-30',
      ]);
    });

    it('keeps the exact occurrence count for a bare monthly schedule on day 31 with after_n_occurrences', () => {
      const dateCond = dayConfig('2024-01-31', [], {
        endMode: 'after_n_occurrences',
        endOccurrences: 3,
      });
      expect(getOccurrences(dateCond, '2024-01-30', 4)).toEqual([
        '2024-01-31',
        '2024-02-29',
        '2024-03-31',
      ]);
    });

    describe('rule construction', () => {
      it('uses a single [31, -1] rule for day 31', () => {
        const rules = recurConfigToRSchedule({
          frequency: 'monthly',
          start: '2024-01-31',
          patterns: [{ value: 31, type: 'day' }],
        }) as MonthlyRule[];
        expect(rules).toHaveLength(1);
        expect(rules[0].byDayOfMonth).toEqual([31, -1]);
      });

      it('merges -1 with other day values into a single rule', () => {
        const with31 = recurConfigToRSchedule({
          frequency: 'monthly',
          start: '2024-01-31',
          patterns: [
            { value: -1, type: 'day' },
            { value: 31, type: 'day' },
          ],
        }) as MonthlyRule[];
        expect(with31).toHaveLength(1);
        expect(with31[0].byDayOfMonth).toEqual([-1, 31]);
        expect(with31[0].byMonthOfYear).toBeUndefined();

        const with15 = recurConfigToRSchedule({
          frequency: 'monthly',
          start: '2024-01-31',
          patterns: [
            { value: -1, type: 'day' },
            { value: 15, type: 'day' },
          ],
        }) as MonthlyRule[];
        expect(with15).toHaveLength(1);
        expect(with15[0].byDayOfMonth).toEqual([-1, 15]);
        expect(with15[0].byMonthOfYear).toBeUndefined();
      });

      it('keeps weekday-only patterns on the byDayOfWeek rule without derived days', () => {
        const config = {
          frequency: 'monthly',
          start: '2024-01-31',
          patterns: [{ value: 1, type: 'FR' }],
        } as RecurConfig;
        const rules = recurConfigToRSchedule(config) as MonthlyRule[];
        expect(rules).toHaveLength(1);
        expect(rules[0].byDayOfMonth).toBeUndefined();
        expect(rules[0].byMonthOfYear).toBeUndefined();
        expect(rules[0].byDayOfWeek).toEqual([['FR', 1]]);
        expect(hasShortMonthFallback(config)).toBe(false);
      });

      it('adds a short-month fallback rule for days >= 29', () => {
        const rules = recurConfigToRSchedule({
          frequency: 'monthly',
          start: '2024-01-01',
          patterns: [
            { value: 30, type: 'day' },
            { value: 31, type: 'day' },
          ],
        }) as MonthlyRule[];
        expect(rules).toHaveLength(2);
        expect(rules[0].byDayOfMonth).toEqual([30, 31]);
        expect(rules[1].byMonthOfYear).toEqual([2, 4, 6, 9, 11]);
        expect(rules[1].byDayOfMonth).toEqual([-1]);
      });

      it('omits the fallback rule when the interval grid never reaches a short month', () => {
        const rules = recurConfigToRSchedule({
          frequency: 'monthly',
          start: '2026-09-30',
          interval: 2,
          patterns: [{ value: 30, type: 'day' }],
        }) as MonthlyRule[];
        expect(rules).toHaveLength(1);
        expect(rules[0].byDayOfMonth).toEqual([30]);
        expect(rules[0].byMonthOfYear).toBeUndefined();
      });

      it('keeps the Feb fallback rule when the interval grid reaches February', () => {
        const rules = recurConfigToRSchedule({
          frequency: 'monthly',
          start: '2027-02-28',
          interval: 2,
          patterns: [{ value: 30, type: 'day' }],
        }) as MonthlyRule[];
        expect(rules).toHaveLength(2);
        expect(rules[1].byMonthOfYear).toEqual([2]);
        expect(rules[1].byDayOfMonth).toEqual([-1]);
      });

      it('keeps the Feb fallback for a wide interval whose grid wraps to February', () => {
        const rules = recurConfigToRSchedule({
          frequency: 'monthly',
          start: '2026-04-30',
          interval: 10,
          patterns: [{ value: 30, type: 'day' }],
        }) as MonthlyRule[];
        expect(rules).toHaveLength(2);
        expect(rules[1].byMonthOfYear).toEqual([2]);
        expect(rules[1].byDayOfMonth).toEqual([-1]);
      });

      it('keeps the Feb fallback when a 24-month grid is anchored in February', () => {
        const rules = recurConfigToRSchedule({
          frequency: 'monthly',
          start: '2027-02-28',
          interval: 24,
          patterns: [{ value: 30, type: 'day' }],
        }) as MonthlyRule[];
        expect(rules).toHaveLength(2);
        expect(rules[1].byMonthOfYear).toEqual([2]);
        expect(rules[1].byDayOfMonth).toEqual([-1]);
      });

      it('reports fallback reachability for the UI hint', () => {
        expect(
          hasShortMonthFallback({
            frequency: 'monthly',
            start: '2026-09-30',
            interval: 2,
            patterns: [{ value: 30, type: 'day' }],
          }),
        ).toBe(false);
        expect(
          hasShortMonthFallback({
            frequency: 'monthly',
            start: '2027-02-28',
            interval: 2,
            patterns: [{ value: 30, type: 'day' }],
          }),
        ).toBe(true);
        expect(
          hasShortMonthFallback({
            frequency: 'monthly',
            start: '2024-01-30',
            patterns: [{ value: 30, type: 'day' }],
          }),
        ).toBe(true);
        expect(
          hasShortMonthFallback({
            frequency: 'monthly',
            start: '2024-01-30',
            endMode: 'after_n_occurrences',
            endOccurrences: 5,
            patterns: [{ value: 30, type: 'day' }],
          }),
        ).toBe(true);
      });

      it('adds the short-month fallback rule for day 29 with after_n_occurrences', () => {
        const rules = recurConfigToRSchedule({
          frequency: 'monthly',
          start: '2024-01-29',
          endMode: 'after_n_occurrences',
          endOccurrences: 5,
          patterns: [{ value: 29, type: 'day' }],
        }) as MonthlyRule[];
        expect(rules).toHaveLength(2);
        expect(rules[0].byDayOfMonth).toEqual([29]);
        expect(rules[1].byMonthOfYear).toEqual([2]);
        expect(rules[1].byDayOfMonth).toEqual([-1]);
      });

      it('keeps day rules before weekday rules', () => {
        const rules = recurConfigToRSchedule({
          frequency: 'monthly',
          start: '2024-01-29',
          patterns: [
            { value: 1, type: 'FR' },
            { value: 15, type: 'day' },
          ],
        }) as MonthlyRule[];
        expect(rules).toHaveLength(2);
        expect(rules[0].byDayOfMonth).toEqual([15]);
        expect(rules[1].byDayOfWeek).toEqual([['FR', 1]]);
      });

      it('derives a clamped rule from the start date for a bare monthly schedule', () => {
        const rules = recurConfigToRSchedule({
          frequency: 'monthly',
          start: '2024-01-31',
          patterns: [],
        }) as MonthlyRule[];
        expect(rules).toHaveLength(1);
        expect(rules[0].byDayOfMonth).toEqual([31, -1]);
      });

      it('keeps the legacy base rule for a bare monthly schedule on day 28', () => {
        const rules = recurConfigToRSchedule({
          frequency: 'monthly',
          start: '2023-02-28',
          patterns: [],
        }) as MonthlyRule[];
        expect(rules).toHaveLength(1);
        expect(rules[0].byDayOfMonth).toBeUndefined();
        expect(rules[0].byMonthOfYear).toBeUndefined();
      });
    });

    it('clamps short months across a wide interval with the exact count', () => {
      const dateCond = dayConfig('2026-09-30', [{ value: 30, type: 'day' }], {
        interval: 5,
        endMode: 'after_n_occurrences',
        endOccurrences: 3,
      });
      expect(getOccurrences(dateCond, '2026-09-29', 4)).toEqual([
        '2026-09-30',
        '2027-02-28',
        '2027-07-30',
      ]);
    });

    it('counts a leap-day occurrence once in count mode', () => {
      const dateCond = dayConfig('2024-01-29', [{ value: 29, type: 'day' }], {
        endMode: 'after_n_occurrences',
        endOccurrences: 3,
      });
      expect(getOccurrences(dateCond, '2024-01-28', 4)).toEqual([
        '2024-01-29',
        '2024-02-29',
        '2024-03-29',
      ]);
    });
  });

  describe('yearly February 29 clamping', () => {
    type YearlyRule = {
      byMonthOfYear?: number[];
      byDayOfMonth?: number[];
    };

    function yearConfig(
      start: string,
      extra: Partial<RecurConfig> = {},
    ): { op: 'isapprox'; value: RecurConfig } {
      return {
        op: 'isapprox',
        value: { start, frequency: 'yearly', patterns: [], ...extra },
      };
    }

    function getOccurrences(
      dateCond: { op: 'isapprox'; value: RecurConfig },
      afterDate: string,
      count: number,
    ): string[] {
      const dates: string[] = [];
      let cursor = afterDate;
      for (let i = 0; i < count; i++) {
        const next = getNextDateAfter(dateCond, cursor);
        if (next == null) break;
        dates.push(next);
        cursor = next;
      }
      return dates;
    }

    it('falls back to Feb 28 in non-leap years', () => {
      const dateCond = yearConfig('2028-02-29');
      expect(getOccurrences(dateCond, '2028-02-28', 4)).toEqual([
        '2028-02-29',
        '2029-02-28',
        '2030-02-28',
        '2031-02-28',
      ]);
    });

    it('produces a single Feb 29 occurrence in a leap year', () => {
      const dateCond = yearConfig('2028-02-29');
      const dates = getOccurrences(dateCond, '2028-02-28', 4);
      expect(dates.filter(d => d === '2028-02-29')).toHaveLength(1);
    });

    it('keeps the every-other-year grid across skipped non-leap years', () => {
      const dateCond = yearConfig('2028-02-29', { interval: 2 });
      expect(getOccurrences(dateCond, '2028-02-28', 3)).toEqual([
        '2028-02-29',
        '2030-02-28',
        '2032-02-29',
      ]);
    });

    it('keeps the exact occurrence count with after_n_occurrences', () => {
      const dateCond = yearConfig('2028-02-29', {
        endMode: 'after_n_occurrences',
        endOccurrences: 3,
      });
      expect(getOccurrences(dateCond, '2028-02-28', 4)).toEqual([
        '2028-02-29',
        '2029-02-28',
        '2030-02-28',
      ]);
    });

    it('keeps the single-rule behavior for a non-Feb-29 start', () => {
      const rules = recurConfigToRSchedule({
        frequency: 'yearly',
        start: '2028-05-15',
        patterns: [],
      }) as YearlyRule[];
      expect(rules).toHaveLength(1);
      expect(rules[0].byMonthOfYear).toBeUndefined();
      expect(rules[0].byDayOfMonth).toBeUndefined();

      const dateCond = yearConfig('2028-05-15');
      expect(getOccurrences(dateCond, '2028-05-14', 3)).toEqual([
        '2028-05-15',
        '2029-05-15',
        '2030-05-15',
      ]);
    });

    it('keeps the single-rule behavior for a Feb 28 start', () => {
      const rules = recurConfigToRSchedule({
        frequency: 'yearly',
        start: '2028-02-28',
        patterns: [],
      }) as YearlyRule[];
      expect(rules).toHaveLength(1);
      expect(rules[0].byMonthOfYear).toBeUndefined();
      expect(rules[0].byDayOfMonth).toBeUndefined();

      const dateCond = yearConfig('2028-02-28');
      expect(getOccurrences(dateCond, '2028-02-27', 3)).toEqual([
        '2028-02-28',
        '2029-02-28',
        '2030-02-28',
      ]);
    });
  });

  describe('shared presets', () => {
    it('preset values and options align', () => {
      const valuesFromOptions = UPCOMING_LENGTH_PRESET_OPTIONS.map(
        o => o.value,
      );
      expect(valuesFromOptions).toEqual(
        UPCOMING_LENGTH_PRESET_VALUES as readonly string[],
      );
    });

    it('every preset has a label entry', () => {
      for (const v of UPCOMING_LENGTH_PRESET_VALUES) {
        expect(UPCOMING_LENGTH_PRESET_LABELS[v]).toBeDefined();
        expect(typeof UPCOMING_LENGTH_PRESET_LABELS[v]).toBe('string');
      }
    });

    it('isCustomUpcomingLength recognizes presets and custom values', () => {
      for (const v of UPCOMING_LENGTH_PRESET_VALUES) {
        expect(isCustomUpcomingLength(v)).toBe(false);
      }

      expect(isCustomUpcomingLength('1-day')).toBe(true);
      expect(isCustomUpcomingLength('2-week')).toBe(true);
      expect(isCustomUpcomingLength(null)).toBe(false);
      expect(isCustomUpcomingLength(undefined)).toBe(false);
    });
  });

  describe('getOccurrencesBetween', () => {
    it('returns every monthly occurrence within the range', () => {
      const dateCond = {
        op: 'is' as const,
        field: 'date' as const,
        value: {
          start: '2024-01-15',
          interval: 1,
          frequency: 'monthly' as const,
          patterns: [],
          skipWeekend: false,
          weekendSolveMode: 'before' as const,
          endMode: 'never' as const,
          endOccurrences: 1,
          endDate: '2099-01-01',
        },
      };
      const result = getOccurrencesBetween(
        dateCond,
        '2024-01-01',
        '2024-04-01',
      );
      expect(result).toEqual(['2024-01-15', '2024-02-15', '2024-03-15']);
    });

    it('returns an empty array when the single non-repeating date is outside the range', () => {
      const dateCond = {
        op: 'is' as const,
        field: 'date' as const,
        value: '2023-06-01',
      };
      expect(
        getOccurrencesBetween(dateCond, '2024-01-01', '2024-04-01'),
      ).toEqual([]);
    });

    it('returns the single date when a non-repeating date is inside the range', () => {
      const dateCond = {
        op: 'is' as const,
        field: 'date' as const,
        value: '2024-02-01',
      };
      expect(
        getOccurrencesBetween(dateCond, '2024-01-01', '2024-04-01'),
      ).toEqual(['2024-02-01']);
    });

    it('excludes an occurrence that falls exactly on the exclusive endDay', () => {
      const dateCond = {
        op: 'is' as const,
        field: 'date' as const,
        value: {
          start: '2024-01-15',
          interval: 1,
          frequency: 'monthly' as const,
          patterns: [],
          skipWeekend: false,
          weekendSolveMode: 'before' as const,
          endMode: 'never' as const,
          endOccurrences: 1,
          endDate: '2099-01-01',
        },
      };
      // The next occurrence after 2024-01-15 is 2024-02-15, which is used
      // as the (exclusive) endDay here, so it should not be included.
      const result = getOccurrencesBetween(
        dateCond,
        '2024-01-01',
        '2024-02-15',
      );
      expect(result).toEqual(['2024-01-15']);
    });

    it('returns an empty array without hanging when a recurring schedule ended before the range', () => {
      const dateCond = {
        op: 'isapprox' as const,
        field: 'date' as const,
        value: {
          start: '2016-01-25',
          interval: 1,
          frequency: 'monthly' as const,
          patterns: [],
          skipWeekend: false,
          weekendSolveMode: 'before' as const,
          endMode: 'on_date' as const,
          endOccurrences: 1,
          endDate: '2016-08-25',
        },
      };
      // getNextDate falls back to the schedule's last-ever occurrence
      // (2016-08-25) when asked for the next occurrence after the schedule
      // has ended. getOccurrencesBetween must recognize that stale fallback
      // date is behind the search cursor and stop, rather than looping
      // forever re-requesting the same date.
      const result = getOccurrencesBetween(
        dateCond,
        '2016-08-26',
        '2026-01-01',
      );
      expect(result).toEqual([]);
    });

    it('does not truncate occurrences when weekendSolveMode "before" shifts a date behind the search cursor', () => {
      // Weekly on Saturday, skipWeekend + weekendSolveMode: 'before' means
      // every occurrence is reported on the Friday before it. Querying with
      // startDay set to a raw Saturday occurrence means getNextDate's
      // adjusted result (the Friday before) lands *behind* the search
      // cursor even though the schedule hasn't ended and more occurrences
      // remain — this must not be mistaken for "the schedule ended".
      const dateCond = {
        op: 'isapprox' as const,
        field: 'date' as const,
        value: {
          start: '2020-12-05', // a Saturday
          interval: 1,
          frequency: 'weekly' as const,
          patterns: [],
          skipWeekend: true,
          weekendSolveMode: 'before' as const,
          endMode: 'never' as const,
          endOccurrences: 1,
          endDate: '2099-01-01',
        },
      };

      const result = getOccurrencesBetween(
        dateCond,
        '2020-12-05',
        '2020-12-26',
      );

      expect(result).toEqual(['2020-12-11', '2020-12-18', '2020-12-25']);
    });

    it('includes a raw occurrence landing exactly on the exclusive endDay when the weekend adjustment shifts it backward into range', () => {
      // Weekly on Saturday, skipWeekend + weekendSolveMode: 'before'.
      // Raw occurrences: 12/5, 12/12, 12/19, 12/26, ...
      // The raw occurrence on 2020-12-26 sits exactly on the (exclusive)
      // endDay, so a naive raw-range query would drop it. But its
      // weekend-adjusted date (2020-12-25, the Friday before) lands inside
      // [startDay, endDay) and must be included.
      const dateCond = {
        op: 'isapprox' as const,
        field: 'date' as const,
        value: {
          start: '2020-12-05',
          interval: 1,
          frequency: 'weekly' as const,
          patterns: [],
          skipWeekend: true,
          weekendSolveMode: 'before' as const,
          endMode: 'never' as const,
          endOccurrences: 1,
          endDate: '2099-01-01',
        },
      };

      const result = getOccurrencesBetween(
        dateCond,
        '2020-12-20',
        '2020-12-26',
      );

      expect(result).toEqual(['2020-12-25']);
    });

    it('excludes a raw occurrence landing exactly on startDay when the weekend adjustment shifts it backward out of range', () => {
      // Same schedule as above. The raw occurrence on 2020-12-19 sits
      // exactly on startDay, so a naive raw-range query would keep it. But
      // its weekend-adjusted date (2020-12-18, the Friday before) lands
      // before startDay and must be excluded.
      const dateCond = {
        op: 'isapprox' as const,
        field: 'date' as const,
        value: {
          start: '2020-12-05',
          interval: 1,
          frequency: 'weekly' as const,
          patterns: [],
          skipWeekend: true,
          weekendSolveMode: 'before' as const,
          endMode: 'never' as const,
          endOccurrences: 1,
          endDate: '2099-01-01',
        },
      };

      const result = getOccurrencesBetween(
        dateCond,
        '2020-12-19',
        '2020-12-26',
      );

      expect(result).toEqual(['2020-12-25']);
    });

    it('includes a raw occurrence landing before startDay when the weekend adjustment shifts it forward into range', () => {
      // Weekly on Saturday, skipWeekend + weekendSolveMode: 'after'.
      // Raw occurrences: 12/5, 12/12, 12/19, 12/26, ...
      // The raw occurrence on 2020-12-05 sits 2 days before startDay, so a
      // naive raw-range query would drop it. But its weekend-adjusted date
      // (2020-12-07, the Monday after) lands exactly on startDay and must
      // be included.
      const dateCond = {
        op: 'isapprox' as const,
        field: 'date' as const,
        value: {
          start: '2020-12-05',
          interval: 1,
          frequency: 'weekly' as const,
          patterns: [],
          skipWeekend: true,
          weekendSolveMode: 'after' as const,
          endMode: 'never' as const,
          endOccurrences: 1,
          endDate: '2099-01-01',
        },
      };

      const result = getOccurrencesBetween(
        dateCond,
        '2020-12-07',
        '2020-12-12',
      );

      expect(result).toEqual(['2020-12-07']);
    });

    it('excludes a raw occurrence landing before endDay when the weekend adjustment shifts it forward out of range', () => {
      // Same schedule as above. The raw occurrence on 2020-12-12 sits
      // before endDay, so a naive raw-range query would keep it. But its
      // weekend-adjusted date (2020-12-14, the Monday after) lands exactly
      // on the exclusive endDay and must be excluded.
      const dateCond = {
        op: 'isapprox' as const,
        field: 'date' as const,
        value: {
          start: '2020-12-05',
          interval: 1,
          frequency: 'weekly' as const,
          patterns: [],
          skipWeekend: true,
          weekendSolveMode: 'after' as const,
          endMode: 'never' as const,
          endOccurrences: 1,
          endDate: '2099-01-01',
        },
      };

      const result = getOccurrencesBetween(
        dateCond,
        '2020-12-05',
        '2020-12-14',
      );

      expect(result).toEqual(['2020-12-07']);
    });
  });
});
