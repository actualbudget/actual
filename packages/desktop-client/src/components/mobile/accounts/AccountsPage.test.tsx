import { MemoryRouter, useLocation } from 'react-router';

import { theme } from '@actual-app/components/theme';
import { generateAccount } from '@actual-app/core/mocks';
import { initServer } from '@actual-app/core/platform/client/connection';
import type {
  AccountEntity,
  AccountGroupEntity,
} from '@actual-app/core/types/models';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { accountGroupQueries } from '#account-groups';
import { accountQueries } from '#accounts';
import { setAccountsSyncing } from '#accounts/accountsSlice';
import { bucketKey } from '#components/sidebar/useSidebarCollapseState';
import { SpreadsheetProvider } from '#hooks/useSpreadsheet';
import {
  configureTestAppStore,
  createTestQueryClient,
  TestProviders,
} from '#mocks';
import { setPrefs } from '#prefs/prefsSlice';
import * as bindings from '#spreadsheet/bindings';

import { AccountsPage } from './AccountsPage';

vi.mock(
  '@actual-app/core/platform/client/connection',
  () => import('#mocks/connection'),
);

const BUDGET_ID = 'test-budget';
const OPEN_STATE_KEY = `${BUDGET_ID}-sidebar.accountsOpenState`;

const everyday: AccountGroupEntity = {
  id: 'group-everyday',
  name: 'Everyday',
  sort_order: 1,
};
const property: AccountGroupEntity = {
  id: 'group-property',
  name: 'Property',
  sort_order: 2,
};

function account(
  name: string,
  overrides: Partial<AccountEntity> = {},
): AccountEntity {
  return {
    ...generateAccount(name),
    id: name.toLowerCase().replaceAll(' ', '-'),
    ...overrides,
  };
}

function linkedAccount(
  name: string,
  overrides: Partial<AccountEntity> = {},
): AccountEntity {
  return {
    ...generateAccount(name, true),
    id: name.toLowerCase().replaceAll(' ', '-'),
    ...overrides,
  };
}

const checking = account('Checking', { account_group_id: everyday.id });
const savings = account('Savings');
const creditCard = account('Credit Card', { account_group_id: everyday.id });
const mortgage = account('Mortgage', {
  offbudget: 1,
  account_group_id: property.id,
});
const house = account('House', { offbudget: 1, account_group_id: property.id });
const oldSavings = account('Old Savings', { closed: 1 });

const defaultAccounts = [
  checking,
  savings,
  creditCard,
  mortgage,
  house,
  oldSavings,
];

const cells = new Map<string, number>([
  [bindings.accountBalance(checking.id).name, 150000],
  [bindings.accountBalance(savings.id).name, 250050],
  [bindings.accountBalance(creditCard.id).name, -45025],
  [bindings.accountBalance(mortgage.id).name, -20000000],
  [bindings.accountBalance(house.id).name, 30000000],
  [bindings.accountBalance(oldSavings.id).name, 1234],
  [bindings.allAccountBalance().name, 10355025],
  [bindings.onBudgetAccountBalance().name, 355025],
  [bindings.offBudgetAccountBalance().name, 10000000],
  [bindings.closedAccountBalance().name, 1234],
  [bindings.accountGroupBalance(everyday.id, false).name, 104975],
  [bindings.accountGroupBalance(property.id, true).name, 10000000],
]);

function CurrentPath() {
  const location = useLocation();
  return <div data-testid="current-path">{location.pathname}</div>;
}

type RenderOptions = {
  accounts?: AccountEntity[];
  groups?: AccountGroupEntity[];
  cellOverrides?: Record<string, number>;
};

function renderAccountsPage({
  accounts = defaultAccounts,
  groups = [everyday, property],
  cellOverrides = {},
}: RenderOptions = {}) {
  initServer({
    'create-query': async () => 'ok',
    'get-cell': async args => {
      const { sheetName, name } = args as { sheetName: string; name: string };
      return {
        name: `${sheetName}!${name}`,
        value: cellOverrides[name] ?? cells.get(name) ?? 0,
      };
    },
  });

  const queryClient = createTestQueryClient();
  queryClient.setQueryData(accountQueries.list().queryKey, accounts);
  queryClient.setQueryData(accountGroupQueries.list().queryKey, groups);
  const store = configureTestAppStore({ queryClient });
  store.dispatch(
    setPrefs({ local: { id: BUDGET_ID }, global: {}, synced: {} }),
  );

  render(
    <TestProviders queryClient={queryClient} store={store}>
      <SpreadsheetProvider>
        <MemoryRouter initialEntries={['/accounts']}>
          <AccountsPage />
          <CurrentPath />
        </MemoryRouter>
      </SpreadsheetProvider>
    </TestProviders>,
  );

  return { store, queryClient };
}

function groupRow(name: string) {
  const row = screen
    .getAllByTestId('account-group')
    .find(item => within(item).queryByRole('button', { name }) != null);
  if (row == null) {
    throw new Error(`No group row named ${name}`);
  }
  return row;
}

function accountNames(listName: string) {
  const list = screen.getByRole('listbox', { name: listName });
  return within(list)
    .getAllByTestId('account-name')
    .map(name => name.textContent);
}

describe('AccountsPage', () => {
  const scrollIntoView = vi.fn();

  beforeEach(() => {
    localStorage.clear();
    scrollIntoView.mockClear();
    window.HTMLElement.prototype.scrollIntoView = scrollIntoView;
  });

  it('shows the total of all accounts in the summary row', async () => {
    renderAccountsPage();

    expect(
      await screen.findByRole('button', {
        name: /All accounts.*103,550\.25/,
      }),
    ).toBeInTheDocument();
  });

  it('opens all transactions from the summary row', async () => {
    const user = userEvent.setup();
    renderAccountsPage();

    await user.click(
      await screen.findByRole('button', { name: /All accounts/ }),
    );

    expect(screen.getByTestId('current-path')).toHaveTextContent(
      '/accounts/all',
    );
  });

  it('lists on budget and off budget accounts under their section totals', async () => {
    renderAccountsPage({ groups: [] });

    expect(
      await screen.findByRole('button', { name: /On budget.*3,550\.25/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Off budget.*100,000\.00/ }),
    ).toBeInTheDocument();
    expect(accountNames('On budget accounts')).toEqual([
      'Checking',
      'Savings',
      'Credit Card',
    ]);
    expect(accountNames('Off budget accounts')).toEqual(['Mortgage', 'House']);
  });

  it('shows each account with its balance', async () => {
    renderAccountsPage();

    const row = await screen.findByRole('option', {
      name: /Savings.*2,500\.50/,
    });
    expect(within(row).getByTestId('account-balance')).toHaveTextContent(
      '2,500.50',
    );
  });

  it('colors account and section balances by sign', async () => {
    renderAccountsPage({
      cellOverrides: {
        [bindings.accountBalance(savings.id).name]: 0,
        [bindings.allAccountBalance().name]: -10355025,
        [bindings.onBudgetAccountBalance().name]: 0,
      },
    });

    const positiveRow = await screen.findByRole('option', {
      name: /Checking.*1,500\.00/,
    });
    expect(within(positiveRow).getByTestId('account-balance')).toHaveStyle({
      color: theme.numberPositive,
    });

    const negativeRow = screen.getByRole('option', {
      name: /Credit Card.*-450\.25/,
    });
    expect(within(negativeRow).getByTestId('account-balance')).toHaveStyle({
      color: theme.numberNegative,
    });

    const zeroRow = screen.getByRole('option', { name: /Savings.*0\.00/ });
    expect(within(zeroRow).getByTestId('account-balance')).toHaveStyle({
      color: theme.numberNeutral,
    });

    const allAccounts = screen.getByRole('button', {
      name: /All accounts.*-103,550\.25/,
    });
    expect(within(allAccounts).getByText('-103,550.25')).toHaveStyle({
      color: theme.numberNegative,
    });

    const onBudget = screen.getByRole('button', { name: /On budget.*0\.00/ });
    expect(within(onBudget).getByText('0.00')).toHaveStyle({
      color: theme.numberNeutral,
    });

    const offBudget = screen.getByRole('button', {
      name: /Off budget.*100,000\.00/,
    });
    expect(within(offBudget).getByText('100,000.00')).toHaveStyle({
      color: theme.numberPositive,
    });

    const closed = screen.getByRole('button', { name: /Closed.*12\.34/ });
    expect(within(closed).getByText('12.34')).toHaveStyle({
      color: theme.numberPositive,
    });
  });

  it('opens the section transactions when a section header is pressed', async () => {
    const user = userEvent.setup();
    renderAccountsPage();

    await user.click(await screen.findByRole('button', { name: /Off budget/ }));

    expect(screen.getByTestId('current-path')).toHaveTextContent(
      '/accounts/offbudget',
    );
  });

  it('opens an account when its row is pressed', async () => {
    const user = userEvent.setup();
    renderAccountsPage();

    const row = await screen.findByRole('option', { name: /Savings/ });
    await user.click(within(row).getByRole('button'));

    expect(screen.getByTestId('current-path')).toHaveTextContent(
      `/accounts/${savings.id}`,
    );
  });

  it('keeps closed accounts collapsed until their section is opened', async () => {
    const user = userEvent.setup();
    renderAccountsPage();

    const closedHeader = await screen.findByRole('button', {
      name: /Closed.*12\.34/,
    });
    expect(closedHeader).toHaveAttribute('aria-expanded', 'false');
    expect(
      screen.queryByRole('listbox', { name: 'Closed accounts' }),
    ).not.toBeInTheDocument();

    await user.click(closedHeader);

    expect(closedHeader).toHaveAttribute('aria-expanded', 'true');
    expect(accountNames('Closed accounts')).toEqual(['Old Savings']);
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalled());

    await user.click(closedHeader);

    expect(closedHeader).toHaveAttribute('aria-expanded', 'false');
    expect(
      screen.queryByRole('listbox', { name: 'Closed accounts' }),
    ).not.toBeInTheDocument();
  });

  it('names the sync state of a synced, a syncing and a failed account', async () => {
    const synced = linkedAccount('Checking');
    const syncing = linkedAccount('Savings');
    const failed = linkedAccount('Credit Card', {
      bank_sync_status: 'reauth-required',
    });
    const { store } = renderAccountsPage({
      accounts: [synced, syncing, failed],
      groups: [],
    });
    act(() => {
      store.dispatch(setAccountsSyncing({ ids: [syncing.id] }));
    });

    expect(
      await screen.findByRole('option', { name: /^Synced Checking/ }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('option', { name: /^Syncing Savings/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('option', { name: /^Sync error Credit Card/ }),
    ).toBeInTheDocument();
  });

  it('names a linked account that has not synced yet as linked', async () => {
    renderAccountsPage({
      accounts: [linkedAccount('Checking', { bank_sync_status: null })],
      groups: [],
    });

    expect(
      await screen.findByRole('option', { name: /^Linked Checking/ }),
    ).toBeInTheDocument();
  });

  it('shows a failed account as syncing while it is being retried', async () => {
    const failed = linkedAccount('Checking', { bank_sync_status: 'failed' });
    const { store } = renderAccountsPage({ accounts: [failed], groups: [] });

    expect(
      await screen.findByRole('option', { name: /^Sync error Checking/ }),
    ).toBeInTheDocument();

    act(() => {
      store.dispatch(setAccountsSyncing({ ids: [failed.id] }));
    });

    expect(
      await screen.findByRole('option', { name: /^Syncing Checking/ }),
    ).toBeInTheDocument();
  });

  it('keeps the indicator column on every row when an account gets linked', async () => {
    const { queryClient } = renderAccountsPage({
      accounts: [checking, savings],
      groups: [],
    });
    await screen.findByRole('option', { name: /Checking/ });

    act(() => {
      queryClient.setQueryData(accountQueries.list().queryKey, [
        linkedAccount('Checking'),
        savings,
      ]);
    });
    await screen.findByRole('option', { name: /^Synced Checking/ });

    const [linkedRow, unlinkedRow] = screen.getAllByTestId('account-list-item');
    expect(unlinkedRow.childElementCount).toBe(linkedRow.childElementCount);
  });

  describe('with account groups', () => {
    const everydayKey = bucketKey('on', {
      group: everyday,
      accounts: [checking, creditCard],
      failedCount: 0,
    });

    it('lists accounts under their group with the group total', async () => {
      renderAccountsPage();

      expect(
        await screen.findByRole('button', { name: 'Collapse Everyday' }),
      ).toHaveAttribute('aria-expanded', 'true');
      expect(
        screen.getByRole('button', { name: 'Collapse Property' }),
      ).toHaveAttribute('aria-expanded', 'true');
      await waitFor(() =>
        expect(groupRow('Everyday')).toHaveTextContent('1,049.75'),
      );
      expect(groupRow('Property')).toHaveTextContent('100,000.00');
      expect(accountNames('Everyday')).toEqual(['Checking', 'Credit Card']);
      expect(accountNames('Property')).toEqual(['Mortgage', 'House']);
      expect(accountNames('On budget accounts')).toEqual(['Savings']);
    });

    it('collapses a group to its total and account count', async () => {
      const user = userEvent.setup();
      renderAccountsPage();

      await user.click(
        await screen.findByRole('button', { name: 'Collapse Everyday' }),
      );

      expect(
        screen.getByRole('button', { name: 'Expand Everyday' }),
      ).toHaveAttribute('aria-expanded', 'false');
      expect(groupRow('Everyday')).toHaveTextContent('2 accounts');
      await waitFor(() =>
        expect(groupRow('Everyday')).toHaveTextContent('1,049.75'),
      );
      expect(
        screen.queryByRole('listbox', { name: 'Everyday' }),
      ).not.toBeInTheDocument();
      expect(accountNames('Property')).toEqual(['Mortgage', 'House']);
    });

    it('saves the collapse state where the sidebar reads it', async () => {
      const user = userEvent.setup();
      renderAccountsPage();

      await user.click(
        await screen.findByRole('button', { name: 'Collapse Everyday' }),
      );

      expect(JSON.parse(localStorage.getItem(OPEN_STATE_KEY) ?? '{}')).toEqual({
        [everydayKey]: false,
      });
    });

    it('starts with the groups the sidebar collapsed already collapsed', async () => {
      localStorage.setItem(
        OPEN_STATE_KEY,
        JSON.stringify({ [everydayKey]: false }),
      );
      renderAccountsPage();

      expect(
        await screen.findByRole('button', { name: 'Expand Everyday' }),
      ).toHaveAttribute('aria-expanded', 'false');
      expect(
        screen.getByRole('button', { name: 'Collapse Property' }),
      ).toHaveAttribute('aria-expanded', 'true');
    });

    it('expands a collapsed group again', async () => {
      const user = userEvent.setup();
      localStorage.setItem(
        OPEN_STATE_KEY,
        JSON.stringify({ [everydayKey]: false }),
      );
      renderAccountsPage();

      await user.click(
        await screen.findByRole('button', { name: 'Expand Everyday' }),
      );

      expect(accountNames('Everyday')).toEqual(['Checking', 'Credit Card']);
    });

    it('collapses a group when its row is pressed away from the name', async () => {
      const user = userEvent.setup();
      renderAccountsPage();

      await screen.findByRole('button', { name: 'Collapse Everyday' });
      await user.click(
        await within(groupRow('Everyday')).findByText('1,049.75'),
      );

      expect(
        screen.getByRole('button', { name: 'Expand Everyday' }),
      ).toBeInTheDocument();
    });

    it('opens the menu of a group from its name and leaves it expanded', async () => {
      const user = userEvent.setup();
      const { store } = renderAccountsPage();

      await user.click(await screen.findByRole('button', { name: 'Property' }));

      expect(store.getState().modals.modalStack).toEqual([
        {
          name: 'account-group-menu',
          options: { groupId: property.id, isOffBudget: true },
        },
      ]);
      expect(
        screen.getByRole('button', { name: 'Collapse Property' }),
      ).toBeInTheDocument();
    });

    it('offers adding an account or a group from the header', async () => {
      const user = userEvent.setup();
      const { store } = renderAccountsPage();

      await user.click(
        await screen.findByRole('button', { name: 'Add account or group' }),
      );

      expect(store.getState().modals.modalStack).toEqual([
        { name: 'add-account-menu' },
      ]);
    });
  });
});
