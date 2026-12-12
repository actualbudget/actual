// Lets the client make the backend's requests to one server on its behalf.
//
// The native mobile apps use this for a sync server that sits behind a login
// page (forward auth: Authentik, Authelia, Cloudflare Access, etc.). A request
// from the web view cannot carry the login page's cookie to another origin,
// and the backend worker cannot reach the native side of the app. So the
// request is handed to the client, which makes it natively with the cookies
// of the in-app sign-in, and hands the reply back.
//
// Bodies cross as base64, which is also what the native bridge needs.
import * as connection from '#platform/server/connection';

export type RelayedRequest = {
  id: string;
  url: string;
  method: string;
  headers: Record<string, string>;
  /** base64 */
  body?: string;
};

export type RelayedResponse = {
  status: number;
  headers: Record<string, string>;
  /** base64 */
  body: string;
};

const NULL_BODY_STATUSES = [101, 204, 205, 304];

let relayedOrigin: string | null = null;
let lastId = 0;
const pending = new Map<
  string,
  { resolve: (response: RelayedResponse) => void; reject: (e: Error) => void }
>();

/** Relays requests to this origin from now on; null relays none. */
export function setRelayedOrigin(origin: string | null) {
  relayedOrigin = origin;
}

export function isRelayed(input: RequestInfo | URL) {
  if (relayedOrigin === null) {
    return false;
  }
  try {
    const url = input instanceof Request ? input.url : String(input);
    return new URL(url).origin === relayedOrigin;
  } catch {
    return false;
  }
}

export async function relayedFetch(
  input: RequestInfo | URL,
  options: RequestInit,
): Promise<Response> {
  const request = new Request(input, options);
  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  const body = hasBody
    ? Buffer.from(await request.arrayBuffer()).toString('base64')
    : undefined;
  const id = String(++lastId);

  let reply: RelayedResponse;
  try {
    reply = await new Promise<RelayedResponse>((resolve, reject) => {
      pending.set(id, { resolve, reject });
      // The native request is left to finish; only the caller stops waiting.
      request.signal.addEventListener('abort', () =>
        reject(new DOMException('The request was aborted', 'AbortError')),
      );
      connection.send('server-fetch-relay', {
        id,
        url: request.url,
        method: request.method,
        headers: Object.fromEntries(request.headers),
        body,
      });
    });
  } finally {
    pending.delete(id);
  }

  return new Response(
    NULL_BODY_STATUSES.includes(reply.status)
      ? null
      : Buffer.from(reply.body, 'base64'),
    { status: reply.status, headers: reply.headers },
  );
}

/**
 * Called with the client's reply to a relayed request. No response means the
 * request failed, which the caller sees the way it sees a failed `fetch`.
 */
export function settleRelayedFetch(
  id: string,
  response: RelayedResponse | null,
) {
  const request = pending.get(id);
  if (!request) {
    return;
  }
  if (response) {
    request.resolve(response);
  } else {
    request.reject(new TypeError('Failed to fetch'));
  }
}
