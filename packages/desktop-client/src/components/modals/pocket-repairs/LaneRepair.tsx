import { useTranslation } from 'react-i18next';

import { send } from '@actual-app/core/platform/client/connection';
import type {
  PocketLaneMonth,
  PocketMonth,
} from '@actual-app/core/server/budget/pocket-readers';

import { AmountRepairForm } from '#components/modals/pocket-repairs/AmountRepairForm';
import { ChooseOwnerForm } from '#components/modals/pocket-repairs/ChooseOwnerForm';
import { MergeButton } from '#components/modals/pocket-repairs/MergeButton';
import { useCategories } from '#hooks/useCategories';

export function LaneRepair({
  lane,
  pocket,
  month,
  onDone,
}: {
  lane: PocketLaneMonth;
  pocket: PocketMonth;
  month: string;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { data: categories } = useCategories();
  const category =
    categories?.list.find(c => c.id === lane.originCategoryId)?.name ??
    t('Deleted category');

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
  return (
    <AmountRepairForm
      lane={lane}
      pocket={pocket}
      category={category}
      reenter={lane.budgeted === null}
      onSubmit={amount =>
        lane.budgeted === null
          ? send('budget/pocket-reenter', {
              month,
              laneId: lane.laneId,
              ...amount,
            })
          : send('budget/pocket-move-inherited', {
              month,
              slotId: pocket.id,
              laneId: lane.laneId,
              amount,
            })
      }
      onDone={onDone}
    />
  );
}
