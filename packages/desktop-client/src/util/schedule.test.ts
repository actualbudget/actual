import type { ScheduleEntity } from '@actual-app/core/types/models';
import { enUS } from 'date-fns/locale';
import i18next from 'i18next';

import { getRecurringDescription, getSkipScheduleLabel } from './schedule';

// getRecurringDescription uses the full English sentence as the translation
// key, so with no resources i18next echoes the key back with interpolation
// applied — which is exactly what these assertions expect.
void i18next.init({
  lng: 'en',
  interpolation: {
    escapeValue: false,
  },
});

describe('getRecurringDescription', () => {
  it('describes weekly interval', () => {
    expect(
      getRecurringDescription(
        { start: '2021-05-17', frequency: 'weekly' },
        'MM/dd/yyyy',
        enUS,
      ),
    ).toBe('Every week on Monday');

    expect(
      getRecurringDescription(
        {
          start: '2021-05-17',
          frequency: 'weekly',
          interval: 2,
        },
        'MM/dd/yyyy',
        enUS,
      ),
    ).toBe('Every 2 weeks on Monday');
  });

  it('describes monthly interval', () => {
    expect(
      getRecurringDescription(
        { start: '2021-04-25', frequency: 'monthly' },
        'MM/dd/yyyy',
        enUS,
      ),
    ).toBe('Every month on the 25th');

    expect(
      getRecurringDescription(
        {
          start: '2021-04-25',
          frequency: 'monthly',
          interval: 2,
        },
        'MM/dd/yyyy',
        enUS,
      ),
    ).toBe('Every 2 months on the 25th');

    expect(
      getRecurringDescription(
        {
          start: '2021-04-25',
          frequency: 'monthly',
          patterns: [{ type: 'day', value: 25 }],
        },
        'MM/dd/yyyy',
        enUS,
      ),
    ).toBe('Every month on the 25th');

    expect(
      getRecurringDescription(
        {
          start: '2021-04-25',
          frequency: 'monthly',
          interval: 2,
          patterns: [{ type: 'day', value: 25 }],
        },
        'MM/dd/yyyy',
        enUS,
      ),
    ).toBe('Every 2 months on the 25th');

    // Last day should work
    expect(
      getRecurringDescription(
        {
          start: '2021-04-25',
          frequency: 'monthly',
          patterns: [{ type: 'day', value: 31 }],
        },
        'MM/dd/yyyy',
        enUS,
      ),
    ).toBe('Every month on the 31st');

    // -1 should work, representing the last day
    expect(
      getRecurringDescription(
        {
          start: '2021-04-25',
          frequency: 'monthly',
          patterns: [{ type: 'day', value: -1 }],
        },
        'MM/dd/yyyy',
        enUS,
      ),
    ).toBe('Every month on the last day');

    // Day names should work
    expect(
      getRecurringDescription(
        {
          start: '2021-04-25',
          frequency: 'monthly',
          patterns: [{ type: 'FR', value: 2 }],
        },
        'MM/dd/yyyy',
        enUS,
      ),
    ).toBe('Every month on the 2nd Friday');

    expect(
      getRecurringDescription(
        {
          start: '2021-04-25',
          frequency: 'monthly',
          patterns: [{ type: 'FR', value: -1 }],
        },
        'MM/dd/yyyy',
        enUS,
      ),
    ).toBe('Every month on the last Friday');
  });

  it('describes monthly interval with multiple days', () => {
    // Note how order doesn't matter - the day should be sorted
    expect(
      getRecurringDescription(
        {
          start: '2021-04-25',
          frequency: 'monthly',
          patterns: [
            { type: 'day', value: 15 },
            { type: 'day', value: 3 },
            { type: 'day', value: 20 },
          ],
        },
        'MM/dd/yyyy',
        enUS,
      ),
    ).toBe('Every month on the 3rd, 15th, and 20th');

    expect(
      getRecurringDescription(
        {
          start: '2021-04-25',
          frequency: 'monthly',
          patterns: [
            { type: 'day', value: 3 },
            { type: 'day', value: -1 },
            { type: 'day', value: 20 },
          ],
        },
        'MM/dd/yyyy',
        enUS,
      ),
    ).toBe('Every month on the 3rd, 20th, and last day');

    // Mix days and day names
    expect(
      getRecurringDescription(
        {
          start: '2021-04-25',
          frequency: 'monthly',
          patterns: [
            { type: 'day', value: 3 },
            { type: 'day', value: -1 },
            { type: 'FR', value: 2 },
          ],
        },
        'MM/dd/yyyy',
        enUS,
      ),
    ).toBe('Every month on the 2nd Friday, 3rd, and last day');

    // When there is a mixture of types, day names should always come first
    expect(
      getRecurringDescription(
        {
          start: '2021-04-25',
          frequency: 'monthly',
          patterns: [
            { type: 'SA', value: 1 },
            { type: 'day', value: 2 },
            { type: 'FR', value: 3 },
            { type: 'day', value: 10 },
          ],
        },
        'MM/dd/yyyy',
        enUS,
      ),
    ).toBe('Every month on the 1st Saturday, 3rd Friday, 2nd, and 10th');
  });

  it('describes yearly interval', () => {
    expect(
      getRecurringDescription(
        { start: '2021-05-17', frequency: 'yearly' },
        'MM/dd/yyyy',
        enUS,
      ),
    ).toBe('Every year on May 17th');

    expect(
      getRecurringDescription(
        {
          start: '2021-05-17',
          frequency: 'yearly',
          interval: 2,
        },
        'MM/dd/yyyy',
        enUS,
      ),
    ).toBe('Every 2 years on May 17th');
  });

  it('describes intervals with limited occurrences', () => {
    expect(
      getRecurringDescription(
        {
          start: '2021-05-17',
          frequency: 'weekly',
          interval: 2,
          endMode: 'after_n_occurrences',
          endOccurrences: 2,
        },
        'MM/dd/yyyy',
        enUS,
      ),
    ).toBe('Every 2 weeks on Monday, 2 times');

    expect(
      getRecurringDescription(
        {
          start: '2021-05-17',
          frequency: 'weekly',
          interval: 2,
          endMode: 'after_n_occurrences',
          endOccurrences: 1,
        },
        'MM/dd/yyyy',
        enUS,
      ),
    ).toBe('Every 2 weeks on Monday, once');

    expect(
      getRecurringDescription(
        {
          start: '2021-05-17',
          frequency: 'monthly',
          interval: 2,
          endMode: 'after_n_occurrences',
          endOccurrences: 2,
        },
        'MM/dd/yyyy',
        enUS,
      ),
    ).toBe('Every 2 months on the 17th, 2 times');

    expect(
      getRecurringDescription(
        {
          start: '2021-05-17',
          frequency: 'yearly',
          interval: 2,
          endMode: 'after_n_occurrences',
          endOccurrences: 2,
        },
        'MM/dd/yyyy',
        enUS,
      ),
    ).toBe('Every 2 years on May 17th, 2 times');
  });

  it('describes intervals with an end date', () => {
    expect(
      getRecurringDescription(
        {
          start: '2021-05-17',
          frequency: 'weekly',
          interval: 2,
          endMode: 'on_date',
          endDate: '2021-06-01',
        },
        'MM/dd/yyyy',
        enUS,
      ),
    ).toBe('Every 2 weeks on Monday, until 06/01/2021');

    expect(
      getRecurringDescription(
        {
          start: '2021-05-17',
          frequency: 'monthly',
          interval: 2,
          endMode: 'on_date',
          endDate: '2021-06-01',
        },
        'yyyy-MM-dd',
        enUS,
      ),
    ).toBe('Every 2 months on the 17th, until 2021-06-01');
  });

  it.each([
    [false, [], 'Every week on Monday'],
    [true, undefined, 'Every week on Monday (before weekend)'],
    [false, ['US-TX'], 'Every week on Monday (before bank holiday)'],
    [true, ['US-TX'], 'Every week on Monday (before weekend or bank holiday)'],
  ])(
    'describes skipWeekend=%s and holidayRegions=%j',
    (skipWeekend, holidayRegions, expected) => {
      expect(
        getRecurringDescription(
          {
            start: '2021-05-17',
            frequency: 'weekly',
            skipWeekend,
            holidayRegions,
          },
          'MM/dd/yyyy',
          enUS,
        ),
      ).toBe(expected);
    },
  );

  it('combines the end mode and weekend annotations', () => {
    expect(
      getRecurringDescription(
        {
          start: '2021-05-17',
          frequency: 'weekly',
          interval: 2,
          endMode: 'after_n_occurrences',
          endOccurrences: 2,
          skipWeekend: true,
          weekendSolveMode: 'before',
        },
        'MM/dd/yyyy',
        enUS,
      ),
    ).toBe('Every 2 weeks on Monday, 2 times (before weekend)');
  });
});

describe('getSkipScheduleLabel', () => {
  const schedule: ScheduleEntity = {
    id: 'schedule-1',
    rule: 'rule-1',
    next_date: '2026-12-01',
    completed: false,
    posts_transaction: false,
    tombstone: false,
    _payee: 'payee-1',
    _account: 'account-1',
    _amount: -1000,
    _amountOp: 'is',
    _date: { start: '2026-12-01', frequency: 'weekly' },
    _conditions: [],
    _actions: [],
  };

  function getLabel(selectedIds: string[], status: string) {
    return getSkipScheduleLabel(
      selectedIds,
      [schedule],
      new Map([[schedule.id, status]]),
    );
  }

  it('says that the selected date is the one that gets skipped', () => {
    expect(getLabel(['preview/schedule-1/2026-12-01'], 'missed')).toBe(
      'Skip this scheduled date',
    );
  });

  it('points to the missed date when a later date is selected', () => {
    expect(getLabel(['preview/schedule-1/2026-12-08'], 'missed')).toBe(
      'Skip first missed scheduled date',
    );
  });

  it('points to the next date when a later upcoming date is selected', () => {
    expect(getLabel(['preview/schedule-1/2026-12-08'], 'upcoming')).toBe(
      'Skip next scheduled date',
    );
  });

  it('says that several dates are skipped when several are selected', () => {
    expect(
      getLabel(
        ['preview/schedule-1/2026-12-01', 'preview/schedule-1/2026-12-08'],
        'missed',
      ),
    ).toBe('Skip next scheduled dates');
  });
});
