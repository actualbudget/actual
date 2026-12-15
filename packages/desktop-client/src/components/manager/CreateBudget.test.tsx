import { send } from '@actual-app/core/platform/client/connection';
import { act, render, screen, waitFor } from '@testing-library/react';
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

type NameCheck = { valid: boolean; message?: string };

// An answer the test gives when it chooses to, for what happens meanwhile
function createHeldAnswer<Answer>() {
  let give: (answer: Answer) => void = () => undefined;
  const answer = new Promise<Answer>(resolve => {
    give = resolve;
  });
  return { answer, give };
}

// Long enough for a focus that was put off to the next turn to have landed
async function waitForFocusToSettle() {
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 20));
  });
}

// Answers as a backend would. Its budget reaches the server after all,
// unless told that the upload does not go through. The suggested name and
// the checks of a name can be held back
function mockBackend({
  isUploaded = true,
  isKeySetupFailing = false,
  suggestedName = 'My Finances',
  heldNameCheck,
}: {
  isUploaded?: boolean;
  isKeySetupFailing?: boolean;
  suggestedName?: string | Promise<string>;
  heldNameCheck?: Promise<NameCheck>;
} = {}) {
  const sendMock = vi.mocked(
    send as (name: string, args?: unknown) => Promise<unknown>,
  );
  sendMock.mockImplementation(async (name, args) => {
    switch (name) {
      case 'unique-budget-name':
        return suggestedName;
      case 'validate-budget-name': {
        if (heldNameCheck) {
          return heldNameCheck;
        }
        const isBlank =
          typeof args === 'object' &&
          args !== null &&
          'name' in args &&
          args.name === '';
        return isBlank
          ? { valid: false, message: 'Budget name cannot be blank' }
          : { valid: true };
      }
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
  const { rerender, unmount } = render(createPage());
  return { store, rerender: () => rerender(createPage()), unmount };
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

  it('takes back what it said of a name as soon as the name is changed', async () => {
    mockBackend();
    const user = userEvent.setup();
    vi.mocked(useSyncServerStatus).mockReturnValue('online');
    renderPage();
    const name = await screen.findByDisplayValue('My Finances');

    await user.clear(name);
    await user.click(screen.getByRole('button', { name: 'Create budget' }));
    expect(
      await screen.findByText('Budget name cannot be blank'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveAttribute(
      'aria-invalid',
      'true',
    );

    // Without waiting for the name to be checked again
    await user.type(screen.getByLabelText('Name'), 'H');
    expect(
      screen.queryByText('Budget name cannot be blank'),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText('Name')).not.toHaveAttribute('aria-invalid');
  });

  it('does not say of a name what was found out about the one before it', async () => {
    const nameCheck = createHeldAnswer<NameCheck>();
    mockBackend({ heldNameCheck: nameCheck.answer });
    const user = userEvent.setup();
    vi.mocked(useSyncServerStatus).mockReturnValue('online');
    renderPage();
    const name = await screen.findByDisplayValue('My Finances');

    // Left blank and left, which has the blank name checked
    await user.clear(name);
    await user.tab();
    // The answer is still out when a name is typed in
    await user.type(screen.getByLabelText('Name'), 'Home');
    await act(async () => {
      nameCheck.give({ valid: false, message: 'Budget name cannot be blank' });
      await nameCheck.answer;
    });

    expect(
      screen.queryByText('Budget name cannot be blank'),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveValue('Home');
  });

  it('leaves alone a name that was started on before one could be suggested', async () => {
    const suggestion = createHeldAnswer<string>();
    mockBackend({ suggestedName: suggestion.answer });
    const user = userEvent.setup();
    vi.mocked(useSyncServerStatus).mockReturnValue('online');
    renderPage();
    await waitForFocusToSettle();

    await user.click(screen.getByLabelText('Name'));
    await user.keyboard('Ho');
    await act(async () => {
      suggestion.give('My Finances');
      await suggestion.answer;
    });
    await waitForFocusToSettle();

    // Typed on from where the name was left, not over a selection of it
    await user.keyboard('me');
    expect(screen.getByLabelText('Name')).toHaveValue('Home');
  });

  it('makes no budget once the page has been left while its name was checked', async () => {
    const nameCheck = createHeldAnswer<NameCheck>();
    const sendMock = mockBackend({ heldNameCheck: nameCheck.answer });
    const user = userEvent.setup();
    vi.mocked(useSyncServerStatus).mockReturnValue('online');
    const { unmount } = renderPage();
    await screen.findByDisplayValue('My Finances');

    await user.click(screen.getByRole('button', { name: 'Create budget' }));
    // Cancel and the back button both take the user off the page
    unmount();
    await act(async () => {
      nameCheck.give({ valid: true });
      await nameCheck.answer;
    });
    await waitForFocusToSettle();

    expect(sendMock).not.toHaveBeenCalledWith(
      'create-budget',
      expect.anything(),
    );
  });

  it('makes no budget under a name that was changed while it was checked', async () => {
    const nameCheck = createHeldAnswer<NameCheck>();
    const sendMock = mockBackend({ heldNameCheck: nameCheck.answer });
    const user = userEvent.setup();
    vi.mocked(useSyncServerStatus).mockReturnValue('online');
    renderPage();
    await screen.findByDisplayValue('My Finances');

    await user.click(screen.getByRole('button', { name: 'Create budget' }));
    // The check of "My Finances" is still out when the name is added to
    await user.type(screen.getByLabelText('Name'), ' 2');
    await act(async () => {
      nameCheck.give({ valid: true });
      await nameCheck.answer;
    });
    await waitForFocusToSettle();
    expect(sendMock).not.toHaveBeenCalledWith(
      'create-budget',
      expect.anything(),
    );

    // Asked for again, the budget is made under the name as it now stands
    await user.click(screen.getByRole('button', { name: 'Create budget' }));
    await waitFor(() =>
      expect(sendMock).toHaveBeenCalledWith(
        'create-budget',
        expect.objectContaining({ budgetName: 'My Finances 2' }),
      ),
    );
  });

  it('makes the budget when its unchanged name is checked again meanwhile', async () => {
    const nameCheck = createHeldAnswer<NameCheck>();
    const sendMock = mockBackend({ heldNameCheck: nameCheck.answer });
    const user = userEvent.setup();
    vi.mocked(useSyncServerStatus).mockReturnValue('online');
    renderPage();
    const name = await screen.findByDisplayValue('My Finances');

    // Asked for from the field itself, which is then left: leaving it has
    // the same name checked a second time
    await user.click(name);
    await user.keyboard('{Enter}');
    await user.tab();
    await act(async () => {
      nameCheck.give({ valid: true });
      await nameCheck.answer;
    });

    await waitFor(() =>
      expect(sendMock).toHaveBeenCalledWith(
        'create-budget',
        expect.objectContaining({ budgetName: 'My Finances' }),
      ),
    );
    expect(
      sendMock.mock.calls.filter(([request]) => request === 'create-budget'),
    ).toHaveLength(1);
  });

  it('folds the formatting away under what it stands at', async () => {
    const sendMock = mockBackend();
    const user = userEvent.setup();
    vi.mocked(useSyncServerStatus).mockReturnValue('online');
    const language = vi
      .spyOn(navigator, 'language', 'get')
      .mockReturnValue('en-GB');
    try {
      renderPage();
      await screen.findByDisplayValue('My Finances');

      // As the region of the device writes them, to be read without opening
      const formatting = screen.getByRole('button', { name: /Formatting/ });
      expect(formatting).toHaveAttribute('aria-expanded', 'false');
      expect(formatting).toHaveTextContent('1,000.33 · DD/MM/YYYY · Monday');
      expect(
        screen.queryByLabelText('Hide decimal places'),
      ).not.toBeInTheDocument();

      await user.click(formatting);
      expect(formatting).toHaveAttribute('aria-expanded', 'true');
      await user.click(screen.getByLabelText('Hide decimal places'));
      expect(formatting).toHaveTextContent('1,000 · DD/MM/YYYY · Monday');

      // Folded away again, what was set still stands
      await user.click(formatting);
      expect(
        screen.queryByLabelText('Hide decimal places'),
      ).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Create budget' }));
      await waitFor(() =>
        expect(sendMock).toHaveBeenCalledWith(
          'create-budget',
          expect.objectContaining({
            syncedPrefs: expect.objectContaining({
              hideFraction: 'true',
              dateFormat: 'dd/MM/yyyy',
              firstDayOfWeekIdx: '1',
            }),
          }),
        ),
      );
    } finally {
      language.mockRestore();
    }
  });

  it('makes no budget from choices that were changed while its name was checked', async () => {
    const nameCheck = createHeldAnswer<NameCheck>();
    const sendMock = mockBackend({ heldNameCheck: nameCheck.answer });
    const user = userEvent.setup();
    vi.mocked(useSyncServerStatus).mockReturnValue('online');
    renderPage();
    await screen.findByDisplayValue('My Finances');

    await user.click(screen.getByRole('button', { name: 'Create budget' }));
    // The check of the name is still out when another type is picked
    await user.click(screen.getByRole('radio', { name: /Tracking budgeting/ }));
    await act(async () => {
      nameCheck.give({ valid: true });
      await nameCheck.answer;
    });
    await waitForFocusToSettle();
    expect(sendMock).not.toHaveBeenCalledWith(
      'create-budget',
      expect.anything(),
    );

    // Asked for again, the budget is made as the page shows it
    await user.click(screen.getByRole('button', { name: 'Create budget' }));
    await waitFor(() =>
      expect(sendMock).toHaveBeenCalledWith(
        'create-budget',
        expect.objectContaining({
          syncedPrefs: expect.objectContaining({ budgetType: 'tracking' }),
        }),
      ),
    );
  });
});
