import { send } from '@actual-app/core/platform/client/connection';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { useMultiuserEnabled, useServerURL } from '#components/ServerContext';
import { useSyncServerStatus } from '#hooks/useSyncServerStatus';
import {
  configureTestAppStore,
  createTestQueryClient,
  TestProviders,
} from '#mocks';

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
  useMultiuserEnabled: vi.fn(),
  useServerURL: vi.fn(),
}));
vi.mock('#hooks/useNavigate', () => ({ useNavigate: () => vi.fn() }));

// Answers as a backend would. Its budget reaches the server after all,
// unless told that the upload does not go through
function mockBackend({
  isUploaded = true,
  isKeySetupFailing = false,
}: { isUploaded?: boolean; isKeySetupFailing?: boolean } = {}) {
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
        return isUploaded
          ? { id: 'budget-id', cloudFileId: 'cloud-id' }
          : { id: 'budget-id' };
      case 'key-make':
        if (isKeySetupFailing) {
          throw new Error('The key could not be saved');
        }
        return {};
      case 'users-get':
        return [
          {
            id: 'user-alex',
            userName: 'alex',
            displayName: 'Alex',
            enabled: true,
            owner: false,
            role: 'BASIC',
          },
        ];
      case 'get-budgets':
      case 'get-remote-files':
        return [];
      default:
        return {};
    }
  });
  return sendMock;
}

// With a store of its own, to see what creating the budget leaves in it
function renderPage() {
  const queryClient = createTestQueryClient();
  const store = configureTestAppStore({ queryClient });
  // Made anew for every render: handed the element it already has, React
  // renders nothing again, and a change of server status would go unseen
  const createPage = () => (
    <TestProviders queryClient={queryClient} store={store}>
      <CreateBudget />
    </TestProviders>
  );
  const { rerender } = render(createPage());
  return { store, rerender: () => rerender(createPage()) };
}

describe('CreateBudget', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useServerURL).mockReturnValue('https://sync.example.test');
    vi.mocked(useMultiuserEnabled).mockReturnValue(false);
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

  it('keeps what was asked of the server when it drops away', async () => {
    vi.mocked(useMultiuserEnabled).mockReturnValue(true);
    const sendMock = mockBackend();
    const user = userEvent.setup();
    vi.mocked(useSyncServerStatus).mockReturnValue('online');
    const { rerender } = renderPage();
    await screen.findByDisplayValue('My Finances');

    await user.click(screen.getByRole('button', { name: /Sync and security/ }));
    await user.click(screen.getByLabelText('End-to-end encryption'));
    await user.type(
      screen.getByLabelText('Encryption password'),
      'a password for it',
    );
    await user.click(await screen.findByLabelText('Alex (alex)'));

    vi.mocked(useSyncServerStatus).mockReturnValue('offline');
    rerender();
    // The page has taken the change in: what follows is the offline path
    expect(screen.getByText('The server is offline')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create budget' }));

    // The upload goes through after all: the budget is encrypted and shared
    // as it was asked to be
    await waitFor(() =>
      expect(sendMock).toHaveBeenCalledWith('access-add', {
        fileId: 'cloud-id',
        userId: 'user-alex',
      }),
    );
    expect(sendMock).toHaveBeenCalledWith('key-make', {
      password: 'a password for it',
    });
  });

  it('says what was left undone when the budget does not reach the server', async () => {
    vi.mocked(useMultiuserEnabled).mockReturnValue(true);
    const sendMock = mockBackend({ isUploaded: false });
    const user = userEvent.setup();
    vi.mocked(useSyncServerStatus).mockReturnValue('online');
    const { store, rerender } = renderPage();
    await screen.findByDisplayValue('My Finances');

    await user.click(screen.getByRole('button', { name: /Sync and security/ }));
    await user.click(await screen.findByLabelText('Alex (alex)'));

    vi.mocked(useSyncServerStatus).mockReturnValue('offline');
    rerender();
    // The page has taken the change in: what follows is the offline path
    expect(screen.getByText('The server is offline')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create budget' }));

    await waitFor(() =>
      expect(store.getState().notifications.notifications).toEqual([
        expect.objectContaining({
          type: 'warning',
          title: 'The budget is only on this device',
        }),
      ]),
    );
    expect(sendMock).not.toHaveBeenCalledWith('access-add', expect.anything());
    expect(store.getState().app.loadingText).toBeNull();
  });

  it('opens the budget that was made when its encryption cannot be set up', async () => {
    const sendMock = mockBackend({ isKeySetupFailing: true });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => null);
    const user = userEvent.setup();
    vi.mocked(useSyncServerStatus).mockReturnValue('online');
    const { store } = renderPage();
    await screen.findByDisplayValue('My Finances');

    await user.click(screen.getByRole('button', { name: /Sync and security/ }));
    await user.click(screen.getByLabelText('End-to-end encryption'));
    await user.type(
      screen.getByLabelText('Encryption password'),
      'a password for it',
    );
    await user.click(screen.getByRole('button', { name: 'Create budget' }));

    // The failure is told, by the store, in the words it came with
    await waitFor(() =>
      expect(store.getState().notifications.notifications).toEqual([
        expect.objectContaining({
          type: 'error',
          message: 'The key could not be saved',
        }),
      ]),
    );
    // The page is not left behind its loading text, and the budget that
    // exists by now is listed and opened
    expect(store.getState().app.loadingText).toBeNull();
    const requestNames = sendMock.mock.calls.map(([name]) => name);
    const keySetupIndex = requestNames.indexOf('key-make');
    expect(requestNames.indexOf('get-budgets', keySetupIndex)).toBeGreaterThan(
      keySetupIndex,
    );
    expect(requestNames.indexOf('load-prefs', keySetupIndex)).toBeGreaterThan(
      keySetupIndex,
    );
    errorSpy.mockRestore();
  });
});
