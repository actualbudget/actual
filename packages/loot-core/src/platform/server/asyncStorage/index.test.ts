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

  test('reopens the database after it was closed', async () => {
    await setItem('lastBudget', 'budget-3');
    await closeDatabase();

    expect(await getItem('lastBudget')).toBe('budget-3');
  });
});
