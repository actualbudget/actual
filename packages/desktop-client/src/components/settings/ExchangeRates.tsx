import { useEffect, useRef, useState } from 'react';
import { Tab, TabList, Tabs } from 'react-aria-components';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { SvgAdd } from '@actual-app/components/icons/v1';
import { Input } from '@actual-app/components/input';
import { Select } from '@actual-app/components/select';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { spacing } from '@actual-app/components/tokens';
import { View } from '@actual-app/components/view';
import { listen, send } from '@actual-app/core/platform/client/connection';
import { isReviewedCurrency } from '@actual-app/core/shared/amount-encoding';
import { DEFAULT_RATE_PROVIDER } from '@actual-app/core/shared/exchange-rate';
import * as monthUtils from '@actual-app/core/shared/months';
import type {
  HistoryFilter,
  HistoryRow,
} from '@actual-app/core/types/models/exchange-rate-history';
import { css } from '@emotion/css';
import type { TFunction } from 'i18next';

import { Modal, ModalButtons, ModalHeader } from '#components/common/Modal';
import {
  RateField,
  rateInDirection,
  storedRate,
} from '#components/transactions/RateField';
import type { RateDirection } from '#components/transactions/RateField';
import { useFxProviderContext } from '#hooks/useFxProviderContext';
import { useMulticurrencyAvailable } from '#hooks/useMulticurrencyAvailable';
import { useSyncedPref } from '#hooks/useSyncedPref';
import { rateSourceName } from '#util/rate-source';

import { useCurrencyOptions } from './Currency';
import { ExchangeRateHistory } from './ExchangeRateHistory';
import { MissingRatesStatus } from './MissingRatesStatus';
import { SettingsGroup } from './SettingsGroup';
import { SettingsRow } from './SettingsRow';

type RateResolution =
  | {
      status: 'resolved';
      rate: string;
      kind: string;
      source: string;
      timestamp: string | null;
      fallback: boolean;
    }
  | { status: 'unavailable' }
  | { status: 'error' };

function utcDay(timestamp: string): string {
  return timestamp.slice(0, 10);
}

function errorCode(error: unknown): string {
  if (typeof error === 'string') return error;
  if (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof error.message === 'string'
  ) {
    return error.message;
  }
  return '';
}

function errorText(error: unknown, t: (key: string) => string): string {
  const code = errorCode(error);
  switch (code) {
    case 'rate-invalid':
      return t('Enter a positive rate, such as 150.5.');
    case 'date-invalid':
      return t('Enter a valid date.');
    case 'rate-currency-invalid':
      return t('Choose a currency other than the budget currency.');
    case 'multicurrency-unavailable':
      return t('Multicurrency is not available for this budget.');
    default:
      return t('The rate could not be saved.');
  }
}

function describeResolution(
  resolution: RateResolution | null,
  t: TFunction,
): string {
  if (resolution == null) return t('Loading…');
  if (resolution.status === 'error') return t('The rate could not be loaded.');
  if (resolution.status !== 'resolved') return t('No rate');
  const date = resolution.timestamp?.slice(0, 10) ?? '';
  const values = {
    rate: rateInDirection(resolution.rate, 'base-per-foreign') ?? '',
    date,
    source: rateSourceName(resolution.source),
  };
  if (resolution.kind === 'dated') {
    return t('manual override {{rate}} for {{date}}', values);
  }
  if (resolution.fallback) {
    return t(
      'fetched rate {{rate}} from {{date}} ({{source}}, latest available)',
      values,
    );
  }
  return t('fetched rate {{rate}} from {{date}} ({{source}})', values);
}

function historyFilter(quote: string): HistoryFilter {
  return quote ? { quoteCurrency: quote } : {};
}

const ratesTable = css({
  ...styles.smallText,
  width: '100%',
  borderCollapse: 'collapse',
  '& th, & td': {
    padding: `${spacing.xs}px ${spacing.sm}px`,
    textAlign: 'start',
  },
  '& th': {
    backgroundColor: theme.tableHeaderBackground,
    color: theme.tableHeaderText,
    fontWeight: 600,
  },
  '& td': {
    borderTop: `1px solid ${theme.tableBorder}`,
  },
  '& th:last-child, & td:last-child': {
    textAlign: 'end',
  },
});

export function ExchangeRateSettings() {
  const { t } = useTranslation();
  const available = useMulticurrencyAvailable();
  const fx = useFxProviderContext();
  const fxRef = useRef(fx);
  fxRef.current = fx;
  const [baseCurrency] = useSyncedPref('defaultCurrencyCode');
  const [providerPref] = useSyncedPref('exchange-rates-provider');
  const currencyOptions = useCurrencyOptions();
  const [rows, setRows] = useState<HistoryRow[]>([]);
  const [version, setVersion] = useState(0);
  const [chosenQuote, setQuote] = useState('');
  // Each pair with the budget currency is a tab: account currencies, then
  // currencies with saved rates, then ones added here this visit.
  const [pairs, setPairs] = useState<{
    accounts: string[];
    saved: string[];
  } | null>(null);
  const [added, setAdded] = useState<string[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [unpageableCount, setUnpageableCount] = useState(0);
  const [invalidCount, setInvalidCount] = useState(0);
  const [listLoaded, setListLoaded] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const listGeneration = useRef(0);
  const listMounted = useRef(true);
  const pageRequest = useRef<{
    generation: number;
    cursor: string | null;
    accepted: boolean;
  } | null>(null);
  const [today, setToday] = useState(monthUtils.currentDay);
  const [entryQuote, setEntryQuote] = useState('');
  const [date, setDate] = useState(monthUtils.currentDay);
  const [rate, setRate] = useState('');
  const [direction, setDirection] = useState<RateDirection>('base-per-foreign');
  const [originalRate, setOriginalRate] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<{ rate: string } | null>(null);
  const [resolution, setResolution] = useState<RateResolution | null>(null);
  // Rows, the draft and save answers belong to one budget currency. When it
  // changes they are dropped, and a save still pending for the old one is
  // ignored.
  const [rowsBase, setRowsBase] = useState(baseCurrency);
  const currentBase = useRef(baseCurrency);
  useEffect(() => {
    currentBase.current = baseCurrency;
  }, [baseCurrency]);
  if (rowsBase !== baseCurrency) {
    setRowsBase(baseCurrency);
    setRows([]);
    setQuote('');
    setAdded([]);
    setPairs(null);
    setEntryQuote('');
    setError(null);
    setDuplicate(null);
  }

  const quoteOptions = currencyOptions.filter(
    ([code]) =>
      code !== '' && code !== baseCurrency && isReviewedCurrency(code),
  );
  const reviewed = (code: string) =>
    quoteOptions.some(([option]) => option === code);
  const tabs = [
    ...new Set([...(pairs?.accounts ?? []), ...(pairs?.saved ?? []), ...added]),
  ].filter(reviewed);
  // The chosen tab, or the first one; a choice that became the budget
  // currency (or unreviewed) falls back the same way.
  const quote = reviewed(chosenQuote) ? chosenQuote : (tabs[0] ?? '');
  // The saved rates and history tools follow the selected pair.
  const quoteFilter = quote;

  // The rate in use follows the local day while the screen stays open.
  useEffect(() => {
    const timer = setInterval(() => setToday(monthUtils.currentDay()), 60_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!available || !baseCurrency) return;
    const generation = ++listGeneration.current;
    const filter = historyFilter(quoteFilter);
    pageRequest.current = { generation, cursor: null, accepted: false };
    setRows([]);
    setNextCursor(null);
    setUnpageableCount(0);
    setInvalidCount(0);
    setListLoaded(false);
    setListError(null);
    let stopped = false;
    void (async () => {
      const result = await send('exchange-rates/history-page', filter);
      if (
        stopped ||
        !listMounted.current ||
        !acceptHistoryPage(generation, null)
      ) {
        return;
      }
      if (result.status !== 'ok') return;
      fxRef.current.observe(result.context);
      if (fxRef.current.current() !== result.context) return;
      pageRequest.current = { generation, cursor: null, accepted: true };
      setRows(result.rows);
      setNextCursor(result.nextCursor);
      setUnpageableCount(result.unpageableCount ?? 0);
      setInvalidCount(result.invalidCount);
      setListLoaded(true);
    })();
    return () => {
      stopped = true;
      listGeneration.current += 1;
      pageRequest.current = null;
    };
  }, [available, baseCurrency, quoteFilter, version, fx.epoch]);

  useEffect(() => {
    if (!available || !baseCurrency) return;
    let cancelled = false;
    void send('exchange-rates/pairs').then(
      result => {
        if (!cancelled) setPairs(result);
      },
      () => {
        if (!cancelled) setPairs({ accounts: [], saved: [] });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [available, baseCurrency, version]);

  useEffect(() => {
    listMounted.current = true;
    return () => {
      listMounted.current = false;
      listGeneration.current += 1;
      pageRequest.current = null;
    };
  }, []);

  useEffect(() => {
    const unlistenUndo = listen('undo-event', () => {
      setVersion(value => value + 1);
    });
    const unlistenSync = listen('sync-event', () => {
      setVersion(value => value + 1);
    });
    return () => {
      unlistenUndo();
      unlistenSync();
    };
  }, []);

  useEffect(() => {
    setResolution(null);
    if (!quote || !available || !baseCurrency) return;
    let cancelled = false;
    void send('exchange-rates/resolve', {
      quoteCurrency: quote,
      date: today,
    }).then(
      result => {
        if (!cancelled) setResolution(result);
      },
      () => {
        if (!cancelled) setResolution({ status: 'error' });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [quote, available, baseCurrency, today, version]);

  if (!available || !baseCurrency) return null;

  function clearStatus() {
    setError(null);
    setDuplicate(null);
  }

  async function save(replace = false) {
    if (!entryQuote || !date || rate.trim() === '') {
      setError(t('Enter a date and a rate.'));
      setDuplicate(null);
      return;
    }
    setBusy(true);
    setError(null);
    const savedBase = baseCurrency;
    try {
      const result = await send('exchange-rates/save', {
        quoteCurrency: entryQuote,
        rate: originalRate ?? storedRate(rate, direction),
        date,
        replace,
      });
      if (currentBase.current !== savedBase) return;
      if (result.status === 'duplicate') {
        setDuplicate({ rate: result.existing.rate });
        return;
      }
      setEntryQuote('');
      setVersion(value => value + 1);
    } catch (caught) {
      if (currentBase.current === savedBase) setError(errorText(caught, t));
    } finally {
      setBusy(false);
    }
  }

  function acceptHistoryPage(generation: number, cursor: string | null) {
    const request = pageRequest.current;
    return (
      request !== null &&
      request.generation === generation &&
      request.cursor === cursor &&
      !request.accepted
    );
  }

  async function loadMore() {
    const cursor = nextCursor;
    if (!cursor) return;
    const generation = listGeneration.current;
    const filter = historyFilter(quoteFilter);
    pageRequest.current = { generation, cursor, accepted: false };
    const result = await send(
      'exchange-rates/history-page',
      cursor ? { ...filter, cursor } : filter,
    );
    if (
      !listMounted.current ||
      !acceptHistoryPage(generation, cursor) ||
      result.status !== 'ok'
    ) {
      return;
    }
    fxRef.current.observe(result.context);
    if (fxRef.current.current() !== result.context) return;
    pageRequest.current = { generation, cursor, accepted: true };
    setRows(current => [...current, ...result.rows]);
    setNextCursor(result.nextCursor);
    setInvalidCount(current => current + result.invalidCount);
    setListLoaded(true);
  }

  async function remove(row: HistoryRow) {
    setBusy(true);
    setListError(null);
    try {
      if (row.kind === 'fetched') {
        const context = fxRef.current.current();
        if (!context) return;
        const result = await send('exchange-rates/remove-fetched', {
          id: row.id,
          context,
          reviewed: {
            rate: row.rate,
            source: row.source,
            timestamp: row.timestamp,
          },
        });
        if (result.status === 'removed') {
          setVersion(value => value + 1);
        } else if (result.status === 'stale') {
          setListError(
            t(
              'This rate changed after it was listed. Review the list and try again.',
            ),
          );
        } else if (result.status === 'missing') {
          setListError(t('This rate is no longer in the list.'));
        }
        return;
      }
      await send('exchange-rates/remove', {
        quoteCurrency: row.quote_currency,
        date: utcDay(row.timestamp),
      });
      setVersion(value => value + 1);
    } catch (caught) {
      setListError(errorText(caught, t));
    } finally {
      setBusy(false);
    }
  }

  /** Selects a pair, adding a tab for it when it has none yet. */
  function addTab(code: string) {
    setAdded(current =>
      current.includes(code) ? current : [...current, code],
    );
    setQuote(code);
    clearStatus();
  }

  function openManualRate(code: string, row?: HistoryRow) {
    const displayedRate = row && rateInDirection(row.rate, 'base-per-foreign');
    setEntryQuote(code);
    setDate(row ? utcDay(row.timestamp) : monthUtils.currentDay());
    setRate(displayedRate ?? row?.rate ?? '');
    setDirection(
      row && !displayedRate ? 'foreign-per-base' : 'base-per-foreign',
    );
    setOriginalRate(row?.rate);
    clearStatus();
  }

  // A currency without an account gets a tab for saving its rates.
  const addPair = (
    <Select
      id="exchange-rate-add-pair"
      aria-label={t('Add a currency pair')}
      disabled={busy}
      value=""
      defaultLabel={t('Add currency…')}
      onChange={code => {
        if (code) addTab(code);
      }}
      options={quoteOptions.filter(([code]) => !tabs.includes(code))}
    />
  );

  const panel = (
    <View>
      {quote && (
        <SettingsRow
          title={t('Rate in use today')}
          description={
            <Text data-testid="exchange-rate-preview">
              {describeResolution(resolution, t)}
            </Text>
          }
        />
      )}
      <SettingsRow
        title={t('Saved rates')}
        description={
          listLoaded && rows.length === 0
            ? t('No exchange rates saved yet.')
            : undefined
        }
      >
        {unpageableCount > 0 && (
          <Text style={styles.smallText}>
            {t(
              'Saved rates that cannot be listed because their stored values cannot be read: {{count}}.',
              { count: unpageableCount },
            )}
          </Text>
        )}
        {invalidCount > 0 && (
          <Text style={styles.smallText}>
            {t('Invalid saved rates left out of the list: {{count}}.', {
              count: invalidCount,
            })}
          </Text>
        )}
        {rows.some(row => row.kind === 'fetched') && (
          <Text style={styles.smallText}>
            <Trans>
              A removed fetched rate is fetched again by the next update.
            </Trans>
          </Text>
        )}
        {listError && (
          <Text style={{ ...styles.smallText, color: theme.errorText }}>
            {listError}
          </Text>
        )}
        {rows.length > 0 && (
          <View style={{ ...styles.tableContainer, overflowX: 'auto' }}>
            <table aria-label={t('Saved rates')} className={ratesTable}>
              <thead>
                <tr>
                  <th scope="col">
                    <Trans>Date</Trans>
                  </th>
                  <th scope="col">
                    {quote
                      ? t('Rate ({{base}} per 1 {{quote}})', {
                          base: baseCurrency,
                          quote,
                        })
                      : t('Rate')}
                  </th>
                  <th scope="col">
                    <Trans>Source</Trans>
                  </th>
                  <th scope="col">
                    <Trans>Actions</Trans>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map(row => {
                  const foreign = row.quote_currency;
                  const displayedRate = rateInDirection(
                    row.rate,
                    'base-per-foreign',
                  );
                  return (
                    <tr key={row.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <time dateTime={utcDay(row.timestamp)}>
                          {utcDay(row.timestamp)}
                        </time>
                      </td>
                      <td style={{ ...styles.tnum, overflowWrap: 'anywhere' }}>
                        {displayedRate === undefined
                          ? t('1 {{base}} = {{rate}} {{foreign}}', {
                              base: baseCurrency,
                              rate: row.rate,
                              foreign,
                            })
                          : foreign === quote
                            ? displayedRate
                            : t('1 {{foreign}} = {{rate}} {{base}}', {
                                base: baseCurrency,
                                rate: displayedRate,
                                foreign,
                              })}
                      </td>
                      <td style={{ overflowWrap: 'anywhere' }}>
                        {row.kind === 'dated'
                          ? t('Manual override')
                          : rateSourceName(row.source)}
                      </td>
                      <td>
                        <View
                          style={{
                            flexDirection: 'row',
                            justifyContent: 'flex-end',
                            flexWrap: 'wrap',
                            gap: spacing.xs,
                          }}
                        >
                          {row.kind === 'dated' && (
                            <Button
                              isDisabled={busy}
                              onPress={() => {
                                addTab(foreign);
                                openManualRate(foreign, row);
                              }}
                            >
                              <Trans>Edit</Trans>
                            </Button>
                          )}
                          <Button
                            isDisabled={busy}
                            onPress={() => {
                              void remove(row);
                            }}
                          >
                            <Trans>Remove</Trans>
                          </Button>
                        </View>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </View>
        )}
        {nextCursor && (
          <Button
            onPress={() => {
              void loadMore();
            }}
          >
            <Trans>Load more</Trans>
          </Button>
        )}
      </SettingsRow>
      <ExchangeRateHistory
        fx={fx}
        filter={historyFilter(quoteFilter)}
        onRatesChanged={() => {
          setVersion(value => value + 1);
        }}
      />
    </View>
  );

  return (
    <View data-testid="exchange-rates">
      <SettingsGroup
        description={t(
          'A manual override applies to its day and takes precedence over a fetched rate for that day. When neither exists, the latest fetched rate from up to seven days earlier is used.',
        )}
      >
        {(providerPref || DEFAULT_RATE_PROVIDER) !== 'none' && (
          <MissingRatesStatus
            fx={fx}
            extraCurrencies={[...new Set([...(pairs?.saved ?? []), ...added])]}
          />
        )}
        <Tabs
          selectedKey={quote}
          onSelectionChange={key => {
            setQuote(String(key));
            clearStatus();
          }}
          isDisabled={busy}
        >
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: spacing.sm,
              padding: `${spacing.sm}px ${spacing.lg}px`,
            }}
          >
            {tabs.length > 0 && (
              <TabList
                aria-label={t('Currency pairs')}
                style={{ display: 'flex', flexWrap: 'wrap', gap: spacing.xs }}
              >
                {tabs.map(code => (
                  <Tab
                    key={code}
                    id={code}
                    style={({ isSelected, isFocusVisible }) => ({
                      padding: '4px 10px',
                      cursor: 'pointer',
                      color: theme.pageText,
                      fontWeight: isSelected ? 600 : 400,
                      borderBottom: `2px solid ${isSelected ? theme.pageTextPositive : 'transparent'}`,
                      outline: isFocusVisible
                        ? `2px solid ${theme.buttonPrimaryBackground}`
                        : 'none',
                    })}
                  >
                    {t('{{quote}} to {{base}}', {
                      base: baseCurrency,
                      quote: code,
                    })}
                  </Tab>
                ))}
              </TabList>
            )}
            {addPair}
            {quote && (
              <Button
                variant="primary"
                isDisabled={busy}
                style={{ marginInlineStart: 'auto' }}
                onPress={() => openManualRate(quote)}
              >
                <SvgAdd
                  width={10}
                  height={10}
                  style={{ marginInlineEnd: spacing.xs }}
                />
                <Trans>Add manual entry</Trans>
              </Button>
            )}
          </View>
        </Tabs>
        {pairs && tabs.length === 0 && (
          <Text
            style={{
              ...styles.smallText,
              padding: `${spacing.sm}px ${spacing.lg}px`,
            }}
          >
            <Trans>
              Accounts in other currencies get a tab here. To save rates for
              another currency, add it.
            </Trans>
          </Text>
        )}
        {/* One panel follows the selected tab, so adding the first tab (for
            example by an import) keeps the history tools and their results. */}
        <View
          role={quote ? 'tabpanel' : undefined}
          aria-label={
            quote
              ? t('{{quote}} to {{base}}', { base: baseCurrency, quote })
              : undefined
          }
        >
          {panel}
        </View>
      </SettingsGroup>
      {entryQuote && (
        <Modal
          name="manual-exchange-rate"
          ariaLabelledBy="manual-exchange-rate-title"
          isDismissable={!busy}
          isKeyboardDismissDisabled={busy}
          onClose={() => setEntryQuote('')}
          containerProps={{ style: { minWidth: 0, width: 'min(420px, 90vw)' } }}
        >
          {({ state }) => (
            <>
              <ModalHeader
                title={
                  <Text
                    id="manual-exchange-rate-title"
                    style={{ fontSize: 25, fontWeight: 700 }}
                  >
                    <Trans>Manual rate</Trans>
                  </Text>
                }
              />
              <form
                onSubmit={event => {
                  event.preventDefault();
                  if (!duplicate) void save();
                }}
              >
                <SettingsRow
                  title={t('Date')}
                  htmlFor="exchange-rate-date"
                  control={
                    <Input
                      id="exchange-rate-date"
                      type="date"
                      disabled={busy}
                      value={date}
                      onChangeValue={value => {
                        setDate(value);
                        clearStatus();
                      }}
                    />
                  }
                />
                <SettingsRow title={t('Rate')} htmlFor="exchange-rate-value">
                  <RateField
                    id="exchange-rate-value"
                    name="exchange-rate-value"
                    currencyCode={entryQuote}
                    value={rate}
                    disabled={busy}
                    direction={direction}
                    resolvedRate={originalRate}
                    style={{ margin: 0 }}
                    inputStyle={{ minWidth: 0 }}
                    onChange={(value, nextDirection, edited) => {
                      setRate(value);
                      setDirection(nextDirection);
                      if (edited !== false) setOriginalRate(undefined);
                      clearStatus();
                    }}
                  />
                  <Text
                    style={{
                      ...styles.smallText,
                      color: theme.pageTextSubdued,
                    }}
                  >
                    <Trans>
                      Applies on this date and overrides any fetched rate for
                      that day.
                    </Trans>
                  </Text>
                  {duplicate && (
                    <Text
                      role="status"
                      style={{ ...styles.smallText, color: theme.warningText }}
                    >
                      {t(
                        'An override of {{rate}} {{base}} per 1 {{foreign}} is already saved for this date.',
                        {
                          rate:
                            rateInDirection(
                              duplicate.rate,
                              'base-per-foreign',
                            ) ?? duplicate.rate,
                          base: baseCurrency,
                          foreign: entryQuote,
                        },
                      )}
                    </Text>
                  )}
                  {error && (
                    <Text
                      role="alert"
                      style={{ ...styles.smallText, color: theme.errorText }}
                    >
                      {error}
                    </Text>
                  )}
                </SettingsRow>
                <ModalButtons
                  style={{ gap: spacing.sm, marginTop: spacing.md }}
                >
                  <Button isDisabled={busy} onPress={() => state.close()}>
                    <Trans>Cancel</Trans>
                  </Button>
                  {duplicate ? (
                    <Button
                      variant="primary"
                      isDisabled={busy}
                      onPress={() => {
                        void save(true);
                      }}
                    >
                      <Trans>Replace saved rate</Trans>
                    </Button>
                  ) : (
                    <Button type="submit" variant="primary" isDisabled={busy}>
                      <Trans>Save override</Trans>
                    </Button>
                  )}
                </ModalButtons>
              </form>
            </>
          )}
        </Modal>
      )}
    </View>
  );
}
