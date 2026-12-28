import { getMapping, loadMappings } from './mappings';

import * as db from './index';

beforeEach(global.emptyDatabase());

describe('mappings', () => {
  it('loads the category and payee mappings from the database', async () => {
    await db.insert('category_mapping', { id: 'cat1', transferId: 'cat2' });
    await db.insert('payee_mapping', { id: 'payee1', targetId: 'payee2' });

    await loadMappings();

    expect(getMapping('cat1')).toBe('cat2');
    expect(getMapping('payee1')).toBe('payee2');
    expect(getMapping('unknown')).toBe(null);
  });

  it('follows mapping changes after loading', async () => {
    await loadMappings();

    await db.insert('category_mapping', { id: 'cat1', transferId: 'cat1' });
    await db.insert('payee_mapping', { id: 'payee1', targetId: 'payee1' });
    expect(getMapping('cat1')).toBe('cat1');
    expect(getMapping('payee1')).toBe('payee1');

    await db.update('category_mapping', { id: 'cat1', transferId: 'cat2' });
    await db.update('payee_mapping', { id: 'payee1', targetId: 'payee2' });
    expect(getMapping('cat1')).toBe('cat2');
    expect(getMapping('payee1')).toBe('payee2');
  });

  it('drops a mapping that no longer has a target', async () => {
    await db.insert('payee_mapping', { id: 'payee1', targetId: 'payee2' });
    await loadMappings();

    await db.update('payee_mapping', { id: 'payee1', targetId: null });

    expect(getMapping('payee1')).toBe(null);
  });
});
