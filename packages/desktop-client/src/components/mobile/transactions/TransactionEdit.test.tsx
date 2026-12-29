import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';

import {
  generateAccount,
  generateCategory,
  generateCategoryGroup,
} from '@actual-app/core/mocks';
import * as monthUtils from '@actual-app/core/shared/months';
import type { TransactionEntity } from '@actual-app/core/types/models';
import { render, screen, waitFor } from '@testing-library/react';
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

  const restored = screen.getByTestId('amount-input');
  await userEvent.clear(restored);
  await userEvent.type(restored, '4275[Enter]');
  const button = screen.getByRole('button', { name: 'Installments' });
  await waitFor(() => expect(button).toBeEnabled());
  await userEvent.click(button);
  expect(store.getState().modals.modalStack[0]).toMatchObject({
    name: 'installments',
    options: { transaction: { amount: -4275 } },
  });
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
