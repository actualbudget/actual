import type { PeaQuote, PeaTransactionInput } from './types';

// Reference fixture, entirely fictional. The expected results below
// were computed by hand and are frozen: this is the non-regression
// net for the PEA calculations.
//
// Scenario, amounts in euros:
// - deposit 10,000
// - buy 100 ETF @ 50.00, no fees            -> -5,000
// - buy 50 ETF @ 60.00, fees 10             -> -3,010
//   ETF: 150 shares, cost 8,010, average cost 53.40
// - ETF dividend 75
// - sell 30 ETF @ 70.00, fees 5             -> +2,095
//   sold cost 30 * 53.40 = 1,602, realized +493
//   ETF: 120 shares, remaining cost 6,408, average cost still 53.40
// - buy 10 shares @ 100.00, fees 2          -> -1,002
// - dividend 20 on those shares
// - sell all 10 @ 90.00, fees 2             -> +898
//   realized 898 - 1,002 = -104, position closed
// - withdrawal 500
//
// Cash: 10,000 - 5,000 - 3,010 + 75 + 2,095 - 1,002 + 20 + 898 - 500
//     = 3,576
// Invested: 10,000 - 500 = 9,500
// Realized: 493 - 104 + 75 + 20 = 484
// ETF quoted at 65.00: value 120 * 65 = 7,800,
// unrealized 7,800 - 6,408 = 1,392
// Total value: 7,800 + 3,576 = 11,376
// Control: 9,500 + 484 + 1,392 = 11,376

export const peaFixtureTransactions: PeaTransactionInput[] = [
  {
    id: 'fixture-deposit',
    date: '2025-01-02',
    amount: 1000000,
    payeeId: null,
    notes: '#versement',
  },
  {
    id: 'fixture-buy-etf-1',
    date: '2025-01-03',
    amount: -500000,
    payeeId: 'etf-exemple',
    notes: '#achat #qte:100 #cours:50.00',
  },
  {
    id: 'fixture-buy-etf-2',
    date: '2025-02-03',
    amount: -301000,
    payeeId: 'etf-exemple',
    notes: '#achat #qte:50 #cours:60.00 #frais:10.00',
  },
  {
    id: 'fixture-dividend-etf',
    date: '2025-03-03',
    amount: 7500,
    payeeId: 'etf-exemple',
    notes: '#dividende',
  },
  {
    id: 'fixture-sell-etf',
    date: '2025-04-03',
    amount: 209500,
    payeeId: 'etf-exemple',
    notes: '#vente #qte:30 #cours:70.00 #frais:5.00',
  },
  {
    id: 'fixture-buy-share',
    date: '2025-05-05',
    amount: -100200,
    payeeId: 'action-exemple',
    notes: '#achat #qte:10 #cours:100.00 #frais:2.00',
  },
  {
    id: 'fixture-dividend-share',
    date: '2025-06-02',
    amount: 2000,
    payeeId: 'action-exemple',
    notes: '#dividende',
  },
  {
    id: 'fixture-sell-share',
    date: '2025-07-01',
    amount: 89800,
    payeeId: 'action-exemple',
    notes: '#vente #qte:10 #cours:90.00 #frais:2.00',
  },
  {
    id: 'fixture-withdrawal',
    date: '2025-08-01',
    amount: -50000,
    payeeId: null,
    notes: '#retrait',
  },
];

export const peaFixtureQuotes: Record<string, PeaQuote> = {
  'etf-exemple': {
    price: 65,
    dayChangePercent: 2,
    source: 'fixture',
    timestamp: '2025-08-04T15:30:00.000Z',
  },
};

// Expected summary, in cents unless noted otherwise.
export const peaFixtureExpected = {
  invested: 950000,
  cash: 357600,
  realizedGain: 48400,
  dividends: 9500,
  unrealizedGain: 139200,
  totalValue: 1137600,
  etf: {
    quantity: 120,
    costBasis: 640800,
    averageCost: 53.4,
    value: 780000,
    unrealizedGain: 139200,
    realizedGain: 49300,
    dividends: 7500,
    // 780,000 - 780,000 / 1.02
    dayContribution: 780000 - 780000 / 1.02,
    allocation: 780000 / 1137600,
  },
  share: {
    quantity: 0,
    realizedGain: -10400,
    dividends: 2000,
  },
};
