import type {
  CategoryEntity,
  CategoryGroupEntity,
  RuleConditionEntity,
} from '@actual-app/core/types/models';
import { describe, expect, it } from 'vitest';

import { filterCategoriesByConditions } from './budgetDataQuery';

const categoryGroups = [
  { id: 'group-bills', name: 'Bills' },
  { id: 'group-fun', name: 'Fun Money' },
  { id: 'group-savings', name: 'Savings' },
] as CategoryGroupEntity[];

const categories = [
  { id: 'cat-rent', name: 'Rent', group: 'group-bills' },
  { id: 'cat-electric', name: 'Electric', group: 'group-bills' },
  { id: 'cat-dining', name: 'Dining Out', group: 'group-fun' },
  { id: 'cat-emergency', name: 'Emergency Fund', group: 'group-savings' },
] as CategoryEntity[];

describe('filterCategoriesByConditions', () => {
  describe.each(['category', 'category_group'] as const)(
    '%s regex length',
    field => {
      it.each([
        { length: 256, expected: [] },
        { length: 257, expected: categories },
      ])('handles a $length-character pattern', ({ length, expected }) => {
        const result = filterCategoriesByConditions(
          categories,
          categoryGroups,
          [{ field, op: 'matches', value: '^' + 'x'.repeat(length - 2) + '$' }],
          'and',
        );

        expect(result).toEqual(expected);
      });
    },
  );

  it('filters budget categories by category group', () => {
    const result = filterCategoriesByConditions(
      categories,
      categoryGroups,
      [
        {
          field: 'category_group',
          op: 'is',
          value: 'group-bills',
        } as RuleConditionEntity,
      ],
      'and',
    );

    expect(result.map(category => category.id)).toEqual([
      'cat-rent',
      'cat-electric',
    ]);
  });

  it('supports selecting one of multiple category groups', () => {
    const result = filterCategoriesByConditions(
      categories,
      categoryGroups,
      [
        {
          field: 'category_group',
          op: 'oneOf',
          value: ['group-fun', 'group-savings'],
        } as RuleConditionEntity,
      ],
      'and',
    );

    expect(result.map(category => category.id)).toEqual([
      'cat-dining',
      'cat-emergency',
    ]);
  });

  it('combines category and category group filters with and', () => {
    const result = filterCategoriesByConditions(
      categories,
      categoryGroups,
      [
        {
          field: 'category_group',
          op: 'is',
          value: 'group-bills',
        } as RuleConditionEntity,
        {
          field: 'category',
          op: 'is',
          value: 'cat-rent',
        } as RuleConditionEntity,
      ],
      'and',
    );

    expect(result.map(category => category.id)).toEqual(['cat-rent']);
  });

  it.each(['category', 'category_group'] as const)(
    'ignores case in a "matches" condition on %s',
    field => {
      const names = categories.map(category =>
        field === 'category'
          ? category.name
          : categoryGroups.find(group => group.id === category.group)?.name,
      );
      const result = filterCategoriesByConditions(
        categories,
        categoryGroups,
        [{ field, op: 'matches', value: `^${names[0]?.toUpperCase()}$` }],
        'and',
      );

      expect(result).toEqual(
        categories.filter((_, index) => names[index] === names[0]),
      );
    },
  );

  it('matches text operators against category group names', () => {
    const result = filterCategoriesByConditions(
      categories,
      categoryGroups,
      [
        {
          field: 'category_group',
          op: 'contains',
          value: 'fun',
        } as RuleConditionEntity,
      ],
      'and',
    );

    expect(result.map(category => category.id)).toEqual(['cat-dining']);
  });

  it.each([
    { op: 'contains', value: '50%', expected: ['cat-half'] },
    { op: 'contains', value: '?', expected: ['cat-what'] },
    { op: 'contains', value: '\\', expected: ['cat-path'] },
    {
      op: 'doesNotContain',
      value: '50%',
      expected: ['cat-five-hundred', 'cat-what', 'cat-path'],
    },
    {
      op: 'doesNotContain',
      value: '?',
      expected: ['cat-half', 'cat-five-hundred', 'cat-path'],
    },
  ] as const)(
    '$op treats $value in a category name as plain text',
    ({ op, value, expected }) => {
      const named = [
        { id: 'cat-half', name: '50% off', group: 'group-fun' },
        { id: 'cat-five-hundred', name: '500 off', group: 'group-fun' },
        { id: 'cat-what', name: 'What?', group: 'group-fun' },
        { id: 'cat-path', name: 'C:\\temp', group: 'group-fun' },
      ];
      const conditions: RuleConditionEntity[] = [
        { field: 'category', op, value },
      ];

      const result = filterCategoriesByConditions(
        named,
        categoryGroups,
        conditions,
        'and',
      );

      expect(result.map(category => category.id)).toEqual(expected);
    },
  );
});
