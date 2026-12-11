import * as asyncStorage from '#platform/server/asyncStorage';
import * as db from '#server/db';
import { loadMappings } from '#server/db/mappings';
import { runMutator } from '#server/mutators';
import * as prefs from '#server/prefs';

import { app, writeFetchedRate, writeManualRate } from './app';
import { startFxContext } from './context';
import { lookupFrankfurter } from './frankfurter';
import type * as Frankfurter from './frankfurter';
import { lookupOpenExchangeRates } from './open-exchange-rates';
import type * as OpenExchangeRates from './open-exchange-rates';
import { ensureRate, forgetMissingRates } from './provider';
import type * as Providers from './providers';
import type { RateProvider } from './rate-provider';

// A test double for an adapter, selected as 'fxtest'. Other ids use the real list.
const lookup = vi.hoisted(() => vi.fn<RateProvider['lookup']>());
vi.mock('./providers', async importOriginal => {
  const actual = await importOriginal<typeof Providers>();
  return {
    ...actual,
    readyProvider: async (id: string) =>
      id === 'fxtest'
        ? { provider: { id, version: '1.0.0', lookup }, settings: {} }
        : actual.readyProvider(id),
  };
});
vi.mock('./open-exchange-rates', async importOriginal => ({
  ...(await importOriginal<typeof OpenExchangeRates>()),
  lookupOpenExchangeRates: vi.fn(),
}));
vi.mock('./frankfurter', async importOriginal => ({
  ...(await importOriginal<typeof Frankfurter>()),
  lookupFrankfurter: vi.fn(),
}));

const day = '2026-03-11';

function fetchedCount() {
  return db.firstSync<{ count: number }>(
    "SELECT count(*) AS count FROM exchange_rates WHERE kind = 'fetched' AND tombstone = 0",
  )?.count;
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
  await db.insert('preferences', {
    id: 'exchange-rates-provider',
    value: 'fxtest',
  });
  onTestFinished(startFxContext());
  forgetMissingRates();
  lookup.mockReset();
  lookup.mockResolvedValue({ status: 'ok', rate: '0.92' });
});

it('fetches directly without a sync server and caches the exact date', async () => {
  expect(await ensureRate({ quoteCurrency: 'EUR', date: day })).toMatchObject({
    status: 'inserted',
    resolution: { status: 'resolved', rate: '0.92', kind: 'fetched' },
  });
  expect(lookup).toHaveBeenCalledWith(
    { base: 'USD', quote: 'EUR', date: day },
    expect.anything(),
  );
  expect(await ensureRate({ quoteCurrency: 'EUR', date: day })).toMatchObject({
    status: 'cached',
  });
  expect(lookup).toHaveBeenCalledTimes(1);
});

it('still requests the provider rate when only a same-day manual rate exists', async () => {
  await runMutator(() =>
    writeManualRate({
      baseCurrency: 'USD',
      quoteCurrency: 'EUR',
      rate: '0.95',
      timestamp: `${day}T00:00:00.000Z`,
    }),
  );
  expect(await ensureRate({ quoteCurrency: 'EUR', date: day })).toMatchObject({
    status: 'inserted',
    resolution: { rate: '0.92', kind: 'fetched' },
  });
  expect(fetchedCount()).toBe(1);
  expect(await ensureRate({ quoteCurrency: 'EUR', date: day })).toMatchObject({
    status: 'cached',
  });
  expect(lookup).toHaveBeenCalledTimes(1);
});

it('does not let an earlier fetched fallback suppress the exact-date request', async () => {
  await runMutator(() =>
    writeFetchedRate({
      baseCurrency: 'USD',
      quoteCurrency: 'EUR',
      providerId: 'fxtest',
      rate: '0.9',
      effectiveDate: '2026-03-10',
    }),
  );
  await ensureRate({ quoteCurrency: 'EUR', date: day });
  expect(lookup).toHaveBeenCalledTimes(1);
});

it.each(['snapshot-not-found', 'quote-omitted'] as const)(
  'keeps the %s reason and memoizes it',
  async reason => {
    lookup.mockResolvedValue({ status: 'missing', reason });
    expect(await ensureRate({ quoteCurrency: 'EUR', date: day })).toMatchObject(
      { status: 'missing', reason },
    );
    expect(await ensureRate({ quoteCurrency: 'EUR', date: day })).toMatchObject(
      { status: 'skipped', reason: 'memo' },
    );
    forgetMissingRates();
    await ensureRate({ quoteCurrency: 'EUR', date: day });
    expect(lookup).toHaveBeenCalledTimes(2);
  },
);

it('passes a rate limit through with its retry time', async () => {
  lookup.mockResolvedValue({
    status: 'error',
    code: 'rate-limited',
    retryAt: 1234,
  });
  expect(await ensureRate({ quoteCurrency: 'EUR', date: day })).toMatchObject({
    status: 'failed',
    code: 'rate-limited',
    retryAt: 1234,
  });
  expect(fetchedCount()).toBe(0);
});

it('fetches a deleted observation again', async () => {
  await ensureRate({ quoteCurrency: 'EUR', date: day });
  db.runQuery("UPDATE exchange_rates SET tombstone = 1 WHERE kind = 'fetched'");
  lookup.mockResolvedValue({ status: 'ok', rate: '0.93' });
  expect(await ensureRate({ quoteCurrency: 'EUR', date: day })).toMatchObject({
    status: 'inserted',
    resolution: { rate: '0.93' },
  });
});

it('shares one lookup between simultaneous callers', async () => {
  const [a, b] = await Promise.all([
    ensureRate({ quoteCurrency: 'EUR', date: day }),
    ensureRate({ quoteCurrency: 'EUR', date: day }),
  ]);
  expect(lookup).toHaveBeenCalledTimes(1);
  expect([a.status, b.status].sort()).toEqual(['existing', 'inserted']);
});

it('does not remember a miss whose caller stopped before receiving it', async () => {
  lookup.mockResolvedValue({ status: 'missing', reason: 'quote-omitted' });
  const stop = new AbortController();
  // The lookup answers while the stop is clear; the stop lands while the
  // caller's rate is resolved (the only rate read on this path).
  const all = vi.spyOn(db, 'all');
  onTestFinished(() => all.mockRestore());
  const read = db.all;
  all.mockImplementationOnce(async (...args) => {
    stop.abort();
    all.mockRestore();
    return read(...args);
  });
  expect(
    await ensureRate({ quoteCurrency: 'EUR', date: day, stop: stop.signal }),
  ).toMatchObject({ status: 'stopped' });
  expect(await ensureRate({ quoteCurrency: 'EUR', date: day })).toMatchObject({
    status: 'missing',
  });
  expect(lookup).toHaveBeenCalledTimes(2);
});

it('does not fetch when the provider is None, and still resolves saved rates', async () => {
  await db.update('preferences', {
    id: 'exchange-rates-provider',
    value: 'none',
  });
  await runMutator(() =>
    writeManualRate({
      baseCurrency: 'USD',
      quoteCurrency: 'EUR',
      rate: '0.95',
      timestamp: `${day}T00:00:00.000Z`,
    }),
  );
  expect(await ensureRate({ quoteCurrency: 'EUR', date: day })).toMatchObject({
    status: 'failed',
    code: 'unavailable',
    resolution: { rate: '0.95', kind: 'dated' },
  });
  expect(lookup).not.toHaveBeenCalled();
});

it('refuses an ensure request while multicurrency is off', async () => {
  await expect(
    app.handlers['exchange-rates/ensure']({ quoteCurrency: 'EUR', date: day }),
  ).rejects.toThrow('multicurrency-unavailable');
  expect(lookup).not.toHaveBeenCalled();
});

it('fetches from the selected provider and stores its source', async () => {
  await db.update('preferences', {
    id: 'exchange-rates-provider',
    value: 'frankfurter',
  });
  vi.mocked(asyncStorage.getItem).mockResolvedValue(undefined);
  vi.mocked(lookupFrankfurter).mockResolvedValue({ status: 'ok', rate: '0.9' });
  expect(await ensureRate({ quoteCurrency: 'EUR', date: day })).toMatchObject({
    status: 'inserted',
    resolution: { rate: '0.9', source: 'plugin:frankfurter' },
  });
  expect(lookup).not.toHaveBeenCalled();
  expect(lookupFrankfurter).toHaveBeenCalledWith(expect.anything(), {
    signal: expect.anything(),
    settings: {},
  });
});

it('passes this device server URL to Frankfurter', async () => {
  await db.update('preferences', {
    id: 'exchange-rates-provider',
    value: 'frankfurter',
  });
  vi.mocked(asyncStorage.getItem).mockResolvedValue({
    frankfurter: { serverUrl: ' http://fx.lan:8080 ' },
    'open-exchange-rates': { serverUrl: 'http://not.mine' },
  });
  vi.mocked(lookupFrankfurter).mockResolvedValue({ status: 'ok', rate: '0.9' });
  await ensureRate({ quoteCurrency: 'EUR', date: day });
  expect(lookupFrankfurter).toHaveBeenCalledWith(expect.anything(), {
    signal: expect.anything(),
    settings: { serverUrl: 'http://fx.lan:8080' },
  });
});

it('passes this device app id to a provider that needs one, and skips it without one', async () => {
  await db.update('preferences', {
    id: 'exchange-rates-provider',
    value: 'open-exchange-rates',
  });
  const oxr = vi.mocked(lookupOpenExchangeRates);
  oxr.mockResolvedValue({ status: 'ok', rate: '0.9' });
  const storage = vi.mocked(asyncStorage.getItem);
  // Another provider's value with the same name is not this provider's.
  storage.mockResolvedValue({ frankfurter: { appId: 'not mine' } });
  expect(await ensureRate({ quoteCurrency: 'EUR', date: day })).toMatchObject({
    status: 'failed',
  });
  expect(oxr).not.toHaveBeenCalled();
  storage.mockResolvedValue({ 'open-exchange-rates': { appId: 'key' } });
  expect(await ensureRate({ quoteCurrency: 'EUR', date: day })).toMatchObject({
    status: 'inserted',
    resolution: { source: 'plugin:open-exchange-rates' },
  });
  expect(oxr).toHaveBeenCalledWith(expect.anything(), {
    signal: expect.anything(),
    settings: { appId: 'key' },
  });
});
