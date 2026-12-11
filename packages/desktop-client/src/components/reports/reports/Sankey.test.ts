import { describe, expect, it } from 'vitest';

import { buildPayeeCategoryPairCondition } from './Sankey';

describe('buildPayeeCategoryPairCondition', () => {
  it('matches only the payee/category pairs represented by a Sankey link', () => {
    expect(
      buildPayeeCategoryPairCondition(
        [
          { payeeId: 'payee-a', categoryId: 'category-a' },
          { payeeId: 'payee-b', categoryId: 'category-b' },
        ],
        'Selected transactions',
      ),
    ).toEqual({
      field: 'category',
      op: 'is',
      value: 'category-a',
      type: 'id',
      customName: 'Selected transactions',
      queryFilter: {
        $or: [
          {
            $and: [
              { payee: { $eq: 'payee-a' } },
              { category: { $eq: 'category-a' } },
            ],
          },
          {
            $and: [
              { payee: { $eq: 'payee-b' } },
              { category: { $eq: 'category-b' } },
            ],
          },
        ],
      },
    });
  });
});
