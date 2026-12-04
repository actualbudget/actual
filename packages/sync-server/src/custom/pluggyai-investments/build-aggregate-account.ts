// >>> CUSTOM: actual-financas — build Contas Conectadas pseudo-account

import {
  filterEligibleHoldings,
  sumHoldingBalances,
} from './aggregate-holdings';
import type { PluggyInvestmentHolding } from './aggregate-holdings';
import { toSyntheticAccountId } from './synthetic-id';

export type PluggyInvestmentAggregateAccount = {
  id: string;
  name: string;
  type: 'INVESTMENT';
  subtype: 'AGGREGATE';
  balance: number;
  currencyCode: string;
  taxNumber: null;
  owner: null;
  itemId: string;
  investmentCount: number;
};

export function buildAggregateAccount(input: {
  itemId: string;
  institutionName: string;
  holdings: readonly PluggyInvestmentHolding[];
}): PluggyInvestmentAggregateAccount | null {
  const eligible = filterEligibleHoldings(input.holdings);
  if (eligible.length === 0) {
    return null;
  }

  return {
    id: toSyntheticAccountId(input.itemId),
    name: input.institutionName.trim() || 'Investimentos',
    type: 'INVESTMENT',
    subtype: 'AGGREGATE',
    balance: sumHoldingBalances(eligible),
    currencyCode: eligible[0]?.currencyCode ?? 'BRL',
    taxNumber: null,
    owner: null,
    itemId: input.itemId,
    investmentCount: eligible.length,
  };
}

// <<< CUSTOM
