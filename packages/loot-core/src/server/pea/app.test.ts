import * as db from '#server/db';
import { loadMappings } from '#server/db/mappings';
import { app } from '#server/pea/app';
import { serializePeaSecurities } from '#shared/pea/config';

beforeEach(async () => {
  await global.emptyDatabase()();
  await loadMappings();
});

async function setPref(id: string, value: string) {
  await db.update('preferences', { id, value });
}

// Fictional scenario, amounts in euros:
// - deposit 10,000
// - buy 100 shares @ 50.00, no fees -> -5,000
// - dividend 75
// - one malformed buy (missing #qte:) -> excluded from calculations
// Cash: 10,000 - 5,000 + 75 = 5,075. Invested: 10,000.
// Quoted at 65.00: value 6,500, unrealized 1,500, realized 75,
// total value 6,500 + 5,075 = 11,575.
async function setupPeaAccount() {
  const accountId = await db.insertAccount({
    name: 'PEA fictif',
    offbudget: 1,
  });
  const payeeId = await db.insertPayee({ name: 'ETF Exemple' });

  await setPref('pea-account-id', accountId);
  await setPref(
    'pea-securities',
    serializePeaSecurities([
      { payeeId, ticker: 'AAA.PA', isin: 'FR0000000001' },
    ]),
  );
  await setPref('pea-quotes-url', 'https://quotes.example.test');

  await db.insertTransaction({
    account: accountId,
    date: '2025-01-02',
    amount: 1000000,
    notes: '#versement',
  });
  await db.insertTransaction({
    account: accountId,
    date: '2025-01-03',
    amount: -500000,
    payee: payeeId,
    notes: '#achat #qte:100 #cours:50.00',
  });
  await db.insertTransaction({
    account: accountId,
    date: '2025-03-03',
    amount: 7500,
    payee: payeeId,
    notes: '#dividende',
  });
  await db.insertTransaction({
    account: accountId,
    date: '2025-03-04',
    amount: -10000,
    payee: payeeId,
    notes: '#achat #cours:50.00',
  });

  return { accountId, payeeId };
}

describe('pea-get-summary', () => {
  it('reports not configured when no account is set', async () => {
    const result = await app.handlers['pea-get-summary']({});

    expect(result.configured).toBe(false);
    expect(result.accountMissing).toBe(false);
    expect(result.account).toBeNull();
    expect(result.summary).toBeNull();
    expect(result.configErrors).toEqual([]);
  });

  it('reports a missing account without throwing', async () => {
    await setPref('pea-account-id', 'no-such-account');

    const result = await app.handlers['pea-get-summary']({});

    expect(result.configured).toBe(true);
    expect(result.accountMissing).toBe(true);
    expect(result.account).toBeNull();
    expect(result.summary).toBeNull();
  });

  it('reports a closed account as missing', async () => {
    const accountId = await db.insertAccount({
      name: 'PEA fermé fictif',
      offbudget: 1,
      closed: 1,
    });
    await setPref('pea-account-id', accountId);

    const result = await app.handlers['pea-get-summary']({});

    expect(result.configured).toBe(true);
    expect(result.accountMissing).toBe(true);
    expect(result.account?.closed).toBe(true);
    expect(result.summary).toBeNull();
  });

  it('computes the summary end to end', async () => {
    const { accountId, payeeId } = await setupPeaAccount();

    const result = await app.handlers['pea-get-summary']({
      quotes: {
        [payeeId]: {
          price: 65,
          previousClose: 64,
          source: 'fixture',
          timestamp: '2025-03-05T17:30:00.000Z',
        },
      },
    });

    expect(result.configured).toBe(true);
    expect(result.accountMissing).toBe(false);
    expect(result.account).toEqual({
      id: accountId,
      name: 'PEA fictif',
      offbudget: true,
      closed: false,
    });
    expect(result.configErrors).toEqual([]);
    expect(result.config.securities).toEqual([
      { payeeId, ticker: 'AAA.PA', isin: 'FR0000000001' },
    ]);
    expect(result.config.quotesUrl).toBe('https://quotes.example.test');

    const summary = result.summary;
    expect(summary).not.toBeNull();
    expect(summary?.invested).toBe(1000000);
    expect(summary?.cash).toBe(507500);
    expect(summary?.realizedGain).toBe(7500);
    expect(summary?.dividends).toBe(7500);
    expect(summary?.unrealizedGain).toBe(150000);
    expect(summary?.totalValue).toBe(1157500);
    expect(summary?.quotesComplete).toBe(true);
    expect(summary?.positions).toHaveLength(1);
    expect(summary?.positions[0]).toMatchObject({
      payeeId,
      quantity: 100,
      averageCost: 50,
      value: 650000,
      unrealizedGain: 150000,
      dayContribution: 10000,
    });

    // The malformed buy is reported and excluded, never silent.
    expect(summary?.malformed).toHaveLength(1);
    expect(summary?.malformed[0].errors.map(error => error.code)).toContain(
      'missing-quantity',
    );
  });

  it('flags incomplete quotes when no quote is provided', async () => {
    await setupPeaAccount();

    const result = await app.handlers['pea-get-summary']({});

    expect(result.summary?.quotesComplete).toBe(false);
    expect(result.summary?.positions[0].value).toBeNull();
    expect(result.summary?.positions[0].unrealizedGain).toBeNull();
    expect(result.summary?.cash).toBe(507500);
  });

  it('keeps computing with invalid securities config and reports it', async () => {
    await setupPeaAccount();
    await setPref('pea-securities', '{not json');

    const result = await app.handlers['pea-get-summary']({});

    expect(result.configErrors.map(error => error.code)).toContain(
      'invalid-json',
    );
    expect(result.config.securities).toEqual([]);
    expect(result.summary?.cash).toBe(507500);
  });
});
