import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import { send } from '@actual-app/core/platform/client/connection';
import type { AccountEntity } from '@actual-app/core/types/models';

import { useCategoryCurrencies } from '#hooks/useCategoryCurrencies';
import { useDateFormat } from '#hooks/useDateFormat';
import { useExchangeRates } from '#hooks/useExchangeRates';
import { useLanguage } from '#hooks/useLocale';
import { useMultiCurrency } from '#hooks/useMultiCurrency';
import { useOnBudgetAccounts } from '#hooks/useOnBudgetAccounts';
import { updateExchangeRates } from '#hooks/useUpdateExchangeRates';

import { describeMissingRates } from './missingRates';
import type { MissingExchangeRates } from './missingRates';

type Place = 'account' | 'budget';

// Currencies whose warning was closed, in each place it is shown; it comes
// back when the app reopens
const dismissedCurrencies: Record<Place, Set<string>> = {
  account: new Set(),
  budget: new Set(),
};

type MissingRatesBannerProps = {
  account: Pick<AccountEntity, 'currency'>;
};

// Warns on the page of an account in another currency that its balances
// may not be converted accurately, because exchange rates are missing. The
// desktop account page keeps the banner when moving to another account, so
// everything shown is looked up by the account's currency.
export function MissingRatesBanner({ account }: MissingRatesBannerProps) {
  const { isEnabled, defaultCurrencyCode, getAccountCurrency } =
    useMultiCurrency();
  const currency = getAccountCurrency(account);
  const isForeign = isEnabled && currency !== defaultCurrencyCode;

  return (
    <MissingRatesWarning
      place="account"
      currencies={isForeign ? [currency] : []}
      style={{ marginTop: 12 }}
    />
  );
}

type BudgetMissingRatesBannerProps = {
  style?: CSSProperties;
};

// Warns on the budget that it may not be accurate, because exchange rates
// are missing for the currencies it converts: those of on budget accounts
// and of categories budgeted in another currency. Until a rate exists, their
// amounts count as if they were in the default currency.
export function BudgetMissingRatesBanner({
  style,
}: BudgetMissingRatesBannerProps) {
  const { isEnabled, defaultCurrencyCode, getAccountCurrency } =
    useMultiCurrency();
  const { data: accounts = [] } = useOnBudgetAccounts();
  const { currencies: lines } = useCategoryCurrencies();

  const currencies = isEnabled
    ? [
        ...new Set([
          ...accounts.map(account => getAccountCurrency(account)),
          ...lines.map(line => line.currency),
        ]),
      ]
        .filter(currency => currency !== defaultCurrencyCode)
        .sort()
    : [];

  return (
    <MissingRatesWarning place="budget" currencies={currencies} style={style} />
  );
}

type MissingRatesWarningProps = {
  place: Place;
  // The currencies other than the default one to warn about
  currencies: readonly string[];
  style?: CSSProperties;
};

function MissingRatesWarning({
  place,
  currencies,
  style,
}: MissingRatesWarningProps) {
  const { t } = useTranslation();
  const language = useLanguage();
  const dateFormat = useDateFormat() || 'MM/dd/yyyy';
  const isChecked = currencies.length > 0;
  // Checked again whenever rates change, e.g. after an update
  const { exchangeRates, isLoading } = useExchangeRates({
    enabled: isChecked,
  });
  const [allMissing, setAllMissing] = useState<MissingExchangeRates[]>([]);
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(
    () => new Set(dismissedCurrencies[place]),
  );
  const [isUpdating, setIsUpdating] = useState(false);
  const [error, setError] = useState<{
    currencies: string;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!isChecked || isLoading) {
      return;
    }
    let isCurrent = true;
    send('exchange-rates-missing')
      .then(missingRates => {
        if (isCurrent) {
          setAllMissing(missingRates);
        }
      })
      // The warning stays as it was until the next change
      .catch(() => null);
    return () => {
      isCurrent = false;
    };
  }, [exchangeRates, isChecked, isLoading]);

  const missing = allMissing.filter(
    entry =>
      currencies.includes(entry.currency) && !dismissed.has(entry.currency),
  );
  if (missing.length === 0) {
    return null;
  }
  const missingCurrencies = missing.map(entry => entry.currency);
  // An error belongs to the currencies it was shown for, e.g. not to the
  // next account the desktop account page moves to
  const errorKey = missingCurrencies.join(',');
  const currencyList = new Intl.ListFormat(language, {
    type: 'conjunction',
  }).format(missingCurrencies);

  const onUpdate = async () => {
    setIsUpdating(true);
    setError(null);
    const status = await updateExchangeRates();
    if (status.errors.length > 0) {
      setError({ currencies: errorKey, message: status.errors.join('; ') });
    }
    setIsUpdating(false);
  };

  return (
    <View
      role="status"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 10,
        padding: '8px 12px',
        borderRadius: 6,
        border: `1px solid ${theme.warningBorder}`,
        backgroundColor: theme.warningBackground,
        color: theme.warningText,
        ...style,
      }}
    >
      <View style={{ flex: 1, minWidth: 200, lineHeight: 1.5 }}>
        <Text style={{ fontWeight: 600 }}>
          {place === 'account' ? (
            <Trans>
              Some {{ currency: currencyList }} exchange rates are missing, so
              converted balances may not be accurate.
            </Trans>
          ) : (
            <Trans>
              Some {{ currencies: currencyList }} exchange rates are missing, so
              the budget may not be accurate.
            </Trans>
          )}
        </Text>
        {describeMissingRates(missing, t, dateFormat).map(sentence => (
          <Text key={sentence}>{sentence}</Text>
        ))}
        {error?.currencies === errorKey && (
          <Text style={{ color: theme.errorText }}>
            {t('Could not update: {{error}}', { error: error.message })}
          </Text>
        )}
      </View>
      <Button isDisabled={isUpdating} onPress={() => void onUpdate()}>
        {isUpdating ? t('Updating…') : t('Update now')}
      </Button>
      <Button
        variant="bare"
        onPress={() => {
          for (const currency of missingCurrencies) {
            dismissedCurrencies[place].add(currency);
          }
          setDismissed(new Set(dismissedCurrencies[place]));
        }}
      >
        <Trans>Dismiss</Trans>
      </Button>
    </View>
  );
}
