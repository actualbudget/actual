import { getHolidayRegions } from './holiday-regions';
import { isBankHoliday } from './holidays';

describe('isBankHoliday', () => {
  // Timaru replaces Canterbury's anniversary day with its own.
  it.each([
    ['2027-11-12', true, false],
    ['2027-09-27', false, true],
  ])('combines the selected calendars on %s', (day, canterbury, timaru) => {
    expect(isBankHoliday(day, ['NZ-CAN'])).toBe(canterbury);
    expect(isBankHoliday(day, ['NZ-CAN-TIMARU'])).toBe(timaru);
    expect(isBankHoliday(day, ['NZ-CAN', 'NZ-CAN-TIMARU'])).toBe(true);
  });

  it.each([
    // Include every day of a multi-day holiday, but neither adjacent day.
    ['AE', '2026-03-19', false],
    ['AE', '2026-03-20', true],
    ['AE', '2026-03-21', true],
    ['AE', '2026-03-22', true],
    ['AE', '2026-03-23', false],
    // The clock change makes this a single 25-hour holiday.
    ['AT', '2025-10-26', true],
    ['AT', '2025-10-27', false],
    // Observances, partial days and unknown regions do not close banks.
    ['US', '2026-02-14', false],
    ['AT', '2026-12-24', false],
    ['XX', '2026-12-25', false],
    // The table starts in 2020.
    ['US', '2019-12-25', false],
    ['US', '2020-12-25', true],
    // The equinox and solstice use a fixed offset and a named zone respectively.
    ['JP', '2027-03-21', true],
    ['CL', '2024-06-20', true],
  ])('checks %s on %s', (region, day, expected) => {
    expect(isBankHoliday(day, [region])).toBe(expected);
  });
});

describe('getHolidayRegions', () => {
  it.each([
    ['BR', 'Brazil'],
    ['BR-RJ', 'Brazil, Rio de Janeiro'],
    ['BR-RJ-RJ', 'Brazil, Rio de Janeiro, Rio de Janeiro'],
  ])('names %s by its full path', (id, name) => {
    expect(getHolidayRegions('en')).toContainEqual({ id, name });
  });
});
