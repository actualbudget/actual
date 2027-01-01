import * as sqlite from '#platform/server/sqlite';
import * as db from '#server/db';
import { runHandler } from '#server/mutators';

import { app } from './app';

beforeEach(async () => {
  await global.emptyDatabase()();
});

describe('notes-save', () => {
  it('finishes only once the storage has saved the note', async () => {
    let finishSaving: () => void = () => undefined;
    const flush = vi.spyOn(sqlite, 'flushSqliteStorage').mockImplementationOnce(
      () =>
        new Promise<void>(resolve => {
          finishSaving = resolve;
        }),
    );
    try {
      let isFinished = false;
      const saving = runHandler(app.handlers['notes-save'], {
        id: 'budget-2026-12',
        note: 'Written just before closing',
      }).then(() => {
        isFinished = true;
      });
      await vi.waitFor(() => expect(flush).toHaveBeenCalled());
      // In the database, and waiting for the storage to say it is saved
      expect(
        await db.first('SELECT note FROM notes WHERE id = ?', [
          'budget-2026-12',
        ]),
      ).toEqual({ note: 'Written just before closing' });
      expect(isFinished).toBe(false);

      finishSaving();
      await saving;
      expect(isFinished).toBe(true);
    } finally {
      flush.mockRestore();
    }
  });
});
