import { describe, expect, it, vi } from 'vitest';

import * as asyncStorage from '#platform/server/asyncStorage';
import { handlers } from '#server/main';

describe('global prefs', () => {
  it('removes the stored sync server config on reset', async () => {
    await handlers['reset-global-prefs'](['syncServerConfig']);

    expect(vi.mocked(asyncStorage.multiRemove)).toHaveBeenCalledWith([
      'syncServerConfig',
    ]);
  });
});
