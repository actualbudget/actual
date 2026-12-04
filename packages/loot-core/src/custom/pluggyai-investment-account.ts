// >>> CUSTOM: actual-financas — detect Pluggy investment aggregate account ids

export const PLUGGY_INVESTMENT_ACCOUNT_PREFIX = 'pluggy-inv:';

export function isPluggyInvestmentAggregateAccountId(
  accountId: string | null | undefined,
): boolean {
  return (
    typeof accountId === 'string' &&
    accountId.startsWith(PLUGGY_INVESTMENT_ACCOUNT_PREFIX) &&
    accountId.length > PLUGGY_INVESTMENT_ACCOUNT_PREFIX.length
  );
}

/** Investment aggregates are always off-budget (spec RF-004). */
export function resolvePluggyLinkOffBudget(
  accountId: string,
  requestedOffBudget: boolean,
): boolean {
  if (isPluggyInvestmentAggregateAccountId(accountId)) {
    return true;
  }
  return requestedOffBudget;
}

// <<< CUSTOM
