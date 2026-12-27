import * as connection from '#platform/server/connection';
import type { RelayedRequest } from '#types/server-fetch-relay';

import {
  isRelayed,
  relayedFetch,
  setRelayedServer,
  settleRelayedFetch,
  tryRelayedServer,
} from './relay';

vi.mock('#platform/server/connection');

function nextRelayedRequest() {
  return vi.waitFor(() => {
    const call = vi
      .mocked(connection.send)
      .mock.calls.find(([name]) => name === 'server-fetch-relay');
    expect(call).toBeDefined();
    return call![1] as RelayedRequest;
  });
}

describe('fetch relay', () => {
  beforeEach(() => {
    vi.spyOn(connection, 'send');
  });

  afterEach(() => {
    setRelayedServer(null);
    vi.restoreAllMocks();
  });

  it('relays only the chosen server', () => {
    expect(isRelayed('https://example.org/budget/sync')).toBe(false);

    setRelayedServer('https://example.org/budget/');

    expect(isRelayed('https://example.org/budget/sync')).toBe(true);
    expect(isRelayed(new URL('https://example.org/budget/info'))).toBe(true);
    expect(isRelayed('https://example.org/budget-2/sync')).toBe(false);
    expect(isRelayed('https://other.example.org/budget/sync')).toBe(false);
    expect(isRelayed('/relative')).toBe(false);
  });

  it('does not relay to a server because another on its origin is', () => {
    setRelayedServer('https://example.org:443');

    const trial = tryRelayedServer('https://example.org/open', false);
    expect(isRelayed('https://example.org/open/info')).toBe(false);
    expect(isRelayed('https://example.org/info')).toBe(true);
    expect(trial.relayedServer).toBe(null);

    trial.end(true);
    expect(isRelayed('https://example.org/open/info')).toBe(false);
    expect(isRelayed('https://example.org/info')).toBe(false);
  });

  it('keeps relaying to the server in use when it is set again', () => {
    setRelayedServer('https://example.org/budget');

    const trial = tryRelayedServer('https://example.org/budget', false);
    expect(trial.relayedServer).toBe('https://example.org/budget');
    trial.end(true);

    expect(isRelayed('https://example.org/budget/info')).toBe(true);
  });

  it('hands the request to the client and returns its reply', async () => {
    const response = relayedFetch('https://budget.example.org/sync/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/actual-sync', 'X-Token': 'abc' },
      body: new Uint8Array([0, 255, 10, 13]),
    });

    const request = await nextRelayedRequest();
    expect(request).toMatchObject({
      url: 'https://budget.example.org/sync/sync',
      method: 'POST',
      headers: { 'content-type': 'application/actual-sync', 'x-token': 'abc' },
      body: Buffer.from([0, 255, 10, 13]).toString('base64'),
    });

    settleRelayedFetch(request.id, {
      status: 200,
      headers: { 'Content-Type': 'application/actual-sync' },
      body: Buffer.from([1, 2, 254]).toString('base64'),
    });

    const res = await response;
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/actual-sync');
    expect([...new Uint8Array(await res.arrayBuffer())]).toEqual([1, 2, 254]);
  });

  it('fails like fetch does when the client could not get a reply', async () => {
    const response = relayedFetch('https://budget.example.org/info', {});

    const request = await nextRelayedRequest();
    expect(request.body).toBeUndefined();
    settleRelayedFetch(request.id, null);

    await expect(response).rejects.toThrow(TypeError);
  });

  it('stops waiting when the request is aborted', async () => {
    const controller = new AbortController();
    const response = relayedFetch('https://budget.example.org/info', {
      signal: controller.signal,
    });

    const { id } = await nextRelayedRequest();
    controller.abort();

    await expect(response).rejects.toThrow('aborted');
    expect(connection.send).toHaveBeenLastCalledWith(
      'server-fetch-relay-abort',
      { id },
    );
  });

  it('does not send a request that is aborted while its body is encoded', async () => {
    const controller = new AbortController();
    const response = relayedFetch('https://budget.example.org/sync', {
      method: 'POST',
      body: new Blob(['body']),
      signal: controller.signal,
    });

    controller.abort();

    await expect(response).rejects.toMatchObject({ name: 'AbortError' });
    expect(connection.send).not.toHaveBeenCalledWith(
      'server-fetch-relay',
      expect.anything(),
    );
  });

  it('does not send a request that was aborted beforehand', async () => {
    await expect(
      relayedFetch('https://budget.example.org/sync', {
        signal: AbortSignal.abort(),
      }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(connection.send).not.toHaveBeenCalled();
  });

  it('keeps relaying to a server saved by one of two overlapping tries', () => {
    const url = 'https://budget.example.org';
    const first = tryRelayedServer(url, true);
    const second = tryRelayedServer(url, true);
    expect(isRelayed(url)).toBe(true);

    second.end(true);
    first.end(false);

    expect(isRelayed(url)).toBe(true);
  });

  it('keeps relaying to the server in use while another is tried out', () => {
    const url = 'https://budget.example.org';
    const otherUrl = 'https://other.example.org';
    setRelayedServer(url);

    const other = tryRelayedServer(otherUrl, false);
    expect(isRelayed(url)).toBe(true);
    expect(isRelayed(otherUrl)).toBe(false);

    other.end(true);
    expect(isRelayed(url)).toBe(false);
  });

  it('tells the client which server each request is for', async () => {
    setRelayedServer('https://budget.example.org/actual');
    const other = tryRelayedServer('https://other.example.org/budget', true);

    const saved = relayedFetch('https://budget.example.org/actual/info', {});
    const request = await nextRelayedRequest();
    expect(request.serverUrl).toBe('https://budget.example.org/actual');
    settleRelayedFetch(request.id, null);
    await expect(saved).rejects.toThrow(TypeError);

    vi.mocked(connection.send).mockClear();
    const tried = relayedFetch('https://other.example.org/budget/info', {});
    const otherRequest = await nextRelayedRequest();
    expect(otherRequest.serverUrl).toBe('https://other.example.org/budget');
    settleRelayedFetch(otherRequest.id, null);
    await expect(tried).rejects.toThrow(TypeError);

    other.end(false);
  });

  it('tells servers at different paths of one origin apart', async () => {
    setRelayedServer('https://example.org/a');
    const trial = tryRelayedServer('https://example.org/b', true);

    const response = relayedFetch('https://example.org/a/info', {});
    const request = await nextRelayedRequest();
    expect(request.serverUrl).toBe('https://example.org/a');
    settleRelayedFetch(request.id, null);
    await expect(response).rejects.toThrow(TypeError);

    trial.end(false);
  });

  it('recognizes a server whose address is spelled differently', async () => {
    setRelayedServer('https://EXAMPLE.org:443/actual');

    const response = relayedFetch('https://EXAMPLE.org:443/actual/info', {});
    const request = await nextRelayedRequest();
    expect(request.serverUrl).toBe('https://EXAMPLE.org:443/actual');
    settleRelayedFetch(request.id, null);
    await expect(response).rejects.toThrow(TypeError);
  });

  it('relays to a server saved after a later try for no server ended', () => {
    const url = 'https://budget.example.org';
    const server = tryRelayedServer(url, true);
    const noServer = tryRelayedServer(null, false);

    noServer.end(true);
    server.end(true);

    expect(isRelayed(url)).toBe(true);
  });

  it('stops relaying when a try that did not work out ends', () => {
    const url = 'https://budget.example.org';
    const server = tryRelayedServer(url, true);
    expect(isRelayed(url)).toBe(true);

    server.end(false);

    expect(isRelayed(url)).toBe(false);
  });
});
