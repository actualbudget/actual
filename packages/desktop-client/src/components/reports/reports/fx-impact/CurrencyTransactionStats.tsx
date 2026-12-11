import { Trans, useTranslation } from 'react-i18next';

import type { FxImpactMonth } from '@actual-app/core/types/models';

import { FinancialText } from '#components/FinancialText';
import { PrivacyFilter } from '#components/PrivacyFilter';
import { Note } from '#components/reports/reports/fx-impact/Note';
import { useCurrencyFormatOverride } from '#hooks/currencyFormatContext';
import { useLanguage } from '#hooks/useLocale';

import { useFormatDate } from './useFormatDate';

export function CurrencyTransactionStats({
  total,
}: {
  total: FxImpactMonth['currencies'][number];
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const formatDate = useFormatDate();
  const base = useCurrencyFormatOverride()?.currencyCode ?? '';
  const { currency, transactions } = total;
  const { count, averageBookedRate, todayRate } = transactions;
  const numberFormat = new Intl.NumberFormat(language, {
    maximumSignificantDigits: 6,
  });
  const average =
    averageBookedRate === null
      ? t('Unavailable')
      : numberFormat.format(averageBookedRate);
  const today = todayRate
    ? numberFormat.format(1 / Number(todayRate.rate))
    : t('Unavailable');
  return (
    <>
      <Note>
        <Trans>Transactions: {{ count }}</Trans>
      </Note>
      <Note>
        <PrivacyFilter>
          <FinancialText>
            <Trans>
              1 {{ currency }} in {{ base }} (avg. booked {{ average }}, today{' '}
              {{ today }})
            </Trans>
          </FinancialText>
        </PrivacyFilter>
        {todayRate?.fallback && todayRate.timestamp && (
          <>
            {' '}
            <Trans>
              (rate from{' '}
              {{ date: formatDate(todayRate.timestamp.slice(0, 10)) }})
            </Trans>
          </>
        )}
      </Note>
    </>
  );
}
