import type { ReactNode } from 'react';

import { Text } from '@actual-app/components/text';
import { View } from '@actual-app/components/view';
import type { CategoryPocketsMonth } from '@actual-app/core/server/budget/pocket-readers';
import type { CategoryEntity } from '@actual-app/core/types/models';

import type { Columns } from '#components/mobile/budget/AmountColumns';
import {
  childRowStyle,
  labelStyle,
  PocketSlotRow,
} from '#components/mobile/budget/PocketSlotRow';
import { usePocketBacking } from '#hooks/useCategoryPockets';
import { useLocalPref } from '#hooks/useLocalPref';
import { useSyncedPref } from '#hooks/useSyncedPref';

/**
 * The base slot (editable budget-currency cells) and each currency slot of
 * a category with pockets. A currency slot opens its details and actions.
 */
export function PocketSlotRows({
  category,
  month,
  entry,
  baseCells,
  ...columns
}: Columns & {
  category: CategoryEntity;
  month: string;
  entry: CategoryPocketsMonth;
  baseCells: ReactNode;
}) {
  const [budgetCurrency = ''] = useSyncedPref('defaultCurrencyCode');
  const [showHidden = false] = useLocalPref('budget.showHiddenCategories');
  const backing = usePocketBacking(month);
  return (
    <>
      {/* A reader without the field predates base visibility: shown. */}
      {(entry.baseSlot?.shown ?? true) && (
        <View style={childRowStyle(month)}>
          <Text style={labelStyle}>{budgetCurrency}</Text>
          {baseCells}
        </View>
      )}
      {entry.pockets
        .filter(pocket => showHidden || !pocket.hidden)
        .map(pocket => (
          <PocketSlotRow
            key={pocket.id}
            category={category}
            month={month}
            pocket={pocket}
            backing={backing.get(pocket.currency)}
            {...columns}
          />
        ))}
    </>
  );
}
