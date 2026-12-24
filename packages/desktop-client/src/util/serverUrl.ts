// Matches a scheme the user typed, in any case. iOS capitalises the first
// letter of input fields, so `Https://` is common.
const HTTP_SCHEME = /^https?:\/\//i;

/**
 * Turn what the user typed into a server URL we can connect to: trim
 * surrounding whitespace and, when no scheme was given, default to https.
 * A scheme typed with the wrong case is lowercased rather than prefixed a
 * second time.
 */
export function normalizeServerUrl(url: string): string {
  const trimmed = url.trim();

  if (!trimmed) {
    return '';
  }

  if (HTTP_SCHEME.test(trimmed)) {
    return trimmed.replace(HTTP_SCHEME, scheme => scheme.toLowerCase());
  }

  return `https://${trimmed}`;
}

/**
 * Whether two server URLs lead to the same server: the case of the host, a
 * default port and trailing slashes make no difference.
 */
export function isSameServerUrl(a: string | null, b: string | null): boolean {
  const [first, second] = [a, b].map(url => {
    try {
      return new URL(url ?? '').href.replace(/\/+$/, '');
    } catch {
      return null;
    }
  });

  return first !== null && first === second;
}
