import { useTranslation } from 'react-i18next';

import { getHolidayRegions } from '@actual-app/core/shared/holiday-regions';
import type { HolidayRegion } from '@actual-app/core/shared/holiday-regions';
import { getNormalisedString } from '@actual-app/core/shared/normalisation';
import { partition } from 'es-toolkit/array';

import { Autocomplete } from '#components/autocomplete/Autocomplete';
import { useLanguage } from '#hooks/useLocale';

type HolidayRegionSelectProps = {
  value: string[];
  onChange: (regions: string[]) => void;
};

export function HolidayRegionSelect({
  value,
  onChange,
}: HolidayRegionSelectProps) {
  const { t } = useTranslation();
  const regions = getHolidayRegions(useLanguage());

  const isWithin = (region: string, parent: string) =>
    region.startsWith(`${parent}-`);

  // Choosing a state narrows its country down, so it replaces the country. A
  // country added next to one of its states stays: some states leave out
  // national holidays that banks observe, such as Columbus Day in California.
  function onSelect(ids: string[]) {
    const added = ids.find(id => !value.includes(id));
    onChange(
      ids.filter(
        id =>
          !added ||
          !isWithin(added, id) ||
          value.some(region => isWithin(region, id)),
      ),
    );
  }

  // The states of a chosen country lead the list, ready to narrow it down
  const [narrower, others] = partition(regions, ({ id }) =>
    value.some(region => isWithin(id, region)),
  );
  const suggestions = [...narrower, ...others];

  return (
    <Autocomplete<HolidayRegion>
      type="multi"
      strict
      closeOnSelect
      value={value}
      suggestions={suggestions}
      filterSuggestions={filterRegions}
      onSelect={onSelect}
      inputProps={{
        'aria-label': t('Bank holiday regions'),
        placeholder: value.length ? '' : t('Country, state or region'),
      }}
    />
  );
}

/** Matches codes such as `US` or `US-TX`, then names. Exact matches lead. */
function filterRegions(regions: HolidayRegion[], search: string) {
  const query = getNormalisedString(search);
  if (!query) {
    return regions;
  }
  const exact: HolidayRegion[] = [];
  const byCode: HolidayRegion[] = [];
  const byName: HolidayRegion[] = [];
  for (const region of regions) {
    const id = region.id.toLowerCase();
    const name = getNormalisedString(region.name);
    if (id === query || name === query) {
      exact.push(region);
    } else if (id.startsWith(query)) {
      byCode.push(region);
    } else if (name.includes(query)) {
      byName.push(region);
    }
  }
  return [...exact, ...byCode, ...byName];
}
