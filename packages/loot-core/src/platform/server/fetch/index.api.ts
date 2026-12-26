export const fetch: typeof globalThis.fetch = (input, options) => {
  // Local budget work can block Node from noticing that the server closed an
  // idle socket. Even a JSON request can leave a stale socket for the next sync.
  const headers = new Headers(
    options?.headers ?? (input instanceof Request ? input.headers : undefined),
  );
  headers.set('Connection', 'close');
  return globalThis.fetch(input, { ...options, headers });
};
