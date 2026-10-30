import { Trans, useTranslation } from 'react-i18next';

import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import { effectiveRate } from '@actual-app/core/shared/exchange-rate';
import { format as monthUtilFormat } from '@actual-app/core/shared/months';
import type { AccountEntity } from '@actual-app/core/types/models';

import { useBudgetPrecision } from '#hooks/useAmountPrecision';
import { useDateFormat } from '#hooks/useDateFormat';
import { shownRate, useMarketRate } from '#hooks/useExchangeCounterparts';
import type { Counterpart } from '#hooks/useExchangeCounterparts';
import { useSyncedPref } from '#hooks/useSyncedPref';
import { formatInCurrency } from '#util/foreign-details';

/**
 * What arrived or left on the other side, the rate this transfer's stored
 * amounts imply, and the saved market rate on its date for comparison.
 */
export function ExchangeRateDetails({
  counterpart,
}: {
  counterpart: Counterpart;
}) {
  const { t } = useTranslation();
  const budgetPrecision = useBudgetPrecision();
  const [defaultCurrency] = useSyncedPref('defaultCurrencyCode');
  const dateFormat = useDateFormat() || 'MM/dd/yyyy';
  const { account, amount, ownAccount, ownAmount } = counterpart;
  const codeOf = (a: AccountEntity) => a.currency ?? (defaultCurrency || '');
  const precisionOf = (a: AccountEntity) =>
    a.currency_precision ?? budgetPrecision;
  const own = codeOf(ownAccount);
  const other = codeOf(account);
  const date = monthUtilFormat(counterpart.date, dateFormat);
  const otherAmount = formatInCurrency(
    Math.abs(amount),
    other,
    precisionOf(account),
  );
  const foreignFirst = !!ownAccount.currency;
  const from = foreignFirst ? own : other;
  const to = foreignFirst ? other : own;
  const transferRate = effectiveRate(
    foreignFirst ? amount : ownAmount,
    precisionOf(foreignFirst ? account : ownAccount),
    foreignFirst ? ownAmount : amount,
    precisionOf(foreignFirst ? ownAccount : account),
  );
  const marketRate = useMarketRate(
    ownAccount.currency,
    account.currency,
    counterpart.date,
  );

  const displayedMarket =
    marketRate != null && foreignFirst ? 1 / marketRate : marketRate;

  return (
    <View style={{ padding: 10, gap: 2 }} data-testid="exchange-rate-details">
      <Text>
        {amount > 0 ? (
          <Trans>
            {{ amount: otherAmount }} arrived in {{ account: account.name }}
          </Trans>
        ) : (
          <Trans>
            {{ amount: otherAmount }} left {{ account: account.name }}
          </Trans>
        )}
      </Text>
      {transferRate && (
        <Text>
          <Trans>
            Rate of this transfer: 1 {{ from }} = {{ rate: transferRate }}{' '}
            {{ to }}
          </Trans>
        </Text>
      )}
      <Text style={{ color: theme.pageTextSubdued }}>
        {marketRate === undefined
          ? t('Exchange rate on {{date}}: loading…', { date })
          : marketRate === null
            ? t('No exchange rate saved for {{date}}', { date })
            : t('Exchange rate on {{date}}: 1 {{from}} = {{rate}} {{to}}', {
                date,
                from,
                to,
                rate: shownRate(displayedMarket ?? marketRate),
              })}
      </Text>
    </View>
  );
}
