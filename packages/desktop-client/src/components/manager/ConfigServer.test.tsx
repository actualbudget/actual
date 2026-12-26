import { MemoryRouter } from 'react-router';

import { send } from '@actual-app/core/platform/client/connection';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { useServerURL, useSetServerURL } from '#components/ServerContext';
import {
  configureTestAppStore,
  createTestQueryClient,
  TestProviders,
} from '#mocks';

import { ConfigServer } from './ConfigServer';

// The test setup has loaded the store with the real connection already:
// start over, so that its actions meet the mock
vi.hoisted(vi.resetModules);

const navigate = vi.hoisted(() => vi.fn());

vi.mock('@actual-app/core/platform/client/connection', () => ({
  send: vi.fn(),
  listen: vi.fn(),
  unlisten: vi.fn(),
}));
vi.mock('#components/ServerContext', () => ({
  useServerURL: vi.fn(),
  useSetServerURL: vi.fn(),
}));
vi.mock('#hooks/useNavigate', () => ({ useNavigate: () => navigate }));

const SERVER_URL = 'https://sync.example.test';

let store: ReturnType<typeof configureTestAppStore>;

function mockUser(user: { offline: boolean; tokenExpired?: boolean } | null) {
  vi.mocked(send as (name: string) => Promise<unknown>).mockImplementation(
    async name => {
      if (name === 'subscribe-sign-out') user = null;
      if (name === 'subscribe-get-user') return user;
      if (name === 'get-budgets' || name === 'get-remote-files') return [];
      if (name === 'get-server-url') return SERVER_URL;
      return {};
    },
  );
}

function mockAnswer(name: string, answer: () => Promise<unknown>) {
  const others = vi.mocked(send).getMockImplementation() as (
    name: string,
  ) => Promise<unknown>;
  vi.mocked(send as typeof others).mockImplementation(request =>
    request === name ? answer() : others(request),
  );
}

async function pressConnect(url: string) {
  const queryClient = createTestQueryClient();
  store = configureTestAppStore({ queryClient });
  const users: Array<ReturnType<typeof store.getState>['user']['data']> = [];
  store.subscribe(() => users.push(store.getState().user.data));
  render(
    <TestProviders queryClient={queryClient} store={store}>
      <MemoryRouter>
        <ConfigServer />
      </MemoryRouter>
    </TestProviders>,
  );

  const address = screen.getByPlaceholderText('https://example.com');
  await userEvent.clear(address);
  await userEvent.type(address, url);
  await userEvent.click(screen.getByRole('button', { name: 'Connect' }));
  return users;
}

async function connectTo(url: string) {
  const users = await pressConnect(url);
  await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
  return users;
}

// Signing out also removes the saved encryption keys
describe('ConfigServer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useServerURL).mockReturnValue(SERVER_URL);
    vi.mocked(useSetServerURL).mockReturnValue(vi.fn(async () => ({})));
    mockUser({ offline: false });
  });

  it.each([
    SERVER_URL,
    `${SERVER_URL}/`,
    'https://Sync.Example.test',
    `${SERVER_URL}:443`,
  ])(
    'stays signed in when connecting to the current server again as %s',
    async url => {
      await connectTo(url);

      expect(send).not.toHaveBeenCalledWith('subscribe-sign-out');
    },
  );

  it('reloads the user and the budget list when the session is kept', async () => {
    const users = await connectTo(SERVER_URL);

    expect(users.at(-1)).toEqual({ offline: false });
    expect(send).toHaveBeenCalledWith('get-remote-files');
  });

  describe('when the server never sends its files', () => {
    beforeEach(async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      mockAnswer('get-remote-files', () => new Promise(() => undefined));
      await pressConnect(SERVER_URL);
      await vi.advanceTimersByTimeAsync(1_000);
    });
    afterEach(() => vi.useRealTimers());

    it('goes on with the budgets on this device', async () => {
      expect(navigate).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(5_000);
      expect(send).toHaveBeenCalledWith('get-budgets');
      expect(navigate).toHaveBeenCalledWith('/');
    });

    it('stays where the user has gone meanwhile', async () => {
      cleanup();
      await vi.advanceTimersByTimeAsync(5_000);
      expect(navigate).not.toHaveBeenCalled();
    });
  });

  it('lists the budgets on this device when the list of files fails', async () => {
    mockAnswer('get-remote-files', () => Promise.reject(new Error('failed')));
    mockAnswer('get-budgets', async () => [{ id: 'local', name: 'Local' }]);

    await connectTo(SERVER_URL);

    expect(store.getState().budgetfiles.allFiles).toMatchObject([
      { id: 'local', state: 'local' },
    ]);
  });

  it('leaves out the files of a server the user has stopped using', async () => {
    let serverUrl: string | null = SERVER_URL;
    let sendFiles: (files: unknown[]) => void = () => undefined;
    mockAnswer('get-server-url', async () => serverUrl);
    mockAnswer('get-remote-files', () =>
      serverUrl
        ? new Promise(resolve => {
            sendFiles = resolve;
          })
        : Promise.resolve(null),
    );
    vi.mocked(useSetServerURL).mockReturnValue(
      vi.fn(async url => {
        serverUrl = url;
        return {};
      }),
    );
    await pressConnect(SERVER_URL);
    await waitFor(() => expect(send).toHaveBeenCalledWith('get-remote-files'));

    await userEvent.click(
      screen.getByRole('button', { name: 'Stop using a server' }),
    );
    await waitFor(() =>
      expect(store.getState().budgetfiles.allFiles).toEqual([]),
    );
    sendFiles([{ fileId: 'remote', name: 'Remote', deleted: false }]);
    await new Promise(resolve => setTimeout(resolve));

    expect(store.getState().budgetfiles.allFiles).toEqual([]);
  });

  // The app shows a notice for an expired session, which would stay up after
  // signing in again
  it('signs out of an expired session without storing it', async () => {
    mockUser({ offline: false, tokenExpired: true });

    const users = await connectTo(SERVER_URL);

    expect(send).toHaveBeenCalledWith('subscribe-sign-out');
    expect(users.some(user => user?.tokenExpired)).toBe(false);
  });

  it('stays signed in when the server cannot check the session', async () => {
    mockUser({ offline: true });

    await connectTo(SERVER_URL);

    expect(send).not.toHaveBeenCalledWith('subscribe-sign-out');
  });

  it('signs out when connecting to a different server', async () => {
    await connectTo('https://other.example.test');

    expect(send).toHaveBeenCalledWith('subscribe-sign-out');
  });

  it('signs out when the server does not know the session', async () => {
    mockUser(null);

    await connectTo(SERVER_URL);

    expect(send).toHaveBeenCalledWith('subscribe-sign-out');
  });
});
