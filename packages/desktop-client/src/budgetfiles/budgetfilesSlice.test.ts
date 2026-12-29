import { send } from '@actual-app/core/platform/client/connection';

import { configureTestAppStore, createTestQueryClient } from '#mocks';
import { loggedIn, signOut } from '#users/usersSlice';

import { loadAllFiles, loadAllFilesInTime } from './budgetfilesSlice';

// The test setup has loaded the store with the real connection already:
// start over, so that its actions meet the mock
vi.hoisted(vi.resetModules);

vi.mock('@actual-app/core/platform/client/connection', () => ({
  send: vi.fn(),
  listen: vi.fn(),
  unlisten: vi.fn(),
}));

describe('the list of files', () => {
  let store: ReturnType<typeof configureTestAppStore>;
  // Give the requests to the server their answers, in the order they were sent
  let answers: Array<(files: unknown) => void>;

  beforeEach(() => {
    vi.useFakeTimers();
    store = configureTestAppStore({ queryClient: createTestQueryClient() });
    answers = [];
    vi.mocked(send as (name: string) => Promise<unknown>).mockImplementation(
      async name => {
        if (name === 'get-budgets') return [{ id: 'local', name: 'Local' }];
        if (name === 'get-remote-files') {
          return new Promise(resolve => answers.push(resolve));
        }
        return name;
      },
    );
  });
  afterEach(() => vi.useRealTimers());

  async function answer(request: number, name: string | null) {
    await vi.advanceTimersByTimeAsync(0);
    answers[request](name && [{ fileId: name, name }]);
    await vi.advanceTimersByTimeAsync(0);
  }

  const listedFiles = () =>
    store.getState().budgetfiles.allFiles?.map(file => file.name);

  it('is the newest one when the answers come in another order', async () => {
    void store.dispatch(loadAllFiles());
    void store.dispatch(loadAllFiles());
    await answer(1, 'New');
    await answer(0, 'Old');

    expect(listedFiles()).toEqual(['Local', 'New']);
  });

  it('is an earlier one that comes after a later one has failed', async () => {
    void store.dispatch(loadAllFiles());
    void store.dispatch(loadAllFiles());
    await answer(1, null);
    await answer(0, 'Remote');

    expect(listedFiles()).toEqual(['Local', 'Remote']);
  });

  // As the page an OpenID provider leads back to does
  it('comes in while the login is checked again and again', async () => {
    void store.dispatch(loggedIn());
    await vi.advanceTimersByTimeAsync(100);
    void store.dispatch(loggedIn());
    await answer(0, 'Remote');

    expect(listedFiles()).toEqual(['Local', 'Remote']);
  });

  it('has no files from before signing out', async () => {
    void store.dispatch(loadAllFiles());
    void store.dispatch(loadAllFiles());
    await answer(0, 'Old');
    await store.dispatch(signOut());
    void store.dispatch(loadAllFilesInTime());
    await vi.advanceTimersByTimeAsync(5_000);
    expect(listedFiles()).toEqual(['Local']);

    await answer(1, 'Old');
    expect(listedFiles()).toEqual(['Local']);
  });

  it('stays empty after signing out while it is waited for', async () => {
    void store.dispatch(loadAllFilesInTime());
    await vi.advanceTimersByTimeAsync(4_999);
    // The wait is over next, and this device takes a moment to list its part
    vi.mocked(send).mockImplementationOnce(
      () => new Promise(resolve => setTimeout(resolve, 10, [])),
    );
    await vi.advanceTimersByTimeAsync(1);
    await store.dispatch(signOut());
    await vi.advanceTimersByTimeAsync(10);

    expect(send).toHaveBeenCalledWith('get-budgets');
    expect(listedFiles()).toBeUndefined();
  });
});
