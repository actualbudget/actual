import { generateAccount } from '@actual-app/core/mocks';
import { initServer } from '@actual-app/core/platform/client/connection';
import type {
  AccountEntity,
  AccountGroupEntity,
} from '@actual-app/core/types/models';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { accountGroupQueries } from '#account-groups';
import { accountQueries } from '#accounts';
import {
  configureTestAppStore,
  createTestQueryClient,
  TestProviders,
} from '#mocks';

import { AccountGroupPickerSheet } from './AccountGroupPickerSheet';

const { updateAccount } = vi.hoisted(() => ({ updateAccount: vi.fn() }));

vi.mock(
  '@actual-app/core/platform/client/connection',
  () => import('#mocks/connection'),
);
vi.mock('@actual-app/components/hooks/useResponsive', () => ({
  useResponsive: () => ({ isNarrowWidth: true }),
}));
vi.mock('#accounts', async importOriginal => ({
  ...(await importOriginal()),
  useUpdateAccountMutation: () => ({ mutate: updateAccount }),
}));

const everyday: AccountGroupEntity = {
  id: 'everyday',
  name: 'Everyday',
  sort_order: 1,
};
const savings: AccountGroupEntity = {
  id: 'savings',
  name: 'Savings',
  sort_order: 2,
};
const groups = [everyday, savings];

const checking: AccountEntity = {
  ...generateAccount('Checking'),
  id: 'checking',
  account_group_id: everyday.id,
};

function renderSheet() {
  initServer({
    'account-groups-get': async () => groups,
    'accounts-get': async () => [checking],
  });

  const queryClient = createTestQueryClient();
  queryClient.setQueryData(accountGroupQueries.list().queryKey, groups);
  queryClient.setQueryData(accountQueries.list().queryKey, [checking]);
  const store = configureTestAppStore({ queryClient });

  render(
    <TestProviders queryClient={queryClient} store={store}>
      <AccountGroupPickerSheet accountId={checking.id} />
    </TestProviders>,
  );

  return { store };
}

describe('AccountGroupPickerSheet', () => {
  beforeEach(() => {
    updateAccount.mockClear();
  });

  it('marks the group the account is in', async () => {
    renderSheet();

    expect(
      await screen.findByRole('button', { name: 'Everyday' }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Savings' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('offers no choice until the groups have loaded', async () => {
    let resolveGroups: ((value: AccountGroupEntity[]) => void) | undefined;
    const pendingGroups = new Promise<AccountGroupEntity[]>(resolve => {
      resolveGroups = resolve;
    });
    initServer({
      'account-groups-get': () => pendingGroups,
      'accounts-get': async () => [checking],
    });
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(accountQueries.list().queryKey, [checking]);
    const store = configureTestAppStore({ queryClient });
    render(
      <TestProviders queryClient={queryClient} store={store}>
        <AccountGroupPickerSheet accountId={checking.id} />
      </TestProviders>,
    );

    expect(screen.queryByRole('button', { name: 'None' })).toBeNull();

    await act(async () => resolveGroups?.(groups));

    expect(
      await screen.findByRole('button', { name: 'Everyday' }),
    ).toHaveAttribute('aria-pressed', 'true');
  });

  it('moves the account into the chosen group', async () => {
    const user = userEvent.setup();
    renderSheet();

    await user.click(await screen.findByRole('button', { name: 'Savings' }));

    expect(updateAccount).toHaveBeenCalledWith({
      account: { id: checking.id, account_group_id: savings.id },
    });
  });

  it('takes the account out of its group', async () => {
    const user = userEvent.setup();
    renderSheet();

    await user.click(await screen.findByRole('button', { name: 'None' }));

    expect(updateAccount).toHaveBeenCalledWith({
      account: { id: checking.id, account_group_id: null },
    });
  });

  it('opens the menu of a group', async () => {
    const user = userEvent.setup();
    const { store } = renderSheet();

    await user.click(
      await screen.findByRole('button', { name: 'Savings options' }),
    );

    expect(store.getState().modals.modalStack).toEqual([
      {
        id: expect.any(String),
        name: 'account-group-menu',
        options: { groupId: savings.id },
      },
    ]);
  });

  it('starts a new group for the account', async () => {
    const user = userEvent.setup();
    const { store } = renderSheet();

    await user.click(await screen.findByRole('button', { name: 'New group' }));

    expect(store.getState().modals.modalStack).toEqual([
      {
        id: expect.any(String),
        name: 'new-account-group',
        options: { accountId: checking.id },
      },
    ]);
  });
});
