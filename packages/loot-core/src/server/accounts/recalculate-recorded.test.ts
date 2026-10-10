import * as db from '#server/db';
import { loadMappings } from '#server/db/mappings';
import {
  exchangeRateId,
  app as exchangeRatesApp,
} from '#server/exchange-rates/app';
import * as prefs from '#server/prefs';
import {
  amountPair,
  encodingOf,
  exchangeRateSpec,
} from '#server/sync/coupled-cells';
import { loadRules } from '#server/transactions/transaction-rules';
import { undo } from '#server/undo';
import { utcMidnight } from '#shared/exchange-rate';

import { app } from './app';
import { previewRecalculateRecordedValues } from './recalculate-recorded';

vi.mock('#server/main', () => ({ getDefaultDocumentDir: vi.fn() }));

const recalculate = app.handlers['accounts/recalculate-recorded'];
const saveManualRate = exchangeRatesApp.handlers['exchange-rates/save'];

let order = 0;
function row(
  id: string,
  account: string,
  amount: number,
  native: number | null,
  fields: {
    date?: number;
    isParent?: boolean;
    parent?: string;
    tombstone?: boolean;
    reconciled?: boolean;
    category?: string;
    transferred_id?: string | null;
    description?: string | null;
  } = {},
) {
  db.runQuery(
    `INSERT INTO transactions (id, acct, date, amount, transaction_amount,
       isParent, isChild, parent_id, tombstone, reconciled, category,
       transferred_id, description, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      account,
      fields.date ?? 20260110,
      amount,
      native,
      fields.isParent ? 1 : 0,
      fields.parent ? 1 : 0,
      fields.parent ?? null,
      fields.tombstone ? 1 : 0,
      fields.reconciled ? 1 : 0,
      fields.category ?? null,
      fields.transferred_id ?? null,
      fields.description ?? null,
      order++,
    ],
  );
  db.runQuery('UPDATE accounts SET currency_locked = 1 WHERE id = ?', [
    account,
  ]);
}

function stored(id: string) {
  return db.firstSync<{
    amount: number;
    transaction_amount: number | null;
    amount_pair: string | null;
  }>(
    'SELECT amount, transaction_amount, amount_pair FROM transactions WHERE id = ?',
    [id],
  );
}

beforeEach(async () => {
  await global.emptyDatabase()();
  await loadMappings();
  await prefs.loadPrefs();
  await db.update('preferences', { id: 'defaultCurrencyCode', value: 'USD' });
  await prefs.savePrefs({
    amountEncoding: JSON.stringify({
      version: 1,
      currencyCode: 'USD',
      precision: 2,
    }),
  });
  for (const flag of ['currency', 'multicurrency']) {
    await db.update('preferences', { id: `flags.${flag}`, value: 'true' });
  }
  await loadRules();
  for (const account of [
    { id: 'usd', name: 'Checking' },
    { id: 'eur', name: 'Euro', currency: 'EUR', currency_precision: 2 },
    {
      id: 'closed-eur',
      name: 'Closed Euro',
      currency: 'EUR',
      currency_precision: 2,
      closed: 1,
    },
  ]) {
    await db.insertAccount(account);
    await db.insertPayee({ name: '', transfer_acct: account.id });
  }
});

describe('recalculate recorded values', () => {
  it('recalculates non-transfer rows in range using corrected rates and supports undo', async () => {
    // Save fetched rates at 0.8, then override 2026-01-10 with a manual 0.5.
    for (const date of ['2026-01-05', '2026-01-10', '2026-01-12']) {
      const timestamp = utcMidnight(date);
      const rateRow = {
        id: exchangeRateId('USD', 'EUR', 'frankfurter', 'fetched', timestamp),
        base_currency: 'USD',
        quote_currency: 'EUR',
        rate: '0.8',
        source: 'frankfurter',
        kind: 'fetched' as const,
        timestamp,
      };
      await db.insert('exchange_rates', {
        ...rateRow,
        spec: exchangeRateSpec(rateRow),
      });
    }
    const saved = await saveManualRate({
      quoteCurrency: 'EUR',
      rate: '0.5',
      date: '2026-01-10',
    });
    expect(saved.status).toBe('saved');

    row('before-range', 'eur', -1000, -800, { date: 20260105 });
    row('in-range', 'eur', -1000, -800, { date: 20260110, reconciled: true });
    row('unchanged', 'eur', -1000, -800, { date: 20260112 });
    row('dead', 'eur', -1000, -800, { date: 20260110, tombstone: true });

    const preview = await previewRecalculateRecordedValues({
      account: 'eur',
      from: '2026-01-10',
      to: '2026-01-15',
    });
    expect(preview.currency).toBe('EUR');
    expect(preview.changed).toBe(1);
    expect(preview.reconciled).toBe(1);
    expect(preview.skippedTransfers).toBe(0);
    expect(preview.rows.map(r => r.id)).toEqual(['in-range', 'unchanged']);
    expect(preview.rows[0].after).toEqual({
      amount: -1600,
      transaction_amount: -800,
    });

    const result = await recalculate({
      account: 'eur',
      from: '2026-01-10',
      to: '2026-01-15',
      fingerprint: preview.fingerprint,
    });
    expect(result).toEqual({ status: 'ok', changed: 1 });

    expect(stored('in-range')?.amount).toBe(-1600);
    expect(stored('in-range')?.transaction_amount).toBe(-800);
    expect(stored('in-range')?.amount_pair).toContain('-1600');
    expect(stored('before-range')?.amount).toBe(-1000);
    expect(stored('unchanged')?.amount).toBe(-1000);

    await undo();
    expect(stored('in-range')?.amount).toBe(-1000);
    expect(stored('in-range')?.transaction_amount).toBe(-800);
  });

  it('recalculates split families at the parent date and keeps children summing to parent', async () => {
    await saveManualRate({
      quoteCurrency: 'EUR',
      rate: '0.5',
      date: '2026-01-10',
    });
    row('p', 'eur', -1000, -800, { isParent: true, date: 20260110 });
    row('c1', 'eur', -375, -300, { parent: 'p', date: 20260110 });
    row('c2', 'eur', -625, -500, { parent: 'p', date: 20260120 });

    const preview = await previewRecalculateRecordedValues({
      account: 'eur',
      from: '2026-01-10',
      to: '2026-01-10',
    });
    expect(preview.changed).toBe(3);
    const byId = Object.fromEntries(preview.rows.map(r => [r.id, r]));
    expect(byId.p.after).toEqual({ amount: -1600, transaction_amount: -800 });
    expect(byId.c1.after).toEqual({ amount: -600, transaction_amount: -300 });
    expect(byId.c2.after).toEqual({ amount: -1000, transaction_amount: -500 });
    expect(byId.c2.dateDiffers).toBe(true);

    const result = await recalculate({
      account: 'eur',
      from: '2026-01-10',
      to: '2026-01-10',
      fingerprint: preview.fingerprint,
    });
    expect(result).toEqual({ status: 'ok', changed: 3 });
    expect(stored('p')?.amount).toBe(-1600);
    expect(stored('c1')?.amount).toBe(-600);
    expect(stored('c2')?.amount).toBe(-1000);
  });

  it('skips plain transfers and split families containing a transfer leg', async () => {
    await saveManualRate({
      quoteCurrency: 'EUR',
      rate: '0.5',
      date: '2026-01-10',
    });
    const usdPayee = await db.first<{ id: string }>(
      'SELECT id FROM payees WHERE transfer_acct = ?',
      ['usd'],
    );
    row('plain', 'eur', -1000, -800, { date: 20260110 });
    row('xfer', 'eur', -1000, -800, {
      date: 20260110,
      transferred_id: 'other-leg',
      description: usdPayee!.id,
    });
    row('sp', 'eur', -1000, -800, { isParent: true, date: 20260110 });
    row('sc1', 'eur', -500, -400, { parent: 'sp', date: 20260110 });
    row('sc2', 'eur', -500, -400, {
      parent: 'sp',
      date: 20260110,
      transferred_id: 'other-leg-2',
      description: usdPayee!.id,
    });

    const preview = await previewRecalculateRecordedValues({
      account: 'eur',
      from: '2026-01-10',
      to: '2026-01-10',
    });
    expect(preview.skippedTransfers).toBe(2);
    expect(preview.rows.map(r => r.id)).toEqual(['plain']);
    expect(preview.changed).toBe(1);
  });

  it('reports missing rates and accepts operationRates without saving them', async () => {
    row('a', 'eur', -1000, -800, { date: 20260110 });

    const missingPreview = await previewRecalculateRecordedValues({
      account: 'eur',
      from: '2026-01-10',
      to: '2026-01-10',
    });
    expect(missingPreview.missingRates).toEqual(['2026-01-10']);
    expect(missingPreview.missingRateQuotes).toEqual([
      { date: '2026-01-10', currency: 'EUR' },
    ]);
    expect(
      await recalculate({
        account: 'eur',
        from: '2026-01-10',
        to: '2026-01-10',
        fingerprint: missingPreview.fingerprint,
      }),
    ).toEqual({ status: 'rates-missing', dates: ['2026-01-10'] });

    const withOpRate = await previewRecalculateRecordedValues({
      account: 'eur',
      from: '2026-01-10',
      to: '2026-01-10',
      operationRates: [
        { quoteCurrency: 'EUR', date: '2026-01-10', rate: '0.5' },
      ],
    });
    expect(withOpRate.missingRates).toEqual([]);
    expect(withOpRate.rows[0].after?.amount).toBe(-1600);

    const applied = await recalculate({
      account: 'eur',
      from: '2026-01-10',
      to: '2026-01-10',
      operationRates: [
        { quoteCurrency: 'EUR', date: '2026-01-10', rate: '0.5' },
      ],
      fingerprint: withOpRate.fingerprint,
    });
    expect(applied).toEqual({ status: 'ok', changed: 1 });
    expect(stored('a')?.amount).toBe(-1600);
  });

  it('returns stale when data or rates change after preview', async () => {
    await saveManualRate({
      quoteCurrency: 'EUR',
      rate: '0.5',
      date: '2026-01-10',
    });
    row('a', 'eur', -1000, -800, { date: 20260110 });

    const preview = await previewRecalculateRecordedValues({
      account: 'eur',
      from: '2026-01-10',
      to: '2026-01-10',
    });
    await saveManualRate({
      quoteCurrency: 'EUR',
      rate: '0.4',
      date: '2026-01-10',
      replace: true,
    });

    expect(
      await recalculate({
        account: 'eur',
        from: '2026-01-10',
        to: '2026-01-10',
        fingerprint: preview.fingerprint,
      }),
    ).toEqual({ status: 'stale' });
  });

  it('rejects invalid ranges, base accounts, and closed accounts', async () => {
    await expect(
      previewRecalculateRecordedValues({
        account: 'eur',
        from: '2026-01-15',
        to: '2026-01-10',
      }),
    ).rejects.toThrow('recalculate-date-range-invalid');

    await expect(
      previewRecalculateRecordedValues({
        account: 'usd',
        from: '2026-01-10',
        to: '2026-01-15',
      }),
    ).rejects.toThrow('account-not-foreign');

    await expect(
      previewRecalculateRecordedValues({
        account: 'closed-eur',
        from: '2026-01-10',
        to: '2026-01-15',
      }),
    ).rejects.toThrow('account-closed');
  });

  it('refuses when the account has pending stale-encoded rows', async () => {
    row('stale', 'eur', -1000, -800, { date: 20260110 });
    db.runQuery('UPDATE transactions SET amount_pair = ? WHERE id = ?', [
      amountPair(-1000, -800, 'eur', encodingOf('JPY', 0)),
      'stale',
    ]);
    await expect(
      previewRecalculateRecordedValues({
        account: 'eur',
        from: '2026-01-10',
        to: '2026-01-10',
      }),
    ).rejects.toThrow('correction-stale-rows-pending');
  });
});
