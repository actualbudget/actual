import { useTranslation } from 'react-i18next';

import { MobileSheet } from '#components/mobile/MobileSheet';
import { MobileSheetRow } from '#components/mobile/MobileSheetRow';
import { MobileSheetSection } from '#components/mobile/MobileSheetSection';
import { replaceModal } from '#modals/modalsSlice';
import { useDispatch } from '#redux';

export function AddAccountMenuModal() {
  const { t } = useTranslation();
  const dispatch = useDispatch();

  return (
    <MobileSheet name="add-account-menu" title={t('Add')}>
      <MobileSheetSection>
        <MobileSheetRow
          label={t('Add account')}
          onPress={() =>
            dispatch(
              replaceModal({ modal: { name: 'add-account', options: {} } }),
            )
          }
        />
        <MobileSheetRow
          label={t('Add account group')}
          onPress={() =>
            dispatch(replaceModal({ modal: { name: 'new-account-group' } }))
          }
        />
      </MobileSheetSection>
    </MobileSheet>
  );
}
