import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { FxImpactMonth } from '@actual-app/core/types/models';

import { CurrencyTransactionStats } from '#components/reports/reports/fx-impact/CurrencyTransactionStats';
import { MonthlyAmounts } from '#components/reports/reports/fx-impact/MonthlyAmounts';
import { Toggle } from '#components/reports/reports/fx-impact/Toggle';

import { rowHeaderStyle } from './styles';
import { useMonthName } from './useMonthName';

export function MonthlyRow({ month }: { month: FxImpactMonth }) {
  const { t } = useTranslation();
  const [isExpanded, setIsExpanded] = useState(false);
  const name = useMonthName(month.month);
  return (
    <tbody>
      <tr>
        <th scope="row" style={rowHeaderStyle}>
          {month.currencies.length > 0 ? (
            <Toggle
              isExpanded={isExpanded}
              onToggle={() => setIsExpanded(!isExpanded)}
              label={t('Currencies for {{month}}', { month: name })}
            >
              {name}
            </Toggle>
          ) : (
            name
          )}
        </th>
        <MonthlyAmounts total={month.total} />
      </tr>
      {isExpanded &&
        month.currencies.map(total => (
          <tr key={total.currency}>
            <th
              scope="row"
              style={{ ...rowHeaderStyle, paddingInlineStart: 26 }}
            >
              {total.currency}
              <CurrencyTransactionStats total={total} />
            </th>
            <MonthlyAmounts total={total} />
          </tr>
        ))}
    </tbody>
  );
}
