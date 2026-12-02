import { Capacitor, registerPlugin } from '@capacitor/core';

type ServerCertificatePlugin = {
  getRejectedCertificate(options: {
    url: string;
  }): Promise<{ fingerprint?: string } | undefined>;
  trustCertificate(options: {
    url: string;
    fingerprint: string;
  }): Promise<void>;
};

// Implemented natively in the iOS and Android apps (packages/mobile-client),
// which are also what check certificates. Nothing else registers the plugin.
const ServerCertificate =
  registerPlugin<ServerCertificatePlugin>('ServerCertificate');

function isServerCertificateSupported() {
  return Capacitor.isPluginAvailable('ServerCertificate');
}

/**
 * The SHA-256 fingerprint of the certificate the app refused when it last
 * tried to reach the server at `url`, or null if the connection did not fail
 * because of its certificate (or the app cannot tell).
 */
export async function getRejectedServerCertificate(url: string) {
  if (!isServerCertificateSupported() || !url.startsWith('https://')) {
    return null;
  }
  try {
    const result = await ServerCertificate.getRejectedCertificate({ url });
    return result?.fingerprint ?? null;
  } catch {
    return null;
  }
}

/** Accepts that certificate, and only that one, for the server at `url`. */
export function trustServerCertificate(url: string, fingerprint: string) {
  return ServerCertificate.trustCertificate({ url, fingerprint });
}
