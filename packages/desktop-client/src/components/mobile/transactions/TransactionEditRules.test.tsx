import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';

import {
  generateAccount,
  generateCategoryGroups,
} from '@actual-app/core/mocks';
import { initServer } from '@actual-app/core/platform/client/connection';
import { addDays, currentDay } from '@actual-app/core/shared/months';
import type { TransactionEntity } from '@actual-app/core/types/models';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { createTestAppStore, TestProviders } from '#mocks';
import { createSingleTimeScheduleFromTransaction } from '#util/schedule-actions';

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

vi.mock('#util/schedule-actions', async importOriginal => ({
  ...(await importOriginal<object>()),
  createSingleTimeScheduleFromTransaction: vi.fn(),
}));

describe('Schedule link of a new mobile transaction', () => {
  const saveTransactions = vi.fn(
    async (_changes: { added: TransactionEntity[] }) => ({
      added: [],
      updated: [],
      deleted: [],
      errors: [],
    }),
  );
  // Rules that are held back, by the notes they run on
  const heldRules = new Map<string, Promise<void>>();
  let failRules = false;
  let store: ReturnType<typeof createTestAppStore>;

  beforeEach(() => {
    saveTransactions.mockClear();
    vi.mocked(createSingleTimeScheduleFromTransaction).mockClear();
    heldRules.clear();
    failRules = false;
    store = createTestAppStore();
    initServer({
      'tags-get': async () => [],
      query: async () => ({ data: [], dependencies: [] }),
      // Like the real rules, this keeps an existing link without checking it
      'rules-run': async args => {
        const { transaction } = args as { transaction: TransactionEntity };
        const { notes = '', schedule } = transaction;
        await heldRules.get(notes ?? '');
        if (failRules) {
          throw new Error('rules failed');
        }
        return schedule == null && (notes === 'gym' || notes === 'rent')
          ? { ...transaction, schedule: `${notes}-schedule` }
          : transaction;
      },
      'transactions-batch-update': args =>
        saveTransactions(args as { added: TransactionEntity[] }),
    });
  });

  function holdRules(notes: string) {
    let finish: (() => void) | undefined;
    heldRules.set(
      notes,
      new Promise(resolve => {
        finish = resolve;
      }),
    );
    return () => act(async () => finish?.());
  }

  async function renderNewTransaction(date = currentDay()) {
    render(
      <TestProviders store={store}>
        <MemoryRouter
          initialEntries={[
            '/',
            `/transactions/new?account=Checking&amount=50&date=${date}`,
          ]}
        >
          <Routes>
            <Route
              path="/transactions/:transactionId"
              element={<TransactionEdit />}
            />
            <Route path="*" element={<div>Account list</div>} />
          </Routes>
        </MemoryRouter>
      </TestProviders>,
    );
    // The amount is focused first and disables the other fields until it's done
    const notesInput = await screen.findByPlaceholderText(
      'Add a note (optional)',
    );
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(notesInput).toBeEnabled());
  }

  async function enterNotes(notes: string) {
    const notesInput = screen.getByPlaceholderText('Add a note (optional)');
    await userEvent.clear(notesInput);
    await userEvent.type(notesInput, notes);
    await userEvent.tab();
  }

  async function addTransaction() {
    await userEvent.click(
      screen.getByRole('button', { name: /Add transaction/ }),
    );
    await waitFor(() => expect(saveTransactions).toHaveBeenCalled());
    return saveTransactions.mock.calls[0][0].added[0];
  }

  test('is kept when the transaction still matches', async () => {
    await renderNewTransaction();
    await enterNotes('gym');

    expect((await addTransaction()).schedule).toBe('gym-schedule');
  });

  test('is dropped when a later edit no longer matches', async () => {
    await renderNewTransaction();
    await enterNotes('gym');
    await enterNotes('lunch');

    const saved = await addTransaction();
    expect(saved.notes).toBe('lunch');
    expect(saved.schedule).toBeUndefined();
  });

  test('moves to the schedule that the final values match', async () => {
    await renderNewTransaction();
    await enterNotes('gym');
    await enterNotes('rent');

    expect((await addTransaction()).schedule).toBe('rent-schedule');
  });

  test('is kept when another field changes while the rules are running', async () => {
    const finishRules = holdRules('gym');
    await renderNewTransaction();
    await enterNotes('gym');
    await userEvent.click(screen.getByRole('checkbox'));
    await finishRules();

    const saved = await addTransaction();
    expect(saved.cleared).toBe(true);
    expect(saved.notes).toBe('gym');
    expect(saved.schedule).toBe('gym-schedule');
  });

  test('is rechecked before creating a schedule', async () => {
    await renderNewTransaction(addDays(currentDay(), 1));
    await enterNotes('gym');
    await enterNotes('lunch');
    await userEvent.click(screen.getByRole('button', { name: 'Schedule' }));

    await waitFor(() =>
      expect(createSingleTimeScheduleFromTransaction).toHaveBeenCalledTimes(1),
    );
  });

  test('is rechecked without saving or scheduling twice', async () => {
    await renderNewTransaction(addDays(currentDay(), 1));
    await enterNotes('gym');
    await enterNotes('lunch');
    const finishRules = holdRules('lunch');
    const addButton = screen.getByRole('button', { name: /Add transaction/ });
    await userEvent.click(addButton);
    await userEvent.click(addButton);
    await userEvent.click(screen.getByRole('button', { name: 'Schedule' }));
    expect(saveTransactions).not.toHaveBeenCalled();
    await finishRules();

    expect(saveTransactions).toHaveBeenCalledTimes(1);
    expect(createSingleTimeScheduleFromTransaction).not.toHaveBeenCalled();
  });

  test('creates one schedule when Schedule is tapped twice', async () => {
    await renderNewTransaction(addDays(currentDay(), 1));
    await enterNotes('gym');
    await enterNotes('lunch');
    const finishRules = holdRules('lunch');
    let finishCreation: (id: string) => void;
    const creation = new Promise<string>(resolve => {
      finishCreation = resolve;
    });
    vi.mocked(createSingleTimeScheduleFromTransaction).mockReturnValueOnce(
      creation,
    );
    const scheduleButton = screen.getByRole('button', { name: 'Schedule' });
    await userEvent.click(scheduleButton);
    await userEvent.click(scheduleButton);
    await finishRules();

    expect(createSingleTimeScheduleFromTransaction).toHaveBeenCalledTimes(1);
    await userEvent.click(scheduleButton);
    expect(createSingleTimeScheduleFromTransaction).toHaveBeenCalledTimes(1);
    await act(async () => finishCreation('schedule'));
    expect(await screen.findByText('Account list')).toBeInTheDocument();
  });

  test('waits for a field edit before allowing Add or Schedule', async () => {
    await renderNewTransaction(addDays(currentDay(), 1));
    await enterNotes('gym');
    const finishRules = holdRules('lunch');
    await enterNotes('lunch');

    const addButton = screen.getByRole('button', { name: /Add transaction/ });
    expect(addButton).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Schedule' })).toBeDisabled();
    await finishRules();
    expect(addButton).toBeEnabled();
    const saved = await addTransaction();
    expect(saved.notes).toBe('lunch');
    expect(saved.schedule).toBeUndefined();
  });

  test.each([/Add transaction/, /Schedule/])(
    'prevents edits and cancels %s if the user leaves during the recheck',
    async name => {
      await renderNewTransaction(addDays(currentDay(), 1));
      await enterNotes('gym');
      await enterNotes('lunch');
      const finishRules = holdRules('lunch');
      await userEvent.click(screen.getByRole('button', { name }));
      expect(screen.getByTestId('transaction-form')).toHaveAttribute('inert');
      await userEvent.click(screen.getByRole('button', { name: 'Back' }));
      await screen.findByText('Account list');
      await finishRules();

      expect(saveTransactions).not.toHaveBeenCalled();
      expect(createSingleTimeScheduleFromTransaction).not.toHaveBeenCalled();
    },
  );

  test('reports a failed batch update and keeps the draft for retry', async () => {
    await renderNewTransaction();
    await enterNotes('gym');
    saveTransactions.mockRejectedValueOnce(new Error('save failed'));
    const addButton = screen.getByRole('button', { name: /Add transaction/ });
    await userEvent.click(addButton);

    await waitFor(() =>
      expect(store.getState().notifications.notifications).toMatchObject([
        { type: 'error', message: 'Failed to save transaction' },
      ]),
    );
    expect(screen.getByPlaceholderText('Add a note (optional)')).toHaveValue(
      'gym',
    );
    await userEvent.click(addButton);
    await screen.findByText('Account list');
    expect(saveTransactions).toHaveBeenCalledTimes(2);
    expect(saveTransactions.mock.calls[1][0].added[0].schedule).toBe(
      'gym-schedule',
    );
  });

  test('keeps the form open and can be retried when the recheck fails', async () => {
    await renderNewTransaction();
    await enterNotes('gym');
    failRules = true;
    await userEvent.click(
      screen.getByRole('button', { name: /Add transaction/ }),
    );
    await waitFor(() =>
      expect(store.getState().notifications.notifications).toMatchObject([
        { type: 'error', message: 'Failed to save transaction' },
      ]),
    );
    expect(saveTransactions).not.toHaveBeenCalled();

    failRules = false;
    expect((await addTransaction()).schedule).toBe('gym-schedule');
  });
});
