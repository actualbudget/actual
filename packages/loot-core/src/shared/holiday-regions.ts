import { groupBy } from 'es-toolkit/array';

import { holidayRegionNames } from './holiday-region-names';
import { memoizeOne } from './memoize';

export type HolidayRegion = {
  /** Country, state and region codes, e.g. `US`, `US-TX` or `US-LA-NO` */
  id: string;
  /** Names from the country down, e.g. `United States, Texas` */
  name: string;
};

function getName(id: string, language: string): string {
  const names = holidayRegionNames[id];
  return typeof names === 'string'
    ? names
    : (names[language] ??
        names[language.split('-')[0]] ??
        Object.values(names)[0]);
}

/** Every region with known holidays, each country followed by its states. */
export const getHolidayRegions = memoizeOne(
  (language: string): HolidayRegion[] => {
    const countryNames = new Intl.DisplayNames([language], {
      type: 'region',
      fallback: 'none',
    });
    const idsByParent = groupBy(Object.keys(holidayRegionNames), id =>
      id.slice(0, Math.max(id.lastIndexOf('-'), 0)),
    );

    const getRegionsWithin = (
      parent: string,
      parentName: string,
    ): HolidayRegion[] =>
      (idsByParent[parent] ?? [])
        .map(id => ({
          id,
          name:
            (parent ? undefined : countryNames.of(id)) ?? getName(id, language),
        }))
        .sort((a, b) => a.name.localeCompare(b.name, language))
        .flatMap(({ id, name }) => {
          const fullName = parent ? `${parentName}, ${name}` : name;
          return [{ id, name: fullName }, ...getRegionsWithin(id, fullName)];
        });

    return getRegionsWithin('', '');
  },
);
