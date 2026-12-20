import { Trans, useTranslation } from 'react-i18next';

import type { FxImpactResult } from '@actual-app/core/types/models';

import { ExchangeMonth } from '#components/reports/reports/fx-impact/ExchangeMonth';
import { Scroll } from '#components/reports/reports/fx-impact/Scroll';

import { captionStyle, headerStyle, tableStyle } from './styles';
import type { ResultAccount } from './types';

export function ExchangeTable({
  result,
  accounts,
}: {
  result: FxImpactResult;
  accounts: Map<string, ResultAccount>;
}) {
  const { t } = useTranslation();
  const months = result.months.filter(month => month.exchanges.length > 0);
  if (months.length === 0) return null;
  return (
    <Scroll>
      <table style={tableStyle}>
        <caption style={captionStyle}>
          <Trans>
            Reference figures for whole exchanges; do not add to FX totals
          </Trans>
        </caption>
        <thead>
          <tr>
            {[
              t('Month'),
              t('Source'),
              t('Destination'),
              t('Exchange value'),
              t('Booked fees'),
              t('Spread estimate'),
            ].map(label => (
              <th key={label} scope="col" style={headerStyle}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {months.map(month => (
            <ExchangeMonth
              key={month.month}
              month={month}
              result={result}
              accounts={accounts}
            />
          ))}
        </tbody>
      </table>
    </Scroll>
  );
}
