import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { mapInvestmentTransactions } from './map-investment-transactions';

const fixture = JSON.parse(
  readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), 'fixtures/xp-holdings.json'),
    'utf8',
  ),
) as {
  transactions: Array<{
    id: string;
    investmentId: string;
    investmentName: string;
    type: string;
    movementType: string;
    amount: number;
    date: string;
    currencyCode: string;
  }>;
};

describe('mapInvestmentTransactions', () => {
  it('maps BUY/SELL/INTEREST with stable ids and coherent signs', () => {
    const mapped = mapInvestmentTransactions(
      fixture.transactions,
      '2026-01-01',
    );

    expect(mapped).toHaveLength(3);
    expect(new Set(mapped.map(t => t.transactionId)).size).toBe(3);

    const buy = mapped.find(t => t.transactionId === 'tx-buy-1');
    const interest = mapped.find(t => t.transactionId === 'tx-interest-1');
    const sell = mapped.find(t => t.transactionId === 'tx-sell-1');

    expect(buy?.transactionAmount.amount).toBe(-50000);
    expect(interest?.transactionAmount.amount).toBe(921.5);
    expect(sell?.transactionAmount.amount).toBe(100);
    expect(interest?.payeeName).toMatch(/CDB PAULISTA/);
    expect(interest?.notes).toMatch(/INTEREST/);
    expect(mapped.every(t => t.booked)).toBe(true);
  });

  it('filters by startDate', () => {
    const mapped = mapInvestmentTransactions(
      fixture.transactions,
      '2026-04-01',
    );
    expect(mapped.map(t => t.transactionId).sort()).toEqual([
      'tx-interest-1',
      'tx-sell-1',
    ]);
  });

  it('does not set a Pluggy category field for Actual', () => {
    const mapped = mapInvestmentTransactions(
      fixture.transactions,
      '2026-01-01',
    );
    for (const tx of mapped) {
      expect(tx).not.toHaveProperty('category');
    }
  });
});
