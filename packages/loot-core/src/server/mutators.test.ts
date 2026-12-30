import * as sqlite from '#platform/server/sqlite';

import { getCurrentMutatorRequestId, runMutator } from './mutators';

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

describe('runMutator', () => {
  it('waits for the changes of a mutator to be saved before it starts the next', async () => {
    const steps: string[] = [];
    let finishSaving: () => void = () => undefined;
    const flush = vi.spyOn(sqlite, 'flushSqliteStorage').mockImplementationOnce(
      () =>
        new Promise<void>(resolve => {
          steps.push('saving');
          finishSaving = resolve;
        }),
    );
    try {
      const first = runMutator(
        async () => {
          steps.push('first');
        },
        { requestId: 'first' },
      );
      const second = runMutator(async () => {
        steps.push('second');
      });
      await vi.waitFor(() => expect(steps).toEqual(['first', 'saving']));
      // The first mutator is done with its changes: saving is not part of it
      expect(getCurrentMutatorRequestId()).toBeUndefined();

      finishSaving();
      await Promise.all([first, second]);
      expect(steps).toEqual(['first', 'saving', 'second']);
    } finally {
      flush.mockRestore();
    }
  });
});
