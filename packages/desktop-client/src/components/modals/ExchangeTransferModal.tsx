import { useTranslation } from 'react-i18next';

import { View } from '@actual-app/components/view';

import { Modal, ModalCloseButton, ModalHeader } from '#components/common/Modal';
import { ScheduledExchange } from '#components/modals/ScheduledExchange';
import type { ExchangeTransferModalProps } from '#components/modals/ScheduledExchange';
import { ExchangeEdit } from '#components/transactions/ExchangeEdit';

/**
 * Completes a scheduled exchange occurrence that has no estimate, or edits
 * an existing exchange transfer where the register cannot edit it inline.
 */
export function ExchangeTransferModal(props: ExchangeTransferModalProps) {
  const { t } = useTranslation();
  return (
    <Modal name="exchange-transfer" containerProps={{ style: { width: 640 } }}>
      {({ state }) => (
        <>
          <ModalHeader
            title={
              props.edit ? t('Edit transfer') : t('Post scheduled transfer')
            }
            rightContent={<ModalCloseButton onPress={() => state.close()} />}
          />
          {props.edit ? (
            <View style={{ paddingBottom: 10 }}>
              <ExchangeEdit
                id={props.edit.id}
                onSaved={props.edit.onSaved}
                onDone={() => state.close()}
              />
            </View>
          ) : (
            <ScheduledExchange occurrence={props.occurrence} />
          )}
        </>
      )}
    </Modal>
  );
}
