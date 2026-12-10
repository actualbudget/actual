import { MemoryRouter } from 'react-router';

import { initServer } from '@actual-app/core/platform/client/connection';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import {
  configureTestAppStore,
  createTestQueryClient,
  TestProviders,
} from '#mocks';
import { mergeSyncedPrefs } from '#prefs/prefsSlice';

import { CreateLocalAccountModal } from './CreateLocalAccountModal';

const { createAccount } = vi.hoisted(() => ({ createAccount: vi.fn() }));

vi.mock(
  '@actual-app/core/platform/client/connection',
  () => import('#mocks/connection'),
);
vi.mock('@actual-app/components/hooks/useResponsive', () => ({
  useResponsive: () => ({ isNarrowWidth: true }),
}));
vi.mock('#hooks/useFeatureFlag', () => ({
  useFeatureFlag: (flag: string) => flag === 'mobileCalculator',
}));
vi.mock('#accounts', async importOriginal => ({
  ...(await importOriginal()),
  useCreateAccountMutation: () => ({ mutate: createAccount }),
}));
vi.mock('#components/mobile/transactions/CalculatorAmountInput', () => ({
  CalculatorAmountInput: ({
    onChange,
  }: {
    onChange: (amount: number) => void;
  }) => (
    <button type="button" onClick={() => onChange(100 / 3)}>
      Calculate
    </button>
  ),
}));

describe('CreateLocalAccountModal', () => {
  it('keeps the calculator fraction when fractions are hidden', async () => {
    const user = userEvent.setup();
    initServer({
      'account-groups-get': async () => [],
      'accounts-get': async () => [],
    });
    const queryClient = createTestQueryClient();
    const store = configureTestAppStore({ queryClient });
    store.dispatch(mergeSyncedPrefs({ hideFraction: 'true' }));

    render(
      <TestProviders queryClient={queryClient} store={store}>
        <MemoryRouter>
          <CreateLocalAccountModal />
        </MemoryRouter>
      </TestProviders>,
    );

    await user.type(await screen.findByRole('textbox'), 'Savings');
    await user.click(screen.getByText('Calculate'));
    await user.click(screen.getByText('Create'));

    await waitFor(() =>
      expect(createAccount).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Savings', balance: 33.33 }),
        expect.anything(),
      ),
    );
  });
});
