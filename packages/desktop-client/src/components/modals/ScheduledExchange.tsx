import { Trans } from 'react-i18next';

import { Text } from '@actual-app/components/text';
import { View } from '@actual-app/components/view';
import { send } from '@actual-app/core/platform/client/connection';
import { format as monthUtilFormat } from '@actual-app/core/shared/months';

import { ScheduleAmount } from '#components/modals/ScheduleAmount';
import { ExchangePanel } from '#components/transactions/ExchangePanel';
import type { ExchangePostResult } from '#components/transactions/ExchangePanel';
import { CurrencyFormatProvider } from '#hooks/currencyFormatContext';
import { useAccounts } from '#hooks/useAccounts';
import { useDateFormat } from '#hooks/useDateFormat';
import { removeModal } from '#modals/modalsSlice';
import type { Modal as ModalType } from '#modals/modalsSlice';
import { useDispatch } from '#redux';
import type { ExchangeRequest } from '#util/exchange-entry';

export type ExchangeTransferModalProps = Extract<
  ModalType,
  { name: 'exchange-transfer' }
>['options'];

type Occurrence = NonNullable<ExchangeTransferModalProps['occurrence']>;

/**
 * The schedule's own amount is fixed, and the other account's side is
 * entered as in the register.
 */
export function ScheduledExchange({ occurrence }: { occurrence: Occurrence }) {
  const dispatch = useDispatch();
  const { data: accounts = [] } = useAccounts();
  const dateFormat = useDateFormat() || 'MM/dd/yyyy';
  const date = monthUtilFormat(occurrence.date, dateFormat);
  const register = accounts.find(a => a.id === occurrence.account);
  const other = accounts.find(a => a.id === occurrence.other);

  const transaction = {
    date: occurrence.date,
    amount: occurrence.amount,
    notes: occurrence.notes ?? undefined,
    cleared: occurrence.cleared,
    category: occurrence.category ?? undefined,
  };

  const onPost = async (
    request: ExchangeRequest,
  ): Promise<ExchangePostResult> => {
    try {
      const result = await send('transactions/post-exchange-transfer', {
        ...request,
        schedule: occurrence.schedule,
      });
      if (result.status !== 'ok') {
        return { status: 'rate-unavailable', currencies: result.currencies };
      }
      dispatch(removeModal({ name: 'exchange-transfer' }));
      return { status: 'ok' };
    } catch (err) {
      return {
        status: 'error',
        error: err instanceof Error ? err.message : String(err),
      };
    }
  };

  return register && other ? (
    <View style={{ gap: 10, paddingBottom: 10 }}>
      <Text>
        <Trans>
          {{ account: register.name }} on {{ date }}:
        </Trans>{' '}
        {register.currency ? (
          <CurrencyFormatProvider
            currencyCode={register.currency}
            precision={register.currency_precision ?? 0}
          >
            <ScheduleAmount amount={occurrence.amount} />
          </CurrencyFormatProvider>
        ) : (
          <ScheduleAmount amount={occurrence.amount} />
        )}
      </Text>
      <ExchangePanel
        transaction={transaction}
        register={register}
        other={other}
        onPost={onPost}
        feeNeedsOtherAmount
      />
    </View>
  ) : (
    <Text>
      <Trans>The accounts of this schedule were not found.</Trans>
    </Text>
  );
}
