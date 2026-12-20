const SCHEME = /^https?:\/\//i;

/**
 * Turns what the user typed into a server address: adds `https://` when no
 * scheme is given, and lower-cases the scheme, so `Https://example.com` (as
 * typed on a phone that capitalises the first letter) is not prefixed again.
 */
export function normalizeServerUrl(url: string): string {
  const trimmed = url.trim();
  if (SCHEME.test(trimmed)) {
    return trimmed.replace(SCHEME, scheme => scheme.toLowerCase());
  }
  return 'https://' + trimmed;
}
