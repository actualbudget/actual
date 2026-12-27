import { cloneElement, useState } from 'react';

import { send } from '@actual-app/core/platform/client/connection';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { createBudget } from '#budgetfiles/budgetfilesSlice';
import type * as BudgetFilesSlice from '#budgetfiles/budgetfilesSlice';
import { useMultiuserEnabled, useServerURL } from '#components/ServerContext';
import { useSyncServerStatus } from '#hooks/useSyncServerStatus';
import {
  configureTestAppStore,
  createTestQueryClient,
  TestProviders,
} from '#mocks';
import { useSelector } from '#redux';
import { loadUserData } from '#users/usersSlice';

import { CreateBudget } from './CreateBudget';
import type { NewBudgetDraft } from './CreateBudget';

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
// The real action, with what it is handed kept to be looked at
vi.mock('#budgetfiles/budgetfilesSlice', async importOriginal => {
  const actual = await importOriginal<typeof BudgetFilesSlice>();
  return { ...actual, createBudget: vi.fn(actual.createBudget) };
});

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
  isCreationFailing = false,
  creationError,
  isKeySetupFailing = false,
  keySetupError,
  savedKeyId,
  isDeletionFailing = false,
  isServerStalled = false,
  isServerReachable = true,
  isUserListFailing = false,
  isOwnerAmongUsers = false,
  leftoverBudgetNames = [],
  suggestedName = 'My Finances',
  heldNameCheck,
}: {
  isUploaded?: boolean;
  // The request to make the budget fails outright
  isCreationFailing?: boolean;
  // The backend answers that the budget could not be made, with part of it
  // on the device by then
  creationError?: string;
  // The request to set up the key fails outright
  isKeySetupFailing?: boolean;
  // The key setup answers that it could not be done
  keySetupError?: { reason: string };
  // The key the budget holds once its setup was tried: saved before the
  // step that failed, where there is one
  savedKeyId?: string;
  // A budget that is taken back stays on the device all the same
  isDeletionFailing?: boolean;
  // The server never answers when asked to delete its copy of a budget,
  // nor when asked for its list of files
  isServerStalled?: boolean;
  // What the server says of itself when the page asks it again
  isServerReachable?: boolean;
  // The server does not give its list of users
  isUserListFailing?: boolean;
  // The list of users has the one who is signed in, as a server's does
  isOwnerAmongUsers?: boolean;
  // Budgets already on the device, as ones that could not be made leave them
  leftoverBudgetNames?: string[];
  suggestedName?: string | Promise<string>;
  heldNameCheck?: Promise<NameCheck>;
} = {}) {
  // Typed loosely: `send` has a signature for every request, which no one
  // implementation of it could satisfy
  const sendMock = vi.mocked(
    send as (name: string, args?: unknown) => Promise<unknown>,
  );
  // The names taken on the device, which a budget that could not be made
  // adds its own to
  const takenNames = [...leftoverBudgetNames];
  sendMock.mockImplementation(async (name, args) => {
    const givenName =
      typeof args === 'object' &&
      args !== null &&
      'name' in args &&
      typeof args.name === 'string'
        ? args.name
        : null;
    switch (name) {
      case 'unique-budget-name':
        return suggestedName;
      case 'validate-budget-name': {
        if (heldNameCheck) {
          return heldNameCheck;
        }
        if (givenName === '') {
          return { valid: false, message: 'Budget name cannot be blank' };
        }
        if (givenName != null && takenNames.includes(givenName)) {
          // Worded otherwise than the page words it, to tell the two apart
          return {
            valid: false,
            message: 'The name is taken, as the backend says it',
            reason: 'taken',
            suggestedName: `${givenName} 1`,
          };
        }
        return { valid: true };
      }
      case 'create-budget':
        if (isCreationFailing) {
          throw new Error('The budget could not be written');
        }
        if (creationError) {
          const budgetName =
            typeof args === 'object' &&
            args !== null &&
            'budgetName' in args &&
            typeof args.budgetName === 'string'
              ? args.budgetName
              : null;
          // A budget whose upload failed is taken back whole
          if (budgetName != null && creationError !== 'upload-failed') {
            takenNames.push(budgetName);
          }
          return { error: creationError };
        }
        return isUploaded
          ? { id: 'budget-id', cloudFileId: 'cloud-id' }
          : { id: 'budget-id' };
      case 'key-make':
        if (isKeySetupFailing) {
          throw new Error('The key could not be saved');
        }
        return keySetupError ? { error: keySetupError } : {};
      case 'load-prefs':
        return savedKeyId ? { encryptKeyId: savedKeyId } : {};
      case 'close-budget':
        return 'ok';
      case 'delete-budget': {
        const isOfServerCopy =
          typeof args === 'object' && args !== null && 'cloudFileId' in args;
        if (isOfServerCopy) {
          return isServerStalled ? new Promise(() => undefined) : 'ok';
        }
        return isDeletionFailing ? 'fail' : 'ok';
      }
      case 'subscribe-get-user':
        return { offline: !isServerReachable, userId: 'user-owner' };
      case 'users-get':
        if (isUserListFailing) {
          throw new Error('The users could not be listed');
        }
        return [
          ...(isOwnerAmongUsers
            ? [
                {
                  id: 'user-owner',
                  userName: 'owner',
                  displayName: 'Owner',
                  enabled: true,
                  owner: true,
                  role: 'ADMIN',
                },
              ]
            : []),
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
        return takenNames.map(takenName => ({
          id: `${takenName.replaceAll(' ', '-')}-1a2b3c4`,
          name: takenName,
        }));
      case 'get-remote-files':
        return isServerStalled ? new Promise(() => undefined) : [];
      default:
        return {};
    }
  });
  return sendMock;
}

// The page as the manager holds it: taken down while a loading text shows,
// as one does while the budget is made, with what it held kept for it
function ManagedCreateBudget() {
  const isLoading = useSelector(state => state.app.loadingText !== null);
  const [draft, setDraft] = useState<NewBudgetDraft | null>(null);

  return isLoading ? null : (
    <CreateBudget draft={draft} onDraftChange={setDraft} />
  );
}

// With a store of its own, to see what creating the budget leaves in it
function renderPage(page = <CreateBudget />) {
  const queryClient = createTestQueryClient();
  const store = configureTestAppStore({ queryClient });
  // Made anew for every render: handed the element it already has, React
  // renders nothing again, and a change of server status would go unseen
  const createPage = () => (
    <TestProviders queryClient={queryClient} store={store}>
      {cloneElement(page)}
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

  it('asks the server again before refusing an encrypted budget, and still wants its password', async () => {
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

    // The page last heard that the server was away. Asked again it answers,
    // so the budget is not refused: only its password is missing, without
    // which it would reach the server unencrypted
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

  it('keeps what was asked of a server that answers again when the budget is made', async () => {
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
    expect(screen.getByText(/The server is offline/)).toBeInTheDocument();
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
    expect(screen.getByText(/The server is offline/)).toBeInTheDocument();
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

  it('takes back a budget whose encryption setup fails outright', async () => {
    const sendMock = mockBackend({ isKeySetupFailing: true });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => null);
    try {
      const user = userEvent.setup();
      vi.mocked(useSyncServerStatus).mockReturnValue('online');
      const { store } = renderPage();
      await screen.findByDisplayValue('My Finances');

      await user.click(
        screen.getByRole('button', { name: /Sync and security/ }),
      );
      await user.click(screen.getByLabelText('End-to-end encryption'));
      await user.type(
        screen.getByLabelText('Encryption password'),
        'a password for it',
      );
      await user.click(screen.getByRole('button', { name: 'Create budget' }));

      // Kept, it would open and sync without the encryption it was to have.
      // It is taken back, and the failure told once, in the words it came
      // with
      await waitFor(() =>
        expect(store.getState().notifications.notifications).toEqual([
          expect.objectContaining({
            type: 'error',
            title: 'The budget could not be created',
            message: expect.stringMatching(
              /^The key could not be saved The budget was not created\./,
            ),
          }),
        ]),
      );
      expect(sendMock).toHaveBeenCalledWith('close-budget');
      expect(sendMock).toHaveBeenCalledWith('delete-budget', {
        id: 'budget-id',
      });
      expect(sendMock).toHaveBeenCalledWith('delete-budget', {
        cloudFileId: 'cloud-id',
      });
      // The page is not left behind its loading text
      await waitFor(() => expect(store.getState().app.loadingText).toBeNull());
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('is not left behind its loading text when the budget cannot be made', async () => {
    mockBackend({ isCreationFailing: true });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => null);
    try {
      const user = userEvent.setup();
      vi.mocked(useSyncServerStatus).mockReturnValue('online');
      const { store } = renderPage();
      await screen.findByDisplayValue('My Finances');

      await user.click(screen.getByRole('button', { name: 'Create budget' }));

      await waitFor(() =>
        expect(store.getState().notifications.notifications).toEqual([
          expect.objectContaining({
            type: 'error',
            message: 'The budget could not be written',
          }),
        ]),
      );
      expect(store.getState().app.loadingText).toBeNull();
      // The page is there to be used again, its button no longer busy
      await waitFor(() =>
        expect(
          screen
            .getByRole('button', { name: 'Create budget' })
            .querySelector('svg'),
        ).toBeNull(),
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('lists what is left of a budget that could not be made', async () => {
    const sendMock = mockBackend({ creationError: 'opening-budget' });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => null);
    try {
      const user = userEvent.setup();
      vi.mocked(useSyncServerStatus).mockReturnValue('online');
      const { store } = renderPage();
      await screen.findByDisplayValue('My Finances');

      await user.click(screen.getByRole('button', { name: 'Create budget' }));

      // Said once, though the store has a notice of its own for an action
      // that fails
      await waitFor(() =>
        expect(errorSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            message: 'We had an unknown problem opening "My Finances".',
          }),
        ),
      );
      expect(store.getState().notifications.notifications).toEqual([
        expect.objectContaining({
          type: 'error',
          title: 'The budget could not be created',
          message: 'We had an unknown problem opening "My Finances".',
        }),
      ]);
      // Its name is taken from now on, and the list of files shows by what
      expect(store.getState().budgetfiles.allFiles).toEqual([
        expect.objectContaining({ name: 'My Finances', state: 'local' }),
      ]);
      // Read from the device alone, with no wait on the server
      expect(sendMock).not.toHaveBeenCalledWith('get-remote-files');
      expect(store.getState().app.loadingText).toBeNull();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('says what went wrong the last time a budget could not be made', async () => {
    mockBackend({ creationError: 'opening-budget' });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => null);
    try {
      const user = userEvent.setup();
      vi.mocked(useSyncServerStatus).mockReturnValue('online');
      const { store } = renderPage();
      await screen.findByDisplayValue('My Finances');

      await user.click(screen.getByRole('button', { name: 'Create budget' }));
      await waitFor(() =>
        expect(store.getState().notifications.notifications).toHaveLength(1),
      );

      // Tried again with the first notice still up, and failing otherwise.
      // Under another name: what is left of the first try holds on to its
      const sendMock = mockBackend({
        creationError: 'out-of-sync-migrations',
        leftoverBudgetNames: ['My Finances'],
      });
      await user.clear(screen.getByLabelText('Name'));
      await user.type(screen.getByLabelText('Name'), 'Household');
      await user.click(screen.getByRole('button', { name: 'Create budget' }));
      await waitFor(() =>
        expect(sendMock).toHaveBeenCalledWith(
          'create-budget',
          expect.objectContaining({ budgetName: 'Household' }),
        ),
      );

      await waitFor(() =>
        expect(store.getState().notifications.notifications).toEqual([
          expect.objectContaining({
            title: 'The budget could not be created',
            message:
              'This budget cannot be loaded with this version of the app.',
          }),
        ]),
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('says in its own words that a name is taken', async () => {
    const sendMock = mockBackend({ leftoverBudgetNames: ['My Finances'] });
    const user = userEvent.setup();
    vi.mocked(useSyncServerStatus).mockReturnValue('online');
    renderPage();
    await screen.findByDisplayValue('My Finances');

    await user.click(screen.getByRole('button', { name: 'Create budget' }));

    // From what the backend found, not in the words the backend has for it
    expect(
      await screen.findByText(
        '"My Finances" already exists, try "My Finances 1" instead',
      ),
    ).toBeInTheDocument();
    expect(sendMock).not.toHaveBeenCalledWith(
      'create-budget',
      expect.anything(),
    );
  });

  it('does not ask the server about a budget its name already rules out', async () => {
    const sendMock = mockBackend({ isServerReachable: false });
    const user = userEvent.setup();
    vi.mocked(useSyncServerStatus).mockReturnValue('online');
    renderPage();
    const nameInput = await screen.findByDisplayValue('My Finances');

    await user.click(screen.getByRole('button', { name: /Sync and security/ }));
    await user.click(screen.getByLabelText('End-to-end encryption'));
    await user.type(
      screen.getByLabelText('Encryption password'),
      'a password for it',
    );
    await user.clear(nameInput);
    await user.click(screen.getByRole('button', { name: 'Create budget' }));

    // Said at once, without the wait on a server that may not answer
    expect(
      await screen.findByText('Budget name cannot be blank'),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen
          .getByRole('button', { name: 'Create budget' })
          .querySelector('svg'),
      ).toBeNull(),
    );
    expect(sendMock).not.toHaveBeenCalledWith(
      'subscribe-get-user',
      expect.anything(),
    );
    expect(
      document.getElementById('new-budget-encryption-server-error'),
    ).toBeNull();
  });

  it('makes no encrypted budget that does not reach the server', async () => {
    const sendMock = mockBackend({ creationError: 'upload-failed' });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => null);
    try {
      const user = userEvent.setup();
      vi.mocked(useSyncServerStatus).mockReturnValue('online');
      const { store } = renderPage();
      await screen.findByDisplayValue('My Finances');

      await user.click(
        screen.getByRole('button', { name: /Sync and security/ }),
      );
      await user.click(screen.getByLabelText('End-to-end encryption'));
      await user.type(
        screen.getByLabelText('Encryption password'),
        'a password for it',
      );
      await user.click(screen.getByRole('button', { name: 'Create budget' }));

      // The backend is told that this budget is of no use on the device
      // alone, and the user why there is none
      await waitFor(() =>
        expect(store.getState().notifications.notifications).toEqual([
          expect.objectContaining({
            type: 'error',
            title: 'The budget could not be created',
            message: expect.stringContaining(
              'It could not be uploaded to the server',
            ),
          }),
        ]),
      );
      expect(sendMock).toHaveBeenCalledWith(
        'create-budget',
        expect.objectContaining({ isUploadRequired: true }),
      );
      expect(sendMock).not.toHaveBeenCalledWith('key-make', expect.anything());
      expect(store.getState().budgetfiles.allFiles).toEqual([]);
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('comes back as it was left when the budget could not be made', async () => {
    mockBackend({ creationError: 'opening-budget' });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => null);
    try {
      const user = userEvent.setup();
      vi.mocked(useSyncServerStatus).mockReturnValue('online');
      const { store } = renderPage(<ManagedCreateBudget />);
      const nameInput = await screen.findByDisplayValue('My Finances');
      await user.clear(nameInput);
      await user.type(nameInput, 'Household');
      await user.click(
        screen.getByRole('radio', { name: /Tracking budgeting/ }),
      );

      await user.click(screen.getByRole('button', { name: 'Create budget' }));
      await waitFor(() =>
        expect(store.getState().notifications.notifications).toHaveLength(1),
      );

      // Put up anew once the loading text is gone, with what was entered
      // and not with a name suggested over it
      expect(await screen.findByLabelText('Name')).toHaveValue('Household');
      expect(
        screen.getByRole('radio', { name: /Tracking budgeting/ }),
      ).toBeChecked();
      await waitForFocusToSettle();
      expect(screen.getByLabelText('Name')).toHaveValue('Household');
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('keeps the users picked on the page when their section is opened again', async () => {
    vi.mocked(useMultiuserEnabled).mockReturnValue(true);
    const sendMock = mockBackend();
    const user = userEvent.setup();
    vi.mocked(useSyncServerStatus).mockReturnValue('online');
    renderPage();
    await screen.findByDisplayValue('My Finances');

    const section = screen.getByRole('button', { name: /Sync and security/ });
    await user.click(section);
    await user.click(await screen.findByLabelText('Alex (alex)'));
    await user.click(section);
    expect(screen.queryByLabelText('Alex (alex)')).not.toBeInTheDocument();

    // The server would not give its users a second time. It is not asked
    mockBackend({ isUserListFailing: true });
    await user.click(section);
    expect(screen.getByLabelText('Alex (alex)')).toBeChecked();
    expect(
      sendMock.mock.calls.filter(([name]) => name === 'users-get'),
    ).toHaveLength(1);
  });

  it('shares the budget with nobody the page has no name to show for', async () => {
    vi.mocked(useMultiuserEnabled).mockReturnValue(true);
    const sendMock = mockBackend({ isUserListFailing: true });
    const user = userEvent.setup();
    vi.mocked(useSyncServerStatus).mockReturnValue('online');
    // Picked on a page that has since lost the list they were picked from
    renderPage(
      <CreateBudget
        draft={{
          budgetName: 'Household',
          budgetType: 'envelope',
          numberFormat: 'comma-dot',
          isFractionHidden: false,
          dateFormat: 'MM/dd/yyyy',
          firstDayOfWeekIdx: '0',
          serverOptions: {
            isSyncEnabled: true,
            isEncryptionEnabled: false,
            encryptionPassword: '',
            userIdsWithAccess: ['user-alex'],
          },
          serverUsers: null,
          isFormattingExpanded: false,
          isSyncSectionExpanded: true,
        }}
      />,
    );

    expect(
      await screen.findByText(/The users of this server could not be loaded/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Sync and security/ }),
    ).not.toHaveTextContent('Shared');

    await user.click(screen.getByRole('button', { name: 'Create budget' }));
    await waitFor(() =>
      expect(sendMock).toHaveBeenCalledWith(
        'create-budget',
        expect.objectContaining({ budgetName: 'Household' }),
      ),
    );
    expect(sendMock).not.toHaveBeenCalledWith('access-add', expect.anything());
  });

  // Sets up a budget that is to be encrypted and shared with Alex
  async function askForEncryptedSharedBudget(
    user: ReturnType<typeof userEvent.setup>,
  ) {
    await screen.findByDisplayValue('My Finances');
    await user.click(screen.getByRole('button', { name: /Sync and security/ }));
    await user.click(screen.getByLabelText('End-to-end encryption'));
    await user.type(
      screen.getByLabelText('Encryption password'),
      'a password for it',
    );
    await user.click(await screen.findByLabelText('Alex (alex)'));
    await user.click(screen.getByRole('button', { name: 'Create budget' }));
  }

  it('takes back a budget whose encryption could not be set up, and shares it with nobody', async () => {
    vi.mocked(useMultiuserEnabled).mockReturnValue(true);
    const sendMock = mockBackend({ keySetupError: { reason: 'network' } });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => null);
    try {
      const user = userEvent.setup();
      vi.mocked(useSyncServerStatus).mockReturnValue('online');
      const { store } = renderPage();
      await askForEncryptedSharedBudget(user);

      await waitFor(() =>
        expect(store.getState().notifications.notifications).toEqual([
          expect.objectContaining({
            type: 'error',
            title: 'The budget could not be created',
            message: expect.stringContaining('The budget was not created.'),
          }),
        ]),
      );
      expect(sendMock).toHaveBeenCalledWith('delete-budget', {
        id: 'budget-id',
      });
      expect(sendMock).toHaveBeenCalledWith('delete-budget', {
        cloudFileId: 'cloud-id',
      });
      expect(sendMock).not.toHaveBeenCalledWith(
        'access-add',
        expect.anything(),
      );
      // The server's copy is gone too, and nothing is said of one
      expect(
        store.getState().notifications.notifications[0].message,
      ).not.toContain('may be left on the server');
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('says so when a budget without its encryption could not be taken back', async () => {
    vi.mocked(useMultiuserEnabled).mockReturnValue(true);
    const sendMock = mockBackend({
      keySetupError: { reason: 'network' },
      isDeletionFailing: true,
    });
    const user = userEvent.setup();
    vi.mocked(useSyncServerStatus).mockReturnValue('online');
    const { store } = renderPage();
    await askForEncryptedSharedBudget(user);

    // Still there, on the server without its encryption: nobody is let into
    // that unasked, and the owner is told. The server keeps the copy that
    // the budget on this device goes with
    expect(sendMock).not.toHaveBeenCalledWith('delete-budget', {
      cloudFileId: 'cloud-id',
    });
    await waitFor(() =>
      expect(store.getState().notifications.notifications).toEqual([
        expect.objectContaining({
          type: 'warning',
          title: 'The budget was created without encryption',
          message: expect.stringContaining(
            'It was not shared with anyone either.',
          ),
        }),
      ]),
    );
    expect(sendMock).not.toHaveBeenCalledWith('access-add', expect.anything());
  });

  it('does not wait on a server that stops answering while a budget is taken back', async () => {
    const sendMock = mockBackend({
      keySetupError: { reason: 'network' },
      isServerStalled: true,
    });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => null);
    const store = configureTestAppStore({
      queryClient: createTestQueryClient(),
    });
    vi.useFakeTimers();
    try {
      const creation = store.dispatch(
        createBudget({
          budgetName: 'Household',
          getEncryptionPassword: () => 'a password for it',
        }),
      );
      await vi.advanceTimersByTimeAsync(10_000);
      await creation;

      // Gone from this device without a word from the server, and said so.
      // The list of files is not held up by the server's part of it either
      expect(sendMock).toHaveBeenCalledWith('delete-budget', {
        id: 'budget-id',
      });
      expect(store.getState().notifications.notifications).toEqual([
        expect.objectContaining({
          title: 'The budget could not be created',
          message: expect.stringContaining('may be left on the server'),
        }),
      ]);
      expect(store.getState().app.loadingText).toBeNull();
    } finally {
      vi.useRealTimers();
      errorSpy.mockRestore();
    }
  });

  it('says so when what was made of an encrypted budget is still on the device', async () => {
    mockBackend({ creationError: 'upload-failed-budget-left' });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => null);
    const store = configureTestAppStore({
      queryClient: createTestQueryClient(),
    });
    try {
      await store.dispatch(
        createBudget({
          budgetName: 'Household',
          getEncryptionPassword: () => 'a password for it',
        }),
      );

      // Not told that nothing was created: it is listed, under its name
      expect(store.getState().notifications.notifications).toEqual([
        expect.objectContaining({
          title: 'The budget could not be created',
          message: expect.stringContaining('is still on this device'),
        }),
      ]);
      expect(store.getState().budgetfiles.allFiles).toEqual([
        expect.objectContaining({ name: 'Household' }),
      ]);
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('keeps a budget whose key was saved before its upload failed', async () => {
    vi.mocked(useMultiuserEnabled).mockReturnValue(true);
    const sendMock = mockBackend({
      keySetupError: { reason: 'network' },
      savedKeyId: 'key-id',
    });
    const user = userEvent.setup();
    vi.mocked(useSyncServerStatus).mockReturnValue('online');
    const { store } = renderPage();
    await askForEncryptedSharedBudget(user);

    // Encrypted from here on: only its upload is owed
    await waitFor(() =>
      expect(store.getState().notifications.notifications).toEqual([
        expect.objectContaining({
          id: 'upload-file',
          title: 'The encrypted budget was not uploaded',
        }),
      ]),
    );
    expect(sendMock).not.toHaveBeenCalledWith(
      'delete-budget',
      expect.anything(),
    );
    expect(sendMock).not.toHaveBeenCalledWith('access-add', expect.anything());
  });

  it('keeps the users picked on the page while the server is away', async () => {
    vi.mocked(useMultiuserEnabled).mockReturnValue(true);
    const sendMock = mockBackend();
    const user = userEvent.setup();
    vi.mocked(useSyncServerStatus).mockReturnValue('online');
    const { rerender } = renderPage();
    await screen.findByDisplayValue('My Finances');

    const section = screen.getByRole('button', { name: /Sync and security/ });
    await user.click(section);
    await user.click(await screen.findByLabelText('Alex (alex)'));

    vi.mocked(useSyncServerStatus).mockReturnValue('offline');
    rerender();
    // The budget is shared with Alex if it reaches the server after all, so
    // Alex stays in sight, and can be taken back
    expect(section).toHaveTextContent('The server is offline · Shared');
    expect(screen.getByLabelText('Alex (alex)')).toBeChecked();

    await user.click(screen.getByLabelText('Alex (alex)'));
    expect(section).not.toHaveTextContent('Shared');
    expect(screen.queryByLabelText('Alex (alex)')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Create budget' }));
    await waitFor(() =>
      expect(sendMock).toHaveBeenCalledWith('create-budget', expect.anything()),
    );
    expect(sendMock).not.toHaveBeenCalledWith('access-add', expect.anything());
  });

  it('does not offer the user who is signed in, with the server away either', async () => {
    vi.mocked(useMultiuserEnabled).mockReturnValue(true);
    mockBackend({ isOwnerAmongUsers: true });
    const user = userEvent.setup();
    vi.mocked(useSyncServerStatus).mockReturnValue('online');
    const { store, rerender } = renderPage();
    await screen.findByDisplayValue('My Finances');
    act(() => {
      store.dispatch(
        loadUserData({
          data: {
            offline: false,
            userName: 'owner',
            permission: 'ADMIN',
            userId: 'user-owner',
            displayName: 'Owner',
            loginMethod: 'openid',
            passwordNeedsUpgrade: false,
            tokenExpired: false,
            serverPrefs: null,
          },
        }),
      );
    });

    await user.click(screen.getByRole('button', { name: /Sync and security/ }));
    await user.click(await screen.findByLabelText('Alex (alex)'));
    expect(screen.queryByLabelText('Owner (owner)')).not.toBeInTheDocument();

    // Away, the server no longer says who is signed in
    act(() => {
      store.dispatch(loadUserData({ data: { offline: true } }));
    });
    vi.mocked(useSyncServerStatus).mockReturnValue('offline');
    rerender();
    expect(screen.getByLabelText('Alex (alex)')).toBeChecked();
    expect(screen.queryByLabelText('Owner (owner)')).not.toBeInTheDocument();
  });

  it('leaves what it said of the password when a user is picked', async () => {
    vi.mocked(useMultiuserEnabled).mockReturnValue(true);
    mockBackend();
    const user = userEvent.setup();
    vi.mocked(useSyncServerStatus).mockReturnValue('online');
    renderPage();
    await screen.findByDisplayValue('My Finances');

    await user.click(screen.getByRole('button', { name: /Sync and security/ }));
    await user.click(screen.getByLabelText('End-to-end encryption'));
    await user.click(screen.getByRole('button', { name: 'Create budget' }));
    const passwordError = 'Enter a password to encrypt the budget with.';
    expect(await screen.findByText(passwordError)).toBeInTheDocument();

    // The password is as missing as before
    await user.click(await screen.findByLabelText('Alex (alex)'));
    expect(screen.getByText(passwordError)).toBeInTheDocument();

    await user.type(screen.getByLabelText('Encryption password'), 'a');
    expect(screen.queryByText(passwordError)).not.toBeInTheDocument();
  });

  it('shows the budget being made from the press on, and stops when it is not', async () => {
    const nameCheck = createHeldAnswer<NameCheck>();
    mockBackend({ heldNameCheck: nameCheck.answer });
    const user = userEvent.setup();
    vi.mocked(useSyncServerStatus).mockReturnValue('online');
    renderPage();
    await screen.findByDisplayValue('My Finances');

    const create = screen.getByRole('button', { name: 'Create budget' });
    expect(create.querySelector('svg')).toBeNull();
    await user.click(create);
    // While the name is still being checked
    expect(create.querySelector('svg')).not.toBeNull();
    // Leaving stays possible meanwhile
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled();

    await act(async () => {
      nameCheck.give({ valid: false, message: 'Budget name cannot be blank' });
      await nameCheck.answer;
    });
    await waitFor(() => expect(create.querySelector('svg')).toBeNull());
  });

  it('makes the budget when the server drops away while its name is checked', async () => {
    const nameCheck = createHeldAnswer<NameCheck>();
    const sendMock = mockBackend({ heldNameCheck: nameCheck.answer });
    const user = userEvent.setup();
    vi.mocked(useSyncServerStatus).mockReturnValue('online');
    const { rerender } = renderPage();
    await screen.findByDisplayValue('My Finances');

    await user.click(screen.getByRole('button', { name: 'Create budget' }));
    // The same server, only out of reach: the same budget is asked for
    vi.mocked(useSyncServerStatus).mockReturnValue('offline');
    rerender();
    expect(screen.getByText('The server is offline')).toBeInTheDocument();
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
    expect(screen.getByLabelText('Name')).toHaveAttribute(
      'aria-required',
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
      // What the button says it controls is there, out of sight and empty
      const panel = document.getElementById(
        formatting.getAttribute('aria-controls') ?? '',
      );
      expect(panel).not.toBeNull();
      expect(panel).not.toBeVisible();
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

  it('keeps the encryption password out of what the store is handed', async () => {
    const sendMock = mockBackend();
    const user = userEvent.setup();
    vi.mocked(useSyncServerStatus).mockReturnValue('online');
    renderPage();
    await screen.findByDisplayValue('My Finances');

    await user.click(screen.getByRole('button', { name: /Sync and security/ }));
    await user.click(screen.getByLabelText('End-to-end encryption'));
    await user.type(
      screen.getByLabelText('Encryption password'),
      'a password for it',
    );
    await user.click(screen.getByRole('button', { name: 'Create budget' }));
    await waitFor(() =>
      expect(sendMock).toHaveBeenCalledWith('key-make', {
        password: 'a password for it',
      }),
    );

    // What the action is given travels in the actions it dispatches, for
    // any tool that reads those: the password is not among it as it stands
    const [handedOver] = vi.mocked(createBudget).mock.calls.at(-1) ?? [];
    expect(handedOver).toBeDefined();
    expect(JSON.stringify(handedOver)).not.toContain('a password for it');
    expect(Object.values(handedOver ?? {})).not.toContain('a password for it');
  });

  // Whatever the page last heard of the server: it may still think it there
  it.each(['online', 'offline'] as const)(
    'makes no encrypted budget while the server cannot be reached, last known to be %s',
    async lastKnownStatus => {
      const sendMock = mockBackend({ isServerReachable: false });
      const user = userEvent.setup();
      vi.mocked(useSyncServerStatus).mockReturnValue('online');
      const { rerender } = renderPage();
      await screen.findByDisplayValue('My Finances');

      const section = screen.getByRole('button', {
        name: /Sync and security/,
      });
      await user.click(section);
      await user.click(screen.getByLabelText('End-to-end encryption'));
      await user.type(
        screen.getByLabelText('Encryption password'),
        'a password for it',
      );
      // Folded away, as by someone who takes the page to be done
      await user.click(section);

      vi.mocked(useSyncServerStatus).mockReturnValue(lastKnownStatus);
      rerender();
      await user.click(screen.getByRole('button', { name: 'Create budget' }));

      // Made now, it would stay on this device unencrypted and be uploaded
      // like that later. It is refused, with the reason brought into view
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'The server cannot be reached, so the budget cannot be encrypted right now.',
      );
      // With a time by which the server has to have answered
      expect(sendMock).toHaveBeenCalledWith('subscribe-get-user', {
        timeout: expect.any(Number),
      });
      expect(sendMock).not.toHaveBeenCalledWith(
        'create-budget',
        expect.anything(),
      );
      expect(screen.getByLabelText('End-to-end encryption')).toHaveAttribute(
        'aria-describedby',
        'new-budget-encryption-server-error',
      );

      // Without encryption the budget can be made while the server is away
      await user.click(screen.getByLabelText('End-to-end encryption'));
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Create budget' }));
      await waitFor(() =>
        expect(sendMock).toHaveBeenCalledWith(
          'create-budget',
          expect.objectContaining({ isLocalOnly: false }),
        ),
      );
      expect(sendMock).not.toHaveBeenCalledWith('key-make', expect.anything());
    },
  );
});
