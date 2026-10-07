import { useEffect, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Text } from '@actual-app/components/text';
import { q } from '@actual-app/core/shared/query';
import type { TransactionEntity } from '@actual-app/core/types/models';

import { Modal, ModalCloseButton, ModalHeader } from '#components/common/Modal';
import { MoveForm } from '#components/modals/MoveForm';
import { useAccounts } from '#hooks/useAccounts';
import type { Modal as ModalType } from '#modals/modalsSlice';
import { aqlQuery } from '#queries/aqlQuery';
import { encodingKey } from '#util/account-encoding';
import { staleEditMessage } from '#util/foreign-edit';

type ForeignMoveModalProps = Extract<
  ModalType,
  { name: 'foreign-move' }
>['options'];

/** Loads the stored row and its schedule's account for the move. */
export function ForeignMoveModal({
  id,
  account,
  onSaved,
}: ForeignMoveModalProps) {
  const { t } = useTranslation();
  const { data: accounts = [] } = useAccounts();
  const [loaded, setLoaded] = useState<{
    row: TransactionEntity | null;
    scheduleAccount: string | null;
  } | null>(null);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const { data } = await aqlQuery(
        q('transactions').filter({ id }).select('*').options({ splits: 'all' }),
      );
      const row = (data as TransactionEntity[])[0] ?? null;
      let scheduleAccount: string | null = null;
      if (row?.schedule) {
        const schedules = await aqlQuery(
          q('schedules').filter({ id: row.schedule }).select(['_account']),
        );
        scheduleAccount =
          (schedules.data as Array<{ _account: string | null }>)[0]?._account ??
          null;
      }
      if (!cancelled) setLoaded({ row, scheduleAccount });
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const source = accounts.find(a => a.id === loaded?.row?.account);
  const liveDestination = accounts.find(a => a.id === account);
  // Amounts are typed in the destination's encoding as first shown; a sync
  // that changes it (an empty account can change currency) locks the form.
  const [destination, setDestination] = useState(liveDestination);
  if (!destination && liveDestination) setDestination(liveDestination);
  const destinationChanged =
    !!destination && encodingKey(liveDestination) !== encodingKey(destination);
  return (
    <Modal name="foreign-move" containerProps={{ style: { width: 440 } }}>
      {({ state }) => (
        <>
          <ModalHeader
            title={t('Move to {{account}}', { account: destination?.name })}
            rightContent={<ModalCloseButton onPress={() => state.close()} />}
          />
          {destinationChanged ? (
            <Text style={{ paddingBottom: 10 }}>{staleEditMessage(t)}</Text>
          ) : (
            loaded &&
            (loaded.row && source && destination ? (
              <MoveForm
                row={loaded.row}
                source={source}
                destination={destination}
                scheduleUnlinked={
                  !!loaded.row.schedule &&
                  (loaded.scheduleAccount === null ||
                    encodingKey(
                      accounts.find(a => a.id === loaded.scheduleAccount),
                    ) !== encodingKey(destination))
                }
                onClose={() => state.close()}
                onSaved={onSaved}
              />
            ) : (
              <Text style={{ paddingBottom: 10 }}>
                <Trans>This transaction can no longer be moved here.</Trans>
              </Text>
            ))
          )}
        </>
      )}
    </Modal>
  );
}
