import type { RuleConditionEntity } from '@actual-app/core/types/models';

export type ForecastFilterChange =
  | RuleConditionEntity
  | { conditions: RuleConditionEntity[]; conditionsOp: 'and' | 'or' }
  | null;

/** Apply a filter button change to a set of forecast filters. */
export function applyFilterUpdate(
  conditions: RuleConditionEntity[],
  conditionsOp: 'and' | 'or',
  change: ForecastFilterChange,
): { conditions: RuleConditionEntity[]; conditionsOp: 'and' | 'or' } {
  if (change === null) {
    return { conditions: [], conditionsOp };
  }
  if ('conditions' in change) {
    return { conditions: change.conditions, conditionsOp: change.conditionsOp };
  }
  return { conditions: [...conditions, change], conditionsOp };
}
