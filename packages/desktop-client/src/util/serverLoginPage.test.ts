import { listen, send } from '@actual-app/core/platform/client/connection';

import {
  isServerBehindLoginPage,
  relayServerFetches,
  signInToServerLoginPage,
} from './serverLoginPage';

const plugin = vi.hoisted(() => ({
  open: vi.fn(),
  close: vi.fn(),
  request: vi.fn(),
  cancel: vi.fn(),
  addListener: vi.fn(),
}));

const filesystem = vi.hoisted(() => ({
  writeFile: vi.fn(),
  appendFile: vi.fn(),
  deleteFile: vi.fn(),
}));

vi.mock('@capacitor/core', () => ({
  registerPlugin: () => plugin,
  Capacitor: { convertFileSrc: (uri: string) => uri },
}));
vi.mock('@capacitor/filesystem', () => ({
  Directory: { Cache: 'CACHE' },
  Encoding: { UTF8: 'utf8' },
  Filesystem: filesystem,
}));
vi.mock('@capacitor/share', () => ({ Share: {} }));
vi.mock('@actual-app/core/platform/client/connection', () => ({
  listen: vi.fn(),
  send: vi.fn(),
}));

describe('isServerBehindLoginPage', () => {
  const globalFetch = vi.fn();

  beforeEach(() => {
    globalFetch.mockReset();
    vi.stubGlobal('fetch', globalFetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('is true when something answers with a reply that cannot be read', async () => {
    globalFetch.mockResolvedValue({ type: 'opaque' });

    expect(await isServerBehindLoginPage('https://budget.example.org/')).toBe(
      true,
    );
    expect(globalFetch).toHaveBeenCalledWith(
      'https://budget.example.org/account/needs-bootstrap',
      expect.objectContaining({ mode: 'no-cors', cache: 'no-store' }),
    );
  });

  it('is false when nothing answers', async () => {
    globalFetch.mockRejectedValue(new TypeError('Failed to fetch'));

    expect(await isServerBehindLoginPage('https://budget.example.org')).toBe(
      false,
    );
  });

  it('is false for a reply from the same origin', async () => {
    globalFetch.mockResolvedValue({ type: 'basic' });

    expect(await isServerBehindLoginPage('https://budget.example.org')).toBe(
      false,
    );
  });
});

describe('signing in to a login page', () => {
  // Each test uses its own: a declined sign-in is remembered.
  const serverA = 'https://a.example.org';
  const serverB = 'https://b.example.org';
  const serverC = 'https://c.example.org';
  const serverD = 'https://d.example.org';
  const serverE = 'https://e.example.org';
  const serverF = 'https://f.example.org';
  const serverG = 'https://g.example.org';
  const serverH = 'https://h.example.org';
  const fromActual = {
    status: 200,
    headers: { 'Access-Control-Allow-Origin': '*' },
    bodyUri: 'file:///reply',
  };
  const fromLoginPage = { status: 302, headers: {}, bodyUri: 'file:///login' };

  let closePage: () => void;

  beforeEach(() => {
    vi.resetAllMocks();
    plugin.addListener.mockResolvedValue({ remove: vi.fn() });
    filesystem.writeFile.mockResolvedValue({ uri: 'file:///request' });
    filesystem.deleteFile.mockResolvedValue(undefined);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (uri: string) => new Response(uri)),
    );
    plugin.open.mockImplementation(
      () => new Promise<void>(resolve => (closePage = resolve)),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function startRelay() {
    relayServerFetches();
    const listeners = Object.fromEntries(vi.mocked(listen).mock.calls);
    return {
      relay: async (
        serverUrl: string,
        method = 'GET',
        id = '1',
        body?: ArrayBuffer,
      ) =>
        listeners['server-fetch-relay']({
          id,
          serverUrl,
          url: serverUrl + '/sync',
          method,
          headers: {},
          body,
        }),
      abort: (id = '1') => listeners['server-fetch-relay-abort']({ id }),
    };
  }

  it('shows the page of a second server only after the first one closed', async () => {
    plugin.request.mockImplementation(({ url }) =>
      Promise.resolve(
        new URL(url).origin === serverA ? fromActual : fromLoginPage,
      ),
    );

    const a = signInToServerLoginPage(serverA + '/');
    const alsoA = signInToServerLoginPage(serverA);
    const b = signInToServerLoginPage(serverB);
    await vi.waitFor(() => expect(plugin.open).toHaveBeenCalled());
    expect(plugin.open.mock.calls).toEqual([
      [{ url: serverA + '/account/needs-bootstrap' }],
    ]);

    closePage();
    expect(await a).toBe(true);
    expect(await alsoA).toBe(true);
    await vi.waitFor(() => expect(plugin.open).toHaveBeenCalledTimes(2));
    expect(plugin.open).toHaveBeenLastCalledWith({
      url: serverB + '/account/needs-bootstrap',
    });

    closePage();
    expect(await b).toBe(false);
  });

  it('still asks to sign in to a server after another one was declined', async () => {
    plugin.request.mockResolvedValue(fromLoginPage);
    const { relay } = startRelay();

    const declined = relay(serverC);
    await vi.waitFor(() => expect(plugin.open).toHaveBeenCalledTimes(1));
    closePage();
    await declined;
    await relay(serverC);
    expect(plugin.open).toHaveBeenCalledTimes(1);

    const other = relay(serverD);
    await vi.waitFor(() => expect(plugin.open).toHaveBeenCalledTimes(2));
    expect(plugin.open).toHaveBeenLastCalledWith({
      url: serverD + '/account/needs-bootstrap',
    });
    closePage();
    await other;
    expect(send).toHaveBeenLastCalledWith('settle-server-fetch-relay', {
      id: '1',
      response: null,
    });
  });

  it('neither signs in for nor repeats a request that was aborted', async () => {
    let reply: (response: typeof fromLoginPage) => void = vi.fn();
    plugin.request.mockImplementation(
      () => new Promise(resolve => (reply = resolve)),
    );
    const { relay, abort } = startRelay();

    const relayed = relay(serverE);
    abort();
    expect(plugin.cancel).toHaveBeenCalledWith({ id: '1' });
    reply(fromLoginPage);
    await relayed;

    expect(plugin.open).not.toHaveBeenCalled();
    expect(plugin.request).toHaveBeenCalledTimes(1);
  });

  it('gives up on a server that does not answer once its page is closed', async () => {
    vi.useFakeTimers();
    try {
      plugin.request.mockReturnValue(new Promise(vi.fn()));

      const result = signInToServerLoginPage(serverF);
      await vi.waitFor(() => expect(plugin.open).toHaveBeenCalled());
      closePage();
      await vi.advanceTimersByTimeAsync(10_000);

      expect(await result).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    { status: 302, method: 'POST', isRepeated: true },
    { status: 401, method: 'POST', isRepeated: true },
    { status: 200, method: 'POST', isRepeated: false },
    { status: 200, method: 'GET', isRepeated: true },
  ])(
    'after signing in, repeats a $method answered with $status: $isRepeated',
    async ({ status, method, isRepeated }) => {
      let isSignedIn = false;
      plugin.request.mockImplementation(async () =>
        isSignedIn ? fromActual : { ...fromLoginPage, status },
      );
      const { relay } = startRelay();

      const relayed = relay(serverG, method);
      await vi.waitFor(() => expect(plugin.open).toHaveBeenCalled());
      isSignedIn = true;
      closePage();
      await relayed;

      const attempts = plugin.request.mock.calls.filter(([{ url }]) =>
        url.endsWith('/sync'),
      );
      expect(attempts).toHaveLength(isRepeated ? 2 : 1);
      expect(send).toHaveBeenLastCalledWith('settle-server-fetch-relay', {
        id: '1',
        response: isRepeated ? expect.objectContaining({ status: 200 }) : null,
      });
    },
  );

  it('does not take a proxy that cannot reach the server for a login page', async () => {
    plugin.request.mockResolvedValue({ ...fromLoginPage, status: 502 });
    const { relay } = startRelay();

    await relay(serverG);

    expect(plugin.open).not.toHaveBeenCalled();
  });

  it('does not show a page that was waiting for a request aborted since', async () => {
    plugin.request.mockResolvedValue(fromLoginPage);
    const { relay, abort } = startRelay();

    const first = signInToServerLoginPage(serverG);
    await vi.waitFor(() => expect(plugin.open).toHaveBeenCalledTimes(1));
    const waiting = relay(serverH, 'GET', '2');
    await vi.waitFor(() => expect(plugin.request).toHaveBeenCalled());
    abort('2');
    closePage();
    await first;
    await waiting;

    expect(plugin.open).toHaveBeenCalledTimes(1);
  });

  it('passes a large body on in pieces, and leaves no files behind', async () => {
    plugin.request.mockResolvedValue(fromActual);
    const { relay } = startRelay();
    const body = Uint8Array.from({ length: 2.5 * 1024 * 1024 }, (_, i) => i);

    await relay(serverA, 'POST', '1', body.buffer);

    const written = [
      ...filesystem.writeFile.mock.calls,
      ...filesystem.appendFile.mock.calls,
    ].map(([{ data }]) => Buffer.from(data, 'base64'));
    expect(written).toHaveLength(3);
    expect(Buffer.concat(written).equals(Buffer.from(body))).toBe(true);
    expect(plugin.request).toHaveBeenCalledWith(
      expect.objectContaining({ bodyUri: 'file:///request' }),
    );

    const [, { response }] = vi.mocked(send).mock.lastCall as unknown as [
      string,
      { response: { body: ArrayBuffer } },
    ];
    expect(Buffer.from(response.body).toString()).toBe('file:///reply');

    const [{ path }] = filesystem.writeFile.mock.calls[0];
    expect(filesystem.deleteFile).toHaveBeenCalledWith({
      path,
      directory: 'CACHE',
    });
    expect(filesystem.deleteFile).toHaveBeenCalledWith({
      path: 'file:///reply',
    });
  });

  it('does not make a request that was aborted while its body was written', async () => {
    const { relay, abort } = startRelay();

    const relayed = relay(serverA, 'POST', '1', new ArrayBuffer(8));
    abort();
    await relayed;

    expect(plugin.request).not.toHaveBeenCalled();
    expect(filesystem.deleteFile).toHaveBeenCalledTimes(1);
  });
});
