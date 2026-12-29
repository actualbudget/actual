import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';

import {
  generateAccount,
  generateCategory,
  generateCategoryGroup,
} from '@actual-app/core/mocks';
import * as monthUtils from '@actual-app/core/shared/months';
import type { TransactionEntity } from '@actual-app/core/types/models';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { accountQueries } from '#accounts';
import {
  createTestAppStore,
  createTestQueryClient,
  TestProviders,
} from '#mocks';
import { initServer } from '#mocks/connection';
import { payeeQueries } from '#payees';

import { TransactionEdit } from './TransactionEdit';

vi.mock(
  '@actual-app/core/platform/client/connection',
  () => import('#mocks/connection'),
);
vi.mock('#hooks/useSyncedPref', () => ({
  useSyncedPref: vi.fn().mockReturnValue([undefined, vi.fn()]),
}));

const account = generateAccount('Checking');
const categoryGroup = generateCategoryGroup('Usual Expenses');
const category = generateCategory('Food', categoryGroup.id);

function renderFutureTransaction(overrides: Partial<TransactionEntity> = {}) {
  const transaction: TransactionEntity = {
    id: 'transaction',
    account: account.id,
    date: monthUtils.addDays(monthUtils.currentDay(), 8),
    amount: -2500,
    ...overrides,
  };

  renderTransaction(`/transactions/${transaction.id}`, {
    query: async () => ({ data: [transaction], dependencies: [] }),
  });
}

function renderTransaction(
  path: string,
  handlers: Parameters<typeof initServer>[0],
) {
  initServer({
    ...handlers,
    'tags-get': async () => [],
    'get-categories': async () => ({
      grouped: [{ ...categoryGroup, categories: [category] }],
      list: [category],
    }),
  });

  const store = createTestAppStore();
  const queryClient = createTestQueryClient();
  queryClient.setQueryData(accountQueries.list().queryKey, [account]);
  queryClient.setQueryData(payeeQueries.list().queryKey, []);

  render(
    <TestProviders store={store} queryClient={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route
            path="/transactions/:transactionId"
            element={<TransactionEdit />}
          />
        </Routes>
      </MemoryRouter>
    </TestProviders>,
  );
  return store;
}

test('restores the amount if rules fail and opens installments with the retried amount', async () => {
  const runRules = vi
    .fn()
    .mockRejectedValueOnce(new Error('Rule failure'))
    .mockImplementation(({ transaction }) => transaction);
  const store = renderTransaction(
    '/transactions/new?account=Checking&amount=55',
    {
      'rules-run': runRules,
    },
  );

  const input = await screen.findByTestId('amount-input');
  expect(input).toHaveValue('55.00');
  await userEvent.clear(input);
  await userEvent.type(input, '4275[Enter]');
  expect(runRules).toHaveBeenCalledWith({
    transaction: expect.objectContaining({ amount: -4275 }),
  });
  await waitFor(() =>
    expect(screen.getByTestId('amount-input')).toHaveValue('55.00'),
  );
  expect(store.getState().notifications.notifications).toMatchObject([
    { type: 'error' },
  ]);
  expect(store.getState().modals.modalStack).toEqual([]);
  const button = screen.getByRole('button', { name: 'Installments' });
  await waitFor(() => expect(button).toBeEnabled());

  const restored = screen.getByTestId('amount-input');
  await userEvent.clear(restored);
  await userEvent.type(restored, '4275[Enter]');
  await waitFor(() => expect(button).toBeEnabled());
  await userEvent.click(button);
  expect(store.getState().modals.modalStack[0]).toMatchObject({
    name: 'installments',
    options: { transaction: { amount: -4275 } },
  });
});

async function startOverlappingAmountEdit(nextAmount = '3200') {
  let finishFirst!: () => void;
  let rejectFirst!: (error: Error) => void;
  const first = new Promise<void>((resolve, reject) => {
    finishFirst = resolve;
    rejectFirst = reject;
  });
  const runRules = vi
    .fn()
    .mockImplementationOnce(async ({ transaction }) => {
      await first;
      return { ...transaction, category: category.id, notes: 'From rules' };
    })
    .mockImplementation(({ transaction }) => transaction);
  const store = renderTransaction(
    '/transactions/new?account=Checking&amount=55',
    { 'rules-run': runRules },
  );
  const input = await screen.findByTestId('amount-input');
  await userEvent.clear(input);
  await userEvent.type(input, '4275[Enter]');
  expect(runRules).toHaveBeenCalledTimes(1);
  await userEvent.clear(input);
  await userEvent.type(input, nextAmount);
  return {
    input,
    store,
    runRules,
    button: screen.getByRole('button', { name: 'Installments' }),
    finishFirst,
    failFirst: () => rejectFirst(new Error('Rule failure')),
  };
}

test.each(['before', 'while', 'after'])(
  'keeps the submitted amount when rules finish %s dismissing the next edit',
  async timing => {
    const { input, store, button, finishFirst } =
      await startOverlappingAmountEdit();
    if (timing === 'before') {
      await act(async () => finishFirst());
      expect(input).toHaveFocus();
      expect(input).toHaveValue('32.00');
    }
    const dismiss = screen.getByRole('button', { name: 'Dismiss' });
    if (timing === 'while') {
      // Resolve immediately, before any deferred blur can run.
      fireEvent.click(dismiss);
      await act(async () => finishFirst());
    } else {
      await userEvent.click(dismiss);
    }
    await waitFor(() => expect(input).not.toHaveFocus());
    if (timing === 'after') {
      expect(button).toBeDisabled();
      await act(async () => finishFirst());
    }

    await waitFor(() => expect(button).toBeEnabled());
    expect(input).toHaveValue('42.75');
    await userEvent.click(button);
    expect(store.getState().modals.modalStack[0]).toMatchObject({
      name: 'installments',
      options: {
        transaction: {
          amount: -4275,
          category: category.id,
          notes: 'From rules',
        },
      },
    });
  },
);

test('uses the latest amount when rules finish out of order', async () => {
  const { input, store, button, finishFirst } =
    await startOverlappingAmountEdit();
  await userEvent.keyboard('[Enter]');
  expect(button).toBeDisabled();
  await act(async () => finishFirst());
  await waitFor(() => expect(button).toBeEnabled());
  expect(input).toHaveValue('32.00');
  await userEvent.click(button);
  expect(store.getState().modals.modalStack[0]).toMatchObject({
    name: 'installments',
    options: { transaction: { amount: -3200 } },
  });
});

test.each([
  { action: 'Apply', result: 'success' },
  { action: 'Enter', result: 'failure' },
])(
  'ignores a late rule $result when $action restores the original amount',
  async ({ action, result }) => {
    const { input, store, button, runRules, finishFirst, failFirst } =
      await startOverlappingAmountEdit('5500');
    if (action === 'Apply') {
      await userEvent.click(screen.getByRole('button', { name: 'Apply' }));
    } else {
      await userEvent.keyboard('[Enter]');
    }
    await act(async () => (result === 'success' ? finishFirst() : failFirst()));

    await waitFor(() => expect(button).toBeEnabled());
    expect(runRules).toHaveBeenCalledTimes(1);
    expect(store.getState().notifications.notifications).toEqual([]);
    expect(input).toHaveValue('55.00');
    await userEvent.click(button);
    expect(store.getState().modals.modalStack[0]).toMatchObject({
      name: 'installments',
      options: { transaction: { amount: -5500, category: null, notes: '' } },
    });
  },
);

test('keeps the active amount edit when an earlier rules request fails', async () => {
  const { input, button, failFirst, store } =
    await startOverlappingAmountEdit();
  await act(async () => failFirst());
  expect(store.getState().notifications.notifications).toEqual([]);
  expect(input).toHaveFocus();
  expect(input).toHaveValue('32.00');
  await userEvent.keyboard('[Enter]');
  await waitFor(() => expect(button).toBeEnabled());
});

describe('Mobile TransactionEdit Schedule button', () => {
  test('shows the Schedule button for a future transaction', async () => {
    renderFutureTransaction();

    expect(
      await screen.findByRole('button', { name: 'Schedule' }),
    ).toBeInTheDocument();
  });

  test('hides the Schedule button for a transaction linked to a schedule', async () => {
    renderFutureTransaction({ schedule: 'existing-schedule' });

    expect(
      await screen.findByRole('button', { name: /Save changes|Add split/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Schedule' }),
    ).not.toBeInTheDocument();
  });
});
