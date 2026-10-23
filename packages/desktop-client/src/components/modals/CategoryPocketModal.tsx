import { useTranslation } from 'react-i18next';

import { spacing } from '@actual-app/components/tokens';
import { View } from '@actual-app/components/view';
import { send } from '@actual-app/core/platform/client/connection';

import { MobileSheet } from '#components/mobile/MobileSheet';
import { MobileSheetRow } from '#components/mobile/MobileSheetRow';
import { MobileSheetSection } from '#components/mobile/MobileSheetSection';
import { PocketDetails } from '#components/modals/PocketDetails';
import { useCategory } from '#hooks/useCategory';
import {
  useCategoryPockets,
  usePocketBacking,
} from '#hooks/useCategoryPockets';
import type { Modal as ModalType } from '#modals/modalsSlice';

import { PocketActions } from './PocketActions';

type CategoryPocketModalProps = Extract<
  ModalType,
  { name: 'category-pocket' }
>['options'];

/**
 * A currency slot's month on desktop and mobile: its native and valued
 * figures, valuation and backing, every lane it shows (own, inherited,
 * duplicate, orphan or unresolved) and its actions.
 */
export function CategoryPocketModal({
  categoryId,
  pocketId,
  month,
}: CategoryPocketModalProps) {
  const { t } = useTranslation();
  const { data: category } = useCategory(categoryId);
  const pocket = useCategoryPockets(month)
    .get(categoryId)
    ?.pockets.find(p => p.id === pocketId);
  const backing = usePocketBacking(month).get(pocket?.currency ?? '');

  return (
    <MobileSheet
      name="category-pocket"
      title={t('{{category}}: {{currency}}', {
        category: category?.name ?? '',
        currency: pocket?.currency ?? '',
      })}
      isLoading={!pocket}
    >
      {({ close }) =>
        pocket && (
          <>
            <PocketDetails pocket={pocket} backing={backing} />
            <View style={{ padding: `0 ${spacing.lg}px` }}>
              <PocketActions
                pocket={pocket}
                categoryId={categoryId}
                month={month}
                onDone={close}
              />
            </View>
            <MobileSheetSection>
              <MobileSheetRow
                label={pocket.hidden ? t('Show currency') : t('Hide currency')}
                onPress={async () => {
                  await send('budget/slot-meta-set', {
                    id: pocket.id,
                    hidden: !pocket.hidden,
                  });
                  close();
                }}
              />
            </MobileSheetSection>
          </>
        )
      }
    </MobileSheet>
  );
}
