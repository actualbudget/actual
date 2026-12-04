// >>> CUSTOM: actual-financas — BankSyncResponse for investment aggregate

import { balanceToCents, sumHoldingBalances } from './aggregate-holdings';
import type { PluggyInvestmentHolding } from './aggregate-holdings';
import { mapInvestmentTransactions } from './map-investment-transactions';
import type { PluggyInvestmentMovement } from './map-investment-transactions';

export type InvestmentSyncResponse = {
  balances: Array<{
    balanceAmount: { amount: number; currency: string };
    balanceType: 'expected';
    referenceDate: string;
  }>;
  startingBalance: number;
  transactions: {
    all: ReturnType<typeof mapInvestmentTransactions>;
    booked: ReturnType<typeof mapInvestmentTransactions>;
    pending: [];
  };
};

export function buildInvestmentSyncResponse(input: {
  holdings: readonly PluggyInvestmentHolding[];
  movements: readonly PluggyInvestmentMovement[];
  startDate: string;
  referenceDate?: string;
  currencyCode?: string;
}): InvestmentSyncResponse {
  const currency = input.currencyCode ?? 'BRL';
  const balance = sumHoldingBalances(input.holdings);
  const startingBalance = balanceToCents(balance);
  const referenceDate =
    input.referenceDate ?? new Date().toISOString().slice(0, 10);

  const mapped = mapInvestmentTransactions(input.movements, input.startDate);

  return {
    balances: [
      {
        balanceAmount: { amount: startingBalance, currency },
        balanceType: 'expected',
        referenceDate,
      },
    ],
    startingBalance,
    transactions: {
      all: mapped,
      booked: mapped,
      pending: [],
    },
  };
}

// <<< CUSTOM
