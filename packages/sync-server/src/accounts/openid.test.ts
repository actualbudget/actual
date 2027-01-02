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
  clientCreated: vi.fn(),
  metadata: {} as Record<string, unknown>,
}));

vi.mock('openid-client', async importOriginal => {
  const actual = await importOriginal<typeof OpenIdClient>();
  class Client {
    redirect_uris = ['https://actual.example/openid/callback'];
    metadata: Record<string, unknown>;
    constructor(options: Record<string, unknown>) {
      this.metadata = options;
      provider.clientCreated(options);
    }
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
        return { Client, metadata: provider.metadata };
      },
    },
  };
});

beforeEach(() => {
  provider.metadata = {};
  provider.clientCreated.mockReset();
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

it('names the expected ID token algorithm when the grant fails', async () => {
  provider.metadata = { id_token_signing_alg_values_supported: ['ES256'] };
  const start = await loginWithOpenIdSetup('https://actual.example');
  const state = new URL(start.url ?? '').searchParams.get('state');
  provider.callback.mockRejectedValue(new Error('unexpected JWT alg received'));
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  onTestFinished(() => log.mockRestore());

  await loginWithOpenIdFinalize({ code: 'code', state });

  expect(log).toHaveBeenCalledWith(
    'OpenID grant failed (expected ID token algorithm: ES256)',
  );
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

it.each([
  ['the provider does not list algorithms', undefined, 'RS256'],
  ['the provider lists only RS256', ['RS256'], 'RS256'],
  [
    'the provider lists RS256 after another algorithm',
    ['ES256', 'RS256'],
    'RS256',
  ],
  ['the provider lists only ES256', ['ES256'], 'ES256'],
  ['the provider lists only EdDSA', ['EdDSA'], 'EdDSA'],
  [
    'the provider lists several non-RS256 algorithms',
    ['ES384', 'ES256'],
    'ES384',
  ],
  ['the provider lists only none', ['none'], 'RS256'],
  ['the provider lists none and ES256', ['none', 'ES256'], 'ES256'],
  [
    'the provider lists an unverifiable one first',
    ['ML-DSA-65', 'ES256'],
    'ES256',
  ],
  ['the provider lists only unverifiable ones', ['ML-DSA-65'], 'RS256'],
  ['the provider lists empty entries first', [null, '', 'ES256'], 'ES256'],
])(
  'signs ID tokens with the right algorithm when %s',
  async (_name, algs, expected) => {
    provider.metadata = algs
      ? { id_token_signing_alg_values_supported: algs }
      : {};

    const result = await loginWithOpenIdSetup('https://actual.example');

    expect(result.error).toBeUndefined();
    expect(provider.clientCreated).toHaveBeenCalledWith(
      expect.objectContaining({ id_token_signed_response_alg: expected }),
    );
  },
);

it.each([
  ['both algorithms are advertised', ['RS256', 'ES256'], 'ES256', 'ES256'],
  ['only RS256 is advertised', ['RS256'], 'EdDSA', 'EdDSA'],
  ['the provider lists no algorithms', undefined, 'ES384', 'ES384'],
  ['the override is empty', ['RS256', 'ES256'], '', 'RS256'],
  ['the override is none', ['RS256', 'ES256'], 'none', 'RS256'],
])(
  'uses the configured ID token algorithm when %s',
  async (_name, algs, override, expected) => {
    provider.metadata = algs
      ? { id_token_signing_alg_values_supported: algs }
      : {};
    getAccountDb().mutate(
      "UPDATE auth SET extra_data = ? WHERE method = 'openid'",
      [
        JSON.stringify({
          issuer: 'https://identity.example',
          client_id: 'client',
          client_secret: 'secret',
          server_hostname: 'https://actual.example',
          id_token_signed_response_alg: override,
        }),
      ],
    );

    const result = await loginWithOpenIdSetup('https://actual.example');

    expect(result.error).toBeUndefined();
    expect(provider.clientCreated).toHaveBeenCalledWith(
      expect.objectContaining({ id_token_signed_response_alg: expected }),
    );
  },
);

it.each([
  ['ES256', 'ES256'],
  ['none', 'EdDSA'],
])(
  'with %s configured and EdDSA saved, the client uses %s',
  async (configured, expected) => {
    const previous = config.get('openId.id_token_signed_response_alg');
    config.set('openId.id_token_signed_response_alg', configured);
    onTestFinished(() => {
      config.set('openId.id_token_signed_response_alg', previous);
    });
    provider.metadata = {
      id_token_signing_alg_values_supported: ['RS256', 'ES256'],
    };
    getAccountDb().mutate(
      "UPDATE auth SET extra_data = ? WHERE method = 'openid'",
      [
        JSON.stringify({
          issuer: 'https://identity.example',
          client_id: 'client',
          client_secret: 'secret',
          server_hostname: 'https://actual.example',
          id_token_signed_response_alg: 'EdDSA',
        }),
      ],
    );

    const result = await loginWithOpenIdSetup('https://actual.example');

    expect(result.error).toBeUndefined();
    expect(provider.clientCreated).toHaveBeenCalledWith(
      expect.objectContaining({ id_token_signed_response_alg: expected }),
    );
  },
);

it('refuses to set up with an ID token algorithm it cannot verify', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  getAccountDb().mutate(
    "UPDATE auth SET extra_data = ? WHERE method = 'openid'",
    [
      JSON.stringify({
        issuer: 'https://identity.example',
        client_id: 'client',
        client_secret: 'secret',
        server_hostname: 'https://actual.example',
        id_token_signed_response_alg: 'es256',
      }),
    ],
  );

  const result = await loginWithOpenIdSetup('https://actual.example');

  expect(result).toEqual({ error: 'openid-setup-failed' });
  expect(log).toHaveBeenCalledWith(expect.stringContaining('"es256"'));
  log.mockRestore();
});
