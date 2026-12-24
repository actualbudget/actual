import { MemoryRouter } from 'react-router';

import { initServer } from '@actual-app/core/platform/client/connection';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { accountGroupQueries } from '#account-groups';
import { accountQueries } from '#accounts';
import {
  configureTestAppStore,
  createTestQueryClient,
  TestProviders,
} from '#mocks';
import { mergeSyncedPrefs } from '#prefs/prefsSlice';

import { CreateLocalAccountModal } from './CreateLocalAccountModal';

vi.mock(
  '@actual-app/core/platform/client/connection',
  () => import('#mocks/connection'),
);
vi.mock('@actual-app/components/hooks/useResponsive', () => ({
  useResponsive: () => ({ isNarrowWidth: true }),
}));

function renderModal() {
  initServer({
    'account-groups-get': async () => [],
    'accounts-get': async () => [],
  });

  const queryClient = createTestQueryClient();
  queryClient.setQueryData(accountGroupQueries.list().queryKey, []);
  queryClient.setQueryData(accountQueries.list().queryKey, []);
  const store = configureTestAppStore({ queryClient });
  store.dispatch(mergeSyncedPrefs({ 'flags.mobileCalculator': 'true' }));

  render(
    <TestProviders queryClient={queryClient} store={store}>
      <MemoryRouter>
        <CreateLocalAccountModal />
      </MemoryRouter>
    </TestProviders>,
  );
}

describe('CreateLocalAccountModal', () => {
  it('names the balance textbox Balance and focuses it from its label without toggling the sign', async () => {
    const user = userEvent.setup();
    renderModal();

    const balance = await screen.findByRole('textbox', { name: 'Balance' });
    expect(
      screen.getByRole('button', { name: 'Make negative' }),
    ).toBeInTheDocument();

    await user.click(screen.getByText('Balance:'));

    expect(balance).toHaveFocus();
    expect(
      screen.getByRole('button', { name: 'Make negative' }),
    ).toBeInTheDocument();
  });
});
