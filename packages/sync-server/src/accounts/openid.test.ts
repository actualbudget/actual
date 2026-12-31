import { format } from 'node:util';

import createDebug from 'debug';
import type * as OpenIdClient from 'openid-client';

import { getAccountDb } from '#account-db';
import { config } from '#load-config';
import { insertUser } from '#services/user-service';

import {
  firstOpenIdLoginNeedsPassword,
  isValidRedirectUrl,
  loginWithOpenIdFinalize,
  loginWithOpenIdSetup,
} from './openid';
import { hashPassword } from './password';

const provider = vi.hoisted(() => ({
  discover: vi.fn(),
  callback: vi.fn(),
  userinfo: vi.fn(),
}));

vi.mock('openid-client', async importOriginal => {
  const actual = await importOriginal<typeof OpenIdClient>();
  class Client {
    redirect_uris = ['https://actual.example/openid/callback'];
    callback = provider.callback;
    userinfo = provider.userinfo;
    authorizationUrl(params: Record<string, string>) {
      return `https://identity.example/authorize?${new URLSearchParams(params).toString()}`;
    }
  }
  return {
    ...actual,
    Issuer: {
      discover: async () => {
        await provider.discover();
        return { Client };
      },
    },
  };
});

beforeEach(() => {
  getAccountDb().mutate("DELETE FROM sessions WHERE auth_method = 'openid'");
  getAccountDb().mutate(
    'INSERT INTO auth (method, active, extra_data) VALUES (?, 1, ?)',
    [
      'openid',
      JSON.stringify({
        issuer: 'https://identity.example',
        client_id: 'client',
        client_secret: 'secret',
        server_hostname: 'https://actual.example',
      }),
    ],
  );
  provider.discover.mockReset();
  provider.callback.mockReset().mockResolvedValue({
    access_token: 'provider-token',
    claims: () => ({ iss: 'https://identity.example', sub: 'fixed-id' }),
  });
  provider.userinfo.mockReset().mockResolvedValue({
    sub: 'fixed-id',
    preferred_username: 'renamed-admin',
  });
});

afterEach(() => {
  const db = getAccountDb();
  db.mutate("DELETE FROM auth WHERE method = 'openid'");
  db.mutate('DELETE FROM pending_openid_requests');
  db.mutate("DELETE FROM sessions WHERE auth_method = 'openid'");
  db.mutate("DELETE FROM users WHERE id = 'repeat-user'");
});

it.each(['', 'actual:*', 'actual-sensitive:openid'])(
  'keeps provider details behind the sensitive namespace (%s)',
  async namespaces => {
    const previous = createDebug.disable();
    createDebug.enable(namespaces);
    const debugLog = vi
      .spyOn(createDebug, 'log')
      .mockImplementation(() => undefined);
    const secret = 'private-provider-code-and-token';
    const start = await loginWithOpenIdSetup('https://actual.example');
    const state = new URL(start.url ?? '').searchParams.get('state');
    provider.callback.mockRejectedValue(new Error(secret));
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const result = await loginWithOpenIdFinalize({ code: secret, state });
      expect(result.error).toBeTruthy();
      expect(log).toHaveBeenCalled();
      expect(JSON.stringify(log.mock.calls)).not.toContain(secret);
      const details = debugLog.mock.calls
        .map(args => format(...args))
        .join('\n');
      expect(details.includes(secret)).toBe(
        namespaces === 'actual-sensitive:openid',
      );
      if (namespaces === 'actual-sensitive:openid') {
        expect(details).toContain('Error:');
        expect(details).toContain('openid.test.ts:');
      }
    } finally {
      log.mockRestore();
      debugLog.mockRestore();
      createDebug.enable(previous);
    }
  },
);

it('binds browser consent login to its nonce and consumes the OIDC state', async () => {
  const { hashBrowserNonce } = await import('../util/oauth-browser-session');
  const nonce = 'test-browser-nonce';
  const query = '?client_id=test&state=opaque';
  const start = await loginWithOpenIdSetup('https://actual.example', '', {
    query,
    nonceHash: hashBrowserNonce(nonce),
  });
  const state = new URL(start.url ?? '').searchParams.get('state');
  const result = await loginWithOpenIdFinalize(
    { code: 'code', state },
    'wrong-browser',
  );
  expect(result.error).toBe('invalid-browser-login');
  expect(provider.callback).not.toHaveBeenCalled();
  provider.callback.mockRejectedValueOnce(new Error('provider rejected code'));
  await loginWithOpenIdFinalize({ code: 'code', state }, nonce);
  expect(provider.callback).toHaveBeenCalledOnce();
  const replay = await loginWithOpenIdFinalize({ code: 'code', state }, nonce);
  expect(replay.error).toBe('invalid-or-expired-state');
});

it('does not repeat a browser consent login for another browser', async () => {
  const { hashBrowserNonce } = await import('../util/oauth-browser-session');
  const nonce = 'test-browser-nonce';
  const start = await loginWithOpenIdSetup('https://actual.example', '', {
    query: '?client_id=test&state=opaque',
    nonceHash: hashBrowserNonce(nonce),
  });
  const state = new URL(start.url ?? '').searchParams.get('state');
  const body = { code: 'one-time-code', state };
  insertUser('repeat-user', 'renamed-admin', '', 1, 'BASIC');

  const first = await loginWithOpenIdFinalize(body, nonce);
  expect(first.error).toBeUndefined();
  expect(first.url).toBeTruthy();

  // The same browser gets the first answer again; no other caller does.
  expect(await loginWithOpenIdFinalize(body, nonce)).toEqual(first);
  for (const other of ['wrong-browser', undefined]) {
    expect(await loginWithOpenIdFinalize(body, other)).toEqual({
      error: 'invalid-or-expired-state',
    });
  }
  expect(provider.callback).toHaveBeenCalledTimes(1);
});

it('answers a repeated callback with the first result', async () => {
  const start = await loginWithOpenIdSetup('https://actual.example');
  const state = new URL(start.url ?? '').searchParams.get('state');
  insertUser('repeat-user', 'renamed-admin', '', 1, 'BASIC');

  const [first, second] = await Promise.all([
    loginWithOpenIdFinalize({ code: 'one-time-code', state }),
    loginWithOpenIdFinalize({ code: 'one-time-code', state }),
  ]);

  expect(first).toEqual({ url: expect.stringContaining('/openid-cb?token=') });
  expect(second).toEqual(first);
  expect(provider.callback).toHaveBeenCalledTimes(1);
});

describe('first OpenID login on a server that has a password', () => {
  let users: Array<{ id: string; user_name: string }>;

  beforeEach(async () => {
    const db = getAccountDb();
    // No named user yet, as on a server that has just moved to OpenID.
    users = db.all('SELECT id, user_name FROM users');
    db.mutate("UPDATE users SET user_name = ''");
    db.mutate(
      "INSERT INTO auth (method, display_name, extra_data, active) VALUES ('password', 'Password', ?, 0)",
      [await hashPassword('server-password')],
    );
  });

  afterEach(() => {
    const db = getAccountDb();
    config.set('enforceOpenId', false);
    db.mutate("DELETE FROM auth WHERE method = 'password'");
    for (const { id, user_name } of users) {
      db.mutate('UPDATE users SET user_name = ? WHERE id = ?', [user_name, id]);
    }
  });

  it.each([false, true])(
    'requires the server password (enforceOpenId: %s)',
    async enforceOpenId => {
      config.set('enforceOpenId', enforceOpenId);

      expect(firstOpenIdLoginNeedsPassword()).toBe(true);
      expect(await loginWithOpenIdSetup('https://actual.example')).toEqual({
        error: 'invalid-password',
      });
      expect(
        await loginWithOpenIdSetup('https://actual.example', 'wrong'),
      ).toEqual({ error: 'invalid-password' });
      const { url } = await loginWithOpenIdSetup(
        'https://actual.example',
        'server-password',
      );
      expect(url).toContain('https://identity.example/authorize');
    },
  );

  it('stops asking once a named user exists', async () => {
    getAccountDb().mutate("UPDATE users SET user_name = 'owner' WHERE id = ?", [
      users[0].id,
    ]);

    expect(firstOpenIdLoginNeedsPassword()).toBe(false);
    const { url } = await loginWithOpenIdSetup('https://actual.example');
    expect(url).toContain('https://identity.example/authorize');
  });
});

describe('isValidRedirectUrl', () => {
  it.each([
    'https://actual.example',
    'https://actual.example/',
    // The desktop app's local listener and the mobile apps' URL scheme.
    'http://localhost:3010',
    'actualbudget://localhost',
  ])('accepts %s', url => {
    expect(isValidRedirectUrl(url)).toBe(true);
  });

  it.each([
    'http://actual.example',
    'https://actual.example:8443',
    'ftp://actual.example',
    'smb://localhost/share',
    'https://other.example',
    'https://actual.example@other.example',
    'not a url',
    undefined,
  ])('rejects %s', url => {
    expect(isValidRedirectUrl(url)).toBe(false);
  });

  it('accepts HTTPS for a server configured with HTTP, but not the reverse', () => {
    getAccountDb().mutate(
      "UPDATE auth SET extra_data = ? WHERE method = 'openid'",
      [JSON.stringify({ server_hostname: 'http://actual.example:5006' })],
    );

    expect(isValidRedirectUrl('http://actual.example:5006')).toBe(true);
    expect(isValidRedirectUrl('https://actual.example:5006')).toBe(true);
    expect(isValidRedirectUrl('https://actual.example')).toBe(false);
  });

  // A server configured with a plain HTTP address is often reached through a
  // proxy that adds HTTPS, on the default port of each.
  it('accepts HTTPS on the default port for a server configured with HTTP on its default port', () => {
    getAccountDb().mutate(
      "UPDATE auth SET extra_data = ? WHERE method = 'openid'",
      [JSON.stringify({ server_hostname: 'http://actual.example' })],
    );

    expect(isValidRedirectUrl('https://actual.example')).toBe(true);
    expect(isValidRedirectUrl('https://actual.example:8443')).toBe(false);
  });
});

it('tells an unreachable provider apart from unusable settings', async () => {
  provider.discover.mockRejectedValue(new Error('connect ECONNREFUSED'));
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);

  expect(await loginWithOpenIdSetup('https://actual.example')).toEqual({
    error: 'openid-provider-unreachable',
  });
  expect(
    await loginWithOpenIdFinalize({ code: 'code', state: 'state' }),
  ).toEqual({ error: 'openid-provider-unreachable' });

  // Settings the server cannot use are not the provider's doing.
  provider.discover.mockReset();
  getAccountDb().mutate(
    "UPDATE auth SET extra_data = ? WHERE method = 'openid'",
    [JSON.stringify({ issuer: 'https://identity.example' })],
  );
  expect(
    await loginWithOpenIdFinalize({ code: 'code', state: 'state' }),
  ).toEqual({ error: 'openid-setup-failed' });

  log.mockRestore();
});

it('rejects a login state reused with a different code', async () => {
  const start = await loginWithOpenIdSetup('https://actual.example');
  const state = new URL(start.url ?? '').searchParams.get('state');

  // An existing user, so that the first attempt completes the login.
  provider.userinfo.mockResolvedValue({
    sub: 'fixed-id',
    preferred_username: 'admin',
  });

  const first = await loginWithOpenIdFinalize({ code: 'code', state });
  expect(first.url).toContain('https://actual.example/openid-cb?token=');

  expect(
    await loginWithOpenIdFinalize({ code: 'different-code', state }),
  ).toEqual({ error: 'invalid-or-expired-state' });
});
