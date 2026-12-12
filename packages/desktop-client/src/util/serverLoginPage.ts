import { listen, send } from '@actual-app/core/platform/client/connection';
import * as Platform from '@actual-app/core/shared/platform';
import { registerPlugin } from '@capacitor/core';
import type { PluginListenerHandle } from '@capacitor/core';

type NativeRequest = {
  url: string;
  method: string;
  headers: Record<string, string>;
  /** base64 */
  body?: string;
};

type NativeResponse = {
  status: number;
  headers: Record<string, string>;
  /** base64 */
  body: string;
};

type ServerLoginPagePlugin = {
  /** Shows the page; resolves once it is closed, by the user or `close`. */
  open(options: { url: string }): Promise<void>;
  close(): Promise<void>;
  /** One request with the cookies of the sign-in; redirects not followed. */
  request(options: NativeRequest): Promise<NativeResponse>;
  addListener(
    event: 'pageLoaded',
    listener: () => void,
  ): Promise<PluginListenerHandle>;
};

// Implemented natively in the iOS and Android apps (packages/mobile-client).
const ServerLoginPage =
  registerPlugin<ServerLoginPagePlugin>('ServerLoginPage');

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
 * block that reply too, so this is always false there.
 */
export async function isServerBehindLoginPage(url: string) {
  // The native apps can make the request outside the web view. Any reply to
  // that means the web view's request was turned away, also when the reply is
  // Actual's: that is a login page the user is still signed in to.
  if (Platform.isNativeMobileApp) {
    try {
      await requestNeedsBootstrap(url);
      return true;
    } catch {
      return false;
    }
  }
  try {
    const response = await fetch(
      url.replace(/\/+$/, '') + '/account/needs-bootstrap',
      { mode: 'no-cors', cache: 'no-store' },
    );
    return response.type === 'opaque';
  } catch {
    return false;
  }
}

// Actual's server lets any origin read its replies and says so in each one. A
// reply without that header came from something in front of the server.
function isFromActual(response: NativeResponse) {
  return Object.keys(response.headers).some(
    name => name.toLowerCase() === 'access-control-allow-origin',
  );
}

function request(options: NativeRequest) {
  return ServerLoginPage.request({
    ...options,
    // The login page may tie the session to the browser that signed in.
    headers: { ...options.headers, 'User-Agent': navigator.userAgent },
  });
}

function requestNeedsBootstrap(serverUrl: string) {
  return request({
    url: serverUrl.replace(/\/+$/, '') + '/account/needs-bootstrap',
    method: 'GET',
    headers: {},
  });
}

async function isPastLoginPage(serverUrl: string) {
  try {
    return isFromActual(await requestNeedsBootstrap(serverUrl));
  } catch {
    return false;
  }
}

let signIn: Promise<boolean> | null = null;
// Set when the user closed the login page without signing in, so that the
// requests that keep failing do not keep bringing it back up.
let hasDeclinedSignIn = false;

/**
 * Shows the login page in front of the server, in the native mobile apps, for
 * the user to sign in to. It closes by itself once the server can be reached.
 * Resolves with whether it can.
 */
export function signInToServerLoginPage(serverUrl: string) {
  signIn ??= (async () => {
    const listener = await ServerLoginPage.addListener(
      'pageLoaded',
      async () => {
        if (await isPastLoginPage(serverUrl)) {
          void ServerLoginPage.close();
        }
      },
    );
    try {
      await ServerLoginPage.open({ url: serverUrl });
      const isSignedIn = await isPastLoginPage(serverUrl);
      hasDeclinedSignIn = !isSignedIn;
      return isSignedIn;
    } finally {
      void listener.remove();
      signIn = null;
    }
  })();
  return signIn;
}

/**
 * Carries out the backend's requests to a server behind a login page, which
 * only the native side of the mobile apps can get through (see the backend's
 * platform/server/fetch/relay.ts). When the login page starts answering again
 * because the sign-in ran out, the user is asked to sign in again.
 */
export function relayServerFetches() {
  listen('server-fetch-relay', async ({ id, ...options }) => {
    let response: NativeResponse | null = null;
    try {
      response = await request(options);
      if (!isFromActual(response) && !hasDeclinedSignIn) {
        const serverUrl = await send('get-server-url');
        if (
          await signInToServerLoginPage(
            serverUrl ?? new URL(options.url).origin,
          )
        ) {
          response = await request(options);
        }
      }
      if (!isFromActual(response)) {
        response = null;
      }
    } catch {
      response = null;
    }
    void send('settle-server-fetch-relay', { id, response });
  });
}
