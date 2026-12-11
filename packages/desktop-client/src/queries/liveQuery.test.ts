import * as connection from '@actual-app/core/platform/client/connection';
import { q } from '@actual-app/core/shared/query';
import type { QueryState } from '@actual-app/core/shared/query';
import { execTracer } from '@actual-app/core/shared/test-helpers';
import type { ServerEvents } from '@actual-app/core/types/server-events';

import { liveQuery } from './liveQuery';

type QueryResult = { data: unknown; dependencies: string[] };
type EventListener = Parameters<typeof connection.listen>[1];

let tracer = execTracer();

function wait(n: number) {
  return new Promise<string>(resolve =>
    setTimeout(() => resolve(`wait(${n})`), n),
  );
}

function isCountQuery({ selectExpressions }: QueryState) {
  if (selectExpressions.length !== 1) {
    return false;
  }
  const [select] = selectExpressions;
  return (
    typeof select === 'object' &&
    typeof select.result === 'object' &&
    select.result !== null &&
    '$count' in select.result &&
    select.result.$count === '*'
  );
}

const eventListeners = new Map<string, EventListener[]>();

function clearEventListeners() {
  eventListeners.clear();
}

function mockListen(name: string, listener: EventListener): () => void {
  eventListeners.set(name, [...(eventListeners.get(name) ?? []), listener]);

  return () => {
    eventListeners.set(
      name,
      (eventListeners.get(name) ?? []).filter(l => l !== listener),
    );
  };
}

function mockPublishEvent<K extends keyof ServerEvents>(
  name: K,
  args: ServerEvents[K],
) {
  eventListeners.get(name)?.forEach(listener => listener(args));
}

async function mockQuery(query: QueryState, delay?: number) {
  if (!isCountQuery(query)) {
    tracer.event('server-query');
  }
  if (delay) {
    await wait(delay);
  }
  return { data: query.selectExpressions, dependencies: ['transactions'] };
}

function mockServer({
  query = mockQuery,
  isOwnRequest = () => false,
}: {
  query?: (query: QueryState) => Promise<QueryResult>;
  isOwnRequest?: (id: string) => boolean;
}) {
  vi.spyOn(connection, 'send').mockImplementation(async (name, args) => {
    if (
      name !== 'query' ||
      typeof args !== 'object' ||
      !('selectExpressions' in args)
    ) {
      throw new Error(`Command not implemented: ${name}`);
    }
    return query(args);
  });
  vi.spyOn(connection, 'listen').mockImplementation(mockListen);
  vi.spyOn(connection, 'isOwnRequest').mockImplementation(isOwnRequest);
}

function clearMockServer() {
  clearEventListeners();
  vi.clearAllMocks();
}

function mockBasicServer(delay?: number) {
  mockServer({ query: query => mockQuery(query, delay) });
}

describe('liveQuery', () => {
  beforeEach(() => {
    tracer = execTracer();
    clearMockServer();
  });

  it(`runs and subscribes to a query`, async () => {
    mockBasicServer();
    tracer.start();

    const query = q('transactions').select('*');
    liveQuery(query, { onData: data => tracer.event('data', data) });

    await tracer.expect('server-query');
    await tracer.expect('data', ['*']);

    // Simulate a sync event
    mockPublishEvent('sync-event', {
      type: 'success',
      tables: ['transactions'],
    });

    await tracer.expect('server-query');
    await tracer.expect('data', ['*']);
  });

  it(`runs but ignores applied events (onlySync: true)`, async () => {
    mockBasicServer();
    tracer.start();

    const query = q('transactions').select('*');
    liveQuery(query, {
      onData: data => tracer.event('data', data),
      options: { onlySync: true },
    });

    await tracer.expect('server-query');
    await tracer.expect('data', ['*']);

    // Simulate a sync event
    mockPublishEvent('sync-event', {
      type: 'applied',
      tables: ['transactions'],
    });

    const p = Promise.race([tracer.wait('server-query'), wait(100)]);
    expect(await p).toEqual('wait(100)');
  });

  it('refetches applied events from another tab (onlySync: true)', async () => {
    mockBasicServer();
    tracer.start();

    const query = q('transactions').select('*');

    liveQuery(query, {
      onData: data => tracer.event('data', data),
      options: { onlySync: true },
    });

    await tracer.expect('server-query');
    await tracer.expect('data', ['*']);

    // Simulate a transaction edit originating in another tab.
    mockPublishEvent('sync-event', {
      type: 'applied',
      tables: ['transactions'],
      requestId: 'other-tab-request',
    });

    await tracer.expect('server-query');
    await tracer.expect('data', ['*']);
  });

  it('ignores applied events from the same tab (onlySync: true)', async () => {
    mockServer({
      isOwnRequest: id => id === 'own-tab-request',
    });

    tracer.start();

    const query = q('transactions').select('*');

    liveQuery(query, {
      onData: data => tracer.event('data', data),
      options: { onlySync: true },
    });

    await tracer.expect('server-query');
    await tracer.expect('data', ['*']);

    mockPublishEvent('sync-event', {
      type: 'applied',
      tables: ['transactions'],
      requestId: 'own-tab-request',
    });

    const p = Promise.race([tracer.wait('server-query'), wait(100)]);
    expect(await p).toEqual('wait(100)');
  });

  it(`runs and updates with sync events (onlySync: true)`, async () => {
    mockBasicServer();
    tracer.start();

    const query = q('transactions').select('*');
    liveQuery(query, {
      onData: data => tracer.event('data', data),
      options: { onlySync: true },
    });

    await tracer.expect('server-query');
    await tracer.expect('data', ['*']);

    // Simulate a sync event
    mockPublishEvent('sync-event', {
      type: 'success',
      tables: ['transactions'],
    });

    await tracer.expect('server-query');
    await tracer.expect('data', ['*']);
  });

  it(`cancels existing requests`, async () => {
    let requestId = 0;
    mockServer({
      query: async query => {
        if (!isCountQuery(query)) {
          requestId++;
        }
        await wait(500);
        return { data: requestId, dependencies: ['transactions'] };
      },
    });

    tracer.start();
    const query = q('transactions').select('*');
    const lq = liveQuery(query, {
      onData: data => tracer.event('data', data),
      options: { onlySync: true },
    });

    // Users should never call `run` manually but we'll do it to
    // test

    void lq.run();
    await wait(0);
    void lq.run();
    await wait(0);
    void lq.run();
    await wait(0);
    void lq.run();
    await wait(0);
    void lq.run();

    // Wait for the same delay the server has
    await wait(500);
    // Data should only be returned once
    await tracer.expect('data', 6);
  });

  it(`cancels requests when server pushes`, async () => {
    mockBasicServer();
    tracer.start();

    const query = q('transactions').select('*');

    liveQuery(query, {
      onData: data => tracer.event('data', data),
      options: { onlySync: true },
    });

    // Simulate a sync event
    // Send a push in the middle of the query running for the first run
    mockPublishEvent('sync-event', {
      type: 'success',
      tables: ['transactions'],
    });

    // The first request should get handled, but there should be no
    // `data` event
    await tracer.expect('server-query');

    // The live query simply reruns the query, ignoring the first result
    await tracer.expect('server-query');

    // And we have data!
    await tracer.expect('data', ['*']);
  });

  it(`reruns if data changes in the middle of *any* request`, async () => {
    mockBasicServer(500);
    tracer.start();

    const query = q('transactions').select('*');

    liveQuery(query, {
      onData: data => tracer.event('data', data),
      options: { onlySync: true },
    });

    await tracer.expect('server-query');
    await tracer.expect('data', ['*']);

    // Simulate a sync event
    // Send two pushes in a row
    mockPublishEvent('sync-event', {
      type: 'success',
      tables: ['transactions'],
    });
    mockPublishEvent('sync-event', {
      type: 'success',
      tables: ['transactions'],
    });

    // Two requests will be made to the server, but the first one
    // should be ignored and we only get one data back
    await tracer.expect('server-query');
    await tracer.expect('server-query');
    await tracer.expect('data', ['*']);
  });

  it(`unsubscribes correctly`, () => async (done: () => void) => {
    mockBasicServer();
    tracer.start();

    const query = q('transactions').select('*');

    const lq = liveQuery(query, {
      onData: data => tracer.event('data', data),
    });

    await tracer.expect('server-query');
    await tracer.expect('data', ['*']);
    lq.unsubscribe();

    // Simulate a sync event
    mockPublishEvent('sync-event', {
      type: 'success',
      tables: ['transactions'],
    });

    // Wait a bit and make sure nothing comes through
    const p = Promise.race([tracer.expect('server-query'), wait(100)]);

    await expect(p).resolves.toEqual('wait(100)');
    done();
  });
});
