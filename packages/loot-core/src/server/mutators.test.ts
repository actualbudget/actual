import { getCurrentMutatorRequestId, runHandler, runMutator } from './mutators';

describe('getCurrentMutatorRequestId', () => {
  it('returns undefined when no mutator is running', () => {
    expect(getCurrentMutatorRequestId()).toBeUndefined();
  });

  it('preserves the request ID while a mutator is running', async () => {
    await runMutator(
      async () => {
        expect(getCurrentMutatorRequestId()).toBe('edit-from-tab-a');

        await Promise.resolve();

        expect(getCurrentMutatorRequestId()).toBe('edit-from-tab-a');
      },
      { requestId: 'edit-from-tab-a' },
    );

    expect(getCurrentMutatorRequestId()).toBeUndefined();
  });
});

describe('closing a budget', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  async function closeDuring(name: string) {
    let finish: () => void = () => undefined;
    const running = runHandler(
      () => new Promise<void>(resolve => (finish = resolve)),
      undefined,
      { name },
    );
    const close = vi.fn(async () => 'ok');
    const closing = runHandler(close, undefined, { name: 'close-budget' });
    await vi.advanceTimersByTimeAsync(1_000);
    const hasClosed = close.mock.calls.length > 0;

    finish();
    await vi.advanceTimersByTimeAsync(1_000);
    await Promise.all([running, closing]);
    return hasClosed;
  }

  it('waits for the requests that are running', async () => {
    expect(await closeDuring('transactions-batch-update')).toBe(false);
  });

  it('does not wait for a server to list its files', async () => {
    expect(await closeDuring('get-remote-files')).toBe(true);
  });
});
