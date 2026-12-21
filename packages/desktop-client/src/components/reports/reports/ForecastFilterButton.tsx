import { View } from '@actual-app/components/view';

import { FilterButton } from '#components/filters/FiltersMenu';

import type { ForecastFilterChange } from './forecastFilterUpdate';

/**
 * Filter button for the line editor, shifted left by the bare button padding
 * so its icon lines up with the labels above and below it.
 */
export function ForecastFilterButton({
  onApply,
}: {
  onApply: (filter: ForecastFilterChange) => void;
}) {
  return (
    <View style={{ marginLeft: -5, alignItems: 'flex-start' }}>
      <FilterButton compact={false} hover={false} onApply={onApply} />
    </View>
  );
}
