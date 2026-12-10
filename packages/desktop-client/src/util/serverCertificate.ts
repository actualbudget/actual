import { registerPlugin } from '@capacitor/core';

type ServerCertificatePlugin = {
  getRejectedCertificate(options: {
    url: string;
  }): Promise<{ fingerprint?: string }>;
  trustCertificate(options: {
    url: string;
    fingerprint: string;
  }): Promise<void>;
};

// Implemented natively in the iOS and Android apps (packages/mobile-client),
// which are also what check certificates. The desktop app has its own
// implementation on `window.Actual`; in a browser there is neither.
const ServerCertificate =
  registerPlugin<ServerCertificatePlugin>('ServerCertificate');

/**
 * The SHA-256 fingerprint of the certificate the app refused when it last
 * tried to reach the server at `url`, or null if the connection did not fail
 * because of its certificate (or the app cannot tell).
 */
export async function getRejectedServerCertificate(url: string) {
  try {
    if (window.Actual.getRejectedServerCertificate) {
      return await window.Actual.getRejectedServerCertificate(url);
    }
    const result = await ServerCertificate.getRejectedCertificate({ url });
    return result.fingerprint ?? null;
  } catch {
    // In a browser there is nothing to ask.
    return null;
  }
}

/** Accepts that certificate, and only that one, for the server at `url`. */
export function trustServerCertificate(url: string, fingerprint: string) {
  if (window.Actual.trustServerCertificate) {
    return window.Actual.trustServerCertificate(url, fingerprint);
  }
  return ServerCertificate.trustCertificate({ url, fingerprint });
}
