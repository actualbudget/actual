import type { ComponentProps } from 'react';

import { View } from '@actual-app/components/view';

import { PocketParentMonth } from '#components/budget/envelope/PocketParentMonth';
import { useCategoryPockets } from '#hooks/useCategoryPockets';

import { monthStyle } from './pocketRowShared';
import type { MonthComponent } from './pocketRowShared';

/**
 * A category's month in its own row. With currency pockets in any visible
 * month its totals are read only, and only its base slot row edits, so a
 * month the reader has no entry for stays empty here.
 */
export function CategoryParentMonth({
  MonthComponent,
  hasPockets,
  ...props
}: ComponentProps<MonthComponent> & {
  MonthComponent: MonthComponent;
  hasPockets: boolean;
}) {
  const entry = useCategoryPockets(props.month).get(props.category.id);
  if (entry) return <PocketParentMonth entry={entry} month={props.month} />;
  if (hasPockets) return <View style={monthStyle(props.month)} />;
  return <MonthComponent {...props} />;
}
