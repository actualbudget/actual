import { computePeaSummary } from './calculations';
import {
  peaFixtureExpected,
  peaFixtureQuotes,
  peaFixtureTransactions,
} from './fixtures';
import type { PeaQuote, PeaTransactionInput } from './types';

function transaction(
  overrides: Partial<PeaTransactionInput>,
): PeaTransactionInput {
  return {
    id: 'tx',
    date: '2025-01-01',
    amount: 0,
    payeeId: null,
    notes: null,
    ...overrides,
  };
}

function quote(overrides: Partial<PeaQuote>): PeaQuote {
  return {
    price: 100,
    source: 'test',
    timestamp: '2025-01-02T15:30:00.000Z',
    ...overrides,
  };
}

describe('computePeaSummary', () => {
  test('matches the hand-computed reference fixture', () => {
    const summary = computePeaSummary(peaFixtureTransactions, peaFixtureQuotes);
    const expected = peaFixtureExpected;

    expect(summary.malformed).toEqual([]);
    expect(summary.invested).toBe(expected.invested);
    expect(summary.cash).toBe(expected.cash);
    expect(summary.realizedGain).toBe(expected.realizedGain);
    expect(summary.dividends).toBe(expected.dividends);
    expect(summary.unrealizedGain).toBeCloseTo(expected.unrealizedGain, 6);
    expect(summary.totalValue).toBeCloseTo(expected.totalValue, 6);
    expect(summary.quotesComplete).toBe(true);

    expect(summary.positions).toHaveLength(1);
    const position = summary.positions[0];
    expect(position.payeeId).toBe('etf-exemple');
    expect(position.quantity).toBe(expected.etf.quantity);
    expect(position.costBasis).toBe(expected.etf.costBasis);
    expect(position.averageCost).toBeCloseTo(expected.etf.averageCost, 10);
    expect(position.value).toBe(expected.etf.value);
    expect(position.unrealizedGain).toBeCloseTo(expected.etf.unrealizedGain, 6);
    expect(position.dayContribution).toBeCloseTo(
      expected.etf.dayContribution,
      6,
    );
    expect(position.allocation).toBeCloseTo(expected.etf.allocation, 10);
    expect(summary.dayContribution).toBeCloseTo(
      expected.etf.dayContribution,
      6,
    );

    const results = Object.fromEntries(
      summary.securityResults.map(result => [result.payeeId, result]),
    );
    expect(results['etf-exemple'].realizedGain).toBe(expected.etf.realizedGain);
    expect(results['etf-exemple'].dividends).toBe(expected.etf.dividends);
    expect(results['action-exemple'].quantity).toBe(0);
    expect(results['action-exemple'].realizedGain).toBe(
      expected.share.realizedGain,
    );
    expect(results['action-exemple'].dividends).toBe(expected.share.dividends);
  });

  test('control equation: invested + realized + unrealized = total value', () => {
    const summary = computePeaSummary(peaFixtureTransactions, peaFixtureQuotes);
    expect(
      summary.invested + summary.realizedGain + summary.unrealizedGain,
    ).toBeCloseTo(summary.totalValue, 6);
  });

  test('average cost over successive buys, unchanged by a partial sale', () => {
    const summary = computePeaSummary(
      [
        transaction({
          id: 'buy-1',
          date: '2025-01-01',
          amount: -100000,
          payeeId: 'a',
          notes: '#achat #qte:10 #cours:100',
        }),
        transaction({
          id: 'buy-2',
          date: '2025-02-01',
          amount: -120000,
          payeeId: 'a',
          notes: '#achat #qte:10 #cours:120',
        }),
        transaction({
          id: 'sell',
          date: '2025-03-01',
          amount: 65000,
          payeeId: 'a',
          notes: '#vente #qte:5 #cours:130',
        }),
      ],
      {},
    );
    expect(summary.positions).toHaveLength(1);
    // (1,000 + 1,200) / 20 = 110 before and after the sale.
    expect(summary.positions[0].averageCost).toBe(110);
    expect(summary.positions[0].quantity).toBe(15);
    expect(summary.positions[0].costBasis).toBe(165000);
    // Realized: 650 - 5 * 110 = 100 EUR.
    expect(summary.realizedGain).toBe(10000);
  });

  test('a fully sold security leaves the open positions', () => {
    const summary = computePeaSummary(
      [
        transaction({
          id: 'buy',
          amount: -100000,
          payeeId: 'a',
          notes: '#achat #qte:10 #cours:100',
        }),
        transaction({
          id: 'sell',
          date: '2025-02-01',
          amount: 110000,
          payeeId: 'a',
          notes: '#vente #qte:10 #cours:110',
        }),
      ],
      { a: quote({ price: 120 }) },
    );
    expect(summary.positions).toEqual([]);
    expect(summary.securityResults).toEqual([
      { payeeId: 'a', realizedGain: 10000, dividends: 0, quantity: 0 },
    ]);
    expect(summary.cash).toBe(10000);
    expect(summary.totalValue).toBe(10000);
    expect(summary.quotesComplete).toBe(true);
  });

  test('an oversell is reported and excluded', () => {
    const summary = computePeaSummary(
      [
        transaction({
          id: 'buy',
          amount: -100000,
          payeeId: 'a',
          notes: '#achat #qte:10 #cours:100',
        }),
        transaction({
          id: 'sell-too-much',
          date: '2025-02-01',
          amount: 165000,
          payeeId: 'a',
          notes: '#vente #qte:15 #cours:110',
        }),
      ],
      {},
    );
    expect(summary.malformed).toHaveLength(1);
    expect(summary.malformed[0].transactionId).toBe('sell-too-much');
    expect(summary.malformed[0].errors).toEqual([{ code: 'oversell' }]);
    expect(summary.positions[0].quantity).toBe(10);
    expect(summary.cash).toBe(-100000);
    expect(summary.realizedGain).toBe(0);
  });

  test('malformed transactions are collected and excluded', () => {
    const summary = computePeaSummary(
      [
        transaction({
          id: 'deposit',
          amount: 100000,
          notes: '#versement',
        }),
        transaction({
          id: 'no-tags',
          date: '2025-01-02',
          amount: -50000,
          payeeId: 'a',
          notes: 'achat libre',
        }),
        transaction({
          id: 'no-payee',
          date: '2025-01-03',
          amount: -50000,
          notes: '#achat #qte:5 #cours:100',
        }),
      ],
      {},
    );
    expect(summary.malformed.map(entry => entry.transactionId)).toEqual([
      'no-tags',
      'no-payee',
    ]);
    expect(summary.malformed[0].errors[0].code).toBe('missing-operation');
    expect(summary.malformed[1].errors[0].code).toBe('missing-payee');
    expect(summary.cash).toBe(100000);
    expect(summary.invested).toBe(100000);
    expect(summary.positions).toEqual([]);
  });

  test('deposits and withdrawals drive invested and cash only', () => {
    const summary = computePeaSummary(
      [
        transaction({ id: 'd1', amount: 100000, notes: '#versement' }),
        transaction({
          id: 'w1',
          date: '2025-02-01',
          amount: -30000,
          notes: '#retrait',
        }),
        transaction({
          id: 'div',
          date: '2025-03-01',
          amount: 5000,
          payeeId: 'a',
          notes: '#dividende',
        }),
      ],
      {},
    );
    expect(summary.invested).toBe(70000);
    expect(summary.cash).toBe(75000);
    expect(summary.dividends).toBe(5000);
    expect(summary.realizedGain).toBe(5000);
  });

  test('day contribution from previous close when no percent is given', () => {
    const summary = computePeaSummary(
      [
        transaction({
          id: 'buy',
          amount: -100000,
          payeeId: 'a',
          notes: '#achat #qte:10 #cours:100',
        }),
      ],
      { a: quote({ price: 110, previousClose: 105 }) },
    );
    // 10 * (110 - 105) = 50 EUR.
    expect(summary.positions[0].dayContribution).toBe(5000);
    expect(summary.dayContribution).toBe(5000);
  });

  test('day change percent takes priority over previous close', () => {
    const summary = computePeaSummary(
      [
        transaction({
          id: 'buy',
          amount: -100000,
          payeeId: 'a',
          notes: '#achat #qte:10 #cours:100',
        }),
      ],
      {
        a: quote({ price: 110, previousClose: 105, dayChangePercent: 10 }),
      },
    );
    // Value 1,100 EUR after +10%: contribution 100 EUR, not 50.
    expect(summary.positions[0].dayContribution).toBeCloseTo(10000, 6);
  });

  test('no day data means a null contribution, never a derived one', () => {
    const summary = computePeaSummary(
      [
        transaction({
          id: 'buy',
          amount: -100000,
          payeeId: 'a',
          notes: '#achat #qte:10 #cours:100',
        }),
      ],
      { a: quote({ price: 110 }) },
    );
    expect(summary.positions[0].dayContribution).toBeNull();
    expect(summary.dayContribution).toBeNull();
  });

  test('a position without a quote is flagged, never valued at cost', () => {
    const summary = computePeaSummary(
      [
        transaction({
          id: 'deposit',
          amount: 200000,
          notes: '#versement',
        }),
        transaction({
          id: 'buy-a',
          date: '2025-01-02',
          amount: -100000,
          payeeId: 'a',
          notes: '#achat #qte:10 #cours:100',
        }),
        transaction({
          id: 'buy-b',
          date: '2025-01-03',
          amount: -50000,
          payeeId: 'b',
          notes: '#achat #qte:5 #cours:100',
        }),
      ],
      { a: quote({ price: 120 }) },
    );
    expect(summary.quotesComplete).toBe(false);
    const unquoted = summary.positions.find(
      position => position.payeeId === 'b',
    );
    expect(unquoted?.quote).toBeNull();
    expect(unquoted?.value).toBeNull();
    expect(unquoted?.unrealizedGain).toBeNull();
    expect(unquoted?.allocation).toBeNull();
    expect(unquoted?.averageCost).toBe(100);
  });

  test('allocation is relative to securities plus cash', () => {
    const summary = computePeaSummary(
      [
        transaction({ id: 'deposit', amount: 200000, notes: '#versement' }),
        transaction({
          id: 'buy',
          date: '2025-01-02',
          amount: -100000,
          payeeId: 'a',
          notes: '#achat #qte:10 #cours:100',
        }),
      ],
      { a: quote({ price: 100 }) },
    );
    // 1,000 EUR of securities, 1,000 EUR of cash.
    expect(summary.positions[0].allocation).toBe(0.5);
    expect(summary.totalValue).toBe(200000);
  });

  test('same-day operations keep their input order', () => {
    const buy = transaction({
      id: 'buy',
      amount: -100000,
      payeeId: 'a',
      notes: '#achat #qte:10 #cours:100',
    });
    const sell = transaction({
      id: 'sell',
      amount: 110000,
      payeeId: 'a',
      notes: '#vente #qte:10 #cours:110',
    });
    expect(computePeaSummary([buy, sell], {}).malformed).toEqual([]);
    const reversed = computePeaSummary([sell, buy], {});
    expect(reversed.malformed).toHaveLength(1);
    expect(reversed.malformed[0].errors[0].code).toBe('oversell');
  });

  test('empty input gives an empty summary', () => {
    const summary = computePeaSummary([], {});
    expect(summary.invested).toBe(0);
    expect(summary.cash).toBe(0);
    expect(summary.positions).toEqual([]);
    expect(summary.malformed).toEqual([]);
    expect(summary.quotesComplete).toBe(true);
    expect(summary.dayContribution).toBeNull();
  });
});
