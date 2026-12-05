import { HotkeysProvider } from 'react-hotkeys-hook';
import { MemoryRouter } from 'react-router';

import { initServer } from '@actual-app/core/platform/client/connection';
import type { AccountEntity } from '@actual-app/core/types/models';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { accountQueries } from '#accounts';
import {
  createTestAppStore,
  createTestQueryClient,
  TestProviders,
} from '#mocks';
import { serverPush } from '#mocks/connection';
import { pushModal } from '#modals/modalsSlice';
import { mergeSyncedPrefs } from '#prefs/prefsSlice';

import { RecalculateRecordedModal } from './RecalculateRecordedModal';

vi.mock(
  '@actual-app/core/platform/client/connection',
  () => import('#mocks/connection'),
);

const euro = {
  id: 'eur',
  name: 'Euro',
  offbudget: 0,
  closed: 0,
  currency: 'EUR',
  currency_precision: 2,
} as AccountEntity;

const preview = (fields: Record<string, unknown> = {}) => ({
  rows: [
    {
      id: 'a',
      date: '2026-03-10',
      isParent: false,
      before: { amount: -1000, transaction_amount: -800 },
      after: { amount: -1600, transaction_amount: -800 },
      rate: '0.5',
    },
  ],
  currency: 'EUR',
  missingRates: [],
  missingRateQuotes: [],
  effects: [],
  reconciled: 0,
  skippedTransfers: 0,
  changed: 1,
  fingerprint: 'fp',
  ...fields,
});

function setup(handlers: Record<string, ReturnType<typeof vi.fn>>) {
  initServer({
    'payees-get': async () => [],
    ...handlers,
  });
  const store = createTestAppStore();
  store.dispatch(
    mergeSyncedPrefs({
      defaultCurrencyCode: 'USD',
      'exchange-rates-provider': 'fxtest',
      amountEncoding: JSON.stringify({
        version: 1,
        currencyCode: 'USD',
        precision: 2,
      }),
    }),
  );
  store.dispatch(
    pushModal({
      modal: { name: 'recalculate-recorded', options: { accountId: 'eur' } },
    }),
  );
  const queryClient = createTestQueryClient();
  queryClient.setQueryData(accountQueries.list().queryKey, [euro]);
  render(
    <TestProviders store={store} queryClient={queryClient}>
      <MemoryRouter>
        <HotkeysProvider>
          <RecalculateRecordedModal accountId="eur" />
        </HotkeysProvider>
      </MemoryRouter>
    </TestProviders>,
  );
  return { store };
}

describe('RecalculateRecordedModal', () => {
  it('previews changes, shows skipped transfers, and applies with the preview fingerprint', async () => {
    const previewHandler = vi
      .fn()
      .mockResolvedValue(preview({ changed: 2, skippedTransfers: 1 }));
    const applyHandler = vi
      .fn()
      .mockResolvedValue({ status: 'ok', changed: 2 });
    const { store } = setup({
      'accounts/recalculate-recorded-preview': previewHandler,
      'accounts/recalculate-recorded': applyHandler,
    });

    expect(
      await screen.findByText('Transactions that change: 2.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Transfers left unchanged: 1.'),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Recalculate' }));

    await waitFor(() => {
      expect(applyHandler).toHaveBeenCalledWith(
        expect.objectContaining({
          account: 'eur',
          fingerprint: 'fp',
        }),
      );
    });
    expect(store.getState().modals.modalStack).toEqual([]);
  });

  it('refreshes and shows a message when apply reports stale', async () => {
    const previewHandler = vi
      .fn()
      .mockResolvedValueOnce(preview({ fingerprint: 'fp-1' }))
      .mockResolvedValueOnce(preview({ fingerprint: 'fp-2' }));
    const applyHandler = vi.fn().mockResolvedValue({ status: 'stale' });
    setup({
      'accounts/recalculate-recorded-preview': previewHandler,
      'accounts/recalculate-recorded': applyHandler,
    });

    await screen.findByText('Transactions that change: 1.');
    await userEvent.click(screen.getByRole('button', { name: 'Recalculate' }));

    expect(
      await screen.findByText(
        'Something changed on this or another device; review the new preview.',
      ),
    ).toBeInTheDocument();
    await waitFor(() => expect(previewHandler).toHaveBeenCalledTimes(2));
  });

  it('blocks apply while rates are missing and disables when range is inverted', async () => {
    const previewHandler = vi.fn().mockResolvedValue(
      preview({
        changed: 0,
        missingRates: ['2026-03-10'],
        missingRateQuotes: [{ date: '2026-03-10', currency: 'EUR' }],
      }),
    );
    setup({
      'accounts/recalculate-recorded-preview': previewHandler,
    });

    await screen.findByText('Transactions that change: 0.');
    expect(screen.getByRole('button', { name: 'Recalculate' })).toBeDisabled();

    fireEvent.change(screen.getByLabelText('From'), {
      target: { value: '2026-03-20' },
    });
    fireEvent.change(screen.getByLabelText('To'), {
      target: { value: '2026-03-10' },
    });
    expect(
      await screen.findByText(
        'The start date must be on or before the end date.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Recalculate' })).toBeDisabled();
  });

  it('fetches targeted missing rates from the modal and refreshes the preview', async () => {
    const previewHandler = vi
      .fn()
      .mockResolvedValueOnce(
        preview({
          changed: 0,
          missingRates: ['2016-12-10'],
          missingRateQuotes: [{ date: '2016-12-10', currency: 'EUR' }],
        }),
      )
      .mockResolvedValueOnce(preview({ changed: 1 }));
    const missingStart = vi.fn().mockResolvedValue({ runId: 'run-1' });
    setup({
      'accounts/recalculate-recorded-preview': previewHandler,
      'exchange-rates/missing-start': missingStart,
    });

    const getButton = await screen.findByRole('button', {
      name: 'Get missing rates',
    });
    await userEvent.click(getButton);

    await waitFor(() => {
      expect(missingStart).toHaveBeenCalledWith({
        reason: 'manual',
        ranges: [
          { quoteCurrency: 'EUR', from: '2016-12-10', to: '2016-12-10' },
        ],
      });
    });

    serverPush('exchange-rates-update', {
      runId: 'run-1',
      context: 'ctx',
      state: 'done',
      added: 1,
      missing: 0,
      errors: 0,
    });

    expect(
      await screen.findByText('Transactions that change: 1.'),
    ).toBeInTheDocument();
  });
});
