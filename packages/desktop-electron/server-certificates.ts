import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import tls from 'node:tls';

import { readCaCertificatesWith } from './certificates';
import { hasErrorCode } from './error-code';

// Server certificates the user chose to trust although this app does not, as
// the mobile apps do: each is accepted only for the host and port it was
// trusted for, and only while the server keeps presenting that certificate.

const PROBE_TIMEOUT_MS = 10_000;

// The real one, which acceptTrustedServerCertificates replaces.
const connect = tls.connect;

type Endpoint = { host: string; port: number };

/** SHA-256 fingerprints ("AA:BB:…") by "host:port". */
type TrustedCertificates = Record<string, string>;

// The certificate last refused for each "host:port". Only that one can be
// trusted, as in the mobile apps, so a fingerprint the server never presented
// cannot be pinned.
const rejectedFingerprints = new Map<string, string>();

export function getTrustedCertificatesPath() {
  const dataDir = process.env.ACTUAL_DATA_DIR;
  if (!dataDir) {
    throw new Error('ACTUAL_DATA_DIR is not set');
  }
  return path.join(dataDir, 'trusted-server-certificates.json');
}

function toEndpoint(host: string, port: unknown): Endpoint {
  return {
    // URL keeps the brackets of an IPv6 address, TLS options do not.
    host: host.replace(/^\[|\]$/g, '').toLowerCase(),
    port: Number(port) || 443,
  };
}

function toKey({ host, port }: Endpoint) {
  return `${host}:${port}`;
}

function parseHttpsUrl(url: string): Endpoint | null {
  try {
    const { protocol, hostname, port } = new URL(url);
    return protocol === 'https:' ? toEndpoint(hostname, port) : null;
  } catch {
    return null;
  }
}

function readTrustedCertificates(filePath: string): TrustedCertificates {
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return Object.fromEntries(
      Object.entries(parsed ?? {}).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string',
      ),
    );
  } catch {
    // Nothing was trusted yet, or the file is unreadable: trust nothing.
    return {};
  }
}

function readExtraCa(certificatePath: string | undefined) {
  if (!certificatePath) {
    return undefined;
  }
  try {
    return readCaCertificatesWith(certificatePath);
  } catch {
    return undefined;
  }
}

/**
 * The SHA-256 fingerprint of the certificate of the server at `url` if the
 * backend refuses it, or null if it is accepted (or the server cannot be
 * reached over HTTPS at all).
 *
 * `selfSignedCertificatePath` is the certificate file the user may have
 * selected, which the backend trusts as well (see certificates.ts).
 */
export function getRejectedServerCertificate(
  filePath: string,
  url: string,
  selfSignedCertificatePath?: string,
): Promise<string | null> {
  const endpoint = parseHttpsUrl(url);
  if (!endpoint) {
    return Promise.resolve(null);
  }

  return new Promise(resolve => {
    const socket = connect({
      host: endpoint.host,
      port: endpoint.port,
      // SNI must not be an IP address.
      servername: net.isIP(endpoint.host) ? undefined : endpoint.host,
      ca: readExtraCa(selfSignedCertificatePath),
      // The certificate is only read here, never used: no data is sent.
      rejectUnauthorized: false,
    });

    function finish(fingerprint: string | null) {
      socket.destroy();
      resolve(fingerprint);
    }

    socket.setTimeout(PROBE_TIMEOUT_MS, () => finish(null));
    socket.once('error', () => finish(null));
    socket.once('secureConnect', () => {
      const fingerprint =
        socket.getPeerX509Certificate()?.fingerprint256 ?? null;
      const key = toKey(endpoint);
      const isAccepted =
        socket.authorized ||
        readTrustedCertificates(filePath)[key] === fingerprint;
      if (!isAccepted && fingerprint) {
        rejectedFingerprints.set(key, fingerprint);
      }
      finish(isAccepted ? null : fingerprint);
    });
  });
}

/**
 * Accepts that certificate, and only that one, for the server at `url`. It has
 * to be the one getRejectedServerCertificate last refused for that server.
 */
export function trustServerCertificate(
  filePath: string,
  url: string,
  fingerprint: string,
) {
  const endpoint = parseHttpsUrl(url);
  if (!endpoint) {
    throw new Error(
      'Only the certificate of an https:// server can be trusted',
    );
  }
  const key = toKey(endpoint);
  const rejectedFingerprint = rejectedFingerprints.get(key);
  if (!rejectedFingerprint || rejectedFingerprint !== fingerprint) {
    throw new Error('Not the certificate this server presented');
  }

  const trusted = {
    ...readTrustedCertificates(filePath),
    [key]: fingerprint,
  };
  const contents = JSON.stringify(trusted, null, 2);
  const temporaryPath = `${filePath}.tmp`;
  fs.writeFileSync(temporaryPath, contents);
  try {
    fs.renameSync(temporaryPath, filePath);
  } catch (error) {
    fs.rmSync(temporaryPath, { force: true });
    if (!hasErrorCode(error, 'EXDEV')) {
      throw error;
    }
    // Sandboxed installs (e.g. the Microsoft Store package) virtualise the
    // app data folder, so renaming into it fails as a cross-device move.
    // Write in place instead: a file cut short by a crash is unreadable, which
    // trusts nothing until the user trusts the certificate again.
    fs.writeFileSync(filePath, contents);
  }
}

/**
 * Makes every TLS connection of this process accept the certificates the user
 * trusted. Used by the backend process, whose `fetch` offers no way to check
 * certificates per request.
 *
 * The list is read on each new connection, so a certificate trusted while the
 * backend is running takes effect right away.
 */
export function acceptTrustedServerCertificates(filePath: string) {
  tls.connect = function (...args: unknown[]) {
    const [options, onSecureConnect] = args;
    const fingerprint = getTrustedFingerprint(filePath, options);
    if (!fingerprint) {
      return Reflect.apply(connect, this, args);
    }

    const socket: tls.TLSSocket = Reflect.apply(connect, this, [
      {
        ...(options as tls.ConnectionOptions),
        // The check below stands in for the usual one for this server.
        rejectUnauthorized: false,
        // A resumed session does not carry the certificate to check.
        session: undefined,
      },
      onSecureConnect,
    ]);

    // Refuse a certificate that is neither trusted the usual way (the server
    // may have replaced its self-signed one with a proper one) nor the one the
    // user trusted, before anything learns that the connection is up, the
    // same way Node refuses a certificate it does not trust.
    const emit = socket.emit.bind(socket);
    socket.emit = function (event: string | symbol, ...rest: unknown[]) {
      if (
        event === 'secureConnect' &&
        !socket.authorized &&
        socket.getPeerX509Certificate()?.fingerprint256 !== fingerprint
      ) {
        socket.destroy(
          Object.assign(
            new Error('The server presented a certificate that is not trusted'),
            { code: 'CERT_UNTRUSTED' },
          ),
        );
        return false;
      }
      return emit(event, ...rest);
    };

    return socket;
  };
}

function getTrustedFingerprint(filePath: string, options: unknown) {
  if (!options || typeof options !== 'object') {
    return null;
  }
  const { host, port } = options as { host?: unknown; port?: unknown };
  if (typeof host !== 'string' || !host) {
    return null;
  }
  return (
    readTrustedCertificates(filePath)[toKey(toEndpoint(host, port))] ?? null
  );
}
