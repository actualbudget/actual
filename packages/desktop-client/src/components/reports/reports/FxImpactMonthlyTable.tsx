import { Trans } from 'react-i18next';

import type { FxImpactResult } from '@actual-app/core/types/models';

import { MonthlyRow } from '#components/reports/reports/fx-impact/MonthlyRow';
import { Scroll } from '#components/reports/reports/fx-impact/Scroll';
import { CurrencyFormatProvider } from '#hooks/currencyFormatContext';

import { captionStyle, headerStyle, tableStyle } from './fx-impact/styles';

export function FxImpactMonthlyTable({ result }: { result: FxImpactResult }) {
  const months = result.months
    .filter(
      month =>
        month.currencies.length > 0 ||
        month.exchanges.length > 0 ||
        month.total.incompleteAccountIds.length > 0 ||
        month.budgetCurrencyFeeExpense !== 0,
    )
    .reverse();
  return (
    <CurrencyFormatProvider
      currencyCode={result.budgetCurrency}
      precision={result.basePrecision}
    >
      {result.unknownAccountIds.length > 0 && (
        <output>
          <Trans>Some selected accounts no longer exist.</Trans>
        </output>
      )}
      {months.length > 0 ? (
        <Scroll>
          <table style={tableStyle}>
            <caption style={captionStyle}>
              <Trans>Monthly FX breakdown</Trans>
            </caption>
            <thead>
              <tr>
                <th scope="col" style={headerStyle}>
                  <Trans>Month</Trans>
                </th>
                <th scope="col" style={{ ...headerStyle, textAlign: 'end' }}>
                  <Trans>Realized</Trans>
                </th>
                <th scope="col" style={{ ...headerStyle, textAlign: 'end' }}>
                  <Trans>Unrealized change</Trans>
                </th>
              </tr>
            </thead>
            {months.map(month => (
              <MonthlyRow key={month.month} month={month} />
            ))}
          </table>
        </Scroll>
      ) : (
        <p style={{ margin: 0 }}>
          <Trans>No FX activity in this period.</Trans>
        </p>
      )}
    </CurrencyFormatProvider>
  );
}
