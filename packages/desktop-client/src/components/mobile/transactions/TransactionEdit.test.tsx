import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';

import {
  generateAccount,
  generateCategory,
  generateCategoryGroup,
} from '@actual-app/core/mocks';
import * as monthUtils from '@actual-app/core/shared/months';
import type { TransactionEntity } from '@actual-app/core/types/models';
import { render, screen } from '@testing-library/react';

import { accountQueries } from '#accounts';
import { createTestQueryClient, TestProviders } from '#mocks';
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

  initServer({
    query: async () => ({ data: [transaction], dependencies: [] }),
    'get-categories': async () => ({
      grouped: [{ ...categoryGroup, categories: [category] }],
      list: [category],
    }),
  });

  const queryClient = createTestQueryClient();
  queryClient.setQueryData(accountQueries.list().queryKey, [account]);
  queryClient.setQueryData(payeeQueries.list().queryKey, []);

  render(
    <TestProviders queryClient={queryClient}>
      <MemoryRouter initialEntries={[`/transactions/${transaction.id}`]}>
        <Routes>
          <Route
            path="/transactions/:transactionId"
            element={<TransactionEdit />}
          />
        </Routes>
      </MemoryRouter>
    </TestProviders>,
  );
}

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
