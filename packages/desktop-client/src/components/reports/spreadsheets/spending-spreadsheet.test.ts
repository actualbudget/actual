import {
  clearServer,
  initServer,
} from '@actual-app/core/platform/client/connection';
import type {
  CategoryEntity,
  CategoryGroupEntity,
  RuleConditionEntity,
} from '@actual-app/core/types/models';
import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SpreadsheetProvider, useSpreadsheet } from '#hooks/useSpreadsheet';

import {
  createSpendingSpreadsheet,
  getSpendingBudgetFilters,
} from './spending-spreadsheet';

vi.mock(
  '@actual-app/core/platform/client/connection',
  () => import('#mocks/connection'),
);

const categoryGroups = [
  { id: 'group-bills', name: 'Bills' },
  { id: 'group-fun', name: 'Fun Money' },
] satisfies CategoryGroupEntity[];

const categories = [
  { id: 'cat-rent', name: 'Rent', group: 'group-bills' },
  { id: 'cat-electric', name: 'Electric', group: 'group-bills' },
  { id: 'cat-dining', name: 'Dining Out', group: 'group-fun' },
] satisfies CategoryEntity[];

describe('getSpendingBudgetFilters', () => {
  it('filters budget categories by category group', () => {
    const result = getSpendingBudgetFilters({
      categories,
      categoryGroups,
      conditions: [
        {
          field: 'category_group',
          op: 'is',
          value: 'group-bills',
        },
      ] satisfies RuleConditionEntity[],
    });

    expect(result).toEqual([
      { category: { $oneof: ['cat-rent', 'cat-electric'] } },
    ]);
  });

  it('excludes income categories when no category condition is present', () => {
    const result = getSpendingBudgetFilters({
      categories,
      categoryGroups,
      conditions: [
        {
          field: 'account',
          op: 'is',
          value: 'account-checking',
        },
      ] satisfies RuleConditionEntity[],
    });

    expect(result).toEqual([
      {
        category: {
          $oneof: ['cat-rent', 'cat-electric', 'cat-dining'],
        },
      },
    ]);
  });

  it('filters budget categories by direct category IDs', () => {
    const result = getSpendingBudgetFilters({
      categories,
      categoryGroups,
      conditions: [
        {
          field: 'category',
          op: 'oneOf',
          value: ['cat-rent', 'cat-dining'],
        },
      ] satisfies RuleConditionEntity[],
    });

    expect(result).toEqual([
      { category: { $oneof: ['cat-rent', 'cat-dining'] } },
    ]);
  });
  it('excludes income categories when no category filter is selected', () => {
    const result = getSpendingBudgetFilters({
      categories: [
        ...categories,
        {
          id: 'cat-income',
          name: 'Salary',
          group: 'group-income',
          is_income: true,
        },
      ],
      categoryGroups,
      conditions: [],
    });

    expect(result).toEqual([
      {
        category: {
          $oneof: ['cat-rent', 'cat-electric', 'cat-dining'],
        },
      },
    ]);
  });

  it('excludes income categories even when explicitly selected', () => {
    const result = getSpendingBudgetFilters({
      categories: [
        ...categories,
        {
          id: 'cat-income',
          name: 'Salary',
          group: 'group-income',
          is_income: true,
        },
      ],
      categoryGroups,
      conditions: [
        {
          field: 'category',
          op: 'oneOf',
          value: ['cat-rent', 'cat-income'],
        },
      ] satisfies RuleConditionEntity[],
    });

    expect(result).toEqual([
      {
        category: {
          $oneof: ['cat-rent'],
        },
      },
    ]);
  });
});

describe('createSpendingSpreadsheet', () => {
  afterEach(async () => {
    await clearServer();
  });

  it('excludes income from the tracking spending budget query', async () => {
    let budgetQueryCalled = false;

    initServer({
      'make-filters-from-conditions': async () => ({ filters: [] }),
      'get-categories': async () => ({
        list: [
          {
            id: 'cat-food',
            name: 'Food',
            group: 'group-expenses',
            is_income: false,
          },
          {
            id: 'cat-income',
            name: 'Salary',
            group: 'group-income',
            is_income: true,
          },
        ],
        grouped: [
          { id: 'group-expenses', name: 'Expenses' },
          { id: 'group-income', name: 'Income' },
        ],
      }),
      query: async query => {
        if (query.table !== 'reflect_budgets') {
          return { data: [], dependencies: [] };
        }

        budgetQueryCalled = true;

        expect(query.filterExpressions).toContainEqual({
          $and: [
            { month: { $eq: 202609 } },
            { category: { $oneof: ['cat-food'] } },
          ],
        });

        return {
          data: [{ category: 'cat-food', amount: 10000 }],
          dependencies: [],
        };
      },
    });

    const { result } = renderHook(useSpreadsheet, {
      wrapper: SpreadsheetProvider,
    });

    let finalBudget: number | undefined;

    await createSpendingSpreadsheet({
      budgetType: 'tracking',
      compare: '2026-09',
      compareTo: '2026-08',
      conditions: [],
    })(result.current, data => {
      finalBudget = data.intervalData.at(-1)?.budget;
    });

    expect(budgetQueryCalled).toBe(true);
    expect(finalBudget).toBe(-10000);
  });
});
