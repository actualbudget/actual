import { View } from '@actual-app/components/view';
import type { CategoryEntity } from '@actual-app/core/types/models';

import { PocketSlotMonth } from '#components/budget/envelope/PocketSlotMonth';
import {
  useCategoryPockets,
  usePocketBacking,
} from '#hooks/useCategoryPockets';

import { monthStyle } from './pocketRowShared';

export function SlotMonth({
  category,
  slotId,
  month,
}: {
  category: CategoryEntity;
  slotId: string;
  month: string;
}) {
  const pocket = useCategoryPockets(month)
    .get(category.id)
    ?.pockets.find(p => p.id === slotId);
  const backing = usePocketBacking(month).get(pocket?.currency ?? '');
  // A slot without lanes in this month shows nothing there.
  if (!pocket) return <View style={monthStyle(month)} />;
  return (
    <PocketSlotMonth
      categoryId={category.id}
      categoryName={category.name}
      month={month}
      pocket={pocket}
      backing={backing}
    />
  );
}
