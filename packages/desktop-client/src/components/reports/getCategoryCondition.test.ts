import type { RuleConditionEntity } from '@actual-app/core/types/models';

import { getCategoryCondition } from './getCategoryCondition';

const allIds = ['food', 'bills', 'savings'];

function condition(op: 'oneOf' | 'notOneOf', value: string[]) {
  return {
    field: 'category',
    op,
    value,
    type: 'id',
  } satisfies RuleConditionEntity;
}

describe('getCategoryCondition', () => {
  it('needs no condition when every category is selected', () => {
    expect(getCategoryCondition(allIds, allIds)).toBeNull();
    expect(
      getCategoryCondition(allIds, allIds, condition('notOneOf', ['food'])),
    ).toBeNull();
  });

  it('excludes the category that was unticked from the full list', () => {
    expect(getCategoryCondition(['food', 'bills'], allIds)).toEqual(
      condition('notOneOf', ['savings']),
    );
  });

  it('keeps excluding as more categories are unticked', () => {
    expect(
      getCategoryCondition(
        ['food'],
        allIds,
        condition('notOneOf', ['savings']),
      ),
    ).toEqual(condition('notOneOf', ['bills', 'savings']));
  });

  it('keeps excluding when the filter excludes a single category', () => {
    const isNot = (value: string | null) =>
      ({
        field: 'category',
        op: 'isNot',
        value: value as string,
        type: 'id',
      }) satisfies RuleConditionEntity;

    expect(getCategoryCondition(['food'], allIds, isNot('savings'))).toEqual(
      condition('notOneOf', ['bills', 'savings']),
    );
    // "is not (nothing)" leaves uncategorized transactions out on purpose
    expect(getCategoryCondition(['food'], allIds, isNot(null))).toEqual(
      condition('oneOf', ['food']),
    );
  });

  it('selects nothing when every category is unticked', () => {
    expect(getCategoryCondition([], allIds)).toEqual(condition('oneOf', []));
    expect(
      getCategoryCondition([], allIds, condition('notOneOf', ['savings'])),
    ).toEqual(condition('oneOf', []));
  });

  it('includes only what is ticked after starting from nothing', () => {
    expect(
      getCategoryCondition(['food'], allIds, condition('oneOf', [])),
    ).toEqual(condition('oneOf', ['food']));
  });
});
