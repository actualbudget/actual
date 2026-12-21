import { once } from 'node:events';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Worker } from 'node:worker_threads';

import { post, postBinary } from './post';

vi.hoisted(() => {
  vi.resetModules();
});
vi.unmock('#server/post');
// The test runner resolves #shared/platform to Electron by default.
// oxlint-disable-next-line no-restricted-imports
vi.mock('#shared/platform', () => import('../shared/platform.api'));
vi.mock(
  '#platform/server/fetch',
  // oxlint-disable-next-line no-restricted-imports
  () => import('../platform/server/fetch/index.api'),
);

it('closes the Node API sync socket before it can go stale between batches', async () => {
  const closed = vi.fn();
  const server = createServer((req, res) => {
    req.socket.once('close', closed);
    req.resume();
    res.end('ok');
  });
  server.keepAliveTimeout = 60_000;
  server.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const { port } = server.address() as AddressInfo;
    const url = `http://127.0.0.1:${port}/sync/sync`;

    for (const batch of [1, 2]) {
      await postBinary(url, new Uint8Array([batch]), {});
      await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(batch));
    }
  } finally {
    server.close();
    server.closeAllConnections();
  }
});

// Reproduces the reported failure: the server drops an idle connection while
// the client is busy with local work (e.g. adding thousands of transactions),
// and the next sync is sent on that dead connection.
describe('sync after uninterrupted local work', () => {
  // The server runs in its own thread so it can close idle connections while
  // this thread is blocked. It advertises the usual 5s keep-alive but closes
  // after 50ms, so the test does not have to block for 5s.
  const serverSource = `
    const { createServer } = require('node:http');
    const { parentPort } = require('node:worker_threads');
    const server = createServer((req, res) => {
      req.resume();
      req.on('end', () => {
        res.setHeader('Content-Type', 'application/json');
        res.end('{"status":"ok","data":{}}');
      });
      res.on('finish', () => setTimeout(() => req.socket.destroy(), 50));
    });
    server.listen(0, '127.0.0.1', () => parentPort.postMessage(server.address().port));
  `;
  let server: Worker;
  let baseUrl: string;

  beforeEach(async () => {
    server = new Worker(serverSource, { eval: true });
    const [port] = await once(server, 'message');
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterEach(() => server.terminate());

  // Local work that never yields, so Node cannot notice that the server
  // closed the connection. It starts from a file-system callback, as budget
  // work does; started from a timer, Node 24 notices the close in time.
  async function doUninterruptedLocalWork(ms: number) {
    await stat('.');
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  }

  it.each([
    [
      'a sync',
      () => postBinary(`${baseUrl}/sync/sync`, new Uint8Array([1]), {}),
    ],
    ['a JSON request', () => post(`${baseUrl}/sync/list-user-files`, {})],
  ])(
    'succeeds when the previous request was %s',
    async (_, previousRequest) => {
      await previousRequest();

      await doUninterruptedLocalWork(500);

      await expect(
        postBinary(`${baseUrl}/sync/sync`, new Uint8Array([2]), {}),
      ).resolves.toBeInstanceOf(Buffer);
    },
  );
});
