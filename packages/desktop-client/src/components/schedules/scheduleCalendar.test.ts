import type { ScheduleStatuses } from '@actual-app/core/shared/schedules';
import type {
  RecurConfig,
  ScheduleEntity,
} from '@actual-app/core/types/models';

import {
  getCalendarWeeks,
  getScheduleCalendarEntries,
} from './scheduleCalendar';

function schedule(
  id: string,
  next_date: string,
  date: RecurConfig | string = next_date,
  completed = false,
) {
  return {
    id,
    next_date,
    completed,
    _conditions: [{ op: 'is', field: 'date', value: date }],
  } as ScheduleEntity;
}

function daysById(
  schedules: ScheduleEntity[],
  [startDay, endDay]: [string, string],
  statuses: ScheduleStatuses = new Map(),
) {
  const entries = getScheduleCalendarEntries(
    schedules,
    statuses,
    startDay,
    endDay,
  );
  return [...entries].flatMap(([day, dayEntries]) =>
    dayEntries.map(entry => `${day} ${entry.schedule.id} ${entry.status}`),
  );
}

const january: [string, string] = ['2026-01-01', '2026-01-31'];

describe('getCalendarWeeks', () => {
  it('pads the month to full weeks', () => {
    const weeks = getCalendarWeeks('2026-01');

    expect(weeks).toHaveLength(5);
    expect(weeks.every(week => week.length === 7)).toBe(true);
    expect(weeks[0][0]).toBe('2025-12-28');
    expect(weeks[4][6]).toBe('2026-01-31');
  });

  it('starts weeks on the chosen day', () => {
    const weeks = getCalendarWeeks('2026-01', '1');

    expect(weeks[0][0]).toBe('2025-12-29');
    expect(weeks[4][6]).toBe('2026-02-01');
  });

  it('adds no extra week when the month fits whole weeks', () => {
    expect(getCalendarWeeks('2026-02')).toHaveLength(4);
  });
});

describe('getScheduleCalendarEntries', () => {
  it('repeats a recurring schedule from its next date on', () => {
    const weekly = schedule('gym', '2026-01-12', {
      start: '2026-01-05',
      frequency: 'weekly',
    });

    expect(daysById([weekly], january, new Map([['gym', 'upcoming']]))).toEqual(
      [
        '2026-01-12 gym upcoming',
        '2026-01-19 gym scheduled',
        '2026-01-26 gym scheduled',
      ],
    );
  });

  it('shows later months of a recurring schedule', () => {
    const monthly = schedule('rent', '2026-01-31', {
      start: '2026-01-31',
      frequency: 'monthly',
    });

    expect(daysById([monthly], ['2026-02-01', '2026-02-28'])).toEqual([
      '2026-02-28 rent scheduled',
    ]);
  });

  it('includes both ends of the range', () => {
    expect(
      daysById(
        [schedule('first', '2026-01-01'), schedule('last', '2026-01-31')],
        january,
      ),
    ).toEqual(['2026-01-01 first scheduled', '2026-01-31 last scheduled']);
  });

  it('stops when the recurrence ends', () => {
    const loan = schedule('loan', '2026-01-02', {
      start: '2026-01-02',
      frequency: 'weekly',
      endMode: 'on_date',
      endDate: '2026-01-10',
    });

    expect(daysById([loan], january)).toEqual([
      '2026-01-02 loan scheduled',
      '2026-01-09 loan scheduled',
    ]);
  });

  it('uses the weekday a weekend occurrence moves to', () => {
    const payday = schedule('payday', '2026-01-02', {
      start: '2025-12-03',
      frequency: 'monthly',
      skipWeekend: true,
      weekendSolveMode: 'before',
    });

    expect(daysById([payday], january)).toEqual([
      '2026-01-02 payday scheduled',
    ]);
  });

  it('groups schedules that fall on the same day', () => {
    const entries = getScheduleCalendarEntries(
      [schedule('a', '2026-01-15'), schedule('b', '2026-01-15')],
      new Map(),
      ...january,
    );

    expect(entries.get('2026-01-15')?.map(e => e.schedule.id)).toEqual([
      'a',
      'b',
    ]);
  });

  it('leaves out completed schedules and other months', () => {
    expect(
      daysById(
        [
          schedule('done', '2026-01-15', '2026-01-15', true),
          schedule('later', '2026-02-15'),
        ],
        january,
      ),
    ).toEqual([]);
  });
});
