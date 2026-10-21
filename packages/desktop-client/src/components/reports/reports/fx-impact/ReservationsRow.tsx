import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { View } from '@actual-app/components/view';
import type { ReservationsBridge } from '@actual-app/core/server/budget/pocket-readers';

import { ReservationCurrency } from '#components/fx/ReservationCurrency';
import { ReservationsSummary } from '#components/fx/ReservationDetails';
import { FxAmount } from '#components/reports/reports/fx-impact/FxAmount';
import { Note } from '#components/reports/reports/fx-impact/Note';
import { Toggle } from '#components/reports/reports/fx-impact/Toggle';

import { cellStyle, rowHeaderStyle } from './styles';
import { useMonthName } from './useMonthName';

/** The reservation To Budget subtracts, beside the FX it includes (MC-10). */
export function ReservationsRow({
  month,
  reservations,
}: {
  month: string;
  reservations: ReservationsBridge;
}) {
  const { t } = useTranslation();
  const [isExpanded, setIsExpanded] = useState(false);
  const monthName = useMonthName(month);
  const amount = (value: number | null) => <FxAmount value={value} />;
  return (
    <>
      <tr>
        <th scope="row" style={{ ...rowHeaderStyle, paddingLeft: 30 }}>
          <Trans>Reserved in other currencies</Trans>
          {reservations.currencies.length > 0 && (
            <Toggle
              isExpanded={isExpanded}
              onToggle={() => setIsExpanded(!isExpanded)}
              label={t('Reservations for {{month}}', { month: monthName })}
            >
              <Trans>Currencies</Trans>
            </Toggle>
          )}
        </th>
        <td style={cellStyle}>
          <FxAmount value={reservations.cell.changes} />
        </td>
        <td style={cellStyle}>
          <View style={{ gap: 2 }}>
            {reservations.pending ? (
              <span>
                <Trans>Pending: the next refresh will include</Trans>{' '}
                <FxAmount value={reservations.changes} />
              </span>
            ) : (
              <Trans>Up to date</Trans>
            )}
            {(reservations.incomplete || reservations.cell.incomplete) && (
              <Note>
                <Trans>Reservation incomplete</Trans>
              </Note>
            )}
          </View>
        </td>
        <td style={cellStyle} />
      </tr>
      {isExpanded && (
        <tr>
          <td colSpan={4} style={cellStyle}>
            <View style={{ gap: 10 }}>
              <ReservationsSummary
                reservations={reservations}
                amount={amount}
              />
              {reservations.currencies.map(currency => (
                <ReservationCurrency
                  key={currency.currency}
                  currency={currency}
                  amount={amount}
                />
              ))}
            </View>
          </td>
        </tr>
      )}
    </>
  );
}
