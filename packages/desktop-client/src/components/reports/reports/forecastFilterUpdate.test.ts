import type { RuleConditionEntity } from '@actual-app/core/types/models';
import { describe, expect, it } from 'vitest';

import { applyFilterUpdate } from './forecastFilterUpdate';

const existing: RuleConditionEntity = {
  field: 'payee',
  op: 'is',
  value: 'grocer',
  type: 'id',
};
const added: RuleConditionEntity = {
  field: 'amount',
  op: 'lt',
  value: 0,
  type: 'number',
};

describe('applyFilterUpdate', () => {
  it('clears filters when the change is null', () => {
    expect(applyFilterUpdate([existing], 'or', null)).toEqual({
      conditions: [],
      conditionsOp: 'or',
    });
  });

  it('replaces filters with a saved filter group', () => {
    expect(
      applyFilterUpdate([existing], 'and', {
        conditions: [added],
        conditionsOp: 'or',
      }),
    ).toEqual({ conditions: [added], conditionsOp: 'or' });
  });

  it('appends a single condition', () => {
    expect(applyFilterUpdate([existing], 'and', added)).toEqual({
      conditions: [existing, added],
      conditionsOp: 'and',
    });
  });
});
