// Actual only needs to know which days are public or bank holidays, so builds
// leave out the holiday names and the other kinds of days that make up two
// thirds of the date-holidays data.
const CLOSED_TYPES = ['public', 'bank', undefined];

function trimPlace(place, { isCountry, keepAllTypes }) {
  const { days, states, regions, zones, ...rest } = place;
  const trimmed = { ...rest };

  if (zones) {
    // The library only reads the first one
    trimmed.zones = zones.slice(0, 1);
  }
  if (days) {
    trimmed.days = Object.fromEntries(
      Object.entries(days).flatMap(([rule, day]) => {
        if (day === false) {
          return [[rule, false]];
        }
        if (!keepAllTypes && !CLOSED_TYPES.includes(day.type)) {
          // It may replace a holiday of the country or a referenced place
          return isCountry && !place._days ? [] : [[rule, false]];
        }
        const { name: _n, _name, note: _note, ...options } = day;
        // The library drops a second holiday with the same name and start, so
        // the name has to tell apart holidays of different lengths.
        return [[rule, { ...options, name: rule.match(/P\d+D/)?.[0] ?? '' }]];
      }),
    );
  }
  for (const [key, places] of Object.entries({ states, regions })) {
    if (places) {
      trimmed[key] = trimPlaces(places, () => ({ keepAllTypes }));
    }
  }
  return trimmed;
}

function trimPlaces(places, getOptions) {
  return Object.fromEntries(
    Object.entries(places).map(([code, place]) => [
      code,
      trimPlace(place, getOptions(place)),
    ]),
  );
}

export function trimHolidayData({ names: _names, holidays, ...rest }) {
  return {
    ...rest,
    holidays: trimPlaces(holidays, country => ({
      isCountry: true,
      // Such a rule moves a holiday that falls on a day of another type
      keepAllTypes: / is (observance|optional|school) holiday/.test(
        JSON.stringify(country),
      ),
    })),
  };
}

/** Vite plugin that bundles only the holiday data Actual uses. */
export function trimHolidays() {
  return {
    name: 'trim-holidays',
    async transform(_code, id) {
      if (!/\/date-holidays\/(src|lib)\/data\.c?js$/.test(id)) {
        return undefined;
      }
      const { data } = await import('date-holidays/data');
      return {
        code: `export const data = ${JSON.stringify(trimHolidayData(data))};`,
        map: { mappings: '' },
      };
    },
  };
}
