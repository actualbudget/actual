import { Trans, useTranslation } from 'react-i18next';

import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { Tooltip } from '@actual-app/components/tooltip';
import { View } from '@actual-app/components/view';
import type { FxRateUsed } from '@actual-app/core/types/models';

import { FinancialText } from '#components/FinancialText';
import { PrivacyFilter } from '#components/PrivacyFilter';
import { Note } from '#components/reports/reports/fx-impact/Note';
import { useCurrencyFormatOverride } from '#hooks/currencyFormatContext';

import { useFormatDate } from './useFormatDate';

export function RateDetails({
  rate,
  date,
  currency,
  isEmpty,
}: {
  rate: FxRateUsed | null;
  date: string;
  currency: string;
  isEmpty: boolean;
}) {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  const kinds: Partial<Record<string, string>> = {
    dated: t('Manual fallback'),
    fetched: t('Fetched rate'),
  };
  // The table's format override carries the result's budget currency.
  const base = useCurrencyFormatOverride()?.currencyCode ?? '';
  if (!rate) {
    return (
      <Note>
        {isEmpty ? t('No holdings; no rate was needed.') : t('No rate')}
      </Note>
    );
  }
  return (
    <Tooltip
      content={
        <View style={{ padding: 10, gap: 4 }}>
          <Text>
            {kinds[rate.kind] ?? t('Other rate')}
            {', '}
            {t('Source: {{source}}', {
              source: rate.source === 'manual' ? t('Manual') : rate.source,
            })}
          </Text>
          <Text>{t('On {{date}}', { date: formatDate(date) })}</Text>
          <Text>
            {rate.timestamp
              ? // Stored timestamps are canonical UTC ISO strings; keep their UTC day and time.
                t('Effective {{date}} {{time}} UTC', {
                  date: formatDate(rate.timestamp.slice(0, 10)),
                  time: rate.timestamp.slice(11, 19),
                })
              : t('Effective timestamp unavailable')}
          </Text>
          <Text>
            {rate.fallback
              ? t('Fallback: latest fetched rate before {{date}}', {
                  date: formatDate(date),
                })
              : t('No fallback')}
          </Text>
        </View>
      }
    >
      <View tabIndex={0} style={{ color: theme.pageText }}>
        <PrivacyFilter>
          <FinancialText>
            <Trans>
              1 {{ currency }} ={' '}
              {{ rate: Number((1 / Number(rate.rate)).toPrecision(15)) }}{' '}
              {{ base }}
            </Trans>
          </FinancialText>
        </PrivacyFilter>
      </View>
    </Tooltip>
  );
}
