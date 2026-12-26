import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';

import {
  generateAccount,
  generateCategoryGroups,
} from '@actual-app/core/mocks';
import { initServer } from '@actual-app/core/platform/client/connection';
import type { TransactionEntity } from '@actual-app/core/types/models';
import { act, render, screen, waitFor } from '@testing-library/react';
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

  const delayRules = vi.fn<(transaction: TransactionEntity) => Promise<void>>();

  beforeEach(() => {
    saveTransactions.mockClear();
    delayRules.mockReset();
    initServer({
      query: async () => ({ data: [], dependencies: [] }),
      // Like the real rules, this keeps an existing link without checking it
      'rules-run': async args => {
        const { transaction } = args as { transaction: TransactionEntity };
        await delayRules(transaction);
        return transaction.schedule == null && transaction.notes === 'gym'
          ? { ...transaction, schedule: 'gym-schedule' }
          : transaction;
      },
      'transactions-batch-update': args =>
        saveTransactions(args as { added: TransactionEntity[] }),
    });
  });

  function renderNewTransaction() {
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
  }

  async function enterNotes(...notes: string[]) {
    const notesInput = await screen.findByPlaceholderText(
      'Add a note (optional)',
    );
    await waitFor(() => expect(notesInput).toBeEnabled());
    for (const note of notes) {
      await userEvent.clear(notesInput);
      await userEvent.type(notesInput, note);
      await userEvent.tab();
    }
  }

  async function addTransaction() {
    await userEvent.click(
      screen.getByRole('button', { name: /Add transaction/ }),
    );

    await waitFor(() => expect(saveTransactions).toHaveBeenCalledTimes(1));
    return saveTransactions.mock.calls[0][0].added[0];
  }

  // The amount is focused first and disables the other fields until it's done
  async function enterAmount(amount = '') {
    await screen.findByPlaceholderText('Add a note (optional)');
    await userEvent.keyboard(`${amount}{Enter}`);
  }

  test('links the transaction to a schedule it matches', async () => {
    renderNewTransaction();
    await enterAmount();
    await enterNotes('gym');

    const saved = await addTransaction();
    expect(saved.schedule).toBe('gym-schedule');
  });

  test('drops the link once an edit stops the transaction from matching', async () => {
    renderNewTransaction();
    await enterAmount();
    await enterNotes('gym', 'power bill');

    const saved = await addTransaction();
    expect(saved.notes).toBe('power bill');
    expect(saved.schedule).toBeUndefined();
  });

  test('keeps the link when the rules for an earlier edit finish last', async () => {
    let finishAmountRules: (() => void) | undefined;
    delayRules.mockImplementationOnce(
      () =>
        new Promise<void>(resolve => {
          finishAmountRules = resolve;
        }),
    );

    renderNewTransaction();
    await enterAmount('{Control>}a{/Control}7500');
    await waitFor(() => expect(delayRules).toHaveBeenCalledTimes(1));
    await enterNotes('gym');
    await act(async () => finishAmountRules?.());

    const saved = await addTransaction();
    expect(saved.schedule).toBe('gym-schedule');
    expect(saved.amount).toBe(-7500);
  });
});
