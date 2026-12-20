import { View } from '@actual-app/components/view';
import { send } from '@actual-app/core/platform/client/connection';
import type {
  PocketLaneMonth,
  PocketMonth,
} from '@actual-app/core/server/budget/pocket-readers';

import { DeleteForm } from '#components/modals/pocket-repairs/DeleteForm';
import { LaneRepair } from '#components/modals/pocket-repairs/LaneRepair';

type PocketRepairsProps = {
  pocket: PocketMonth;
  categoryId: string;
  month: string;
  onDone: () => void;
};

/**
 * A currency slot's deletion and repair actions (MC-10.6): deleting the
 * slot or the category's base child into another category, and the
 * explicit lane repairs (Move inherited balance, Merge, Choose owner and
 * re-entry of an amount recorded in another currency).
 */
export function PocketRepairs({
  pocket,
  categoryId,
  month,
  onDone,
}: PocketRepairsProps) {
  // Inherited lanes, and lanes that need a repair whatever their kind: the
  // reader reports a lane with no owner as its own slot lane.
  const lanes = pocket.lanes.filter(
    lane => lane.kind !== 'own' || REPAIRABLE.includes(lane.status),
  );
  return (
    <View style={{ gap: 12 }}>
      {lanes.map(lane => (
        <LaneRepair
          key={lane.laneId}
          lane={lane}
          pocket={pocket}
          month={month}
          onDone={onDone}
        />
      ))}
      <DeleteForm
        name="slot"
        exclude={categoryId}
        onDelete={transferId =>
          send('budget/pocket-delete', {
            id: pocket.id,
            ...(transferId && { transferId }),
          })
        }
        currency={pocket.currency}
        onDone={onDone}
      />
      <DeleteForm
        name="base"
        exclude={categoryId}
        onDelete={transferId =>
          send('budget/base-child-delete', {
            category: categoryId,
            ...(transferId && { transferId }),
          })
        }
        currency={pocket.currency}
        onDone={onDone}
      />
    </View>
  );
}

const REPAIRABLE: PocketLaneMonth['status'][] = [
  'duplicate',
  'orphan',
  'unresolved',
];
