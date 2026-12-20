import * as connection from '#platform/server/connection';
import * as db from '#server/db';
import { loadMappings } from '#server/db/mappings';
import { toDateRepr } from '#server/models';
import * as prefs from '#server/prefs';
import type { MissingRatesProgress } from '#types/models/exchange-rate-history';

import { writeFetchedRate } from './app';
import { startFxContext } from './context';
import {
  missingRatesStatus,
  onMissingRatesFinished,
  startMissingRates,
  stopAutomaticMissingRates,
  stopMissingRates,
} from './missing-rates';
import { ensureRate } from './provider';
import type { EnsureRateResult } from './provider';
import type { RateRangeLookupResult, RateRangeRequest } from './rate-provider';

const lookupRangeMock =
  vi.fn<(request: RateRangeRequest) => Promise<RateRangeLookupResult>>();
vi.mock('./provider', () => ({ ensureRate: vi.fn() }));
// Test doubles for adapters: single-day ('fxtest', 'fxtest2') and range ('fxrange').
const onReady = vi.hoisted(() => ({ current: async () => undefined }));
vi.mock('./providers', () => ({
  readyProvider: async (id: string) => {
    await onReady.current();
    return id === 'fxtest' || id === 'fxtest2'
      ? { provider: { id, version: '1.0.0', lookup: vi.fn() }, settings: {} }
      : id === 'fxrange'
        ? {
            provider: {
              id,
              version: '1.0.0',
              lookup: vi.fn(),
              lookupRange: lookupRangeMock,
            },
            settings: {},
          }
        : null;
  },
}));

const today = '2026-03-10';
const ensure = vi.mocked(ensureRate);
type Options = Parameters<typeof ensureRate>[0];

function reply(result: Record<string, unknown>): EnsureRateResult {
  return {
    context: 'c',
    resolution: { status: 'unavailable' },
    ...result,
  } as EnsureRateResult;
}

async function budget() {
  await db.update('preferences', { id: 'defaultCurrencyCode', value: 'USD' });
  await prefs.savePrefs({
    amountEncoding: '{"version":1,"currencyCode":"USD","precision":2}',
  });
  for (const flag of ['currency', 'multicurrency']) {
    await db.update('preferences', { id: `flags.${flag}`, value: 'true' });
  }
}
async function account(id: string, currency: string, since?: string) {
  await db.insert('accounts', {
    id,
    name: id,
    currency,
    closed: 0,
    tombstone: 0,
  });
  if (since) {
    await db.insert('transactions', {
      id: `${id}-t`,
      acct: id,
      amount: 1,
      transaction_amount: 1,
      date: toDateRepr(since),
      isParent: 0,
      tombstone: 0,
    });
  }
}
function events(): MissingRatesProgress[] {
  return vi
    .mocked(connection.send)
    .mock.calls.filter(([name]) => name === 'exchange-rates-update')
    .map(([, value]) => value as MissingRatesProgress);
}
async function settle() {
  for (let i = 0; i < 50; i++) await Promise.resolve();
  await vi.advanceTimersByTimeAsync(0);
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  vi.setSystemTime(new Date(`${today}T12:00:00`));
  vi.stubGlobal('currentDay', today);
  await global.emptyDatabase()();
  await loadMappings();
  await prefs.loadPrefs();
  await budget();
  await db.insert('preferences', {
    id: 'exchange-rates-provider',
    value: 'fxtest',
  });
  onTestFinished(startFxContext());
  vi.mocked(connection.send).mockClear();
  ensure.mockReset();
  lookupRangeMock.mockReset();
  ensure.mockResolvedValue(reply({ status: 'inserted', effectiveDate: today }));
  onReady.current = async () => undefined;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('fills every missing day with at most four lookups at a time', async () => {
  await account('a', 'JPY', '2026-03-01');
  let active = 0;
  let peak = 0;
  ensure.mockImplementation(async () => {
    peak = Math.max(peak, ++active);
    await Promise.resolve();
    active--;
    return reply({ status: 'inserted', effectiveDate: today });
  });
  await startMissingRates({ reason: 'automatic' });
  await settle();
  expect(ensure).toHaveBeenCalledTimes(10);
  expect(peak).toBeLessThanOrEqual(4);
  expect(events().at(-1)).toMatchObject({ state: 'done', added: 10 });
  // Today comes first.
  expect(ensure.mock.calls[0][0]).toMatchObject({ date: today });
});

it('joins a running run instead of starting a second one', async () => {
  await account('a', 'JPY');
  ensure.mockImplementation(() => new Promise(() => undefined));
  const first = await startMissingRates({ reason: 'automatic' });
  const second = await startMissingRates({ reason: 'automatic' });
  expect(second).toEqual(first);
});

it('refuses a manual run for a provider that is no longer selected', async () => {
  await account('a', 'JPY');
  expect(
    await startMissingRates({ reason: 'manual', providerId: 'frankfurter' }),
  ).toEqual({ status: 'superseded' });
  expect(ensure).not.toHaveBeenCalled();
  expect(
    await startMissingRates({ reason: 'manual', providerId: 'fxtest' }),
  ).toHaveProperty('runId');
});

it('never hands a request the run of a provider switched away from', async () => {
  await account('a', 'JPY');
  ensure.mockImplementation(() => new Promise(() => undefined));
  const first = await startMissingRates({ reason: 'automatic' });
  await db.update('preferences', {
    id: 'exchange-rates-provider',
    value: 'fxtest2',
  });
  expect(
    await startMissingRates({ reason: 'manual', providerId: 'fxtest' }),
  ).toEqual({ status: 'superseded' });
  const second = await startMissingRates({
    reason: 'manual',
    providerId: 'fxtest2',
  });
  expect(second).toHaveProperty('runId');
  expect(second).not.toEqual(first);
});

it('starts a new automatic run for a newly selected provider', async () => {
  await account('a', 'JPY');
  ensure.mockImplementation(() => new Promise(() => undefined));
  const first = await startMissingRates({ reason: 'automatic' });
  await db.update('preferences', {
    id: 'exchange-rates-provider',
    value: 'fxtest2',
  });
  const second = await startMissingRates({ reason: 'automatic' });
  expect(second).toHaveProperty('runId');
  expect(second).not.toEqual(first);
  expect(events().at(-1)).toMatchObject({ state: 'running' });
});

it('reports a provider switch during setup as superseded', async () => {
  await account('a', 'JPY');
  onReady.current = async () => {
    onReady.current = async () => undefined;
    await db.update('preferences', {
      id: 'exchange-rates-provider',
      value: 'fxtest2',
    });
  };
  expect(
    await startMissingRates({ reason: 'manual', providerId: 'fxtest' }),
  ).toEqual({ status: 'superseded' });
});

it('pauses while both mirrors cool down and resumes at retryAt', async () => {
  await account('a', 'JPY');
  ensure.mockResolvedValueOnce(
    reply({
      status: 'failed',
      code: 'rate-limited',
      retryAt: Date.now() + 15 * 60 * 1000,
    }),
  );
  await startMissingRates({ reason: 'automatic' });
  await settle();
  expect(events().at(-1)).toMatchObject({ state: 'paused' });
  expect(ensure).toHaveBeenCalledTimes(1);
  // Longer than the ten-minute segment: waiting does not end the run.
  await vi.advanceTimersByTimeAsync(15 * 60 * 1000);
  await settle();
  expect(ensure).toHaveBeenCalledTimes(2);
  expect(events().at(-1)).toMatchObject({ state: 'done', added: 1 });
});

it('cancels the pause timer on Stop and reports a user stop', async () => {
  await account('a', 'JPY');
  const reasons: string[] = [];
  onTestFinished(onMissingRatesFinished(reason => reasons.push(reason)));
  ensure.mockResolvedValueOnce(
    reply({
      status: 'failed',
      code: 'rate-limited',
      retryAt: Date.now() + 60000,
    }),
  );
  const started = await startMissingRates({ reason: 'automatic' });
  await settle();
  if (!('runId' in started)) throw new Error('not started');
  await stopMissingRates({ runId: started.runId });
  await vi.advanceTimersByTimeAsync(60000);
  expect(ensure).toHaveBeenCalledTimes(1);
  expect(reasons).toEqual(['user']);
  expect((await missingRatesStatus())?.state).toBe('stopped');
});

it('stops after five consecutive failed lookups', async () => {
  await account('a', 'JPY', '2026-02-01');
  const reasons: string[] = [];
  onTestFinished(onMissingRatesFinished(reason => reasons.push(reason)));
  ensure.mockResolvedValue(reply({ status: 'failed', code: 'unavailable' }));
  await startMissingRates({ reason: 'automatic' });
  await settle();
  expect(reasons).toEqual(['failing']);
  expect(ensure.mock.calls.length).toBeLessThan(10);
  expect(events().at(-1)).toMatchObject({ state: 'stopped', errors: 5 });
});

it('settles old omitted quotes without any success and skips them next time', async () => {
  await account('a', 'JPY', '2026-03-01');
  ensure.mockImplementation(async (options: Options) =>
    reply({ status: 'missing', reason: 'quote-omitted', ...options }),
  );
  await startMissingRates({ reason: 'automatic' });
  await settle();
  const gaps = prefs.getPrefs().exchangeRateGaps ?? [];
  // Three or more days old settle; the recent ones stay retryable.
  expect(gaps.map(gap => gap.split('|')[4]).sort()).toEqual([
    '2026-03-01',
    '2026-03-02',
    '2026-03-03',
    '2026-03-04',
    '2026-03-05',
    '2026-03-06',
    '2026-03-07',
  ]);
  ensure.mockClear();
  await startMissingRates({ reason: 'automatic' });
  await settle();
  expect(ensure.mock.calls.map(([options]) => options.date).sort()).toEqual([
    '2026-03-08',
    '2026-03-09',
    '2026-03-10',
  ]);
  // Get missing rates revisits settled dates.
  ensure.mockClear();
  await startMissingRates({ reason: 'manual' });
  await settle();
  expect(ensure).toHaveBeenCalledTimes(10);
});

it('settles a missing snapshot only once later snapshots exist', async () => {
  await account('a', 'JPY', '2026-03-01');
  ensure.mockImplementation(async (options: Options) =>
    options.date === '2026-03-02'
      ? reply({ status: 'missing', reason: 'snapshot-not-found' })
      : reply({ status: 'inserted', effectiveDate: options.date }),
  );
  await startMissingRates({ reason: 'automatic' });
  await settle();
  expect(prefs.getPrefs().exchangeRateGaps).toEqual([
    'fxtest|1.0.0|USD|JPY|2026-03-02|snapshot-not-found',
  ]);
});

it('never settles errors', async () => {
  await account('a', 'JPY', '2026-03-01');
  ensure.mockImplementation(async (options: Options) =>
    options.date === '2026-03-02'
      ? reply({ status: 'failed', code: 'unavailable' })
      : reply({ status: 'inserted', effectiveDate: options.date }),
  );
  await startMissingRates({ reason: 'automatic' });
  await settle();
  expect(prefs.getPrefs().exchangeRateGaps ?? []).toEqual([]);
});

it('lets Get missing rates replace an automatic run, joining only a manual one', async () => {
  await account('a', 'JPY');
  ensure.mockImplementation(() => new Promise(() => undefined));
  const automatic = await startMissingRates({ reason: 'automatic' });
  const manual = await startMissingRates({ reason: 'manual' });
  expect(manual).not.toEqual(automatic);
  expect(await startMissingRates({ reason: 'manual' })).toEqual(manual);
  expect(await startMissingRates({ reason: 'automatic' })).toEqual(manual);
});

it('keeps settled gaps when an automatic run is replaced', async () => {
  await account('a', 'JPY', '2026-03-01');
  // Old days settle; the rest stay in flight so the run is still open.
  ensure.mockImplementation(async (options: Options) =>
    options.date <= '2026-03-07'
      ? reply({ status: 'missing', reason: 'quote-omitted', ...options })
      : new Promise(() => undefined),
  );
  await startMissingRates({ reason: 'automatic' });
  await settle();
  stopAutomaticMissingRates();
  expect((prefs.getPrefs().exchangeRateGaps ?? []).length).toBeGreaterThan(0);
});

it('includes extraCurrencies without accounts and explicit targeted ranges', async () => {
  // No foreign accounts exist, yet extraCurrencies fetches today for GBP.
  await startMissingRates({ reason: 'manual', extraCurrencies: ['GBP'] });
  await settle();
  expect(ensure).toHaveBeenCalledTimes(1);
  expect(ensure.mock.calls[0][0]).toMatchObject({
    quoteCurrency: 'GBP',
    date: today,
  });

  // Pre-seed a settled gap for JPY and run a targeted range for EUR.
  await prefs.savePrefs(
    {
      exchangeRateGaps: ['fxtest|1.0.0|USD|JPY|2026-03-01|snapshot-not-found'],
    },
    { avoidSync: true },
  );
  ensure.mockClear();
  await startMissingRates({
    reason: 'manual',
    ranges: [{ quoteCurrency: 'EUR', from: '2026-03-08', to: '2026-03-10' }],
  });
  await settle();
  expect(
    ensure.mock.calls.map(([o]) => `${o.quoteCurrency}|${o.date}`).sort(),
  ).toEqual(['EUR|2026-03-08', 'EUR|2026-03-09', 'EUR|2026-03-10']);
  // Unrelated JPY settled gap is preserved.
  expect(prefs.getPrefs().exchangeRateGaps).toContain(
    'fxtest|1.0.0|USD|JPY|2026-03-01|snapshot-not-found',
  );
});

it('does not overwrite prior status with 0 added on a no-op automatic run', async () => {
  await account('a', 'JPY');
  await startMissingRates({ reason: 'manual' });
  await settle();
  expect(await missingRatesStatus()).toMatchObject({ state: 'done', added: 1 });

  // Write the fetched rate on disk so an automatic run has zero work.
  await writeFetchedRate({
    baseCurrency: 'USD',
    quoteCurrency: 'JPY',
    providerId: 'fxtest',
    rate: '150',
    effectiveDate: today,
  });
  ensure.mockClear();
  const eventsBefore = events().length;
  await startMissingRates({ reason: 'automatic' });
  await settle();
  expect(ensure).not.toHaveBeenCalled();
  expect(events().length).toBe(eventsBefore);
  expect(await missingRatesStatus()).toMatchObject({ state: 'done', added: 1 });
});

it('uses lookupRange in <=365-day chunks, writes in batches, and settles unpublished days', async () => {
  await db.update('preferences', {
    id: 'exchange-rates-provider',
    value: 'fxrange',
  });
  await account('a', 'GBP', '2025-01-01');
  lookupRangeMock.mockImplementation(async ({ from, to }) => {
    if (to === today) {
      return {
        status: 'ok',
        rates: {
          '2026-03-09': '0.8',
          '2026-03-10': '0.81',
        },
      };
    }
    return {
      status: 'ok',
      rates: {
        [from]: '0.79',
      },
    };
  });

  await startMissingRates({ reason: 'manual' });
  await settle();

  // 2025-01-01..2026-03-10 is 434 days -> 2 chunks (newest first).
  expect(lookupRangeMock).toHaveBeenCalledTimes(2);
  expect(lookupRangeMock.mock.calls[0][0]).toEqual({
    base: 'USD',
    quote: 'GBP',
    from: '2025-03-11',
    to: '2026-03-10',
  });
  expect(lookupRangeMock.mock.calls[1][0]).toEqual({
    base: 'USD',
    quote: 'GBP',
    from: '2025-01-01',
    to: '2025-03-10',
  });
  expect(ensure).not.toHaveBeenCalled();
  expect(await missingRatesStatus()).toMatchObject({ state: 'done', added: 3 });

  const savedRows = await db.all<{ rate: string; timestamp: string }>(
    "SELECT rate, timestamp FROM exchange_rates WHERE quote_currency = 'GBP' AND tombstone = 0 ORDER BY timestamp",
  );
  expect(savedRows.map(r => [r.timestamp.slice(0, 10), r.rate])).toEqual([
    ['2025-01-01', '0.79'],
    ['2026-03-09', '0.8'],
    ['2026-03-10', '0.81'],
  ]);

  // A subsequent automatic run skips all already-fetched and settled dates!
  lookupRangeMock.mockClear();
  await startMissingRates({ reason: 'automatic' });
  await settle();
  expect(lookupRangeMock).not.toHaveBeenCalled();
  expect(await missingRatesStatus()).toMatchObject({ state: 'done', added: 3 });
});
