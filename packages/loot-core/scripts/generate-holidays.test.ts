import { getHolidayRegions } from '#shared/holiday-regions';
import { isBankHoliday } from '#shared/holidays';

import { getClosedDays } from './generate-holidays.mts';

// If this fails after a date-holidays update, run `yarn generate:holidays`
it('has the same holidays as date-holidays in every region', () => {
  const days = Array.from({ length: 365 }, (_, i) =>
    new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10),
  );
  for (const { id } of getHolidayRegions('en')) {
    const closedDays = getClosedDays(id, 2026, 2026);
    expect([id, ...days.filter(day => isBankHoliday(day, [id]))]).toEqual([
      id,
      ...days.filter(day => closedDays.has(day)),
    ]);
  }
}, 20_000);
