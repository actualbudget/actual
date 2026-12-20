import { Trans, useTranslation } from 'react-i18next';

import { Text } from '@actual-app/components/text';
import { View } from '@actual-app/components/view';

import { FinancialText } from '#components/FinancialText';
import { PrivacyFilter } from '#components/PrivacyFilter';
import { useFormatDate } from '#hooks/useFormatDate';
import type { FxValuation } from '#hooks/useFxValuation';
import { useSyncedPref } from '#hooks/useSyncedPref';

export function RateDetails({
  date,
  rate,
  value,
  currency,
  opening = false,
}: {
  date: string;
  rate: FxValuation['accounts'][number]['rate'];
  value: number | null;
  currency: string;
  opening?: boolean;
}) {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  const [budgetCurrency = ''] = useSyncedPref('defaultCurrencyCode');
  return (
    <View style={{ gap: 2 }}>
      <Text>
        {opening
          ? t('Opening valuation: {{date}}', { date: formatDate(date) })
          : t('Closing valuation: {{date}}', { date: formatDate(date) })}
      </Text>
      {rate ? (
        <PrivacyFilter>
          <FinancialText>
            <Trans>
              1 {{ currency }} ={' '}
              {{ rate: Number((1 / Number(rate.rate)).toPrecision(15)) }}{' '}
              {{ budgetCurrency }}
            </Trans>
          </FinancialText>
        </PrivacyFilter>
      ) : (
        <Text>
          {value === 0
            ? t('Zero holdings; no rate was needed.')
            : t('No rate was used.')}
        </Text>
      )}
    </View>
  );
}
