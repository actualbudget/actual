import { useTranslation } from 'react-i18next';

import type { AccountEntity } from '@actual-app/core/types/models';

import { useAccounts } from '#hooks/useAccounts';
import { useCurrentEstimates } from '#hooks/useCurrentEstimates';
import { useFormat } from '#hooks/useFormat';
import { useSyncedPref } from '#hooks/useSyncedPref';
import {
  accountGroupEstimate,
  convertedTotalText,
  estimateText,
  groupEstimateKey,
} from '#util/current-estimates';

export type CurrentEstimateLinesProps = {
  account?: AccountEntity;
  /** The register's id: an account, 'onbudget', 'offbudget' or all. */
  accountId?: string;
  /**
   * A sidebar account group: its accounts and stored base total, null until
   * the total loads.
   */
  accountGroup?: { accountIds: string[]; storedBaseAmount: number | null };
};

/**
 * The estimate lines for an account or a group register. Call inside the
 * budget currency format so base amounts format in the budget currency.
 */
export function useCurrentEstimateLines({
  account,
  accountId,
  accountGroup,
}: CurrentEstimateLinesProps): string[] {
  const { t } = useTranslation();
  const estimates = useCurrentEstimates();
  const { data: accounts = [] } = useAccounts();
  const format = useFormat();
  const [baseCurrency = ''] = useSyncedPref('defaultCurrencyCode');
  const formatBase = (amount: number) => format(amount, 'financial');
  if (!estimates) return [];

  if (account) {
    const entry = account.currency
      ? estimates.accounts.find(a => a.id === account.id)
      : undefined;
    return entry
      ? [
          estimateText(t, entry.estimate, account, {
            formatBase,
            baseCurrency,
          }),
          t('Recorded base: {{amount}}', {
            amount: formatBase(entry.storedBaseAmount),
          }),
        ]
      : [];
  }
  if (accountGroup) {
    const { accountIds, storedBaseAmount } = accountGroup;
    const members = estimates.accounts.filter(entry =>
      accountIds.includes(entry.id),
    );
    return storedBaseAmount != null &&
      members.some(entry => entry.nativeBalance !== 0)
      ? [
          convertedTotalText(
            t,
            accountGroupEstimate(storedBaseAmount, members),
            accounts,
            { formatBase },
          ),
        ]
      : [];
  }
  const key = groupEstimateKey(accountId);
  if (!key) return [];
  const hasForeignBalance = estimates.accounts.some(
    entry =>
      entry.nativeBalance !== 0 &&
      inGroup(
        key,
        accounts.find(a => a.id === entry.id),
      ),
  );
  return hasForeignBalance
    ? [convertedTotalText(t, estimates.groups[key], accounts, { formatBase })]
    : [];
}

function inGroup(
  key: 'all' | 'onBudget' | 'offBudget',
  account: Pick<AccountEntity, 'offbudget'> | undefined,
) {
  if (!account) return false;
  return key === 'all' || (key === 'offBudget') === !!account.offbudget;
}
