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

/**
 * Cancels the top margin of filter pills so they line up with a Filter button
 * on the same row; wrapped rows keep it as spacing.
 */
export const INLINE_APPLIED_FILTERS_STYLE = { marginTop: -10 };
