import { v4 as uuidv4 } from 'uuid';

import * as connection from '#platform/server/connection';
import { runMutator } from '#server/mutators';
import * as prefs from '#server/prefs';
import { batchMessages } from '#server/sync';
import { isMulticurrencyAvailable } from '#server/util/currency';
import { isReviewedCurrency } from '#shared/amount-encoding';
import { addUtcDays, isValidDate, parseRate } from '#shared/exchange-rate';
import * as monthUtils from '#shared/months';
import type { MissingRatesProgress } from '#types/models/exchange-rate-history';

import { writeFetchedRate } from './app';
import {
  captureFxContext,
  createFxController,
  isFxCaptureActive,
  isFxContextCurrent,
  onFxContextChanged,
  releaseFxController,
} from './context';
import type { FxCapture } from './context';
import {
  buildMissingRateChunks,
  hasMissingRateDates,
  iterateMissingRateDates,
  mergeRateRanges,
  readFetchedDays,
  readMissingRateRanges,
} from './coverage';
import type { RateKey, RateRange } from './coverage';
import { ensureRate } from './provider';
import type { EnsureRateResult } from './provider';
import { readyProvider } from './providers';
import type {
  ProviderSettingValues,
  RateProvider,
  RateRangeLookupResult,
} from './rate-provider';

const WORKERS = 4;
const RANGE_WORKERS = 2;
const RANGE_CHUNK_DAYS = 365;
const RANGE_LOOKUP_MS = 30 * 1000;
const SEGMENT_MS = 10 * 60 * 1000;
const FAILURES_BEFORE_PAUSE = 5;
const QUOTE_OMITTED_SETTLE_DAYS = 3;

export type FinishReason = 'done' | 'user' | 'failing' | 'superseded';
type Run = {
  captured: FxCapture;
  reason: 'automatic' | 'manual';
  /** A later automatic trigger joined this run; its ranges may be stale. */
  dirty: boolean;
  /** False for an automatic run until at least one lookup or chunk is queued. */
  hasWork: boolean;
  /** Preserve settled gaps outside this run's targeted ranges when saving. */
  preserveOutOfRangeGaps: boolean;
  inRange: (gap: string) => boolean;
  progress: MissingRatesProgress;
  keys: AsyncGenerator<RateKey> | null;
  retry: RateKey[];
  rangeProvider: {
    provider: RateProvider;
    settings: ProviderSettingValues;
  } | null;
  rangeChunks: RateRange[];
  rangeRetry: RateRange[];
  fetched: Map<string, Set<string>>;
  settledKeys: Set<string>;
  exhausted: boolean;
  pulling: boolean;
  active: number;
  failures: number;
  latestServed: string;
  today: string;
  gaps: Set<string>;
  gapPrefix: string;
  stop: AbortController;
  segment: AbortController;
  segmentTimer?: ReturnType<typeof setTimeout>;
  pauseTimer?: ReturnType<typeof setTimeout>;
};

let current: Run | null = null;
let last: MissingRatesProgress | null = null;
const finished = new Set<Parameters<typeof onMissingRatesFinished>[0]>();
onFxContextChanged(() => {
  if (current) finish(current, 'stopped', 'superseded');
});

/** The lifecycle hears why a run ended, to schedule retries or suppress restarts. */
export function onMissingRatesFinished(
  listener: (
    reason: FinishReason,
    run: { dirty: boolean; missing: number },
  ) => void,
) {
  finished.add(listener);
  return () => {
    finished.delete(listener);
  };
}

function emit(run: Run) {
  last = { ...run.progress };
  connection.send('exchange-rates-update', last);
}

function saveGaps(run: Run) {
  const others = (prefs.getPrefs()?.exchangeRateGaps ?? []).filter(gap => {
    if (!gap.startsWith(run.gapPrefix)) return true;
    return run.preserveOutOfRangeGaps && !run.inRange(gap);
  });
  void prefs.savePrefs(
    { exchangeRateGaps: [...others, ...run.gaps] },
    { avoidSync: true },
  );
}

function finish(run: Run, state: 'done' | 'stopped', reason: FinishReason) {
  if (current !== run) return;
  current = null;
  clearTimeout(run.segmentTimer);
  clearTimeout(run.pauseTimer);
  run.stop.abort();
  run.progress.state = state;
  delete run.progress.retryAt;
  if (reason !== 'superseded') saveGaps(run);
  void run.keys?.return(undefined);
  // An automatic run with nothing missing does not clobber a prior result with 0 added.
  if (run.hasWork || !last || last.context !== run.captured.context) {
    if (run.hasWork) emit(run);
  }
  for (const listener of finished) {
    listener(reason, { dirty: run.dirty, missing: run.progress.missing });
  }
}

function startSegment(run: Run) {
  clearTimeout(run.segmentTimer);
  run.segment = new AbortController();
  const segment = run.segment;
  run.segmentTimer = setTimeout(() => segment.abort(), SEGMENT_MS);
}

function settle(run: Run, key: RateKey, reason: string) {
  run.settledKeys.add(`${key.quoteCurrency}|${key.date}`);
  run.gaps.add(`${run.gapPrefix}${key.quoteCurrency}|${key.date}|${reason}`);
}

function pause(run: Run, retryAt: number) {
  if (run.progress.state === 'paused') return;
  run.progress.state = 'paused';
  run.progress.retryAt = retryAt;
  clearTimeout(run.segmentTimer);
  emit(run);
  // Waiting out a cooldown is outside the lookup and segment deadlines.
  run.pauseTimer = setTimeout(
    () => void resume(run),
    Math.max(0, retryAt - Date.now()),
  );
}

async function resume(run: Run) {
  if (current !== run) return;
  if (!(await isFxContextCurrent(run.captured))) {
    finish(run, 'stopped', 'superseded');
    return;
  }
  if (current !== run) return;
  run.progress.state = 'running';
  delete run.progress.retryAt;
  startSegment(run);
  emit(run);
  void pump(run);
}

function handle(run: Run, key: RateKey, result: EnsureRateResult) {
  run.active--;
  if (current !== run) return;
  if (result.status === 'superseded' || !isFxCaptureActive(run.captured)) {
    finish(run, 'stopped', 'superseded');
    return;
  }
  switch (result.status) {
    case 'stopped':
      return;
    case 'cached':
    case 'inserted':
    case 'existing':
      if (result.status === 'inserted') run.progress.added++;
      run.failures = 0;
      if (key.date > run.latestServed) run.latestServed = key.date;
      break;
    case 'missing':
      run.progress.missing++;
      run.failures = 0;
      if (result.reason === 'quote-omitted') {
        if (key.date > run.latestServed) run.latestServed = key.date;
        if (key.date <= addUtcDays(run.today, -QUOTE_OMITTED_SETTLE_DAYS)) {
          settle(run, key, result.reason);
        }
      } else if (key.date < run.latestServed) {
        settle(run, key, result.reason);
      }
      break;
    case 'skipped':
      // A remembered miss asked nobody, so it is not a fresh miss.
      break;
    case 'limited':
      run.retry.push(key);
      break;
    case 'failed':
      if (result.code === 'rate-limited') {
        run.retry.push(key);
        pause(run, result.retryAt);
        break;
      }
      run.progress.errors++;
      if (++run.failures >= FAILURES_BEFORE_PAUSE) {
        finish(run, 'stopped', 'failing');
        return;
      }
      break;
    default:
      break;
  }
  emit(run);
  void pump(run);
}

type RangeInterruption = { interrupted: 'stopped' | 'superseded' | 'deadline' };

async function fetchRangeChunk(
  run: Run,
  chunk: RateRange,
): Promise<RateRangeLookupResult | RangeInterruption> {
  const { provider, settings } = run.rangeProvider!;
  const controller = createFxController(run.captured);
  const timer = setTimeout(() => controller.abort(), RANGE_LOOKUP_MS);
  const interrupted = (): RangeInterruption | null =>
    !isFxCaptureActive(run.captured)
      ? { interrupted: 'superseded' }
      : run.stop.signal.aborted
        ? { interrupted: 'stopped' }
        : run.segment.signal.aborted
          ? { interrupted: 'deadline' }
          : null;
  const onAbort = () => controller.abort();
  run.stop.signal.addEventListener('abort', onAbort, { once: true });
  run.segment.signal.addEventListener('abort', onAbort, { once: true });
  try {
    const immediate = interrupted();
    if (immediate) return immediate;
    const response = await provider.lookupRange!(
      {
        base: run.captured.baseCurrency,
        quote: chunk.quoteCurrency,
        from: chunk.from,
        to: chunk.to,
      },
      { signal: controller.signal, settings },
    );
    const after = interrupted();
    return after ?? response;
  } catch {
    return interrupted() ?? { status: 'error', code: 'unavailable' };
  } finally {
    clearTimeout(timer);
    run.stop.signal.removeEventListener('abort', onAbort);
    run.segment.signal.removeEventListener('abort', onAbort);
    releaseFxController(controller);
  }
}

async function handleRange(
  run: Run,
  chunk: RateRange,
  result: RateRangeLookupResult | RangeInterruption,
) {
  try {
    if (current !== run) return;
    if ('interrupted' in result) {
      if (result.interrupted === 'superseded') {
        finish(run, 'stopped', 'superseded');
      } else if (result.interrupted === 'deadline') {
        run.rangeRetry.push(chunk);
      }
      return;
    }
    if (!(await isFxContextCurrent(run.captured)) || current !== run) {
      finish(run, 'stopped', 'superseded');
      return;
    }
    if (result.status === 'error') {
      if (result.code === 'rate-limited') {
        run.rangeRetry.push(chunk);
        pause(run, result.retryAt);
        return;
      }
      run.progress.errors++;
      if (++run.failures >= FAILURES_BEFORE_PAUSE) {
        finish(run, 'stopped', 'failing');
        return;
      }
      emit(run);
      return;
    }

    run.failures = 0;
    const fetchedForCurrency =
      run.fetched.get(chunk.quoteCurrency) ?? new Set<string>();
    run.fetched.set(chunk.quoteCurrency, fetchedForCurrency);

    if (result.status === 'missing') {
      const settleCutoff = addUtcDays(run.today, -QUOTE_OMITTED_SETTLE_DAYS);
      for (let day = chunk.from; day <= chunk.to; day = addUtcDays(day, 1)) {
        const key = `${chunk.quoteCurrency}|${day}`;
        if (fetchedForCurrency.has(day) || run.settledKeys.has(key)) continue;
        run.progress.missing++;
        if (result.reason === 'quote-omitted') {
          if (day <= settleCutoff) {
            settle(
              run,
              { quoteCurrency: chunk.quoteCurrency, date: day },
              result.reason,
            );
          }
        } else if (day < run.latestServed) {
          settle(
            run,
            { quoteCurrency: chunk.quoteCurrency, date: day },
            result.reason,
          );
        }
      }
      emit(run);
      return;
    }

    const entries: Array<[string, string]> = [];
    const returnedDates = new Set<string>();
    for (const [date, rate] of Object.entries(result.rates)) {
      if (date < chunk.from || date > chunk.to || date > run.today) continue;
      try {
        const canonical = parseRate(rate);
        returnedDates.add(date);
        if (date > run.latestServed) run.latestServed = date;
        if (!fetchedForCurrency.has(date)) {
          entries.push([date, canonical]);
        }
      } catch {
        // Ignore malformed entries rather than discarding the rest of the chunk.
      }
    }
    entries.sort(([a], [b]) => a.localeCompare(b));

    if (entries.length > 0) {
      let inserted = 0;
      await runMutator(async () => {
        await batchMessages(async () => {
          for (const [effectiveDate, rate] of entries) {
            const wrote = await writeFetchedRate({
              baseCurrency: run.captured.baseCurrency,
              quoteCurrency: chunk.quoteCurrency,
              providerId: run.captured.providerId,
              rate,
              effectiveDate,
              beforeWrite: () =>
                current === run && isFxCaptureActive(run.captured),
            });
            if (wrote === 'not-written') break;
            fetchedForCurrency.add(effectiveDate);
            if (wrote === 'inserted') inserted++;
          }
        });
      });
      if (current !== run) return;
      if (!isFxCaptureActive(run.captured)) {
        finish(run, 'stopped', 'superseded');
        return;
      }
      run.progress.added += inserted;
    }

    for (let day = chunk.from; day <= chunk.to; day = addUtcDays(day, 1)) {
      const key = `${chunk.quoteCurrency}|${day}`;
      if (
        returnedDates.has(day) ||
        fetchedForCurrency.has(day) ||
        run.settledKeys.has(key)
      ) {
        continue;
      }
      run.progress.missing++;
      if (day < run.latestServed) {
        settle(
          run,
          { quoteCurrency: chunk.quoteCurrency, date: day },
          'snapshot-not-found',
        );
      }
    }
    emit(run);
  } finally {
    run.active--;
    if (current === run) void pump(run);
  }
}

async function pump(run: Run) {
  if (run.pulling) return;
  run.pulling = true;
  try {
    if (run.rangeProvider) {
      while (
        current === run &&
        run.progress.state === 'running' &&
        !run.segment.signal.aborted &&
        run.active < RANGE_WORKERS
      ) {
        const chunk = run.rangeRetry.shift() ?? run.rangeChunks.shift();
        if (!chunk) {
          run.exhausted = true;
          break;
        }
        if (!run.hasWork) {
          run.hasWork = true;
          emit(run);
        }
        run.active++;
        void fetchRangeChunk(run, chunk).then(
          result => void handleRange(run, chunk, result),
          () =>
            void handleRange(run, chunk, {
              status: 'error',
              code: 'unavailable',
            }),
        );
      }
    } else {
      while (
        current === run &&
        run.progress.state === 'running' &&
        !run.segment.signal.aborted &&
        run.active < WORKERS
      ) {
        let key = run.retry.shift();
        if (!key && !run.exhausted) {
          let next: IteratorResult<RateKey>;
          try {
            next = await run.keys!.next();
          } catch {
            finish(run, 'stopped', 'failing');
            return;
          }
          if (next.done) run.exhausted = true;
          else key = next.value;
        }
        if (!key) break;
        if (!run.hasWork) {
          run.hasWork = true;
          emit(run);
        }
        run.active++;
        const taken = key;
        void ensureRate({
          quoteCurrency: taken.quoteCurrency,
          date: taken.date,
          skipMemo: run.reason === 'manual',
          stop: run.stop.signal,
          deadline: run.segment.signal,
        }).then(
          result => handle(run, taken, result),
          () =>
            handle(run, taken, {
              status: 'failed',
              code: 'unavailable',
              context: run.captured.context,
              resolution: { status: 'unavailable' },
            }),
        );
      }
    }
  } finally {
    run.pulling = false;
  }
  if (current !== run || run.active > 0) return;
  if (run.progress.state !== 'running') return;
  const noRetry = run.rangeProvider
    ? run.rangeRetry.length === 0
    : run.retry.length === 0;
  if (run.exhausted && noRetry) {
    finish(run, 'done', 'done');
  } else if (run.segment.signal.aborted) {
    // A clean segment deadline: completed results are saved, so yield and continue.
    startSegment(run);
    setTimeout(() => void pump(run), 0);
  }
}

function sanitizeExplicitRanges(
  explicitRanges: readonly RateRange[],
  baseCurrency: string,
  today: string,
): RateRange[] {
  const valid: RateRange[] = [];
  for (const range of explicitRanges) {
    if (
      !isReviewedCurrency(range.quoteCurrency) ||
      range.quoteCurrency === baseCurrency ||
      !isValidDate(range.from) ||
      !isValidDate(range.to)
    ) {
      continue;
    }
    const to = range.to > today ? today : range.to;
    if (range.from <= to) {
      valid.push({ quoteCurrency: range.quoteCurrency, from: range.from, to });
    }
  }
  return mergeRateRanges(valid);
}

/** Starts filling every missing daily rate of account history, or joins the current run. */
export async function startMissingRates({
  reason,
  providerId,
  extraCurrencies,
  ranges: explicitRanges,
}: {
  reason: 'automatic' | 'manual';
  /** The provider the user saw selected; a different current one refuses the request. */
  providerId?: string;
  /** Extra non-base currencies to include for today (e.g. tabs added in Settings). */
  extraCurrencies?: string[];
  /** Explicit date ranges to fetch instead of scanning account history. */
  ranges?: RateRange[];
}): Promise<
  { runId: string } | { status: 'unavailable' } | { status: 'superseded' }
> {
  if (!(await isMulticurrencyAvailable())) return { status: 'unavailable' };
  // One capture serves the provider check and the run, so a switch after it
  // supersedes the run instead of changing its provider.
  const captured = await captureFxContext();
  if (providerId !== undefined && captured?.providerId !== providerId) {
    return { status: 'superseded' };
  }
  const targeted = Boolean(explicitRanges && explicitRanges.length > 0);
  if (
    current &&
    !targeted &&
    (reason === 'automatic' || current.reason === 'manual')
  ) {
    if (reason === 'automatic') current.dirty = true;
    return { runId: current.progress.runId };
  }
  if (current) finish(current, 'stopped', 'superseded');
  const ready = captured && (await readyProvider(captured.providerId));
  if (!captured || !ready) return { status: 'unavailable' };
  const { provider } = ready;
  const today = monthUtils.currentDay();
  const source = `plugin:${captured.providerId}`;
  const ranges = targeted
    ? sanitizeExplicitRanges(explicitRanges!, captured.baseCurrency, today)
    : mergeRateRanges([
        ...(await readMissingRateRanges(captured.baseCurrency, today)),
        ...(extraCurrencies ?? [])
          .filter(
            code => isReviewedCurrency(code) && code !== captured.baseCurrency,
          )
          .map(quoteCurrency => ({ quoteCurrency, from: today, to: today })),
      ]);
  const fetched = await readFetchedDays(captured.baseCurrency, source);
  const gapPrefix = `${provider.id}|${provider.version}|${captured.baseCurrency}|`;
  const inRange = (gap: string) => {
    const [quote, date] = gap.slice(gapPrefix.length).split('|');
    return ranges.some(
      range =>
        range.quoteCurrency === quote && date >= range.from && date <= range.to,
    );
  };
  // A manual retry revisits settled gaps; other runs keep those still in history.
  const gaps = new Set(
    reason === 'manual'
      ? []
      : (prefs.getPrefs()?.exchangeRateGaps ?? []).filter(
          gap => gap.startsWith(gapPrefix) && inRange(gap),
        ),
  );
  const settledKeys = new Set(
    [...gaps].map(gap => gap.slice(gapPrefix.length).split('|', 2).join('|')),
  );
  // A switch during setup supersedes the request; the provider still exists.
  if (!(await isFxContextCurrent(captured))) return { status: 'superseded' };
  // A run that started meanwhile: a manual or targeted request replaces an automatic one.
  if (
    current &&
    !targeted &&
    (reason === 'automatic' || current.reason === 'manual')
  ) {
    if (reason === 'automatic') current.dirty = true;
    return { runId: current.progress.runId };
  }
  if (current) finish(current, 'stopped', 'superseded');
  let latestServed = '';
  for (const days of fetched.values()) {
    for (const day of days) if (day > latestServed) latestServed = day;
  }
  const isSettled = (key: RateKey) =>
    settledKeys.has(`${key.quoteCurrency}|${key.date}`);
  const useRanges = typeof provider.lookupRange === 'function';
  const rangeChunks = useRanges
    ? buildMissingRateChunks(ranges, fetched, isSettled, RANGE_CHUNK_DAYS)
    : [];
  const hasWork =
    reason === 'manual' ||
    (useRanges
      ? rangeChunks.length > 0
      : hasMissingRateDates(ranges, fetched, isSettled));
  const run: Run = {
    captured,
    reason,
    dirty: false,
    hasWork,
    preserveOutOfRangeGaps: targeted,
    inRange,
    progress: {
      runId: uuidv4(),
      context: captured.context,
      state: 'running',
      added: 0,
      missing: 0,
      errors: 0,
    },
    keys: useRanges
      ? null
      : iterateMissingRateDates(ranges, fetched, isSettled, today),
    retry: [],
    rangeProvider: useRanges ? ready : null,
    rangeChunks,
    rangeRetry: [],
    fetched,
    settledKeys,
    exhausted: false,
    pulling: false,
    active: 0,
    failures: 0,
    latestServed,
    today,
    gaps,
    gapPrefix,
    stop: new AbortController(),
    segment: new AbortController(),
  };
  current = run;
  startSegment(run);
  if (run.hasWork) emit(run);
  void pump(run);
  return { runId: run.progress.runId };
}

/** Stops an automatic run and returns how many of its lookups found nothing. */
export function stopAutomaticMissingRates(): number {
  if (current?.reason !== 'automatic') return 0;
  const missing = current.progress.missing;
  // The context is unchanged, so the gaps this run settled stay valid.
  saveGaps(current);
  finish(current, 'stopped', 'superseded');
  return missing;
}

export async function stopMissingRates({
  runId,
}: {
  runId: string;
}): Promise<void> {
  if (current?.progress.runId === runId) finish(current, 'stopped', 'user');
}

/** The current or last run of this context, for a page that opens mid-run. */
export async function missingRatesStatus(): Promise<MissingRatesProgress | null> {
  const captured = await captureFxContext();
  return captured && last?.context === captured.context ? last : null;
}
