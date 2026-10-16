import { Trans, useTranslation } from 'react-i18next';

import type { FxImpactResult } from '@actual-app/core/types/models';

import { BridgeMonth } from '#components/reports/reports/fx-impact/BridgeMonth';
import { Scroll } from '#components/reports/reports/fx-impact/Scroll';

import { captionStyle, headerStyle, tableStyle } from './styles';
import type { ResultAccount } from './types';

export function BridgeTable({
  result,
  accounts,
}: {
  result: FxImpactResult;
  accounts: Map<string, ResultAccount>;
}) {
  const { t } = useTranslation();
  return (
    <Scroll>
      <table style={tableStyle}>
        <caption style={captionStyle}>
          <Trans>FX changes included in To Budget</Trans>
        </caption>
        <thead>
          <tr>
            {[
              t('Month'),
              t('Included in To Budget'),
              t('Status'),
              t('Brought forward'),
            ].map(label => (
              <th key={label} scope="col" style={headerStyle}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {result.months.map(month => (
            <BridgeMonth key={month.month} month={month} accounts={accounts} />
          ))}
        </tbody>
      </table>
    </Scroll>
  );
}
