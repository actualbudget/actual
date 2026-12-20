import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { View } from '@actual-app/components/view';
import type { FxImpactMonth } from '@actual-app/core/types/models';

import { BridgeAccountRow } from '#components/reports/reports/fx-impact/BridgeAccountRow';
import { FxAmount } from '#components/reports/reports/fx-impact/FxAmount';
import { MonthName } from '#components/reports/reports/fx-impact/MonthName';
import { Note } from '#components/reports/reports/fx-impact/Note';
import { ReservationsRow } from '#components/reports/reports/fx-impact/ReservationsRow';
import { Toggle } from '#components/reports/reports/fx-impact/Toggle';

import { cellStyle, rowHeaderStyle } from './styles';
import type { ResultAccount } from './types';
import { useMonthName } from './useMonthName';

export function BridgeMonth({
  month,
  accounts,
}: {
  month: FxImpactMonth;
  accounts: Map<string, ResultAccount>;
}) {
  const { t } = useTranslation();
  const [isExpanded, setIsExpanded] = useState(false);
  const bridge = month.bridge;
  const monthName = useMonthName(month.month);
  return (
    <>
      <tr>
        <th scope="row" style={rowHeaderStyle}>
          <MonthName month={month.month} />
          {bridge && bridge.accounts.length > 0 && (
            <Toggle
              isExpanded={isExpanded}
              onToggle={() => setIsExpanded(!isExpanded)}
              label={t('Bridge accounts for {{month}}', { month: monthName })}
            >
              <Trans>Accounts</Trans>
            </Toggle>
          )}
        </th>
        <td style={cellStyle}>
          {bridge?.cell && <FxAmount value={bridge.cell.value} />}
        </td>
        <td style={cellStyle}>
          {!bridge ? (
            <Trans>This month has no budget yet.</Trans>
          ) : bridge.budgetType === 'tracking' ? (
            <Trans>Tracking budgets do not include FX changes.</Trans>
          ) : (
            <View style={{ gap: 2 }}>
              {bridge.pending ? (
                <span>
                  <Trans>Pending: the next refresh will include</Trans>{' '}
                  <FxAmount value={bridge.contribution} />
                </span>
              ) : (
                <Trans>Up to date</Trans>
              )}
              {(bridge.contributionIncomplete || bridge.cell?.incomplete) && (
                <Note>
                  <Trans>Valuation incomplete</Trans>
                </Note>
              )}
            </View>
          )}
        </td>
        <td style={cellStyle}>
          {bridge && <FxAmount value={bridge.broughtForward} />}
        </td>
      </tr>
      {isExpanded &&
        bridge?.accounts.map(row => (
          <BridgeAccountRow key={row.accountId} row={row} accounts={accounts} />
        ))}
      {bridge?.reservations && (
        <ReservationsRow
          month={month.month}
          reservations={bridge.reservations}
        />
      )}
    </>
  );
}
