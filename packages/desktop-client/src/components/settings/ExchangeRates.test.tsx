import type { ReactNode } from 'react';

import { serverPush } from '@actual-app/core/platform/client/connection';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type * as FxContextModule from '#hooks/useFxProviderContext';
import { createTestQueryClient, TestProviders } from '#mocks';
import {
  chooseOption,
  contextA,
  contextB,
  fxPrefs,
  fxServer,
  fxStore,
  historyRow,
  page,
} from '#mocks/fxHistory';
import type { Reply } from '#mocks/fxHistory';
import { mergeSyncedPrefs } from '#prefs/prefsSlice';
import type * as PrefsSlice from '#prefs/prefsSlice';

import { ExchangeRateSettings } from './ExchangeRates';

const fxObserveLog: string[] = [];

vi.mock('#hooks/useFxProviderContext', async () => {
  const actual = await vi.importActual<typeof FxContextModule>(
    '#hooks/useFxProviderContext',
  );
  return {
    ...actual,
    useFxProviderContext: () => {
      const value = actual.useFxProviderContext();
      return {
        ...value,
        observe(context: string) {
          fxObserveLog.push(context);
          value.observe(context);
        },
      };
    },
  };
});
vi.mock(
  '@actual-app/core/platform/client/connection',
  () => import('#mocks/connection'),
);
// The real thunk is bound to the connection the test setup loaded first.
vi.mock('#prefs/prefsSlice', async importOriginal => {
  const actual = await importOriginal<typeof PrefsSlice>();
  const { send } = await import('#mocks/connection');
  return {
    ...actual,
    saveGlobalPrefs:
      ({ prefs }: { prefs: Record<string, unknown> }) =>
      async () => {
        await send('save-global-prefs', prefs);
      },
  };
});
vi.mock('./Currency', () => ({
  useCurrencyOptions: () => [
    ['', 'None'],
    ['USD', 'US Dollar'],
    ['JPY', 'Japanese Yen'],
    ['EUR', 'Euro'],
  ],
}));

const fetchedResolution = {
  status: 'resolved',
  rate: '151',
  kind: 'fetched',
  source: 'plugin:fxtest',
  timestamp: '2026-03-01T00:00:00.000Z',
  fallback: false,
} satisfies Reply<'exchange-rates/resolve'>;
const fetchedRow = historyRow({
  id: 'f1',
  quote_currency: 'EUR',
  rate: '0.91',
  kind: 'fetched',
  source: 'plugin:fxtest',
  timestamp: '2026-02-25T00:00:00.000Z',
});
// Product calls that may reach the rate provider.
const networkCalls = ['exchange-rates/missing-start'];

function setup(prefs: Record<string, string> = fxPrefs) {
  const server = fxServer();
  const store = fxStore(prefs);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <TestProviders store={store} queryClient={createTestQueryClient()}>
      {children}
    </TestProviders>
  );
  return { server, store, wrapper };
}

describe('ExchangeRateSettings', () => {
  it('preserves the exact stored rate through an unedited reciprocal and flip', async () => {
    const { server, wrapper } = setup();
    server.on('exchange-rates/history-page', () => page([historyRow()]));
    server.on('exchange-rates/save', () => ({
      status: 'saved' as const,
      id: 'r1',
    }));
    render(<ExchangeRateSettings />, { wrapper });
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    expect(
      screen.getByRole('textbox', { name: 'Rate in USD per 1 JPY' }),
    ).toHaveValue('0.006666666666667');
    await userEvent.click(
      screen.getByRole('button', { name: 'Swap rate direction' }),
    );
    expect(
      screen.getByRole('textbox', { name: 'Rate in JPY per 1 USD' }),
    ).toHaveValue('150');
    await userEvent.click(
      screen.getByRole('button', { name: 'Save override' }),
    );
    await waitFor(() =>
      expect(server.sent('exchange-rates/save')).toContainEqual(
        expect.objectContaining({ rate: '150' }),
      ),
    );
  });

  it('converts a typed foreign-first settings rate to quote-per-base storage', async () => {
    const { server, wrapper } = setup();
    server.on('exchange-rates/history-page', () => page([historyRow()]));
    server.on('exchange-rates/save', () => ({
      status: 'saved' as const,
      id: 'r1',
    }));
    render(<ExchangeRateSettings />, { wrapper });
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    const input = screen.getByRole('textbox', {
      name: 'Rate in USD per 1 JPY',
    });
    await userEvent.clear(input);
    await userEvent.type(input, '0.008');
    await userEvent.click(
      screen.getByRole('button', { name: 'Save override' }),
    );
    await waitFor(() =>
      expect(server.sent('exchange-rates/save')).toContainEqual(
        expect.objectContaining({ rate: '125' }),
      ),
    );
  });
  it('gates itself without multicurrency', async () => {
    const { server, wrapper } = setup({
      ...fxPrefs,
      'flags.multicurrency': 'false',
    });
    const { container } = render(<ExchangeRateSettings />, { wrapper });
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(container).toBeEmptyDOMElement();
    expect(server.names()).toEqual([]);
  });

  it('lists the first page from the server without reaching the network', async () => {
    const { server, wrapper } = setup();
    server.on('exchange-rates/history-page', () => page([historyRow()]));
    render(<ExchangeRateSettings />, { wrapper });
    await screen.findByText('1 JPY = 0.006666666666667 USD');
    expect(server.sent('exchange-rates/history-page')).toEqual([{}]);
    expect(server.names().filter(name => networkCalls.includes(name))).toEqual(
      [],
    );
  });

  it('loads more through an empty page that still has a cursor', async () => {
    const { server, wrapper } = setup();
    server.hold('exchange-rates/history-page');
    render(<ExchangeRateSettings />, { wrapper });
    (await server.next('exchange-rates/history-page'))(
      page([historyRow()], { nextCursor: 'c1', unpageableCount: 2 }),
    );
    await screen.findByText('1 JPY = 0.006666666666667 USD');
    expect(
      screen.getByText(
        'Saved rates that cannot be listed because their stored values cannot be read: 2.',
      ),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Load more' }));
    (await server.next('exchange-rates/history-page'))(
      page([], { nextCursor: 'c2', invalidCount: 1 }),
    );
    await screen.findByText('Invalid saved rates left out of the list: 1.');
    // Nothing new was shown, but the cursor says more rows exist.
    await userEvent.click(screen.getByRole('button', { name: 'Load more' }));
    (await server.next('exchange-rates/history-page'))(
      page([
        historyRow({
          id: 'r2',
          rate: '140',
          timestamp: '2025-12-01T00:00:00.000Z',
        }),
      ]),
    );
    await screen.findByText('1 JPY = 0.007142857142857 USD');
    expect(
      screen.getByText('1 JPY = 0.006666666666667 USD'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
    expect(server.sent('exchange-rates/history-page')).toEqual([
      {},
      { cursor: 'c1' },
      { cursor: 'c2' },
    ]);
  });

  it('C1 drops an earlier filter page that arrives after a filter switch', async () => {
    const { server, wrapper } = setup();
    server.hold('exchange-rates/history-page');
    render(<ExchangeRateSettings />, { wrapper });
    (await server.next('exchange-rates/history-page'))(page([]));
    await chooseOption('exchange-rate-add-pair', 'Euro');
    (await server.next('exchange-rates/history-page'))(
      page([historyRow({ id: 'e1', quote_currency: 'EUR', rate: '0.92' })], {
        nextCursor: 'e1',
      }),
    );
    await screen.findByText('1.08695652173913');
    await userEvent.click(screen.getByRole('button', { name: 'Load more' }));
    const eurPage2 = await server.next('exchange-rates/history-page');
    await chooseOption('exchange-rate-add-pair', 'Japanese Yen');
    (await server.next('exchange-rates/history-page'))(
      page([historyRow({ id: 'j1' })], { nextCursor: 'j1' }),
    );
    await screen.findByText('0.006666666666667');
    eurPage2(
      page([historyRow({ id: 'e2', quote_currency: 'EUR', rate: '0.93' })], {
        nextCursor: 'e2',
      }),
    );
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(screen.queryByText('1.075268817204301')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Load more' }));
    expect(server.sent('exchange-rates/history-page')).toEqual([
      {},
      { quoteCurrency: 'EUR' },
      { quoteCurrency: 'EUR', cursor: 'e1' },
      { quoteCurrency: 'JPY' },
      { quoteCurrency: 'JPY', cursor: 'j1' },
    ]);
  });

  it('C5 drops a page that arrives after unmount', async () => {
    const { server, wrapper } = setup();
    server.hold('exchange-rates/history-page');
    const { unmount } = render(<ExchangeRateSettings />, { wrapper });
    const deliver = await server.next('exchange-rates/history-page');
    unmount();
    const errors = vi.spyOn(console, 'error');
    deliver(page([historyRow()]));
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
    expect(server.names()).toEqual([
      'exchange-rates/missing-status',
      'exchange-rates/history-page',
      'exchange-rates/pairs',
    ]);
  });

  it('drops a Load more page that arrives after the list unmounts', async () => {
    const { server, wrapper } = setup();
    server.hold('exchange-rates/history-page');
    const { unmount } = render(<ExchangeRateSettings />, { wrapper });
    (await server.next('exchange-rates/history-page'))(
      page([historyRow()], { nextCursor: 'c1' }),
    );
    await screen.findByText('1 JPY = 0.006666666666667 USD');
    await userEvent.click(screen.getByRole('button', { name: 'Load more' }));
    const deliver = await server.next('exchange-rates/history-page');
    unmount();
    const errors = vi.spyOn(console, 'error');
    try {
      fxObserveLog.length = 0;
      deliver(
        page([
          historyRow({
            id: 'r2',
            rate: '140',
            timestamp: '2025-12-01T00:00:00.000Z',
          }),
        ]),
      );
      await new Promise(resolve => setTimeout(resolve, 20));
      expect(fxObserveLog).toEqual([]);
      expect(errors).not.toHaveBeenCalled();
    } finally {
      errors.mockRestore();
    }
  });

  it('removes a fetched row with its reviewed values and explains refetching', async () => {
    const { server, wrapper } = setup();
    server.on('exchange-rates/history-page', () => page([fetchedRow]));
    server.on(
      'exchange-rates/remove-fetched',
      () =>
        ({
          status: 'removed',
        }) satisfies Reply<'exchange-rates/remove-fetched'>,
    );
    render(<ExchangeRateSettings />, { wrapper });
    await screen.findByText('1 EUR = 1.098901098901099 USD');
    expect(
      screen.getByText(
        'A removed fetched rate is fetched again by the next update.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save override' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
    await waitFor(() =>
      expect(server.sent('exchange-rates/remove-fetched')).toEqual([
        {
          id: 'f1',
          context: contextA,
          reviewed: {
            rate: '0.91',
            source: 'plugin:fxtest',
            timestamp: '2026-02-25T00:00:00.000Z',
          },
        },
      ]),
    );
    // The list reloads after the removal.
    await waitFor(() =>
      expect(server.sent('exchange-rates/history-page')).toHaveLength(2),
    );
    expect(server.sent('exchange-rates/remove')).toEqual([]);
  });

  it('explains a fetched row that changed before removal', async () => {
    const { server, wrapper } = setup();
    server.on('exchange-rates/history-page', () => page([fetchedRow]));
    server.on(
      'exchange-rates/remove-fetched',
      () =>
        ({ status: 'stale' }) satisfies Reply<'exchange-rates/remove-fetched'>,
    );
    render(<ExchangeRateSettings />, { wrapper });
    await userEvent.click(
      await screen.findByRole('button', { name: 'Remove' }),
    );
    expect(
      await screen.findByText(
        'This rate changed after it was listed. Review the list and try again.',
      ),
    ).toBeInTheDocument();
  });

  it('removes a manual row through the manual handler', async () => {
    const { server, wrapper } = setup();
    server.on('exchange-rates/history-page', () => page([historyRow()]));
    server.on(
      'exchange-rates/remove',
      () =>
        ({
          status: 'removed',
          id: 'r1',
        }) satisfies Reply<'exchange-rates/remove'>,
    );
    render(<ExchangeRateSettings />, { wrapper });
    await userEvent.click(
      await screen.findByRole('button', { name: 'Remove' }),
    );
    await waitFor(() =>
      expect(server.sent('exchange-rates/remove')).toEqual([
        { quoteCurrency: 'JPY', date: '2026-01-01' },
      ]),
    );
    expect(server.sent('exchange-rates/remove-fetched')).toEqual([]);
    expect(server.names().filter(name => networkCalls.includes(name))).toEqual(
      [],
    );
  });

  it('clears the list on a context change and drops a reply from the old context', async () => {
    const { server, wrapper } = setup();
    server.hold('exchange-rates/history-page');
    render(<ExchangeRateSettings />, { wrapper });
    (await server.next('exchange-rates/history-page'))(
      page([historyRow()], { nextCursor: 'c1' }),
    );
    await screen.findByText('1 JPY = 0.006666666666667 USD');
    await userEvent.click(screen.getByRole('button', { name: 'Load more' }));
    const oldPage2 = await server.next('exchange-rates/history-page');
    act(() => serverPush('fx-provider-context', { context: contextB }));
    await waitFor(() =>
      expect(screen.queryByText('1 JPY = 0.006666666666667 USD')).toBeNull(),
    );
    const fresh = await server.next('exchange-rates/history-page');
    oldPage2(page([historyRow({ id: 'old', rate: '1' })]));
    // A first page computed under the old context is dropped too.
    fresh(
      page([historyRow({ id: 'stale', rate: '2' })], { context: contextA }),
    );
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(screen.queryByText('1 JPY = 1 USD')).toBeNull();
    expect(screen.queryByText('1 JPY = 0.5 USD')).toBeNull();
  });

  it('names the source of a fetched rate in use', async () => {
    const { server, wrapper } = setup();
    server.on('exchange-rates/history-page', () => page([historyRow()]));
    server.on('exchange-rates/resolve', () => fetchedResolution);
    render(<ExchangeRateSettings />, { wrapper });
    await chooseOption('exchange-rate-add-pair', 'Japanese Yen');
    expect(
      await screen.findByText(/fetched rate .* from 2026-03-01/),
    ).toHaveTextContent(
      'fetched rate 0.006622516556291 from 2026-03-01 (fxtest)',
    );
  });

  it('locks the form while a save is pending', async () => {
    const { server, wrapper } = setup();
    server.on('exchange-rates/history-page', () => page([historyRow()]));
    server.hold('exchange-rates/save');
    render(<ExchangeRateSettings />, { wrapper });
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    await userEvent.click(
      screen.getByRole('button', { name: 'Save override' }),
    );
    expect(
      screen.getByRole('button', { name: 'Save override' }),
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    expect(screen.getByDisplayValue('0.006666666666667')).toBeDisabled();
    (await server.next('exchange-rates/save'))({ status: 'saved', id: 'r1' });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Edit' })).toBeEnabled(),
    );
    expect(server.names().filter(name => networkCalls.includes(name))).toEqual(
      [],
    );
  });

  it('drops a pending duplicate and the rows when the budget currency changes', async () => {
    const { server, store, wrapper } = setup();
    server.on('exchange-rates/history-page', () => page([historyRow()]));
    server.hold('exchange-rates/save');
    render(<ExchangeRateSettings />, { wrapper });
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    await userEvent.click(
      screen.getByRole('button', { name: 'Save override' }),
    );
    // The EUR rows have not arrived yet.
    server.hold('exchange-rates/history-page');
    act(() => {
      store.dispatch(
        mergeSyncedPrefs({
          defaultCurrencyCode: 'EUR',
          amountEncoding: '{"version":1,"currencyCode":"EUR","precision":2}',
        }),
      );
    });
    expect(screen.queryByText('1 JPY = 0.006666666666667 USD')).toBeNull();
    expect(screen.queryByDisplayValue('150')).toBeNull();
    (await server.next('exchange-rates/save'))({
      status: 'duplicate',
      existing: {
        id: 'r1',
        base_currency: 'USD',
        quote_currency: 'JPY',
        rate: '140',
        kind: 'dated',
        source: 'manual',
        timestamp: '2026-01-01T00:00:00.000Z',
        spec: '{"rate":"140","kind":"dated"}',
        tombstone: 0,
      },
    });
    // The JPY pair belonged to the old budget currency, so its form is gone.
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Save override' }),
      ).toBeNull(),
    );
    expect(
      screen.queryByRole('button', { name: 'Replace saved rate' }),
    ).toBeNull();
    expect(server.sent('exchange-rates/save')).toHaveLength(1);
  });

  it('opens a tab per account currency, then saved currencies, scoped to that pair', async () => {
    const { server, wrapper } = setup();
    server.on(
      'exchange-rates/pairs',
      () =>
        ({
          accounts: ['JPY'],
          saved: ['EUR'],
        }) satisfies Reply<'exchange-rates/pairs'>,
    );
    render(<ExchangeRateSettings />, { wrapper });
    const tabs = await screen.findAllByRole('tab');
    expect(tabs.map(tab => tab.textContent)).toEqual([
      'JPY to USD',
      'EUR to USD',
    ]);
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    await waitFor(() =>
      expect(server.sent('exchange-rates/history-page')).toContainEqual({
        quoteCurrency: 'JPY',
      }),
    );
    expect(
      screen.getByRole('button', { name: 'Add manual entry' }),
    ).toBeVisible();

    await userEvent.click(tabs[1]);
    await waitFor(() =>
      expect(server.sent('exchange-rates/history-page')).toContainEqual({
        quoteCurrency: 'EUR',
      }),
    );
    expect(
      screen.getByRole('button', { name: 'Add manual entry' }),
    ).toBeVisible();
  });

  it('opens a blank manual rate dialog for a newly added pair', async () => {
    const { server, wrapper } = setup();
    render(<ExchangeRateSettings />, { wrapper });
    expect(
      await screen.findByText(/Accounts in other currencies get a tab here/),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save override' })).toBeNull();
    await chooseOption('exchange-rate-add-pair', 'Euro');
    expect(
      await screen.findByRole('tab', { name: 'EUR to USD' }),
    ).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('textbox', { name: /Rate in/ })).toBeNull();
    await userEvent.click(
      screen.getByRole('button', { name: 'Add manual entry' }),
    );
    expect(screen.getByRole('dialog', { name: 'Manual rate' })).toBeVisible();
    expect(
      screen.getByRole('textbox', { name: 'Rate in USD per 1 EUR' }),
    ).toHaveValue('');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(server.sent('exchange-rates/save')).toEqual([]);
    expect(server.sent('exchange-rates/history-page')).toContainEqual({
      quoteCurrency: 'EUR',
    });
  });
});

it('names both currencies and inverts the saved fallback in a collision', async () => {
  const { server, wrapper } = setup();
  server.on('exchange-rates/history-page', () => page([historyRow()]));
  server.on(
    'exchange-rates/save',
    () =>
      ({
        status: 'duplicate',
        existing: {
          ...historyRow({ kind: 'dated', rate: '2' }),
          base_currency: 'USD',
          tombstone: 0,
        },
      }) satisfies Reply<'exchange-rates/save'>,
  );
  render(<ExchangeRateSettings />, { wrapper });
  await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));
  await userEvent.click(screen.getByRole('button', { name: 'Save override' }));
  expect(
    await screen.findByText(
      'An override of 0.5 USD per 1 JPY is already saved for this date.',
    ),
  ).toBeVisible();
});

it('waits for a changed server URL to be saved before a manual run', async () => {
  const { server, wrapper } = setup({
    ...fxPrefs,
    'exchange-rates-provider': 'frankfurter',
  });
  server.on('exchange-rates/missing-start', () => ({ runId: 'run-1' }));
  // The save starts by reading the stored map; hold it there.
  server.hold('load-global-prefs');
  render(<ExchangeRateSettings />, { wrapper });
  await userEvent.type(
    await screen.findByRole('textbox', { name: 'Frankfurter server URL' }),
    'http://fx.lan:8080',
  );
  await userEvent.tab();
  await userEvent.click(
    screen.getByRole('button', { name: 'Get missing rates' }),
  );
  await server.next('load-global-prefs');
  expect(server.sent('exchange-rates/missing-start')).toEqual([]);
});

it('drops the unavailable provider notice after a provider switch', async () => {
  const { server, store, wrapper } = setup({
    ...fxPrefs,
    'exchange-rates-provider': 'newer-provider',
  });
  server.on('exchange-rates/missing-start', () => ({
    status: 'unavailable' as const,
  }));
  render(<ExchangeRateSettings />, { wrapper });
  await userEvent.click(
    await screen.findByRole('button', { name: 'Get missing rates' }),
  );
  const notice = 'The selected rate provider is not available on this device.';
  expect(await screen.findByText(notice)).toBeInTheDocument();
  act(() => {
    store.dispatch(
      mergeSyncedPrefs({ 'exchange-rates-provider': 'exchange-api' }),
    );
  });
  expect(screen.queryByText(notice)).toBeNull();
});

it('saves provider settings one at a time', async () => {
  const { server, wrapper } = setup({
    ...fxPrefs,
    'exchange-rates-provider': 'frankfurter',
  });
  server.hold('load-global-prefs');
  render(<ExchangeRateSettings />, { wrapper });
  const url = await screen.findByRole('textbox', {
    name: 'Frankfurter server URL',
  });
  await userEvent.type(url, 'http://a.lan');
  await userEvent.tab();
  await userEvent.type(url, '/x');
  await userEvent.tab();
  await server.next('load-global-prefs');
  // The second save has not read the map while the first is pending.
  expect(server.sent('load-global-prefs')).toHaveLength(1);
});

it('names the selected provider when a manual run waits for a settings save', async () => {
  const { server, store, wrapper } = setup({
    ...fxPrefs,
    'exchange-rates-provider': 'frankfurter',
  });
  server.on('exchange-rates/missing-start', () => ({ runId: 'run-1' }));
  server.hold('load-global-prefs');
  render(<ExchangeRateSettings />, { wrapper });
  await userEvent.type(
    await screen.findByRole('textbox', { name: 'Frankfurter server URL' }),
    'http://fx.lan:8080',
  );
  await userEvent.tab();
  await userEvent.click(
    screen.getByRole('button', { name: 'Get missing rates' }),
  );
  act(() => {
    store.dispatch(
      mergeSyncedPrefs({ 'exchange-rates-provider': 'exchange-api' }),
    );
  });
  const deliver = await server.next('load-global-prefs');
  act(() => deliver({}));
  await new Promise(resolve => setTimeout(resolve, 20));
  await waitFor(() =>
    expect(server.sent('exchange-rates/missing-start')).toEqual([
      { reason: 'manual', providerId: 'frankfurter' },
    ]),
  );
});
