import { updateVersion } from './update';

describe('updateVersion', () => {
  it('throws when no budget database is open', async () => {
    await expect(updateVersion()).rejects.toThrow(
      'Cannot run migrations: no budget database is open',
    );
  });
});
