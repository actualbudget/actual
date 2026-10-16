import { Trans } from 'react-i18next';

import { View } from '@actual-app/components/view';
import type { FxImpactResult } from '@actual-app/core/types/models';

import { BridgeTable } from '#components/reports/reports/fx-impact/BridgeTable';
import { ChangeCells } from '#components/reports/reports/fx-impact/ChangeCells';
import { CurrencyMonth } from '#components/reports/reports/fx-impact/CurrencyMonth';
import { ExchangeTable } from '#components/reports/reports/fx-impact/ExchangeTable';
import { FxAmount } from '#components/reports/reports/fx-impact/FxAmount';
import { GroupRow } from '#components/reports/reports/fx-impact/GroupRow';
import { ImpactHead } from '#components/reports/reports/fx-impact/ImpactHead';
import { Incomplete } from '#components/reports/reports/fx-impact/Incomplete';
import { MonthName } from '#components/reports/reports/fx-impact/MonthName';
import { Note } from '#components/reports/reports/fx-impact/Note';
import { Scroll } from '#components/reports/reports/fx-impact/Scroll';
import { CurrencyFormatProvider } from '#hooks/currencyFormatContext';

import {
  captionStyle,
  cellStyle,
  rowHeaderStyle,
  tableStyle,
} from './fx-impact/styles';

/**
 * The FX impact result as three captioned tables: the selected calendar
 * decomposition, whole-exchange reference figures and the To Budget bridge.
 */
export function FxImpactTable({ result }: { result: FxImpactResult }) {
  const accounts = new Map(result.accounts.map(a => [a.id, a]));
  const currencies = [
    ...new Set(
      result.months.flatMap(month => month.currencies.map(c => c.currency)),
    ),
  ];
  return (
    // Base amounts use the precision recorded in the result.
    <CurrencyFormatProvider
      currencyCode={result.budgetCurrency}
      precision={result.basePrecision}
    >
      <View style={{ gap: 30 }}>
        <Scroll>
          <table style={tableStyle}>
            <caption style={captionStyle}>
              <Trans>FX impact by currency and month</Trans>
            </caption>
            <ImpactHead />
            {currencies.map(currency => (
              <tbody key={currency}>
                <GroupRow>{currency}</GroupRow>
                {result.months.map(month => {
                  const total = month.currencies.find(
                    c => c.currency === currency,
                  );
                  return (
                    total && (
                      <CurrencyMonth
                        key={month.month}
                        month={month}
                        currency={currency}
                        total={total}
                        accounts={accounts}
                      />
                    )
                  );
                })}
              </tbody>
            ))}
            <tbody>
              <GroupRow>
                <Trans>Selected total</Trans>
              </GroupRow>
              {result.months.map(month => (
                <tr key={month.month}>
                  <th scope="row" style={rowHeaderStyle}>
                    <MonthName month={month.month} />
                    <Incomplete total={month.total} accounts={accounts} />
                    <Note>
                      <Trans>
                        Fees in {{ currency: result.budgetCurrency }}, the
                        budget currency:
                      </Trans>{' '}
                      <FxAmount value={month.budgetCurrencyFeeExpense} />
                    </Note>
                  </th>
                  <ChangeCells values={month.total} />
                  <td style={cellStyle} />
                </tr>
              ))}
            </tbody>
          </table>
        </Scroll>
        <ExchangeTable result={result} accounts={accounts} />
        <BridgeTable result={result} accounts={accounts} />
      </View>
    </CurrencyFormatProvider>
  );
}
