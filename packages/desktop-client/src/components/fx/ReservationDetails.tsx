import { Trans, useTranslation } from 'react-i18next';

import { Text } from '@actual-app/components/text';
import { View } from '@actual-app/components/view';
import type { ReservationsBridge } from '@actual-app/core/server/budget/pocket-readers';

import { ReservationFigures } from '#components/fx/ReservationFigures';

import type { Amount } from './reservationDetailsShared';

/**
 * The reservation To Budget subtracts (MC-10): the included cell, its split
 * into this month's assigned bases and the remainder, and each currency.
 */
export function ReservationsSummary({
  reservations,
  amount,
}: {
  reservations: ReservationsBridge;
  amount: Amount;
}) {
  const { t } = useTranslation();
  const rows = [
    { label: t('Assigned this month'), value: reservations.assigned },
    {
      label: t('Spending, resets and revaluation'),
      value: reservations.remainder,
    },
  ];
  return (
    <View
      role="region"
      aria-label={t('Reserved in other currencies')}
      style={{ gap: 4 }}
    >
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <Text>
          <Trans>Reserved in other currencies</Trans>
        </Text>
        {amount(reservations.cell.changes)}
      </View>
      <Text>
        <Trans>
          Money assigned to categories in another currency, deducted from To
          Budget.
        </Trans>
      </Text>
      {reservations.pending && (
        <Text>
          <Trans>Pending: the next refresh will include</Trans>{' '}
          {amount(reservations.changes)}
        </Text>
      )}
      {(reservations.incomplete || reservations.cell.incomplete) && (
        <Text role="status">
          <Trans>Reservation incomplete</Trans>
        </Text>
      )}
      <ReservationFigures rows={rows} amount={amount} />
    </View>
  );
}
