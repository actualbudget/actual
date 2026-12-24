import { getScheduleCategory } from '@actual-app/core/shared/schedules';
import type { ScheduleEntity } from '@actual-app/core/types/models';

import {
  DEFAULT_SCHEDULE_SORT,
  nextScheduleSort,
  parseScheduleSort,
  serializeScheduleSort,
  sortSchedules,
} from './scheduleSort';

function schedule(
  id: string,
  name: string | undefined,
  next_date: string,
  completed = false,
  _payee = 'landlord',
  _account = 'checking',
  category?: string,
) {
  return {
    id,
    name,
    next_date,
    completed,
    _payee,
    _account,
    _actions: category
      ? [{ op: 'set', field: 'category', value: category }]
      : [],
  } as ScheduleEntity;
}

const payeeNames = new Map([
  ['landlord', 'Landlord'],
  ['power', 'power co'],
  ['bank', 'Bank'],
]);
const accountNames = new Map([
  ['checking', 'Checking'],
  ['savings', 'savings'],
]);
const categoryNames = new Map([
  ['housing', 'Housing'],
  ['bills', 'bills'],
]);
const names = {
  payeeName: (id: string) => payeeNames.get(id),
  accountName: (id: string) => accountNames.get(id),
  categoryLabel: (s: ScheduleEntity) => {
    const id = getScheduleCategory(s._actions);
    return id ? categoryNames.get(id) : undefined;
  },
};

// Already in the backend's default order: not completed first, then by date.
const schedules = [
  schedule(
    'rent',
    'Rent',
    '2026-01-01',
    false,
    'landlord',
    'checking',
    'housing',
  ),
  schedule('unnamed', undefined, '2026-01-02', false, 'power', 'savings'),
  schedule(
    'bill-10',
    'bill 10',
    '2026-01-03',
    false,
    'bank',
    'checking',
    'bills',
  ),
  schedule('bill-2', 'Bill 2', '2026-01-04', false, 'no-payee', 'savings'),
  schedule('rent-2', 'rent', '2026-01-05'),
  schedule('old', 'Archive', '2025-12-01', true, 'bank', 'savings'),
];

const ids = (list: readonly ScheduleEntity[]) => list.map(s => s.id);

describe('parseScheduleSort', () => {
  it('reads a stored sort', () => {
    expect(parseScheduleSort('name:desc')).toEqual({
      column: 'name',
      direction: 'desc',
    });
    expect(parseScheduleSort('account:asc')).toEqual({
      column: 'account',
      direction: 'asc',
    });
  });

  it('falls back to the default for a missing or unknown value', () => {
    expect(parseScheduleSort(undefined)).toEqual(DEFAULT_SCHEDULE_SORT);
    expect(parseScheduleSort('amount:asc')).toEqual(DEFAULT_SCHEDULE_SORT);
    expect(parseScheduleSort('name')).toEqual(DEFAULT_SCHEDULE_SORT);
  });

  it('round-trips with serializeScheduleSort', () => {
    const sort = { column: 'date', direction: 'desc' } as const;
    expect(parseScheduleSort(serializeScheduleSort(sort))).toEqual(sort);
  });
});

describe('nextScheduleSort', () => {
  it('sorts a new column ascending, then flips it on each click', () => {
    let sort = nextScheduleSort(DEFAULT_SCHEDULE_SORT, 'name');
    expect(sort).toEqual({ column: 'name', direction: 'asc' });
    sort = nextScheduleSort(sort, 'name');
    expect(sort).toEqual({ column: 'name', direction: 'desc' });
    expect(nextScheduleSort(sort, 'name')).toEqual({
      column: 'name',
      direction: 'asc',
    });
  });

  it('toggles the date column between ascending and descending', () => {
    const sort = nextScheduleSort(DEFAULT_SCHEDULE_SORT, 'date');
    expect(sort).toEqual({ column: 'date', direction: 'desc' });
    expect(nextScheduleSort(sort, 'date')).toEqual(DEFAULT_SCHEDULE_SORT);
  });

  it('starts another column ascending', () => {
    expect(
      nextScheduleSort({ column: 'name', direction: 'desc' }, 'date'),
    ).toEqual({ column: 'date', direction: 'asc' });
  });
});

describe('sortSchedules', () => {
  it('keeps the default order as it is', () => {
    expect(sortSchedules(schedules, DEFAULT_SCHEDULE_SORT, names)).toBe(
      schedules,
    );
  });

  it('sorts by name ignoring case, with numbers in natural order', () => {
    expect(
      ids(
        sortSchedules(schedules, { column: 'name', direction: 'asc' }, names),
      ),
    ).toEqual(['bill-2', 'bill-10', 'rent', 'rent-2', 'unnamed', 'old']);
  });

  it('sorts by name descending, keeping unnamed and completed last', () => {
    expect(
      ids(
        sortSchedules(schedules, { column: 'name', direction: 'desc' }, names),
      ),
    ).toEqual(['rent', 'rent-2', 'bill-10', 'bill-2', 'unnamed', 'old']);
  });

  it('sorts by next date descending, keeping completed last', () => {
    expect(
      ids(
        sortSchedules(schedules, { column: 'date', direction: 'desc' }, names),
      ),
    ).toEqual(['rent-2', 'bill-2', 'bill-10', 'unnamed', 'rent', 'old']);
  });

  it('sorts by payee name, with schedules without a payee last', () => {
    expect(
      ids(
        sortSchedules(schedules, { column: 'payee', direction: 'asc' }, names),
      ),
    ).toEqual(['bill-10', 'rent', 'rent-2', 'unnamed', 'bill-2', 'old']);
  });

  it('sorts by account name descending, ignoring case', () => {
    expect(
      ids(
        sortSchedules(
          schedules,
          { column: 'account', direction: 'desc' },
          names,
        ),
      ),
    ).toEqual(['unnamed', 'bill-2', 'rent', 'bill-10', 'rent-2', 'old']);
  });

  it('sorts by category name, with schedules without a category last', () => {
    expect(
      ids(
        sortSchedules(
          schedules,
          { column: 'category', direction: 'asc' },
          names,
        ),
      ),
    ).toEqual(['bill-10', 'rent', 'unnamed', 'bill-2', 'rent-2', 'old']);
  });
});
