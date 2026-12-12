import * as connection from '#platform/server/connection';
import type { RelayedRequest } from '#types/server-fetch-relay';

import {
  isRelayed,
  relayedFetch,
  setRelayedOrigin,
  settleRelayedFetch,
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
    setRelayedOrigin(null);
    vi.restoreAllMocks();
  });

  it('relays only the chosen origin', () => {
    expect(isRelayed('https://budget.example.org/sync')).toBe(false);

    setRelayedOrigin('https://budget.example.org/budget/');

    expect(isRelayed('https://budget.example.org/sync')).toBe(true);
    expect(isRelayed(new URL('https://budget.example.org/info'))).toBe(true);
    expect(isRelayed('https://other.example.org/sync')).toBe(false);
    expect(isRelayed('/relative')).toBe(false);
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

    await nextRelayedRequest();
    controller.abort();

    await expect(response).rejects.toThrow('aborted');
  });

  it('does not send a request that was aborted beforehand', async () => {
    await expect(
      relayedFetch('https://budget.example.org/sync', {
        signal: AbortSignal.abort(),
      }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(connection.send).not.toHaveBeenCalled();
  });
});
