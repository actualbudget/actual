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
import type {
  RelayedRequest,
  RelayedResponse,
} from '#types/server-fetch-relay';

const NULL_BODY_STATUSES = [101, 204, 205, 304];

// The address of the server in use, if it is relayed, and of each server that
// is being tried out, with null for one that is not relayed.
let savedServer: string | null = null;
const trials: Array<{ relayedServer: string | null }> = [];
let lastId = 0;
const pending = new Map<
  string,
  { resolve: (response: RelayedResponse) => void; reject: (e: Error) => void }
>();

function originOf(input: RequestInfo | URL) {
  try {
    return new URL(input instanceof Request ? input.url : String(input)).origin;
  } catch {
    return null;
  }
}

/** Relays requests to this server's origin from now on; null relays none. */
export function setRelayedServer(url: string | null) {
  savedServer = url;
}

function relayedServers() {
  return [savedServer, ...trials.map(trial => trial.relayedServer)].filter(
    server => server !== null,
  );
}

export function isRelayed(input: RequestInfo | URL) {
  const origin = originOf(input);
  return (
    origin !== null &&
    relayedServers().some(server => originOf(server) === origin)
  );
}

// Servers can share an origin, each at its own path.
function serverOf(url: string) {
  const [server] = relayedServers()
    .filter(server =>
      // As a URL, so that it is spelled the way the request's is.
      url.startsWith(new URL(server).href.replace(/\/+$/, '') + '/'),
    )
    .sort((a, b) => b.length - a.length);
  return server ?? new URL(url).origin;
}

/**
 * Starts trying out a server, which may come to replace the one in use.
 * Requests to it are relayed meanwhile if it is behind a login page, or if its
 * origin is relayed already. Those to the server in use go on as before. `end`
 * is to be called when the try is over, with whether the server is the one in
 * use now. Tries may overlap.
 */
export function tryRelayedServer(
  url: string | null,
  isBehindLoginPage: boolean,
) {
  const trial = {
    relayedServer:
      url !== null && (isBehindLoginPage || isRelayed(url)) ? url : null,
  };
  trials.push(trial);
  return {
    relayedServer: trial.relayedServer,
    end(isNowTheServer: boolean) {
      trials.splice(trials.indexOf(trial), 1);
      if (isNowTheServer) {
        savedServer = trial.relayedServer;
      }
    },
  };
}

function toBase64(body: BodyInit | ArrayBuffer) {
  if (typeof body === 'string') {
    return Buffer.from(body).toString('base64');
  }
  if (body instanceof ArrayBuffer) {
    return Buffer.from(body).toString('base64');
  }
  if (ArrayBuffer.isView(body)) {
    // A view over the same memory, not a copy of it.
    return Buffer.from(body.buffer, body.byteOffset, body.byteLength).toString(
      'base64',
    );
  }
  return new Response(body)
    .arrayBuffer()
    .then(buffer => Buffer.from(buffer).toString('base64'));
}

async function toRelayedRequest(
  id: string,
  request: Request,
  body: BodyInit | null | undefined,
): Promise<RelayedRequest> {
  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  return {
    id,
    serverUrl: serverOf(request.url),
    url: request.url,
    method: request.method,
    headers: Object.fromEntries(request.headers),
    body: hasBody
      ? await toBase64(body ?? (await request.arrayBuffer()))
      : undefined,
  };
}

// Not `throwIfAborted`, which iOS 15 lacks before 15.4.
function checkNotAborted(signal: AbortSignal) {
  if (signal.aborted) {
    throw new DOMException('The request was aborted', 'AbortError');
  }
}

// Apart, so that the encoded body is not held on to while waiting for the reply.
async function sendToClient(
  id: string,
  request: Request,
  body: BodyInit | null | undefined,
) {
  const relayedRequest = await toRelayedRequest(id, request, body);
  checkNotAborted(request.signal);
  connection.send('server-fetch-relay', relayedRequest);
}

export async function relayedFetch(
  input: RequestInfo | URL,
  options: RequestInit,
): Promise<Response> {
  // Only for its URL, method, headers and signal: the body is encoded from
  // what the caller passed, which saves copying it in and out of the request.
  const request = new Request(input, { ...options, body: undefined });
  checkNotAborted(request.signal);
  const id = String(++lastId);
  const onAbort = () => {
    pending
      .get(id)
      ?.reject(new DOMException('The request was aborted', 'AbortError'));
    connection.send('server-fetch-relay-abort', { id });
  };

  try {
    const reply = new Promise<RelayedResponse>((resolve, reject) => {
      pending.set(id, { resolve, reject });
    });
    // An abort while the body is still being encoded is reported from there.
    reply.catch(() => undefined);
    request.signal.addEventListener('abort', onAbort);
    await sendToClient(id, request, options.body);
    const { status, headers, body } = await reply;
    return new Response(
      NULL_BODY_STATUSES.includes(status) ? null : Buffer.from(body, 'base64'),
      { status, headers },
    );
  } finally {
    pending.delete(id);
    request.signal.removeEventListener('abort', onAbort);
  }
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
  if (response) {
    request?.resolve(response);
  } else {
    request?.reject(new TypeError('Failed to fetch'));
  }
}
