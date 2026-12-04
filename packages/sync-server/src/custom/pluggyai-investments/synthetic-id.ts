// >>> CUSTOM: actual-financas — synthetic Pluggy investment aggregate account id

export const PLUGGY_INVESTMENT_ACCOUNT_PREFIX = 'pluggy-inv:';

export function toSyntheticAccountId(itemId: string): string {
  const trimmed = itemId.trim();
  if (!trimmed) {
    throw new Error('itemId is required');
  }
  return `${PLUGGY_INVESTMENT_ACCOUNT_PREFIX}${trimmed}`;
}

export function parseSyntheticAccountId(accountId: string): string | null {
  if (!accountId.startsWith(PLUGGY_INVESTMENT_ACCOUNT_PREFIX)) {
    return null;
  }
  const itemId = accountId
    .slice(PLUGGY_INVESTMENT_ACCOUNT_PREFIX.length)
    .trim();
  return itemId || null;
}

export function isSyntheticInvestmentAccountId(accountId: string): boolean {
  return parseSyntheticAccountId(accountId) != null;
}

// <<< CUSTOM
