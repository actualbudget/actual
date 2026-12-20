import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import type {
  FxExchange,
  FxImpactMonth,
  FxImpactResult,
} from '@actual-app/core/types/models';

import { EndDetails } from '#components/reports/reports/fx-impact/EndDetails';
import { FxAmount } from '#components/reports/reports/fx-impact/FxAmount';
import { MonthName } from '#components/reports/reports/fx-impact/MonthName';
import { Toggle } from '#components/reports/reports/fx-impact/Toggle';

import { cellStyle, rowHeaderStyle } from './styles';
import type { ResultAccount } from './types';
import { useFormatDate } from './useFormatDate';
import { useMonthName } from './useMonthName';

export function ExchangeMonth({
  month,
  result,
  accounts,
}: {
  month: FxImpactMonth;
  result: FxImpactResult;
  accounts: Map<string, ResultAccount>;
}) {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  const [isExpanded, setIsExpanded] = useState(false);
  return (
    <>
      <tr>
        <th scope="row" style={rowHeaderStyle}>
          <MonthName month={month.month} />
          <Toggle
            isExpanded={isExpanded}
            onToggle={() => setIsExpanded(!isExpanded)}
            label={t('Exchanges for {{month}}', {
              month: useMonthName(month.month),
            })}
          >
            <Trans>Exchanges</Trans>
          </Toggle>
        </th>
        <td style={cellStyle} />
        <td style={cellStyle} />
        <td style={cellStyle} />
        <td style={cellStyle}>
          <FxAmount value={month.diagnostics.fees} />
        </td>
        <td style={cellStyle}>
          <FxAmount value={month.diagnostics.spread} />
        </td>
      </tr>
      {isExpanded &&
        month.exchanges.map((exchange: FxExchange) => (
          <tr key={exchange.id}>
            <th scope="row" style={{ ...rowHeaderStyle, paddingLeft: 30 }}>
              {formatDate(exchange.date)}
            </th>
            {[exchange.source, exchange.destination].map(end => (
              <td key={end.accountId} style={cellStyle}>
                <EndDetails
                  end={end}
                  date={exchange.date}
                  result={result}
                  accounts={accounts}
                />
              </td>
            ))}
            <td style={cellStyle}>
              <FxAmount value={exchange.value} />
            </td>
            <td style={cellStyle} />
            <td style={cellStyle}>
              <FxAmount value={exchange.spread} />
            </td>
          </tr>
        ))}
    </>
  );
}
