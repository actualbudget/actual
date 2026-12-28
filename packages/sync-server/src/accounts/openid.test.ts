import { format } from 'node:util';

import createDebug from 'debug';
import type * as OpenIdClient from 'openid-client';

import { getAccountDb } from '#account-db';
import { config } from '#load-config';
import { insertUser, updateUserWithRole } from '#services/user-service';

import {
  bootstrapOpenId,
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
  issuer: vi.fn(),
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
    Issuer: class {
      Client = Client;
      static async discover() {
        await provider.discover();
        return {
          Client: class extends Client {
            issuer = { metadata: { issuer: provider.issuer() } };
          },
        };
      }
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
  provider.issuer.mockReset().mockReturnValue('https://identity.example');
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

describe('matching a login to a user', () => {
  type User = {
    id: string;
    user_name: string;
    role: string;
    openid_subject: string | null;
  };

  let previousUserIds: string[];

  function getUser(id: string): User {
    return getAccountDb().first('SELECT * FROM users WHERE id = ?', [id]);
  }

  function countUsers(): number {
    return getAccountDb().first('SELECT count(*) AS count FROM users').count;
  }

  async function login(userinfo: Record<string, unknown>) {
    provider.userinfo.mockResolvedValue(userinfo);
    const start = await loginWithOpenIdSetup('https://actual.example');
    const state = new URL(start.url ?? '').searchParams.get('state');
    const { url, error } = await loginWithOpenIdFinalize({
      code: 'code',
      state,
    });
    if (error) {
      return { error };
    }
    const token = new URL(url ?? '').searchParams.get('token');
    const session = getAccountDb().first(
      'SELECT user_id FROM sessions WHERE token = ?',
      [token],
    );
    return { userId: session.user_id };
  }

  beforeEach(() => {
    previousUserIds = getAccountDb()
      .all('SELECT id FROM users')
      .map(({ id }: { id: string }) => id);
    insertUser('alice-id', 'alice', 'Alice', 1, 'BASIC');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    config.set('userCreationMode', 'manual');
    vi.restoreAllMocks();
    const db = getAccountDb();
    for (const { id } of db.all('SELECT id FROM users')) {
      if (!previousUserIds.includes(id)) {
        db.mutate('DELETE FROM users WHERE id = ?', [id]);
      }
    }
  });

  it('links an existing user on their next login and keeps the link', async () => {
    const claims = { sub: 'sub-1', preferred_username: 'alice' };

    expect(await login(claims)).toEqual({ userId: 'alice-id' });
    expect(getUser('alice-id').openid_subject).toBe('sub-1');
    expect(await login(claims)).toEqual({ userId: 'alice-id' });
  });

  it.each(['manual', 'login'] as const)(
    'refuses a recycled username (userCreationMode: %s)',
    async userCreationMode => {
      config.set('userCreationMode', userCreationMode);
      await login({ sub: 'sub-1', preferred_username: 'alice' });
      const usersBefore = countUsers();

      expect(
        await login({ sub: 'sub-2', preferred_username: 'alice' }),
      ).toEqual({ error: 'openid-identity-mismatch' });
      expect(getUser('alice-id').openid_subject).toBe('sub-1');
      expect(countUsers()).toBe(usersBefore);
    },
  );

  it('refuses a recycled email address', async () => {
    insertUser('mail-id', 'a@mail.example', '', 1, 'BASIC');
    await login({ sub: 'sub-1', email: 'a@mail.example' });

    expect(
      await login({
        sub: 'sub-2',
        email: 'a@mail.example',
        email_verified: false,
      }),
    ).toEqual({ error: 'openid-identity-mismatch' });
  });

  it('uses the numeric id of providers without a sub, such as GitHub', async () => {
    expect(await login({ id: 1234, login: 'alice' })).toEqual({
      userId: 'alice-id',
    });
    expect(await login({ id: 1234, login: 'alice-renamed' })).toEqual({
      userId: 'alice-id',
    });
    expect(await login({ id: 5678, login: 'alice' })).toEqual({
      error: 'openid-identity-mismatch',
    });
  });

  it('follows a user whose username changed, even to that of another user', async () => {
    insertUser('bob-id', 'bob', 'Bob', 1, 'ADMIN');
    await login({ sub: 'sub-1', preferred_username: 'alice' });

    expect(await login({ sub: 'sub-1', preferred_username: 'bob' })).toEqual({
      userId: 'alice-id',
    });
    expect(getUser('bob-id').openid_subject).toBeNull();
  });

  it('links users created by their first login', async () => {
    config.set('userCreationMode', 'login');

    const { userId } = await login({
      sub: 'sub-3',
      preferred_username: 'carol',
    });

    expect(getUser(userId)).toMatchObject({
      user_name: 'carol',
      openid_subject: 'sub-3',
    });
  });

  it('keeps refusing a disabled user', async () => {
    const claims = { sub: 'sub-1', preferred_username: 'alice' };
    await login(claims);
    updateUserWithRole('alice-id', 'alice', 'Alice', 0, 'BASIC');

    expect(await login(claims)).toEqual({ error: 'openid-grant-failed' });
  });

  it('still matches by username when the provider sends no stable id', async () => {
    const claims = { preferred_username: 'alice' };

    expect(await login(claims)).toEqual({ userId: 'alice-id' });
    expect(getUser('alice-id').openid_subject).toBeNull();

    await login({ sub: 'sub-1', ...claims });
    expect(await login(claims)).toEqual({ error: 'openid-identity-mismatch' });
  });

  it('refuses an empty username instead of matching the password admin', async () => {
    insertUser('password-admin-id', '', '', 1, 'ADMIN');

    expect(await login({ sub: 'sub-1', preferred_username: '' })).toEqual({
      error: 'openid-grant-failed: no identification was found',
    });
  });

  it('unlinks a user when an admin changes their username, but not otherwise', async () => {
    await login({ sub: 'sub-1', preferred_username: 'alice' });

    updateUserWithRole('alice-id', 'alice', 'New name', 1, 'BASIC');
    expect(getUser('alice-id').openid_subject).toBe('sub-1');

    updateUserWithRole('alice-id', 'alice-new', 'New name', 1, 'BASIC');
    expect(
      await login({ sub: 'sub-2', preferred_username: 'alice-new' }),
    ).toEqual({ userId: 'alice-id' });
  });

  it('keeps links when the same settings are applied on restart', async () => {
    const settings = {
      discoveryURL: 'https://identity.example',
      client_id: 'client',
      client_secret: 'rotated-secret',
      server_hostname: 'https://actual.example',
    };
    await login({ sub: 'sub-1', preferred_username: 'alice' });

    expect(await bootstrapOpenId({ ...settings })).toEqual({});
    expect(getUser('alice-id').openid_subject).toBe('sub-1');
  });

  it('matches by username again when the provider changes', async () => {
    await login({ sub: 'sub-1', preferred_username: 'alice' });
    insertUser('bob-id', 'bob', 'Bob', 1, 'BASIC');

    // The same discovery URL can start to serve another provider.
    provider.issuer.mockReturnValue('https://new-identity.example');

    // A subject that the previous provider gave to Alice.
    expect(await login({ sub: 'sub-1', preferred_username: 'bob' })).toEqual({
      userId: 'bob-id',
    });
    expect(await login({ sub: 'sub-2', preferred_username: 'alice' })).toEqual({
      userId: 'alice-id',
    });
  });

  it('tells manually configured providers apart by where the id comes from', async () => {
    const useEndpoint = (userinfo_endpoint: string) =>
      getAccountDb().mutate(
        "UPDATE auth SET extra_data = ? WHERE method = 'openid'",
        [
          JSON.stringify({
            issuer: { name: 'Provider', userinfo_endpoint },
            client_id: 'client',
            client_secret: 'secret',
            server_hostname: 'https://actual.example',
          }),
        ],
      );
    insertUser('bob-id', 'bob', 'Bob', 1, 'BASIC');
    useEndpoint('https://identity.example/user');
    await login({ id: 1, login: 'alice' });

    useEndpoint('https://new-identity.example/user');

    expect(await login({ id: 1, login: 'bob' })).toEqual({ userId: 'bob-id' });
  });

  it('matches by username again when the client changes', async () => {
    await login({ sub: 'sub-1', preferred_username: 'alice' });

    await bootstrapOpenId({
      discoveryURL: 'https://identity.example',
      client_id: 'new-client',
      client_secret: 'secret',
      server_hostname: 'https://actual.example',
    });

    expect(await login({ sub: 'sub-2', preferred_username: 'alice' })).toEqual({
      userId: 'alice-id',
    });
  });

  it('refuses a login that was in progress when the settings changed', async () => {
    provider.callback.mockImplementation(async () => {
      await bootstrapOpenId({
        discoveryURL: 'https://new-identity.example',
        client_id: 'client',
        client_secret: 'secret',
        server_hostname: 'https://actual.example',
      });
      return { access_token: 'provider-token' };
    });

    expect(await login({ sub: 'sub-1', preferred_username: 'alice' })).toEqual({
      error: 'invalid-or-expired-state',
    });
    expect(getUser('alice-id').openid_subject).toBeNull();
  });
});
