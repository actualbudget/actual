import type {
  CategoryEntity,
  RuleConditionEntity,
} from '@actual-app/core/types/models';

// Uncategorized transactions have no checkbox, and "one of" would drop them, so
// that is only used when the selection started from nothing
export function getCategoryCondition(
  selectedIds: Array<CategoryEntity['id']>,
  allIds: Array<CategoryEntity['id']>,
  existingCondition?: RuleConditionEntity,
): RuleConditionEntity | null {
  const selectedIdSet = new Set(selectedIds);
  const unselectedIds = allIds.filter(id => !selectedIdSet.has(id));

  if (unselectedIds.length === 0) {
    return null;
  }

  const isExcluding =
    selectedIds.length > 0 &&
    (!existingCondition ||
      existingCondition.op === 'notOneOf' ||
      (existingCondition.op === 'isNot' && !!existingCondition.value));

  return isExcluding
    ? { field: 'category', op: 'notOneOf', value: unselectedIds, type: 'id' }
    : { field: 'category', op: 'oneOf', value: selectedIds, type: 'id' };
}
