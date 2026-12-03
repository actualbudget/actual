import fs from 'fs';
import net from 'net';
import path from 'path';
import tls from 'tls';

// Server certificates the user chose to trust although this app does not, as
// the mobile apps do: each is accepted only for the host and port it was
// trusted for, and only while the server keeps presenting that certificate.

const PROBE_TIMEOUT_MS = 10_000;
const FINGERPRINT_PATTERN = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;

// The real one, which acceptTrustedServerCertificates replaces.
const connect = tls.connect;

type Endpoint = { host: string; port: number };

/** SHA-256 fingerprints ("AA:BB:…") by "host:port". */
type TrustedCertificates = Record<string, string>;

export function getTrustedCertificatesPath(dataDir: string) {
  return path.join(dataDir, 'trusted-server-certificates.json');
}

function normalizeHost(host: string) {
  // URL keeps the brackets of an IPv6 address, TLS options do not.
  return host.replace(/^\[|\]$/g, '').toLowerCase();
}

function toKey({ host, port }: Endpoint) {
  return `${normalizeHost(host)}:${port}`;
}

function parseHttpsUrl(url: string): Endpoint | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') {
      return null;
    }
    return {
      host: normalizeHost(parsed.hostname),
      port: parsed.port ? Number(parsed.port) : 443,
    };
  } catch {
    return null;
  }
}

function readTrustedCertificates(filePath: string): TrustedCertificates {
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    // Nothing was trusted yet, or the file is unreadable: trust nothing.
    return {};
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {};
  }
  const trusted: TrustedCertificates = {};
  for (const [key, fingerprint] of Object.entries(parsed)) {
    if (typeof fingerprint === 'string') {
      trusted[key] = fingerprint;
    }
  }
  return trusted;
}

function readExtraCa(certificatePath: string | undefined) {
  if (!certificatePath) {
    return undefined;
  }
  try {
    return [
      ...tls.getCACertificates('default'),
      fs.readFileSync(certificatePath, 'utf8'),
    ];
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
      const isAccepted =
        socket.authorized ||
        (fingerprint !== null &&
          readTrustedCertificates(filePath)[toKey(endpoint)] === fingerprint);
      finish(isAccepted ? null : fingerprint);
    });
  });
}

/** Accepts that certificate, and only that one, for the server at `url`. */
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
  if (
    typeof fingerprint !== 'string' ||
    !FINGERPRINT_PATTERN.test(fingerprint)
  ) {
    throw new Error('Not a SHA-256 certificate fingerprint');
  }

  const trusted = {
    ...readTrustedCertificates(filePath),
    [toKey(endpoint)]: fingerprint,
  };
  const temporaryPath = `${filePath}.tmp`;
  fs.writeFileSync(temporaryPath, JSON.stringify(trusted, null, 2));
  fs.renameSync(temporaryPath, filePath);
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
        // The check below replaces the usual one for this server.
        rejectUnauthorized: false,
        // A resumed session does not carry the certificate to check.
        session: undefined,
      },
      onSecureConnect,
    ]);

    // Refuse any other certificate before anything learns that the connection
    // is up, the same way Node refuses a certificate it does not trust.
    const emit = socket.emit.bind(socket);
    socket.emit = function (event: string | symbol, ...rest: unknown[]) {
      if (
        event === 'secureConnect' &&
        socket.getPeerX509Certificate()?.fingerprint256 !== fingerprint
      ) {
        socket.destroy(
          Object.assign(
            new Error(
              'The server presented a different certificate than the trusted one',
            ),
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
  const trusted = readTrustedCertificates(filePath);
  return trusted[toKey({ host, port: Number(port) || 443 })] ?? null;
}
