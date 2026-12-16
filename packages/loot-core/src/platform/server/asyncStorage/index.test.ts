import 'fake-indexeddb/auto';
import { closeDatabase } from '#platform/server/indexeddb';

import {
  getItem,
  multiGet,
  multiRemove,
  multiSet,
  removeItem,
  setItem,
} from './index';

describe('web async storage', () => {
  test('stores, reads and removes an item', async () => {
    await setItem('lastBudget', 'budget-1');
    expect(await getItem('lastBudget')).toBe('budget-1');

    await removeItem('lastBudget');
    expect(await getItem('lastBudget')).toBeUndefined();
  });

  test('reads, writes and removes several items at once', async () => {
    await multiSet([
      ['lastBudget', 'budget-2'],
      ['max-months', '3'],
    ]);
    expect(await multiGet(['lastBudget', 'max-months'])).toEqual({
      lastBudget: 'budget-2',
      'max-months': '3',
    });

    await multiRemove(['lastBudget', 'max-months']);
    expect(await multiGet(['lastBudget', 'max-months'])).toEqual({
      lastBudget: undefined,
      'max-months': undefined,
    });
  });

  test('saves several items in one go, and clears one that is undefined', async () => {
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

  test('reopens the database after it was closed', async () => {
    await setItem('lastBudget', 'budget-3');
    await closeDatabase();

    expect(await getItem('lastBudget')).toBe('budget-3');
  });
});
