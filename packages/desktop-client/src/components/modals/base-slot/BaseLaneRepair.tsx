import type { BaseLaneMonth } from '@actual-app/core/server/budget/base-slots';

import { BaseLaneMoveForm } from '#components/modals/base-slot/BaseLaneMoveForm';
import { ChooseOwnerForm } from '#components/modals/pocket-repairs/ChooseOwnerForm';
import { MergeButton } from '#components/modals/pocket-repairs/MergeButton';

export function BaseLaneRepair({
  lane,
  slotId,
  month,
  category,
  onDone,
}: {
  lane: BaseLaneMonth;
  slotId: string | null;
  month: string;
  category: string;
  onDone: () => void;
}) {
  if (lane.status === 'duplicate' || lane.status === 'orphan') {
    return <MergeButton laneId={lane.laneId} onDone={onDone} />;
  }
  if (lane.status === 'unresolved') {
    return (
      <ChooseOwnerForm
        laneId={lane.laneId}
        category={category}
        onDone={onDone}
      />
    );
  }
  if (lane.kind === 'own' || !slotId) return null;
  return (
    <BaseLaneMoveForm
      slotId={slotId}
      laneId={lane.laneId}
      month={month}
      category={category}
      onDone={onDone}
    />
  );
}
