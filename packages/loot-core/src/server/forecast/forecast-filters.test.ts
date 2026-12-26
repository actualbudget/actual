import { describe, expect, it } from 'vitest';

import type { RuleConditionEntity } from '#types/models';

import { buildFilterInfo, matchesAQLFilter } from './forecast-filters';

describe('forecast filters', () => {
  it('does not pre-restrict accounts for mixed OR filters', () => {
    const { filterInfo } = buildFilterInfo(
      [
        { op: 'is', field: 'account', value: 'acct-1' },
        { op: 'is', field: 'payee', value: 'payee-1' },
      ] satisfies RuleConditionEntity[],
      'or',
    );

    expect(filterInfo.conditionsOpKey).toBe('$or');
    expect(filterInfo.canRestrictAccounts).toBe(false);
  });

  it('allows account pre-restriction for account-only filters', () => {
    const { filterInfo } = buildFilterInfo(
      [
        { op: 'is', field: 'account', value: 'acct-1' },
      ] satisfies RuleConditionEntity[],
      'and',
    );

    expect(filterInfo.conditionsOpKey).toBe('$and');
    expect(filterInfo.canRestrictAccounts).toBe(true);
  });

  it('matches on-budget AQL filter (boolean) to enriched account.offbudget 0/1', () => {
    const { filterInfo } = buildFilterInfo(
      [
        {
          field: 'account',
          op: 'onBudget',
          value: '',
        },
      ],
      'and',
    );

    expect(filterInfo.filters.length).toBeGreaterThan(0);
    const aqlFilter = filterInfo.filters[0];
    const onBudgetAccount = {
      id: 'acct-checking',
      name: 'Checking',
      closed: 0,
      offbudget: 0,
      balance_current: 100,
    };

    expect(
      matchesAQLFilter(
        {
          account: onBudgetAccount,
        } as Record<string, unknown>,
        aqlFilter,
      ),
    ).toBe(true);

    const offBudgetAccount = { ...onBudgetAccount, offbudget: 1 };
    expect(
      matchesAQLFilter(
        {
          account: offBudgetAccount,
        } as Record<string, unknown>,
        aqlFilter,
      ),
    ).toBe(false);
  });

  it('keeps items with none of the tags, including blank notes', () => {
    const { filterInfo } = buildFilterInfo(
      [{ field: 'notes', op: 'hasNoneOfTags', value: '#work' }],
      'and',
    );
    const notes = ['rent', '', null, 'lunch #work', '#workshop'];

    expect(
      notes.filter(n =>
        matchesAQLFilter({ notes: n, is_parent: false }, filterInfo.filters[0]),
      ),
    ).toEqual(['rent', '', null, '#workshop']);
  });

  it.each(['$Netflix', ':Netflix', '\\$Netflix', 'plain'])(
    'matches notes %s the same way the query does',
    note => {
      const notes = ['$Netflix', ':Netflix', '\\$Netflix', 'plain'];
      const { filterInfo } = buildFilterInfo(
        [{ field: 'notes', op: 'is', value: note }],
        'and',
      );

      expect(
        notes.filter(n =>
          matchesAQLFilter({ notes: n }, filterInfo.filters[0]),
        ),
      ).toEqual([note]);
    },
  );

  it('matches notes containing text that starts with $', () => {
    const { filterInfo } = buildFilterInfo(
      [{ field: 'notes', op: 'contains', value: '$Net' }],
      'and',
    );

    expect(
      ['$Netflix', ':Netflix', '\\$Netflix', 'plain'].filter(n =>
        matchesAQLFilter({ notes: n }, filterInfo.filters[0]),
      ),
    ).toEqual(['$Netflix', '\\$Netflix']);
  });

  it.each(['50%', '?', '\\'])(
    'matches notes containing %s as plain text',
    value => {
      const notes = [
        '50% off',
        '500 off',
        'what?',
        'whats',
        'c:\\temp',
        'first line\n50% off? c:\\temp',
      ];
      const { filterInfo } = buildFilterInfo(
        [{ field: 'notes', op: 'contains', value }],
        'and',
      );

      expect(
        notes.filter(n =>
          matchesAQLFilter({ notes: n }, filterInfo.filters[0]),
        ),
      ).toEqual(notes.filter(n => n.includes(value)));
    },
  );
});
