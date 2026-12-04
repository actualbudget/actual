// >>> CUSTOM: actual-financas — fetch Pluggy investment movements for holdings

import type { PluggyInvestmentHolding } from './aggregate-holdings';
import type { PluggyInvestmentMovement } from './map-investment-transactions';

export type PluggyInvestmentTransactionsClient = {
  fetchAllInvestmentTransactions: (
    investmentId: string,
    options?: { from?: string },
  ) => Promise<PluggyInvestmentMovement[]>;
};

export async function fetchInvestmentTransactionsForHoldings(
  client: PluggyInvestmentTransactionsClient,
  holdings: readonly PluggyInvestmentHolding[],
  startDate: string,
): Promise<PluggyInvestmentMovement[]> {
  const all: PluggyInvestmentMovement[] = [];

  for (const holding of holdings) {
    try {
      const rows = await client.fetchAllInvestmentTransactions(holding.id, {
        from: startDate,
      });
      for (const row of rows ?? []) {
        all.push({
          ...row,
          investmentId: row.investmentId ?? holding.id,
          investmentName: row.investmentName ?? holding.name,
          currencyCode: row.currencyCode ?? holding.currencyCode ?? 'BRL',
        });
      }
    } catch {
      // Skip a single holding failure; continue aggregating the rest.
    }
  }

  return all;
}

// <<< CUSTOM
