import { describe, expect, it } from 'vitest';

import {
  keepShownCategories,
  matchesCategoryFilter,
  resolveCategoryFilter,
} from './categoryFilter';
import type { CategoryBudgetValues } from './categoryFilter';

function values(
  overrides: Partial<CategoryBudgetValues> = {},
): CategoryBudgetValues {
  return {
    budgeted: 0,
    balance: 0,
    goal: null,
    longGoal: null,
    ...overrides,
  };
}

describe('matchesCategoryFilter', () => {
  it('matches everything under "all", even without values', () => {
    expect(matchesCategoryFilter('all', undefined)).toBe(true);
    expect(matchesCategoryFilter('all', values({ balance: -500 }))).toBe(true);
  });

  it('matches nothing but "all" while values are not loaded', () => {
    expect(matchesCategoryFilter('available', undefined)).toBe(false);
    expect(matchesCategoryFilter('underbudgeted', undefined)).toBe(false);
    expect(matchesCategoryFilter('overbudgeted', undefined)).toBe(false);
    expect(matchesCategoryFilter('overspent', undefined)).toBe(false);
  });

  it('matches no balance that is displayed as zero', () => {
    const matches = (filter: 'available' | 'overspent', balance: number) =>
      matchesCategoryFilter(filter, values({ balance }), 0);

    expect(matches('available', 40)).toBe(false);
    expect(matches('overspent', -40)).toBe(false);
    expect(matches('available', 60)).toBe(true);
    expect(matches('overspent', -60)).toBe(true);
  });

  describe('available', () => {
    it('matches a positive balance', () => {
      expect(matchesCategoryFilter('available', values({ balance: 1 }))).toBe(
        true,
      );
    });

    it('does not match a zero or negative balance', () => {
      expect(matchesCategoryFilter('available', values({ balance: 0 }))).toBe(
        false,
      );
      expect(
        matchesCategoryFilter('available', values({ balance: -100 })),
      ).toBe(false);
      expect(
        matchesCategoryFilter('available', values({ balance: null })),
      ).toBe(false);
    });
  });

  describe('overspent', () => {
    it('matches a negative balance', () => {
      expect(matchesCategoryFilter('overspent', values({ balance: -1 }))).toBe(
        true,
      );
    });

    it('does not match a zero, positive or missing balance', () => {
      for (const balance of [0, 100, null]) {
        expect(matchesCategoryFilter('overspent', values({ balance }))).toBe(
          false,
        );
      }
    });

    it('does not need a goal', () => {
      expect(
        matchesCategoryFilter(
          'overspent',
          values({ balance: -500, goal: null }),
        ),
      ).toBe(true);
    });
  });

  it('never counts income as available or overspent', () => {
    // A tracking budget's income balance is budgeted minus received
    for (const balance of [-30000, 30000]) {
      expect(
        matchesCategoryFilter('available', values({ balance }), 2, true),
      ).toBe(false);
      expect(
        matchesCategoryFilter('overspent', values({ balance }), 2, true),
      ).toBe(false);
    }
  });

  describe('goal-based filters', () => {
    it('ignores categories without a goal', () => {
      const noGoal = values({ budgeted: 100, balance: 100 });
      expect(matchesCategoryFilter('underbudgeted', noGoal)).toBe(false);
      expect(matchesCategoryFilter('overbudgeted', noGoal)).toBe(false);
    });

    it('compares the budgeted amount with a monthly goal', () => {
      const under = values({ budgeted: 4000, balance: 9000, goal: 5000 });
      const over = values({ budgeted: 6000, balance: 0, goal: 5000 });
      const met = values({ budgeted: 5000, goal: 5000 });

      expect(matchesCategoryFilter('underbudgeted', under)).toBe(true);
      expect(matchesCategoryFilter('overbudgeted', under)).toBe(false);
      expect(matchesCategoryFilter('overbudgeted', over)).toBe(true);
      expect(matchesCategoryFilter('underbudgeted', over)).toBe(false);
      expect(matchesCategoryFilter('underbudgeted', met)).toBe(false);
      expect(matchesCategoryFilter('overbudgeted', met)).toBe(false);
    });

    it('compares the balance with a long-term goal', () => {
      const under = values({
        budgeted: 9000,
        balance: 4000,
        goal: 5000,
        longGoal: 1,
      });
      const over = values({
        budgeted: 0,
        balance: 6000,
        goal: 5000,
        longGoal: 1,
      });

      expect(matchesCategoryFilter('underbudgeted', under)).toBe(true);
      expect(matchesCategoryFilter('overbudgeted', over)).toBe(true);
    });

    it('treats amounts that round to the goal as met', () => {
      // 0 decimal places: 49.99 displays as 50
      const nearlyMet = values({ budgeted: 4999, goal: 5000 });
      expect(matchesCategoryFilter('underbudgeted', nearlyMet, 0)).toBe(false);
      expect(matchesCategoryFilter('underbudgeted', nearlyMet, 2)).toBe(true);
    });
  });
});

describe('resolveCategoryFilter', () => {
  it('offers every filter while goal templates are on', () => {
    expect(resolveCategoryFilter('underbudgeted', true)).toEqual({
      filters: [
        'all',
        'underbudgeted',
        'overbudgeted',
        'available',
        'overspent',
      ],
      active: 'underbudgeted',
    });
  });

  it('hides the goal-based filters while goal templates are off', () => {
    expect(resolveCategoryFilter('available', false)).toEqual({
      filters: ['all', 'available', 'overspent'],
      active: 'available',
    });
  });

  it('falls back to all when the saved filter is hidden', () => {
    expect(resolveCategoryFilter('overbudgeted', false).active).toBe('all');
    expect(resolveCategoryFilter('underbudgeted', false).active).toBe('all');
  });

  it('falls back to all for a missing or unknown saved value', () => {
    expect(resolveCategoryFilter(undefined, true).active).toBe('all');
    expect(resolveCategoryFilter('something-else', true).active).toBe('all');
  });
});

describe('keepShownCategories', () => {
  it('starts with what matches', () => {
    const matching = new Set(['food']);
    expect(keepShownCategories(null, matching)).toBe(matching);
  });

  it('keeps a category that stopped matching', () => {
    const shown = new Set(['food', 'rent']);
    // Food was just funded up to its goal and no longer matches
    expect(keepShownCategories(shown, new Set(['rent']))).toBe(shown);
  });

  it('adds a category that starts matching', () => {
    const next = keepShownCategories(new Set(['food']), new Set(['gift']));
    expect([...next].sort()).toEqual(['food', 'gift']);
  });

  it('returns the same set when nothing is added', () => {
    const shown = new Set(['food']);
    expect(keepShownCategories(shown, new Set(['food']))).toBe(shown);
    expect(keepShownCategories(shown, new Set())).toBe(shown);
  });
});
