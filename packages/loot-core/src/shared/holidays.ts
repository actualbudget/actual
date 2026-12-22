import Holidays from 'date-holidays-parser';
import type { HolidaysOptions } from 'date-holidays-parser';
import { plugins } from 'date-holidays-parser/plugins';
import { data } from 'date-holidays/data';

import { memoizeOne } from './memoize';

// The library defaults to `Temporal`, which Safari lacks.
const timezoneAdapter = {
  // Only whole days matter here, and reading the local time as UTC keeps every
  // day 24 hours long across daylight saving changes.
  toTimezone: (dateTime: string) => new Date(dateTime.replace(' ', 'T') + 'Z'),
  fromTimezone(date: Date, timezone: string) {
    // Not every supported browser accepts '+09:00' as an Intl time zone.
    const offset = /^([+-])(\d{2}):(\d{2})$/.exec(timezone);
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: offset ? 'UTC' : timezone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    }).formatToParts(
      offset
        ? date.getTime() +
            Number(`${offset[1]}1`) *
              (Number(offset[2]) * 60 + Number(offset[3])) *
              60_000
        : date,
    );
    const get = (type: Intl.DateTimeFormatPartTypes) =>
      Number(parts.find(part => part.type === type)?.value);
    return {
      year: get('year'),
      month: get('month'),
      day: get('day'),
      hour: get('hour'),
      minute: get('minute'),
      second: get('second'),
    };
  },
} satisfies HolidaysOptions['timezoneAdapter'];

const DAY_MS = 24 * 60 * 60 * 1000;

const holidayDaysCache = new Map<string, Set<string>>();

function getHolidayDays(region: string, year: number): Set<string> {
  const cacheKey = `${region}/${year}`;
  let days = holidayDaysCache.get(cacheKey);
  if (!days) {
    days = new Set();
    const holidays = new Holidays(data, region, {
      plugins,
      timezoneAdapter,
    });
    // A holiday of several days can start in the previous year
    for (const { date, start, end, type } of [
      ...holidays.getHolidays(year - 1),
      ...holidays.getHolidays(year),
    ]) {
      // Banks still open on a day that only turns into a holiday at noon
      const isWholeDay = date.slice(11, 19) === '00:00:00';
      if ((type !== 'public' && type !== 'bank') || !isWholeDay) {
        continue;
      }
      const firstDay = Date.parse(date.slice(0, 10));
      const length = Math.round((end.getTime() - start.getTime()) / DAY_MS);
      for (let i = 0; i < length; i++) {
        days.add(new Date(firstDay + i * DAY_MS).toISOString().slice(0, 10));
      }
    }
    holidayDaysCache.set(cacheKey, days);
  }
  return days;
}

/** Whether `day` (`YYYY-MM-DD`) is a holiday in any of the regions. */
export function isBankHoliday(day: string, regions: string[]): boolean {
  const year = Number(day.slice(0, 4));
  return regions.some(region => getHolidayDays(region, year).has(day));
}

export type HolidayRegion = {
  /** Country, state and region codes, e.g. `US`, `US-TX` or `US-LA-NO` */
  id: string;
  /** Names from the country down, e.g. `United States, Texas` */
  name: string;
};

/** Every region with known holidays, each country followed by its states. */
export const getHolidayRegions = memoizeOne(
  (language: string): HolidayRegion[] => {
    const holidays = new Holidays(data);
    const countryNames = new Intl.DisplayNames([language], {
      type: 'region',
      fallback: 'none',
    });
    // The library types its code to name maps as a bare Object
    const byName = (names: object | undefined): [string, string][] =>
      Object.entries<string>({ ...names }).sort(([, a], [, b]) =>
        a.localeCompare(b, language),
      );

    const countries = Object.fromEntries(
      byName(holidays.getCountries(language)).map(([code, name]) => [
        code,
        countryNames.of(code) ?? name,
      ]),
    );

    return byName(countries).flatMap(([country, countryName]) => [
      { id: country, name: countryName },
      ...byName(holidays.getStates(country, language)).flatMap(
        ([state, stateName]) => [
          { id: `${country}-${state}`, name: `${countryName}, ${stateName}` },
          ...byName(holidays.getRegions(country, state, language)).map(
            ([region, regionName]) => ({
              id: `${country}-${state}-${region}`,
              name: `${countryName}, ${stateName}, ${regionName}`,
            }),
          ),
        ],
      ),
    ]);
  },
);
