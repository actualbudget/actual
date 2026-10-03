import { generateAccount } from '@actual-app/core/mocks';
import { initServer } from '@actual-app/core/platform/client/connection';
import type {
  AccountEntity,
  AccountGroupEntity,
} from '@actual-app/core/types/models';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { accountGroupQueries } from '#account-groups';
import { accountQueries } from '#accounts';
import {
  configureTestAppStore,
  createTestQueryClient,
  TestProviders,
} from '#mocks';
import { pushModal } from '#modals/modalsSlice';

import { AccountGroupMenuModal } from './AccountGroupMenuModal';

vi.mock(
  '@actual-app/core/platform/client/connection',
  () => import('#mocks/connection'),
);
vi.mock('@actual-app/components/hooks/useResponsive', () => ({
  useResponsive: () => ({ isNarrowWidth: true }),
}));

const everyday: AccountGroupEntity = {
  id: 'everyday',
  name: 'Everyday',
  sort_order: 1,
};
const property: AccountGroupEntity = {
  id: 'property',
  name: 'Property',
  sort_order: 2,
};
const savings: AccountGroupEntity = {
  id: 'savings',
  name: 'Savings',
  sort_order: 3,
};
const travel: AccountGroupEntity = {
  id: 'travel',
  name: 'Travel',
  sort_order: 4,
};
const groups = [everyday, property, savings, travel];

function account(
  name: string,
  overrides: Partial<AccountEntity>,
): AccountEntity {
  return { ...generateAccount(name), id: name.toLowerCase(), ...overrides };
}

const accounts = [
  account('Checking', { account_group_id: everyday.id }),
  account('House', { offbudget: 1, account_group_id: property.id }),
  account('Pot', { account_group_id: savings.id }),
];

type RenderOptions = {
  groupId: AccountGroupEntity['id'];
  isOffBudget?: boolean;
};

function renderModal({ groupId, isOffBudget }: RenderOptions) {
  const sent: [string, unknown][] = [];
  const record = (name: string) => async (args: unknown) => {
    sent.push([name, args]);
  };
  initServer({
    'account-groups-get': async () => groups,
    'accounts-get': async () => accounts,
    'account-group-update': record('account-group-update'),
    'account-group-move': record('account-group-move'),
    'account-group-delete': async ({ id }) => {
      sent.push(['account-group-delete', { id }]);
      return id;
    },
  });

  const queryClient = createTestQueryClient();
  queryClient.setQueryData(accountGroupQueries.list().queryKey, groups);
  queryClient.setQueryData(accountQueries.list().queryKey, accounts);
  const store = configureTestAppStore({ queryClient });

  render(
    <TestProviders queryClient={queryClient} store={store}>
      <AccountGroupMenuModal groupId={groupId} isOffBudget={isOffBudget} />
    </TestProviders>,
  );

  return { sent, store };
}

describe('AccountGroupMenuModal', () => {
  it('renames the group from the title', async () => {
    const user = userEvent.setup();
    const { sent } = renderModal({ groupId: everyday.id, isOffBudget: false });

    await user.click(await screen.findByRole('button', { name: 'Rename' }));
    const title = screen.getByRole('textbox');
    await user.clear(title);
    await user.type(title, 'Daily{Enter}');

    await waitFor(() =>
      expect(sent).toEqual([
        ['account-group-update', { id: everyday.id, name: 'Daily' }],
      ]),
    );
  });

  it('refuses a name another group already has', async () => {
    const user = userEvent.setup();
    const { sent } = renderModal({ groupId: everyday.id, isOffBudget: false });

    await user.click(await screen.findByRole('button', { name: 'Rename' }));
    const title = screen.getByRole('textbox');
    await user.clear(title);
    await user.type(title, 'savings{Enter}');

    expect(
      await screen.findByText('A group with this name already exists.'),
    ).toBeInTheDocument();
    expect(sent).toEqual([]);
  });

  it('moves the group below the next group shown on its side', async () => {
    const user = userEvent.setup();
    const { sent } = renderModal({ groupId: everyday.id, isOffBudget: false });

    await user.click(await screen.findByRole('button', { name: 'Move down' }));

    await waitFor(() =>
      expect(sent).toEqual([
        ['account-group-move', { id: everyday.id, targetId: travel.id }],
      ]),
    );
  });

  it('moves the group above the previous group shown on its side', async () => {
    const user = userEvent.setup();
    const { sent } = renderModal({ groupId: savings.id, isOffBudget: false });

    await user.click(await screen.findByRole('button', { name: 'Move up' }));

    await waitFor(() =>
      expect(sent).toEqual([
        ['account-group-move', { id: savings.id, targetId: everyday.id }],
      ]),
    );
  });

  it('moves among every group when it is opened without a side', async () => {
    const user = userEvent.setup();
    const { sent } = renderModal({ groupId: savings.id });

    await user.click(await screen.findByRole('button', { name: 'Move up' }));

    await waitFor(() =>
      expect(sent).toEqual([
        ['account-group-move', { id: savings.id, targetId: property.id }],
      ]),
    );
  });

  it('deletes the group after confirming', async () => {
    const user = userEvent.setup();
    const { sent } = renderModal({ groupId: everyday.id, isOffBudget: false });

    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    expect(screen.getByText('Delete Everyday?')).toBeInTheDocument();
    expect(sent).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() =>
      expect(sent).toEqual([['account-group-delete', { id: everyday.id }]]),
    );
  });

  it('keeps the group when the delete is cancelled', async () => {
    const user = userEvent.setup();
    const { sent } = renderModal({ groupId: everyday.id, isOffBudget: false });

    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.getByRole('button', { name: 'Rename' })).toBeInTheDocument();
    expect(sent).toEqual([]);
  });

  it('closes itself when its group no longer exists', async () => {
    initServer({
      'account-groups-get': async () => groups,
      'accounts-get': async () => accounts,
    });
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(accountGroupQueries.list().queryKey, groups);
    queryClient.setQueryData(accountQueries.list().queryKey, accounts);
    const store = configureTestAppStore({ queryClient });
    store.dispatch(
      pushModal({
        modal: { name: 'account-groups', options: { accountId: 'checking' } },
      }),
    );
    store.dispatch(
      pushModal({
        modal: { name: 'account-group-menu', options: { groupId: 'gone' } },
      }),
    );

    render(
      <TestProviders queryClient={queryClient} store={store}>
        <AccountGroupMenuModal groupId="gone" />
      </TestProviders>,
    );

    await waitFor(() =>
      expect(store.getState().modals.modalStack).toEqual([
        {
          id: expect.any(String),
          name: 'account-groups',
          options: { accountId: 'checking' },
        },
      ]),
    );
  });

  it('starts a new account in the group on the same side', async () => {
    const user = userEvent.setup();
    const { store } = renderModal({ groupId: property.id, isOffBudget: true });

    await user.click(
      await screen.findByRole('button', { name: 'Add account' }),
    );

    expect(store.getState().modals.modalStack).toEqual([
      {
        name: 'add-account',
        options: { accountGroupId: property.id, offBudget: true },
      },
    ]);
  });
});
