import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  balanceToCents,
  filterEligibleHoldings,
  sumHoldingBalances,
} from './aggregate-holdings';

const fixture = JSON.parse(
  readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), 'fixtures/xp-holdings.json'),
    'utf8',
  ),
) as {
  investments: Array<{
    id: string;
    name: string;
    balance: number;
    status: string;
    currencyCode: string;
  }>;
};

describe('aggregate-holdings', () => {
  it('sums eligible balances and excludes TOTAL_WITHDRAWAL', () => {
    const eligible = filterEligibleHoldings(fixture.investments);
    expect(eligible).toHaveLength(4);
    expect(eligible.some(h => h.status === 'TOTAL_WITHDRAWAL')).toBe(false);

    const sum = sumHoldingBalances(fixture.investments);
    expect(sum).toBeCloseTo(77243.3, 2);
    expect(balanceToCents(sum)).toBe(7724330);
  });

  it('returns zero for an empty list', () => {
    expect(sumHoldingBalances([])).toBe(0);
    expect(balanceToCents(0)).toBe(0);
  });
});
