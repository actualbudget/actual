import { format } from 'node:util';

import createDebug from 'debug';
import type * as OpenIdClient from 'openid-client';

import { getAccountDb } from '#account-db';
import { config } from '#load-config';

import {
  firstOpenIdLoginNeedsPassword,
  loginWithOpenIdFinalize,
  loginWithOpenIdSetup,
} from './openid';
import { hashPassword } from './password';

const provider = vi.hoisted(() => ({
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
  return { ...actual, Issuer: { discover: async () => ({ Client }) } };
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
