import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { View } from '@actual-app/components/view';

import type { FxValuation } from '#hooks/useFxValuation';

type Amounts = Pick<
  FxValuation,
  'opening' | 'flows' | 'posted' | 'broughtForward' | 'closing'
>;

export function ValuationAmounts({
  values,
  amount,
}: {
  values: Amounts;
  amount: (value: number | null) => ReactNode;
}) {
  const { t } = useTranslation();
  const rows = [
    { label: t('Opening valuation'), value: values.opening },
    { label: t('Transaction activity'), value: values.flows },
    { label: t('Monthly FX changes'), value: values.posted },
    { label: t('Brought-forward FX'), value: values.broughtForward },
    { label: t('Closing valuation'), value: values.closing },
  ];
  return (
    <dl style={{ margin: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
      {rows.map(row => (
        <View
          key={row.label}
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <dt>{row.label}</dt>
          <dd style={{ margin: 0 }}>{amount(row.value)}</dd>
        </View>
      ))}
    </dl>
  );
}
