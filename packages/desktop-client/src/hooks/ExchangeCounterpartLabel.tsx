import { use } from 'react';

import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { Tooltip } from '@actual-app/components/tooltip';
import type { TransactionEntity } from '@actual-app/core/types/models';

import { BudgetCounterpartAmount } from '#hooks/BudgetCounterpartAmount';
import { CounterpartAmount } from '#hooks/CounterpartAmount';
import { CurrencyFormatProvider } from '#hooks/currencyFormatContext';
import { ExchangeRateDetails } from '#hooks/ExchangeRateDetails';
import { ExchangeCounterpartsContext } from '#hooks/useExchangeCounterparts';

/** The other leg's amount, in its account's currency, after a transfer payee. */
export function ExchangeCounterpartLabel({
  transactionId,
}: {
  transactionId: TransactionEntity['id'];
}) {
  const counterpart = use(ExchangeCounterpartsContext).get(transactionId);
  if (!counterpart) return null;
  const { account, amount } = counterpart;
  const label =
    account.currency && account.currency_precision != null ? (
      <CurrencyFormatProvider
        currencyCode={account.currency}
        precision={account.currency_precision}
      >
        <CounterpartAmount amount={amount} />
      </CurrencyFormatProvider>
    ) : (
      <BudgetCounterpartAmount amount={amount} />
    );
  return (
    <Tooltip
      content={<ExchangeRateDetails counterpart={counterpart} />}
      style={styles.tooltip}
      placement="bottom start"
      triggerProps={{ delay: 300 }}
    >
      <Text
        data-testid="exchange-counterpart"
        style={{
          color: theme.pageTextSubdued,
          marginLeft: 4,
          whiteSpace: 'nowrap',
          flexShrink: 0,
        }}
      >
        · {label}
      </Text>
    </Tooltip>
  );
}
