// >>> CUSTOM: actual-financas — aggregate Pluggy investment holdings

export type PluggyInvestmentHolding = {
  id: string;
  name: string;
  type?: string;
  subtype?: string;
  balance: number;
  status?: string;
  currencyCode?: string;
};

export function isEligibleHolding(holding: PluggyInvestmentHolding): boolean {
  const status = (holding.status ?? 'ACTIVE').toUpperCase();
  if (status === 'TOTAL_WITHDRAWAL') {
    return false;
  }
  return (
    typeof holding.balance === 'number' && Number.isFinite(holding.balance)
  );
}

export function filterEligibleHoldings(
  holdings: readonly PluggyInvestmentHolding[],
): PluggyInvestmentHolding[] {
  return holdings.filter(isEligibleHolding);
}

export function sumHoldingBalances(
  holdings: readonly PluggyInvestmentHolding[],
): number {
  return filterEligibleHoldings(holdings).reduce(
    (total, holding) => total + holding.balance,
    0,
  );
}

export function balanceToCents(balance: number): number {
  return Math.round(balance * 100);
}

// <<< CUSTOM
