import React from 'react';
import { MemoryRouter } from 'react-router';

import { generateAccount } from '@actual-app/core/mocks';
import * as monthUtils from '@actual-app/core/shared/months';
import type { TransactionEntity } from '@actual-app/core/types/models';
import { render, screen } from '@testing-library/react';

import { SingleActiveEditFormProvider } from '#hooks/useSingleActiveEditForm';
import { TestProviders } from '#mocks';

import { TransactionEditInner } from './TransactionEdit';

vi.mock(
  '@actual-app/core/platform/client/connection',
  () => import('#mocks/connection'),
);
vi.mock('#hooks/useSyncedPref', () => ({
  useSyncedPref: vi.fn().mockReturnValue([undefined, vi.fn()]),
}));

const account = generateAccount('Checking');

function renderNewTransaction(overrides: Partial<TransactionEntity>) {
  const transaction: TransactionEntity = {
    id: 'temp',
    account: account.id,
    date: monthUtils.addDays(monthUtils.currentDay(), 8),
    amount: -2500,
    cleared: false,
    ...overrides,
  };

  render(
    <TestProviders>
      <MemoryRouter initialEntries={['/transactions/new']}>
        <SingleActiveEditFormProvider formName="mobile-transaction">
          <TransactionEditInner
            isAdding
            accounts={[account]}
            categories={[]}
            payees={[]}
            dateFormat="MM/dd/yyyy"
            transactions={[transaction]}
            onSave={vi.fn()}
            onUpdate={vi.fn()}
            onDelete={vi.fn()}
            onSplit={vi.fn()}
            onAddSplit={vi.fn()}
          />
        </SingleActiveEditFormProvider>
      </MemoryRouter>
    </TestProviders>,
  );
}

describe('Mobile TransactionEdit Schedule button', () => {
  test('shows the Schedule button for a future transaction', () => {
    renderNewTransaction({});

    expect(
      screen.getByRole('button', { name: 'Schedule' }),
    ).toBeInTheDocument();
  });

  test('hides the Schedule button when a rule already linked the transaction to a schedule', () => {
    renderNewTransaction({ schedule: 'existing-schedule' });

    expect(
      screen.getByRole('button', { name: /Add transaction/ }),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Schedule' }),
    ).not.toBeInTheDocument();
  });
});
