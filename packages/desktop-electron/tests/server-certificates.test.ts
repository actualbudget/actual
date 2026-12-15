import assert from 'node:assert/strict';
import { X509Certificate } from 'node:crypto';
import fs from 'node:fs';
import https from 'node:https';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import tls from 'node:tls';

import { generate } from 'selfsigned';
import { afterAll, beforeAll, beforeEach, test, vi } from 'vitest';

import {
  acceptTrustedServerCertificates,
  getRejectedServerCertificate,
  trustServerCertificate,
} from '../server-certificates';

type TestServer = {
  url: string;
  cert: string;
  fingerprint: string;
  server: https.Server;
};

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'actual-certs-'));
const trustedPath = path.join(directory, 'trusted.json');

let trustedServer: TestServer;
let otherServer: TestServer;

async function startServer(): Promise<TestServer> {
  const { private: key, cert } = await generate(
    // A certificate for localhost is also valid for 127.0.0.1.
    [{ name: 'commonName', value: 'localhost' }],
    { keySize: 2048 },
  );
  const server = https.createServer({ key, cert }, (_request, response) => {
    response.end('ok');
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `https://127.0.0.1:${port}`,
    cert,
    fingerprint: new X509Certificate(cert).fingerprint256,
    server,
  };
}

// Trusts the certificate the server presents, as the app does: only one that
// was refused can be trusted.
async function trustPresentedCertificate({ url, fingerprint }: TestServer) {
  assert.equal(
    await getRejectedServerCertificate(trustedPath, url),
    fingerprint,
  );
  trustServerCertificate(trustedPath, url, fingerprint);
}

// Stores a fingerprint the server does not present, which the app refuses to.
function pinFingerprint({ url }: TestServer, fingerprint: string) {
  fs.writeFileSync(
    trustedPath,
    JSON.stringify({ [new URL(url).host]: fingerprint }),
  );
}

async function fetchFails(url: string) {
  try {
    await fetch(url, { headers: { connection: 'close' } });
    return false;
  } catch {
    return true;
  }
}

beforeAll(async () => {
  [trustedServer, otherServer] = await Promise.all([
    startServer(),
    startServer(),
  ]);
  acceptTrustedServerCertificates(trustedPath);
});

beforeEach(() => {
  fs.rmSync(trustedPath, { force: true });
});

afterAll(() => {
  for (const { server } of [trustedServer, otherServer]) {
    server.close();
    server.closeAllConnections();
  }
  fs.rmSync(directory, { recursive: true, force: true });
});

test('reports the fingerprint of a certificate that is not trusted', async () => {
  assert.equal(
    await getRejectedServerCertificate(trustedPath, trustedServer.url),
    trustedServer.fingerprint,
  );
  assert.equal(await fetchFails(trustedServer.url), true);
});

test('reports nothing when there is no certificate to trust', async () => {
  const { port } = new URL(trustedServer.url);
  assert.equal(
    await getRejectedServerCertificate(trustedPath, `http://127.0.0.1:${port}`),
    null,
  );
  assert.equal(
    await getRejectedServerCertificate(trustedPath, 'invalid'),
    null,
  );
});

test('accepts a trusted certificate, for that server only', async () => {
  await trustPresentedCertificate(trustedServer);

  assert.equal(
    await getRejectedServerCertificate(trustedPath, trustedServer.url),
    null,
  );
  // Not kept alive, so that later tests connect (and check) anew.
  const response = await fetch(trustedServer.url, {
    headers: { connection: 'close' },
  });
  assert.equal(await response.text(), 'ok');

  assert.equal(
    await getRejectedServerCertificate(trustedPath, otherServer.url),
    otherServer.fingerprint,
  );
  assert.equal(await fetchFails(otherServer.url), true);
});

test('refuses a server whose certificate is not the trusted one', async () => {
  pinFingerprint(trustedServer, otherServer.fingerprint);

  assert.equal(
    await getRejectedServerCertificate(trustedPath, trustedServer.url),
    trustedServer.fingerprint,
  );
  assert.equal(await fetchFails(trustedServer.url), true);
});

test('only trusts the certificate an https server presented', async () => {
  await getRejectedServerCertificate(trustedPath, trustedServer.url);
  assert.throws(() =>
    trustServerCertificate(
      trustedPath,
      trustedServer.url,
      otherServer.fingerprint,
    ),
  );
  // A server that was never refused.
  assert.throws(() =>
    trustServerCertificate(
      trustedPath,
      'https://127.0.0.1:1',
      trustedServer.fingerprint,
    ),
  );
  assert.throws(() =>
    trustServerCertificate(
      trustedPath,
      'http://127.0.0.1',
      trustedServer.fingerprint,
    ),
  );
  assert.equal(fs.existsSync(trustedPath), false);
});

// Node gained setDefaultCACertificates in 22.19, later than the oldest version
// this repository supports.
test.skipIf(typeof tls.setDefaultCACertificates !== 'function')(
  'accepts a certificate that is trusted anyway instead of the trusted one',
  async () => {
    const defaultCertificates = tls.getCACertificates('default');
    tls.setDefaultCACertificates([...defaultCertificates, trustedServer.cert]);
    try {
      pinFingerprint(trustedServer, otherServer.fingerprint);

      assert.equal(
        await getRejectedServerCertificate(trustedPath, trustedServer.url),
        null,
      );
      assert.equal(await fetchFails(trustedServer.url), false);
    } finally {
      tls.setDefaultCACertificates(defaultCertificates);
    }
  },
);

test('trusts a certificate where the file cannot be replaced by a rename', async () => {
  const rename = vi.spyOn(fs, 'renameSync').mockImplementationOnce(() => {
    throw Object.assign(new Error('cross-device link'), { code: 'EXDEV' });
  });
  try {
    await trustPresentedCertificate(trustedServer);
  } finally {
    rename.mockRestore();
  }

  assert.equal(
    await getRejectedServerCertificate(trustedPath, trustedServer.url),
    null,
  );
  assert.equal(fs.existsSync(`${trustedPath}.tmp`), false);
});
