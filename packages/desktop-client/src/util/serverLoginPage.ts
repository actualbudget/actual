import { listen, send } from '@actual-app/core/platform/client/connection';
import * as Platform from '@actual-app/core/shared/platform';
import type {
  RelayedRequest,
  RelayedResponse,
} from '@actual-app/core/types/server-fetch-relay';
import { registerPlugin } from '@capacitor/core';
import type { PluginListenerHandle } from '@capacitor/core';

type NativeRequest = Omit<RelayedRequest, 'id' | 'serverUrl'>;

type ServerLoginPagePlugin = {
  /** Shows the page; resolves once it is closed, by the user or `close`. */
  open(options: { url: string }): Promise<void>;
  close(): Promise<void>;
  /** One request with the cookies of the sign-in; redirects not followed. */
  request(options: NativeRequest & { id?: string }): Promise<RelayedResponse>;
  /** Stops the request made with this id, if it is still going. */
  cancel(options: { id: string }): Promise<void>;
  addListener(
    event: 'pageLoaded',
    listener: () => void,
  ): Promise<PluginListenerHandle>;
};

// Implemented natively in the iOS and Android apps (packages/mobile-client).
const ServerLoginPage =
  registerPlugin<ServerLoginPagePlugin>('ServerLoginPage');

// How long finding out whether a login page is in the way may hold things up.
const DETECTION_TIMEOUT_MS = 10_000;

function withoutTrailingSlash(url: string) {
  return url.replace(/\/+$/, '');
}

function needsBootstrapUrl(serverUrl: string) {
  return withoutTrailingSlash(serverUrl) + '/account/needs-bootstrap';
}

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
 */
export function isServerBehindLoginPage(url: string) {
  // The native apps can make the request outside the web view. Any reply to
  // that means the web view's request was turned away, also when the reply is
  // Actual's: that is a login page the user is still signed in to.
  if (Platform.isNativeMobileApp) {
    return isTrueInTime(
      requestNeedsBootstrap(url).then(response => !isGatewayError(response)),
    );
  }
  // Not `AbortSignal.timeout`, which iOS 15 lacks.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DETECTION_TIMEOUT_MS);
  return fetch(needsBootstrapUrl(url), {
    mode: 'no-cors',
    cache: 'no-store',
    signal: controller.signal,
  })
    .then(
      response => response.type === 'opaque',
      () => false,
    )
    .finally(() => clearTimeout(timer));
}

// Actual's server lets any origin read its replies and says so in each one. A
// reply without that header came from something in front of the server.
//
// ponytail: a login page that adds this header to its own replies passes for
// Actual. Check the reply's content too if one turns up.
function isFromActual(response: RelayedResponse) {
  return Object.keys(response.headers).some(
    name => name.toLowerCase() === 'access-control-allow-origin',
  );
}

/** False as well when it fails or takes too long. */
function isTrueInTime(check: Promise<boolean>) {
  return new Promise<boolean>(resolve => {
    const timer = setTimeout(() => resolve(false), DETECTION_TIMEOUT_MS);
    void check
      .catch(() => false)
      .then(result => {
        clearTimeout(timer);
        resolve(result);
      });
  });
}

// A proxy that cannot reach Actual says so itself, which is not a login page.
function isGatewayError({ status }: RelayedResponse) {
  return status >= 500;
}

// Whether Actual cannot have acted on a request that got this reply, so that
// it can be made again. Anything but a clear refusal may have come after.
function canRepeat({ method }: NativeRequest, { status }: RelayedResponse) {
  return (
    method === 'GET' ||
    method === 'HEAD' ||
    (status >= 300 && status < 400) ||
    status === 401 ||
    status === 403
  );
}

function request(options: NativeRequest & { id?: string }) {
  return ServerLoginPage.request({
    ...options,
    // The login page may tie the session to the browser that signed in.
    headers: { ...options.headers, 'User-Agent': navigator.userAgent },
  });
}

function requestNeedsBootstrap(serverUrl: string) {
  return request({
    url: needsBootstrapUrl(serverUrl),
    method: 'GET',
    headers: {},
  });
}

function isPastLoginPage(serverUrl: string) {
  return isTrueInTime(requestNeedsBootstrap(serverUrl).then(isFromActual));
}

let signIn: { serverUrl: string; result: Promise<boolean> } | null = null;
// The servers whose login page the user closed without signing in, so that
// the requests that keep failing do not keep bringing it back up.
const declinedServers = new Set<string>();

async function showLoginPage(serverUrl: string) {
  let isSignedIn = false;
  let isOpen = true;
  const listener = await ServerLoginPage.addListener('pageLoaded', async () => {
    // A check that ends after its page closed must not close a later one.
    if ((await isPastLoginPage(serverUrl)) && isOpen) {
      isSignedIn = true;
      void ServerLoginPage.close();
    }
  });
  try {
    await ServerLoginPage.open({ url: needsBootstrapUrl(serverUrl) });
    isOpen = false;
    // Closed by the user: the last page may not have been checked yet.
    isSignedIn ||= await isPastLoginPage(serverUrl);
    if (isSignedIn) {
      declinedServers.delete(serverUrl);
    } else {
      declinedServers.add(serverUrl);
    }
    return isSignedIn;
  } finally {
    isOpen = false;
    void listener.remove();
  }
}

/**
 * Shows the login page in front of the server, in the native mobile apps, for
 * the user to sign in to. It closes by itself once the server can be reached.
 * Resolves with whether it can. The signal keeps a page that has to wait its
 * turn from being shown.
 */
export async function signInToServerLoginPage(
  url: string,
  signal?: AbortSignal,
) {
  const serverUrl = withoutTrailingSlash(url);
  // One page shows at a time, and signing in to one server says nothing about
  // another.
  while (signIn && signIn.serverUrl !== serverUrl) {
    await signIn.result.catch(() => false);
  }
  if (signal?.aborted) {
    return false;
  }
  signIn ??= {
    serverUrl,
    result: showLoginPage(serverUrl).finally(() => {
      signIn = null;
    }),
  };
  return signIn.result;
}

// When the login page answers instead of Actual, the sign-in has run out: the
// user is asked to sign in again and the request is made once more, if it is
// certain that it did not get through the first time.
async function requestPastLoginPage(
  { serverUrl, ...options }: RelayedRequest,
  signal: AbortSignal,
) {
  let response = await request(options);
  if (
    !isFromActual(response) &&
    !isGatewayError(response) &&
    !signal.aborted &&
    !declinedServers.has(withoutTrailingSlash(serverUrl)) &&
    (await signInToServerLoginPage(serverUrl, signal)) &&
    !signal.aborted &&
    canRepeat(options, response)
  ) {
    response = await request(options);
  }
  return isFromActual(response) ? response : null;
}

/**
 * Carries out the backend's requests to a server behind a login page, which
 * only the native side of the mobile apps can get through (see the backend's
 * platform/server/fetch/relay.ts).
 */
export function relayServerFetches() {
  const controllers = new Map<string, AbortController>();

  listen('server-fetch-relay', async relayedRequest => {
    const { id } = relayedRequest;
    const controller = new AbortController();
    controllers.set(id, controller);
    const response = await requestPastLoginPage(
      relayedRequest,
      controller.signal,
    ).catch(() => null);
    controllers.delete(id);
    void send('settle-server-fetch-relay', { id, response });
  });

  listen('server-fetch-relay-abort', ({ id }) => {
    const controller = controllers.get(id);
    if (controller) {
      controller.abort();
      void ServerLoginPage.cancel({ id });
    }
  });
}
