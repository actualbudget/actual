/**
 * Whether something other than Actual answers at the server's address, which
 * in practice is a login page put in front of the server (Authentik, Authelia,
 * Cloudflare Access, etc.). Only meaningful for a server on another origin,
 * after a request to it has failed.
 *
 * Actual's server lets any origin read its replies. A login page does not, so
 * its reply (or the redirect to it) fails the request just like an unreachable
 * server does. A `no-cors` request tells the two apart: it succeeds with an
 * unreadable ("opaque") reply whenever anything answers at all.
 *
 * ponytail: the web app is cross-origin isolated, which makes the browser
 * block that reply too unless the server opts in with a
 * `Cross-Origin-Resource-Policy` header, so callers must not ask there. It
 * works in the mobile apps, which are not isolated and are where a login page
 * cannot be passed.
 */
// How long finding out about a login page may hold up the error it explains.
const DETECTION_TIMEOUT_MS = 10_000;

export async function isServerBehindLoginPage(url: string) {
  // Not `AbortSignal.timeout`, which iOS 15 lacks.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DETECTION_TIMEOUT_MS);
  try {
    const response = await fetch(
      url.replace(/\/+$/, '') + '/account/needs-bootstrap',
      { mode: 'no-cors', cache: 'no-store', signal: controller.signal },
    );
    return response.type === 'opaque';
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
