import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import type { CategoryEntity } from '@actual-app/core/types/models';

import { SlotMonth } from '#components/budget/envelope/SlotMonth';
import { SlotSidebar } from '#components/budget/envelope/SlotSidebar';
import { RenderMonths } from '#components/budget/RenderMonths';
import { Row } from '#components/table';
import type { CategorySlots, PocketSlot } from '#hooks/useCategoryPockets';

/**
 * The rows under a category with pockets: its base slot when shown, then
 * each currency slot, hidden ones only while hidden rows show.
 */
export function slotRows(
  category: CategorySlots | undefined,
  showHidden: boolean,
): Array<{ type: 'base-slot' } | { type: 'pocket-slot'; slot: PocketSlot }> {
  if (!category) return [];
  return [
    ...(category.baseShown ? [{ type: 'base-slot' as const }] : []),
    ...category.slots
      .filter(slot => showHidden || !slot.hidden)
      .map(slot => ({ type: 'pocket-slot' as const, slot })),
  ];
}

/** A currency slot of a category: one row across the visible months. */
export function PocketSlotRow({
  category,
  slot,
}: {
  category: CategoryEntity;
  slot: PocketSlot;
}) {
  return (
    <Row
      collapsed
      style={{
        backgroundColor: theme.budgetCurrentMonth,
        opacity: slot.hidden ? 0.5 : undefined,
      }}
    >
      <View style={{ flex: 1, flexDirection: 'row' }}>
        <SlotSidebar label={slot.currency} />
        <RenderMonths>
          {({ month }) => (
            <SlotMonth category={category} slotId={slot.id} month={month} />
          )}
        </RenderMonths>
      </View>
    </Row>
  );
}
