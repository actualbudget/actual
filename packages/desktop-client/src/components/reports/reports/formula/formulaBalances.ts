import * as months from '@actual-app/core/shared/months';
import { q } from '@actual-app/core/shared/query';
import { integerToAmount } from '@actual-app/core/shared/util';
import type { TFunction } from 'i18next';

import type { SimpleAccount } from '#components/formula/formulaQueries';
import { aqlQuery } from '#queries/aqlQuery';

export type BalanceHistory = Map<string, (month: string) => number>;

export async function loadBalanceHistory(
  names: string[],
  accounts: SimpleAccount[],
  end: string,
  through: string,
  t: TFunction,
): Promise<BalanceHistory> {
  const history: BalanceHistory = new Map();
  for (const name of names) {
    let account = accounts.find(item => item.id === name);
    if (!account) {
      const matches = accounts.filter(item => item.name === name);
      if (matches.length > 1) {
        throw new Error(
          t('Multiple accounts named "{{name}}". Use an account ID.', { name }),
        );
      }
      account = matches[0];
    }
    if (!account) throw new Error(t('Unknown account "{{name}}"', { name }));

    // Include all earlier transactions, even before the first displayed month.
    const transactions = q('transactions').filter({ account: account.id });
    const key = { $month: '$date' };
    const result = await aqlQuery(
      transactions
        .filter({ date: { $lte: through } })
        .groupBy([key])
        .select([{ key }, { total: { $sum: '$amount' } }]),
    );
    const rows: Array<{ key: string; total: number }> = result.data;
    let cents = 0;
    const closings = rows
      .sort((a, b) => a.key.localeCompare(b.key))
      .map(row => {
        cents += row.total;
        return { month: row.key, balance: integerToAmount(cents) };
      })
      .reverse();

    // A forward offset needs the rest of the final month in later balances,
    // while the displayed closing balance stops at the selected day.
    let partial: number | undefined;
    if (through > end && end < months.lastDayOfMonth(end)) {
      const cutoff = await aqlQuery(
        transactions
          .filter({ date: { $lte: end } })
          .calculate({ $sum: '$amount' }),
      );
      partial = integerToAmount(cutoff.data ?? 0);
    }
    history.set(name, month => {
      if (partial !== undefined && month === months.getMonth(end)) {
        return partial;
      }
      return closings.find(row => row.month <= month)?.balance ?? 0;
    });
  }
  return history;
}
