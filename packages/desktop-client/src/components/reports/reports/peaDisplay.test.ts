import type { PeaSummary } from '@actual-app/core/shared/pea/types';
import { describe, expect, it } from 'vitest';

import {
  peaAllocationRows,
  peaGlobalResult,
  peaMalformedReasonCounts,
  peaRealizedResults,
  peaSecuritiesValue,
  peaSign,
} from './peaDisplay';

// Fictional summary: invested 10 000, one quoted position worth 6 500
// (cost 5 000), cash 5 075, dividends 75.
function makeSummary(overrides: Partial<PeaSummary> = {}): PeaSummary {
  return {
    invested: 1_000_000,
    cash: 507_500,
    positions: [
      {
        payeeId: 'payee-a',
        quantity: 100,
        costBasis: 500_000,
        averageCost: 50,
        quote: {
          price: 65,
          previousClose: 64,
          source: 'fictional',
          timestamp: '2026-01-01T00:00:00.000Z',
        },
        value: 650_000,
        unrealizedGain: 150_000,
        dayContribution: 10_000,
        allocation: 650_000 / 1_157_500,
      },
    ],
    securityResults: [
      { payeeId: 'payee-a', realizedGain: 0, dividends: 7_500, quantity: 100 },
      { payeeId: 'payee-b', realizedGain: -20_000, dividends: 0, quantity: 0 },
      { payeeId: 'payee-c', realizedGain: 0, dividends: 0, quantity: 10 },
    ],
    realizedGain: 7_500,
    dividends: 7_500,
    unrealizedGain: 150_000,
    totalValue: 1_157_500,
    dayContribution: 10_000,
    quotesComplete: true,
    malformed: [
      {
        transactionId: 'tx-1',
        date: '2026-01-02',
        amount: -100_000,
        payeeId: 'payee-a',
        notes: '#achat',
        errors: [{ code: 'missing-quantity' }, { code: 'missing-price' }],
      },
      {
        transactionId: 'tx-2',
        date: '2026-01-03',
        amount: -100_000,
        payeeId: 'payee-a',
        notes: '#achat',
        errors: [{ code: 'missing-quantity' }],
      },
    ],
    ...overrides,
  };
}

describe('peaDisplay', () => {
  it('builds allocation rows including cash, largest first', () => {
    const rows = peaAllocationRows(makeSummary());
    expect(rows.map(row => row.payeeId)).toEqual(['payee-a', null]);
    expect(rows[0].fraction).toBeCloseTo(650_000 / 1_157_500);
    expect(rows[1].fraction).toBeCloseTo(507_500 / 1_157_500);
  });

  it('returns no allocation rows for a non-positive total', () => {
    expect(peaAllocationRows(makeSummary({ totalValue: 0 }))).toEqual([]);
  });

  it('derives securities value and global result when quotes are complete', () => {
    const summary = makeSummary();
    expect(peaSecuritiesValue(summary)).toBe(650_000);
    expect(peaGlobalResult(summary)).toBe(157_500);
    // Control equation: invested + global result = total value.
    expect(summary.invested + (peaGlobalResult(summary) ?? 0)).toBe(
      summary.totalValue,
    );
  });

  it('hides totals when quotes are incomplete', () => {
    const summary = makeSummary({ quotesComplete: false });
    expect(peaSecuritiesValue(summary)).toBeNull();
    expect(peaGlobalResult(summary)).toBeNull();
  });

  it('keeps only securities with a realized result or dividends', () => {
    expect(
      peaRealizedResults(makeSummary()).map(result => result.payeeId),
    ).toEqual(['payee-a', 'payee-b']);
  });

  it('groups malformed reasons by code, most frequent first', () => {
    expect(peaMalformedReasonCounts(makeSummary())).toEqual([
      { code: 'missing-quantity', count: 2 },
      { code: 'missing-price', count: 1 },
    ]);
  });

  it('classifies signs', () => {
    expect(peaSign(1)).toBe('positive');
    expect(peaSign(-1)).toBe('negative');
    expect(peaSign(0)).toBe('neutral');
  });
});
