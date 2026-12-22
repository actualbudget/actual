import { FIRST_YEAR, holidayDates } from './holiday-dates';

function isClosed(day: string, region: string): boolean {
  const [year, month, date] = day.split('-');
  const codes = region.split('-');
  let closed = false;
  // Each level only lists the days that differ from the level above
  for (let level = 1; level <= codes.length; level++) {
    const groups = holidayDates[codes.slice(0, level).join('-')]?.split(' ');
    const group = groups?.find(group =>
      group
        .split(':')[1]
        .match(/.{4}/g)
        ?.includes(month + date),
    );
    if (group) {
      const years = parseInt(group, 36);
      const isListed = (years / 2 ** (Number(year) - FIRST_YEAR)) & 1;
      closed = isListed ? !closed : closed;
    }
  }
  return closed;
}

/**
 * Whether `day` (`YYYY-MM-DD`) is a holiday in any of the regions. No day is
 * one outside the years that `yarn generate:holidays` covers.
 */
export function isBankHoliday(day: string, regions: string[]): boolean {
  return regions.some(region => isClosed(day, region.toUpperCase()));
}
