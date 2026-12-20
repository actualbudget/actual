import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import type { FxImpactMonth, FxTotal } from '@actual-app/core/types/models';

import { AccountRow } from '#components/reports/reports/fx-impact/AccountRow';
import { ChangeCells } from '#components/reports/reports/fx-impact/ChangeCells';
import { Incomplete } from '#components/reports/reports/fx-impact/Incomplete';
import { MonthName } from '#components/reports/reports/fx-impact/MonthName';
import { Toggle } from '#components/reports/reports/fx-impact/Toggle';

import { cellStyle, rowHeaderStyle } from './styles';
import type { ResultAccount } from './types';
import { useMonthName } from './useMonthName';

export function CurrencyMonth({
  month,
  currency,
  total,
  accounts,
}: {
  month: FxImpactMonth;
  currency: string;
  total: FxTotal;
  accounts: Map<string, ResultAccount>;
}) {
  const { t } = useTranslation();
  const [isExpanded, setIsExpanded] = useState(false);
  const rows = month.accounts.filter(
    row => accounts.get(row.accountId)?.currency === currency,
  );
  return (
    <>
      <tr>
        <th scope="row" style={rowHeaderStyle}>
          <MonthName month={month.month} />
          <Incomplete total={total} accounts={accounts} />
          <Toggle
            isExpanded={isExpanded}
            onToggle={() => setIsExpanded(!isExpanded)}
            label={t('Accounts in {{currency}} for {{month}}', {
              currency,
              month: useMonthName(month.month),
            })}
          >
            <Trans>Accounts</Trans>
          </Toggle>
        </th>
        <ChangeCells values={total} />
        <td style={cellStyle} />
      </tr>
      {isExpanded &&
        rows.map(row => (
          <AccountRow
            key={row.accountId}
            row={row}
            closeDate={month.closeDate}
            accounts={accounts}
          />
        ))}
    </>
  );
}
