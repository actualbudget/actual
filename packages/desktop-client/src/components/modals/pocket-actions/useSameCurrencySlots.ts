import type { PocketMonth } from '@actual-app/core/server/budget/pocket-readers';

import { useCategories } from '#hooks/useCategories';
import { useCategoryPockets } from '#hooks/useCategoryPockets';

/** Other slots of the same currency, by category name. */
export function useSameCurrencySlots(pocket: PocketMonth, month: string) {
  const { data: categories } = useCategories();
  const name = (id: string) =>
    categories?.list.find(c => c.id === id)?.name ?? id;
  return [...useCategoryPockets(month)].flatMap(([category, entry]) =>
    entry.pockets
      .filter(p => p.currency === pocket.currency && p.id !== pocket.id)
      .map(p => ({ id: p.id, label: name(category) })),
  );
}
