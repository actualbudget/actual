import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';

import {
  generateAccount,
  generateCategoryGroups,
} from '@actual-app/core/mocks';
import { initServer } from '@actual-app/core/platform/client/connection';
import type { TransactionEntity } from '@actual-app/core/types/models';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { TestProviders } from '#mocks';

import { TransactionEdit } from './TransactionEdit';

vi.mock(
  '@actual-app/core/platform/client/connection',
  () => import('#mocks/connection'),
);
vi.mock('#hooks/useSyncedPref', () => ({
  useSyncedPref: vi.fn().mockReturnValue([undefined, vi.fn()]),
}));

const account = generateAccount('Checking');
vi.mock('#hooks/useAccounts', () => ({
  useAccounts: () => ({ data: [account] }),
}));
vi.mock('#hooks/usePayees', async importOriginal => ({
  ...(await importOriginal<object>()),
  usePayees: () => ({ data: [] }),
}));
const categoryGroups = generateCategoryGroups([
  { name: 'Usual Expenses', categories: [{ name: 'Food' }] },
]);
vi.mock('#hooks/useCategories', () => ({
  useCategories: () => ({
    data: {
      list: categoryGroups.flatMap(g => g.categories ?? []),
      grouped: categoryGroups,
    },
  }),
}));

describe('Rules on a new mobile transaction', () => {
  const saveTransactions = vi.fn(
    async (_changes: { added: TransactionEntity[] }) => ({
      added: [],
      updated: [],
      deleted: [],
      errors: [],
    }),
  );

  beforeEach(() => {
    saveTransactions.mockClear();
    initServer({
      query: async () => ({ data: [], dependencies: [] }),
      // Like the real rules, this keeps an existing link without checking it
      'rules-run': async args => {
        const { transaction } = args as { transaction: TransactionEntity };
        return transaction.schedule == null && transaction.notes === 'gym'
          ? { ...transaction, schedule: 'gym-schedule' }
          : transaction;
      },
      'transactions-batch-update': args =>
        saveTransactions(args as { added: TransactionEntity[] }),
    });
  });

  async function addTransaction(...notes: string[]) {
    render(
      <TestProviders>
        <MemoryRouter
          initialEntries={['/transactions/new?account=Checking&amount=50']}
        >
          <Routes>
            <Route
              path="/transactions/:transactionId"
              element={<TransactionEdit />}
            />
            <Route path="*" element={null} />
          </Routes>
        </MemoryRouter>
      </TestProviders>,
    );

    const notesInput = await screen.findByPlaceholderText(
      'Add a note (optional)',
    );
    // The amount is focused first and disables the other fields until it's done
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(notesInput).toBeEnabled());
    for (const note of notes) {
      await userEvent.clear(notesInput);
      await userEvent.type(notesInput, note);
      await userEvent.tab();
    }
    await userEvent.click(
      screen.getByRole('button', { name: /Add transaction/ }),
    );

    await waitFor(() => expect(saveTransactions).toHaveBeenCalledTimes(1));
    return saveTransactions.mock.calls[0][0].added[0];
  }

  test('links the transaction to a schedule it matches', async () => {
    const saved = await addTransaction('gym');

    expect(saved.schedule).toBe('gym-schedule');
  });

  test('drops the link once an edit stops the transaction from matching', async () => {
    const saved = await addTransaction('gym', 'power bill');

    expect(saved.notes).toBe('power bill');
    expect(saved.schedule).toBeUndefined();
  });
});
