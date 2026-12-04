import { generateAccount } from '@actual-app/core/mocks';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';

import { accountQueries } from '#accounts';
import { createTestQueryClient, TestProviders } from '#mocks';

import { AccountAutocomplete } from './AccountAutocomplete';

// Not good, see `Autocomplete.js` for details
function waitForAutocomplete() {
  return new Promise(resolve => setTimeout(resolve, 0));
}

describe('AccountAutocomplete with an account set and nothing typed', () => {
  // The off-budget account comes first here but is drawn after the
  // on-budget accounts.
  const loan = generateAccount('Loan', false, true);
  const savings = generateAccount('Savings');
  const testAccount = generateAccount('Test');
  const checking = generateAccount('Checking');
  const accounts = [loan, savings, testAccount, checking];

  async function arrowDownThenKey(
    arrowDowns: number,
    key: '{Tab}' | '{Enter}',
  ) {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(accountQueries.list().queryKey, accounts);
    const onUpdate = vi.fn();
    const onSelect = vi.fn();

    render(
      <TestProviders queryClient={queryClient}>
        <AccountAutocomplete
          value={checking.id}
          embedded={false}
          onUpdate={onUpdate}
          onSelect={onSelect}
        />
      </TestProviders>,
    );

    await userEvent.click(screen.getByLabelText('Account'));
    for (let i = 0; i < arrowDowns; i++) {
      await userEvent.keyboard('{ArrowDown}');
    }
    const highlighted = document
      .querySelector('[data-highlighted]')
      ?.getAttribute('data-testid');
    await userEvent.keyboard(key);
    await waitForAutocomplete();

    // A table saves the value last reported through onUpdate on Tab, and the
    // one passed to onSelect on Enter.
    const calls = key === '{Tab}' ? onUpdate.mock.calls : onSelect.mock.calls;
    return { highlighted, committed: calls.at(-1)?.[0] };
  }

  const cases: [number, string, string][] = [
    [1, 'Savings-account-item', savings.id],
    [2, 'Test-account-item', testAccount.id],
    [4, 'Loan-account-item', loan.id],
  ];

  test.each(cases)(
    'ArrowDown %i time(s), Tab takes the highlighted row',
    async (arrowDowns, row, id) => {
      const { highlighted, committed } = await arrowDownThenKey(
        arrowDowns,
        '{Tab}',
      );
      expect(highlighted).toBe(row);
      expect(committed).toBe(id);
    },
  );

  test.each(cases)(
    'ArrowDown %i time(s), Enter takes the highlighted row',
    async (arrowDowns, row, id) => {
      const { highlighted, committed } = await arrowDownThenKey(
        arrowDowns,
        '{Enter}',
      );
      expect(highlighted).toBe(row);
      expect(committed).toBe(id);
    },
  );
});
