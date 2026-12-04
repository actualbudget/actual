// >>> CUSTOM: actual-financas — fetch Pluggy investments for an item

import { filterEligibleHoldings } from './aggregate-holdings';
import type { PluggyInvestmentHolding } from './aggregate-holdings';

export type PluggyInvestmentsClient = {
  fetchInvestments: (
    itemId: string,
  ) => Promise<
    { results?: PluggyInvestmentHolding[] } | PluggyInvestmentHolding[]
  >;
};

export async function fetchInvestmentsForItem(
  client: PluggyInvestmentsClient,
  itemId: string,
): Promise<PluggyInvestmentHolding[]> {
  const response = await client.fetchInvestments(itemId);
  const results = Array.isArray(response) ? response : (response.results ?? []);
  return filterEligibleHoldings(
    results
      .map(normalizeHolding)
      .filter((h): h is PluggyInvestmentHolding => h != null),
  );
}

function normalizeHolding(
  raw: PluggyInvestmentHolding,
): PluggyInvestmentHolding | null {
  if (!raw || typeof raw.id !== 'string') {
    return null;
  }
  const balance = Number(raw.balance);
  if (!Number.isFinite(balance)) {
    return null;
  }
  return {
    id: raw.id,
    name: raw.name ?? raw.id,
    type: raw.type,
    subtype: raw.subtype,
    balance,
    status: raw.status,
    currencyCode: raw.currencyCode ?? 'BRL',
  };
}

// <<< CUSTOM
