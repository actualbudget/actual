import { useTranslation } from 'react-i18next';

import { MobileSheet } from '#components/mobile/MobileSheet';
import { BaseSlotDetails } from '#components/modals/base-slot/BaseSlotDetails';
import { useCategory } from '#hooks/useCategory';
import type { Modal as ModalType } from '#modals/modalsSlice';

type BaseSlotModalProps = Extract<ModalType, { name: 'base-slot' }>['options'];

/**
 * A category's base slot on desktop and mobile (MC-10.6): every base lane
 * it shows in a month (own, inherited, duplicate, orphan or unresolved)
 * and their repairs. Amounts are integers in the budget encoding.
 */
export function BaseSlotModal({ categoryId, month }: BaseSlotModalProps) {
  const { t } = useTranslation();
  const { data: category } = useCategory(categoryId);
  return (
    <MobileSheet
      name="base-slot"
      title={t('{{category}}: base budget', {
        category: category?.name ?? '',
      })}
    >
      {({ close }) => (
        <BaseSlotDetails
          categoryId={categoryId}
          initialMonth={month}
          onDone={close}
        />
      )}
    </MobileSheet>
  );
}
