import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import type { RuleConditionEntity } from '@actual-app/core/types/models';

import { AppliedFilters } from '#components/filters/AppliedFilters';
import { FilterButton } from '#components/filters/FiltersMenu';

type FilterGroup = {
  conditions: RuleConditionEntity[];
  conditionsOp: 'and' | 'or';
};

/**
 * Filter button and applied filters as two siblings, so the parent decides
 * how they are laid out.
 */
export function ForecastFilters({
  conditions = [],
  conditionsOp = 'and',
  groupLabel,
  emptyText,
  onChange,
}: Partial<FilterGroup> & {
  groupLabel?: string;
  emptyText: string;
  onChange: (filters: FilterGroup) => void;
}) {
  function setConditions(newConditions: RuleConditionEntity[]) {
    onChange({ conditions: newConditions, conditionsOp });
  }

  return (
    <>
      {/* Offset the bare button's padding so its icon lines up with labels. */}
      <View style={{ marginLeft: -5, alignItems: 'flex-start' }}>
        <FilterButton
          compact={false}
          hover={false}
          onApply={(filter: RuleConditionEntity | FilterGroup | null) => {
            if (filter === null) {
              setConditions([]);
            } else if ('conditions' in filter) {
              onChange({
                conditions: filter.conditions,
                conditionsOp: filter.conditionsOp,
              });
            } else {
              setConditions([...conditions, filter]);
            }
          }}
        />
      </View>
      <View role={groupLabel ? 'group' : undefined} aria-label={groupLabel}>
        {conditions.length ? (
          <AppliedFilters
            // Cancel the pills' top margin; wrapped rows keep it as spacing.
            style={{ marginTop: -10 }}
            conditions={conditions}
            conditionsOp={conditionsOp}
            onUpdate={(oldFilter, newFilter) =>
              setConditions(
                conditions.map(filter =>
                  filter === oldFilter ? newFilter : filter,
                ),
              )
            }
            onDelete={deleted =>
              setConditions(conditions.filter(filter => filter !== deleted))
            }
            onConditionsOpChange={newOp =>
              onChange({ conditions, conditionsOp: newOp })
            }
          />
        ) : (
          <span style={{ color: theme.pageTextLight }}>{emptyText}</span>
        )}
      </View>
    </>
  );
}
