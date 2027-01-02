// Runs the callback against a local provider, so that openid-client verifies a
// real ID token.
import { generateKeyPairSync, sign } from 'node:crypto';
import type { KeyObject } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

import { getAccountDb } from '#account-db';

import { loginWithOpenIdFinalize, loginWithOpenIdSetup } from './openid';

const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 });
const ec = generateKeyPairSync('ec', { namedCurve: 'P-256' });

const keys: Record<string, { publicKey: KeyObject; privateKey: KeyObject }> = {
  RS256: rsa,
  ES256: ec,
};

let issuer = '';
let advertised: string[] = [];
let signWith = 'RS256';

function encode(value: object) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function idToken() {
  const now = Math.floor(Date.now() / 1000);
  const data = `${encode({ alg: signWith, kid: signWith })}.${encode({
    iss: issuer,
    sub: 'fixed-id',
    aud: 'client',
    iat: now,
    exp: now + 300,
  })}`;
  const signature = sign('sha256', Buffer.from(data), {
    key: keys[signWith].privateKey,
    dsaEncoding: 'ieee-p1363',
  });
  return `${data}.${signature.toString('base64url')}`;
}

const server = createServer((req, res) => {
  const path = new URL(req.url ?? '/', issuer).pathname;
  const body =
    path === '/.well-known/openid-configuration'
      ? {
          issuer,
          authorization_endpoint: `${issuer}/authorize`,
          token_endpoint: `${issuer}/token`,
          userinfo_endpoint: `${issuer}/userinfo`,
          jwks_uri: `${issuer}/jwks`,
          id_token_signing_alg_values_supported: advertised,
        }
      : path === '/jwks'
        ? {
            keys: Object.entries(keys).map(([alg, { publicKey }]) => ({
              ...publicKey.export({ format: 'jwk' }),
              alg,
              kid: alg,
              use: 'sig',
            })),
          }
        : path === '/token'
          ? {
              access_token: 'provider-token',
              token_type: 'Bearer',
              id_token: idToken(),
            }
          : { sub: 'fixed-id', preferred_username: 'admin' };
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
});

beforeAll(async () => {
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  issuer = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => {
  server.close();
});

afterEach(() => {
  const db = getAccountDb();
  db.mutate("DELETE FROM auth WHERE method = 'openid'");
  db.mutate('DELETE FROM pending_openid_requests');
  db.mutate("DELETE FROM sessions WHERE auth_method = 'openid'");
});

async function logIn(pinned?: string) {
  getAccountDb().mutate(
    "INSERT INTO auth (method, active, extra_data) VALUES ('openid', 1, ?)",
    [
      JSON.stringify({
        issuer,
        client_id: 'client',
        client_secret: 'secret',
        server_hostname: 'https://actual.example',
        id_token_signed_response_alg: pinned,
      }),
    ],
  );
  const start = await loginWithOpenIdSetup('https://actual.example');
  const state = new URL(start.url ?? '').searchParams.get('state');
  return loginWithOpenIdFinalize({ code: 'code', state });
}

it.each([
  ['the pinned ES256 when RS256 is also listed', ['RS256', 'ES256'], 'ES256'],
  ['ES256 picked from discovery', ['ES256'], undefined],
  [
    'ES256 listed after one it cannot verify',
    ['ML-DSA-65', 'ES256'],
    undefined,
  ],
])('accepts an ID token signed with %s', async (_, algs, pinned) => {
  advertised = algs;
  signWith = 'ES256';

  const result = await logIn(pinned);

  expect(result.url).toContain('https://actual.example/openid-cb?token=');
});

it.each([
  ['ES256 is pinned', ['RS256', 'ES256'], 'ES256', 'RS256'],
  ['RS256 is picked from discovery', ['RS256', 'ES256'], undefined, 'ES256'],
])(
  'rejects an ID token signed with another algorithm when %s',
  async (_, algs, pinned, signed) => {
    advertised = algs;
    signWith = signed;
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const result = await logIn(pinned);

    expect(result).toEqual({ error: 'openid-grant-failed' });
    log.mockRestore();
  },
);
