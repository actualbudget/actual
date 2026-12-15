import { send } from '@actual-app/core/platform/client/connection';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { useServerURL } from '#components/ServerContext';
import { useSyncServerStatus } from '#hooks/useSyncServerStatus';
import { TestProviders } from '#mocks';

import { CreateBudget } from './CreateBudget';

// The test setup has loaded the store and its actions already, with the
// real connection: start over, so that creating a budget meets the mock
vi.hoisted(vi.resetModules);

vi.mock('@actual-app/core/platform/client/connection', () => ({
  send: vi.fn(),
  listen: vi.fn(),
  unlisten: vi.fn(),
}));
vi.mock('#hooks/useSyncServerStatus', () => ({
  useSyncServerStatus: vi.fn(),
}));
vi.mock('#components/ServerContext', () => ({
  useMultiuserEnabled: () => false,
  useServerURL: vi.fn(),
}));
vi.mock('#hooks/useNavigate', () => ({ useNavigate: () => vi.fn() }));

// Answers as a backend would whose budget reaches the server after all
function mockBackend() {
  const sendMock = vi.mocked(
    send as (name: string, args?: unknown) => Promise<unknown>,
  );
  sendMock.mockImplementation(async name => {
    switch (name) {
      case 'unique-budget-name':
        return 'My Finances';
      case 'validate-budget-name':
        return { valid: true };
      case 'create-budget':
        return { id: 'budget-id', cloudFileId: 'cloud-id' };
      case 'get-budgets':
      case 'get-remote-files':
        return [];
      default:
        return {};
    }
  });
  return sendMock;
}

describe('CreateBudget', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useServerURL).mockReturnValue('https://sync.example.test');
  });

  it('still wants the encryption password when the server drops away', async () => {
    const sendMock = mockBackend();
    const user = userEvent.setup();
    vi.mocked(useSyncServerStatus).mockReturnValue('online');
    const { rerender } = render(<CreateBudget />, { wrapper: TestProviders });
    await screen.findByDisplayValue('My Finances');

    await user.click(screen.getByRole('button', { name: /Sync and security/ }));
    await user.click(screen.getByLabelText('End-to-end encryption'));

    vi.mocked(useSyncServerStatus).mockReturnValue('offline');
    rerender(<CreateBudget />);

    // What was asked for still stands, and can be seen to
    const password = screen.getByLabelText('Encryption password');
    expect(screen.getByLabelText('End-to-end encryption')).toBeChecked();

    // Without it the budget would reach the server unencrypted, should the
    // upload go through after all
    await user.click(screen.getByRole('button', { name: 'Create budget' }));
    expect(
      await screen.findByText('Enter a password to encrypt the budget with.'),
    ).toBeInTheDocument();
    expect(sendMock).not.toHaveBeenCalledWith(
      'create-budget',
      expect.anything(),
    );

    await user.type(password, 'a password for it');
    await user.click(screen.getByRole('button', { name: 'Create budget' }));
    await waitFor(() =>
      expect(sendMock).toHaveBeenCalledWith('key-make', {
        password: 'a password for it',
      }),
    );
    expect(sendMock).toHaveBeenCalledWith(
      'create-budget',
      expect.objectContaining({
        budgetName: 'My Finances',
        isLocalOnly: false,
      }),
    );
  });

  it('asks for no password once encryption is taken back while offline', async () => {
    const sendMock = mockBackend();
    const user = userEvent.setup();
    vi.mocked(useSyncServerStatus).mockReturnValue('online');
    const { rerender } = render(<CreateBudget />, { wrapper: TestProviders });
    await screen.findByDisplayValue('My Finances');

    await user.click(screen.getByRole('button', { name: /Sync and security/ }));
    await user.click(screen.getByLabelText('End-to-end encryption'));
    vi.mocked(useSyncServerStatus).mockReturnValue('offline');
    rerender(<CreateBudget />);

    await user.click(screen.getByLabelText('End-to-end encryption'));
    // Not offered again until the server is back
    expect(
      screen.queryByLabelText('End-to-end encryption'),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Create budget' }));
    await waitFor(() =>
      expect(sendMock).toHaveBeenCalledWith(
        'create-budget',
        expect.objectContaining({ isLocalOnly: false }),
      ),
    );
    expect(sendMock).not.toHaveBeenCalledWith('key-make', expect.anything());
  });
});
