import { EventEmitter } from 'node:events';

import type { HandlerRequest } from '#platform/server/connection/index-types';

// oxlint-disable-next-line no-restricted-imports
import type * as Connection from './index.electron';

type IpcClient = Parameters<Parameters<typeof global.Actual.ipcConnect>[0]>[0];

// The backend's side of the IPC channel: messages it receives from the
// client, and a way to send messages back
let backend: EventEmitter;
let received: HandlerRequest[];
let connect: () => void;

async function loadConnection(): Promise<typeof Connection> {
  // The connection keeps its state in the module, so load a fresh copy
  vi.resetModules();
  // oxlint-disable-next-line no-restricted-imports
  return import('./index.electron');
}

beforeEach(() => {
  backend = new EventEmitter();
  received = [];

  const client: IpcClient = {
    on: backend.on.bind(backend),
    emit: (_name, data) => {
      received.push(data as HandlerRequest);
    },
  };
  vi.stubGlobal('Actual', {
    ipcConnect: (callback: (client: IpcClient) => void) => {
      connect = () => callback(client);
    },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('electron client connection', () => {
  it('queues requests until the backend connects', async () => {
    const connection = await loadConnection();
    const init = connection.init();
    const request = connection.send('get-budgets');

    expect(received).toEqual([]);

    connect();
    await init;

    expect(received).toEqual([
      expect.objectContaining({ name: 'get-budgets', catchErrors: false }),
    ]);

    backend.emit('message', {
      type: 'reply',
      id: received[0].id,
      result: [],
      mutated: false,
      undoTag: received[0].undoTag,
    });

    await expect(request).resolves.toEqual([]);
  });

  it('turns a Buffer sent over IPC into a Uint8Array', async () => {
    const connection = await loadConnection();
    const init = connection.init();
    connect();
    await init;

    const request = connection.send('get-budgets');
    backend.emit('message', {
      type: 'reply',
      id: received[0].id,
      result: { type: 'Buffer', data: [1, 2, 3] },
    });

    await expect(request).resolves.toEqual(new Uint8Array([1, 2, 3]));
  });

  it('rejects a request with the error the backend sends', async () => {
    const connection = await loadConnection();
    const init = connection.init();
    connect();
    await init;

    const request = connection.send('get-budgets');
    const error = { type: 'APIError', message: 'Unknown server method' };
    backend.emit('message', { type: 'error', id: received[0].id, error });

    await expect(request).rejects.toEqual(error);
  });

  it('passes pushed events to listeners until they stop listening', async () => {
    const connection = await loadConnection();
    const init = connection.init();
    connect();
    await init;

    const first = vi.fn();
    const second = vi.fn();
    const stopFirst = connection.listen('sync-event', first);
    connection.listen('sync-event', second);

    const event = { type: 'success', tables: ['transactions'] };
    backend.emit('message', { type: 'push', name: 'sync-event', args: event });
    stopFirst();
    backend.emit('message', { type: 'push', name: 'sync-event', args: event });

    expect(first).toHaveBeenCalledTimes(1);
    expect(first).toHaveBeenCalledWith(event);
    expect(second).toHaveBeenCalledTimes(2);
  });

  it('rejects pending and later requests once the backend fails to start', async () => {
    const connection = await loadConnection();
    const init = connection.init();
    connect();
    await init;

    const pending = connection.send('get-budgets');
    const failure = {
      type: 'app-init-failure',
      BackendInitFailure: true,
      message: 'Backend crashed',
    };
    backend.emit('message', failure);

    await expect(pending).rejects.toBe(failure);
    await expect(connection.send('get-budgets')).rejects.toBe(failure);
  });
});
