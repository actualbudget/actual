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

type Server = { url: string; isRelayed: boolean };

// The server in use, and each one that is being tried out. No server is null.
let savedServer: Server | null = null;
const trials: Array<{ server: Server | null }> = [];
let lastId = 0;
const pending = new Map<
  string,
  { resolve: (response: RelayedResponse) => void; reject: (e: Error) => void }
>();

/** Sets the server in use, and whether requests to it are relayed. */
export function setRelayedServer(url: string | null, isRelayed = true) {
  savedServer = url === null ? null : { url, isRelayed };
}

// Spelled the way every URL is after parsing, and ending in one slash.
function normalize(url: string) {
  try {
    return new URL(url).href.replace(/\/*$/, '/');
  } catch {
    return null;
  }
}

// Servers can share an origin, each at its own path: the closest one counts.
function serverOf(input: RequestInfo | URL) {
  const url = normalize(input instanceof Request ? input.url : String(input));
  let closest: { server: Server; base: string } | null = null;
  for (const server of [savedServer, ...trials.map(trial => trial.server)]) {
    const base = server && normalize(server.url);
    if (
      base &&
      url?.startsWith(base) &&
      (!closest ||
        base.length > closest.base.length ||
        (base === closest.base && server.isRelayed))
    ) {
      closest = { server, base };
    }
  }
  return closest?.server;
}

export function isRelayed(input: RequestInfo | URL) {
  return serverOf(input)?.isRelayed ?? false;
}

/**
 * Starts trying out a server, which may come to replace the one in use.
 * Requests to it are relayed meanwhile if it is behind a login page, or if it
 * is relayed already. Those to the server in use go on as before. `end`
 * is to be called when the try is over, with whether the server is the one in
 * use now. Tries may overlap.
 */
export function tryRelayedServer(
  url: string | null,
  isBehindLoginPage: boolean,
) {
  const isAlreadyRelayed = [savedServer, ...trials.map(trial => trial.server)]
    .filter(server => server?.isRelayed)
    .some(server => server && url && normalize(server.url) === normalize(url));
  const trial = {
    server:
      url === null
        ? null
        : { url, isRelayed: isBehindLoginPage || isAlreadyRelayed },
  };
  trials.push(trial);
  return {
    relayedServer: trial.server?.isRelayed ? trial.server.url : null,
    end(isNowTheServer: boolean) {
      trials.splice(trials.indexOf(trial), 1);
      if (isNowTheServer) {
        savedServer = trial.server;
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
    serverUrl: serverOf(request)?.url ?? new URL(request.url).origin,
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
