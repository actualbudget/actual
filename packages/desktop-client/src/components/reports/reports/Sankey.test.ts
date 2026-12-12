import { t } from 'i18next';
import { describe, expect, it } from 'vitest';

import {
  buildPayeeCategoryPairCondition,
  buildSankeySelectionConditions,
  buildTransactionScopeCondition,
  getCategoryPercentage,
  percentageOptionLabel,
} from './Sankey';

describe('getCategoryPercentage', () => {
  it('preserves the legacy All setting unless a percentage was saved', () => {
    const meta = { topNcategories: 100_000 };
    expect(getCategoryPercentage(meta)).toBe(100);
    expect(getCategoryPercentage({ ...meta, categoryPercentage: 5 })).toBe(5);
  });

  it('defaults to 1% for finite limits and new widgets', () => {
    expect(getCategoryPercentage({ topNcategories: 15 })).toBe(1);
    expect(getCategoryPercentage()).toBe(1);
  });
});

describe('percentageOptionLabel', () => {
  it('formats grouping thresholds using the active locale', () => {
    expect(percentageOptionLabel(2.5, t, 'de-DE')).toContain('2,5');
    expect(percentageOptionLabel(100, t, 'de-DE')).toBe(
      t('No percentage grouping'),
    );
  });
});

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

describe('buildTransactionScopeCondition', () => {
  it('selects represented account/category/payee combinations, including no payee', () => {
    const condition = buildTransactionScopeCondition(
      [
        { accountId: 'checking', categoryId: 'food', payeeId: 'shop' },
        { accountId: 'savings', categoryId: 'food', payeeId: null },
        { accountId: null, categoryId: 'salary', payeeId: 'employer' },
      ],
      'Selected transactions',
    );

    expect(condition.queryFilter).toEqual({
      $or: [
        {
          $and: [
            { category: { $eq: 'food' } },
            { payee: { $eq: 'shop' } },
            { account: { $eq: 'checking' } },
          ],
        },
        {
          $and: [
            { category: { $eq: 'food' } },
            { payee: { $eq: null } },
            { account: { $eq: 'savings' } },
          ],
        },
        {
          $and: [
            { category: { $eq: 'salary' } },
            { payee: { $eq: 'employer' } },
          ],
        },
      ],
    });
  });

  it('uses the netted flow scopes instead of an arbitrary payee or amount sign', () => {
    const scope = {
      accountId: 'checking',
      categoryId: 'salary',
      payeeId: 'first',
    };
    const conditions = buildSankeySelectionConditions(
      [
        { field: 'account', id: 'checking', transactionScopes: [scope, scope] },
        { field: 'category', id: 'salary', direction: 'outflow' },
        { field: 'payee', id: 'another-payee' },
      ],
      new Map(),
      'Selected transactions',
    );

    expect(conditions).toEqual([
      buildTransactionScopeCondition([scope], 'Selected transactions'),
    ]);
  });
});
