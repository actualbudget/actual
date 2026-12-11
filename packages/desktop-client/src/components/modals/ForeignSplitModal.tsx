import { useTranslation } from 'react-i18next';

import { Modal, ModalCloseButton, ModalHeader } from '#components/common/Modal';
import { ForeignSplitEditor } from '#components/modals/ForeignSplitEditor';
import type { ForeignSplitModalProps } from '#components/modals/ForeignSplitEditor';

export function ForeignSplitModal(props: ForeignSplitModalProps) {
  const { t } = useTranslation();
  return (
    <Modal name="foreign-split" containerProps={{ style: { width: 560 } }}>
      {({ state }) => (
        <>
          <ModalHeader
            title={t('Split transaction')}
            rightContent={<ModalCloseButton onPress={() => state.close()} />}
          />
          <ForeignSplitEditor {...props} onClose={() => state.close()} />
        </>
      )}
    </Modal>
  );
}
