import { MemoryRouter } from 'react-router';

import { initServer } from '@actual-app/core/platform/client/connection';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import {
  configureTestAppStore,
  createTestQueryClient,
  TestProviders,
} from '#mocks';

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
  const store = configureTestAppStore({ queryClient });

  render(
    <MemoryRouter>
      <TestProviders queryClient={queryClient} store={store}>
        <CreateLocalAccountModal />
      </TestProviders>
    </MemoryRouter>,
  );
}

describe('CreateLocalAccountModal', () => {
  it('names the balance textbox after its label', async () => {
    renderModal();

    expect(
      await screen.findByRole('textbox', { name: 'Balance' }),
    ).toHaveAttribute('data-testid', 'amount-input');
  });

  it('focuses the balance textbox and keeps the amount when its label is clicked', async () => {
    const user = userEvent.setup();
    renderModal();

    const input = await screen.findByTestId('amount-input');
    await user.type(input, '1250');
    await user.tab();
    expect(input).toHaveValue('12.50');

    await user.click(screen.getByText(/^Balance:?$/));

    expect(input).toHaveFocus();
    expect(input).toHaveValue('12.50');
    // The sign is separate from the textbox, which shows the absolute amount
    expect(
      screen.getByRole('button', { name: 'Make negative' }),
    ).toBeInTheDocument();
  });
});
