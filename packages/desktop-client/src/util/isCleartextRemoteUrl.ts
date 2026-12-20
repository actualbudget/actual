const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * Whether `url` would send data unencrypted over a network: plain http to
 * anything but this device itself.
 */
export function isCleartextRemoteUrl(url: string) {
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === 'http:' && !LOOPBACK_HOSTS.has(hostname.toLowerCase());
  } catch {
    return false;
  }
}
