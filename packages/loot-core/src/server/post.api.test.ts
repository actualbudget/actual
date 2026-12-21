import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

import { postBinary } from './post';

vi.hoisted(() => {
  vi.resetModules();
});
vi.unmock('#server/post');
vi.mock('#shared/platform', () => ({ isBrowser: false, isElectron: false }));
vi.mock('#platform/server/fetch', () => ({ fetch: globalThis.fetch }));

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
