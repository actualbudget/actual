import { initServer } from '@actual-app/core/platform/client/connection';
import type { AccountGroupEntity } from '@actual-app/core/types/models';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { accountGroupQueries } from '#account-groups';
import {
  configureTestAppStore,
  createTestQueryClient,
  TestProviders,
} from '#mocks';

import { NewAccountGroupModal } from './NewAccountGroupModal';

const { updateAccount } = vi.hoisted(() => ({ updateAccount: vi.fn() }));

vi.mock(
  '@actual-app/core/platform/client/connection',
  () => import('#mocks/connection'),
);
vi.mock('#accounts', async importOriginal => ({
  ...(await importOriginal()),
  useUpdateAccountMutation: () => ({ mutate: updateAccount }),
}));

const everyday: AccountGroupEntity = {
  id: 'everyday',
  name: 'Everyday',
  sort_order: 1,
};

function renderModal(accountId?: string) {
  const created: unknown[] = [];
  initServer({
    'account-groups-get': async () => [everyday],
    'accounts-get': async () => [],
    'account-group-create': async (args: unknown) => {
      created.push(args);
      return 'new-group';
    },
  });

  const queryClient = createTestQueryClient();
  queryClient.setQueryData(accountGroupQueries.list().queryKey, [everyday]);
  const store = configureTestAppStore({ queryClient });

  render(
    <TestProviders queryClient={queryClient} store={store}>
      <NewAccountGroupModal accountId={accountId} />
    </TestProviders>,
  );

  return { created };
}

describe('NewAccountGroupModal', () => {
  beforeEach(() => {
    updateAccount.mockClear();
  });

  it('creates the group', async () => {
    const user = userEvent.setup();
    const { created } = renderModal();

    await user.type(await screen.findByRole('textbox'), ' Savings ');
    await user.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => expect(created).toEqual([{ name: 'Savings' }]));
  });

  it('puts the account it was opened for into the new group', async () => {
    const user = userEvent.setup();
    renderModal('checking');

    await user.type(await screen.findByRole('textbox'), 'Savings');
    await user.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() =>
      expect(updateAccount).toHaveBeenCalledWith({
        account: { id: 'checking', account_group_id: 'new-group' },
      }),
    );
  });

  it('refuses a name another group already has', async () => {
    const user = userEvent.setup();
    const { created } = renderModal();

    await user.type(await screen.findByRole('textbox'), 'everyday');
    await user.click(screen.getByRole('button', { name: 'Create' }));

    expect(
      await screen.findByText('A group with this name already exists.'),
    ).toBeInTheDocument();
    expect(created).toEqual([]);
  });
});
