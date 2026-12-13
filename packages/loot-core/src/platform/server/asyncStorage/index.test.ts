import 'fake-indexeddb/auto';
import { openDatabase } from '#platform/server/indexeddb';

import { getItem, multiGet, multiSet, setItem } from './index';

describe('asyncStorage multiSet', () => {
  beforeAll(async () => {
    await openDatabase();
  });

  it('saves all of the values, and clears one that is undefined', async () => {
    await setItem('server-fetch-relay-origin', 'https://old.example.org');

    await multiSet([
      ['server-url', 'https://budget.example.org'],
      ['server-fetch-relay-origin', undefined],
      ['did-bootstrap', true],
    ]);

    expect(
      await multiGet(['server-url', 'server-fetch-relay-origin'] as const),
    ).toEqual({
      'server-url': 'https://budget.example.org',
      'server-fetch-relay-origin': undefined,
    });
    expect(await getItem('did-bootstrap')).toBe(true);
  });
});
