import type { DragItem } from 'react-aria';
import { DropIndicator, GridList, useDragAndDrop } from 'react-aria-components';
import { useTranslation } from 'react-i18next';

import { theme } from '@actual-app/components/theme';
import type {
  CategoryEntity,
  CategoryGroupEntity,
} from '@actual-app/core/types/models';
import { css } from '@emotion/css';

import { useMoveCategoryGroupMutation } from '#budget';

import {
  ExpenseGroupHeader,
  ExpenseGroupListItem,
} from './ExpenseGroupListItem';

type ExpenseGroupListProps = {
  categoryGroups: CategoryGroupEntity[];
  /** Includes groups that are not listed, so a drop keeps its place among them. */
  allCategoryGroups: CategoryGroupEntity[];
  show3Columns: boolean;
  showBudgetedColumn: boolean;
  month: string;
  onEditCategoryGroup: (id: CategoryGroupEntity['id']) => void;
  onEditCategory: (id: CategoryEntity['id']) => void;
  onBudgetAction: (month: string, action: string, args: unknown) => void;
  showHiddenCategories: boolean;
  /** Only these categories are listed; null lists every category. */
  filteredCategoryIds: ReadonlySet<CategoryEntity['id']> | null;
  isCollapsed: (id: CategoryGroupEntity['id']) => boolean;
  onToggleCollapse: (id: CategoryGroupEntity['id']) => void;
};

export function ExpenseGroupList({
  categoryGroups,
  allCategoryGroups,
  show3Columns,
  showBudgetedColumn,
  month,
  onEditCategoryGroup,
  onEditCategory,
  onBudgetAction,
  showHiddenCategories,
  filteredCategoryIds,
  isCollapsed,
  onToggleCollapse,
}: ExpenseGroupListProps) {
  const { t } = useTranslation();
  const moveCategoryGroup = useMoveCategoryGroupMutation();

  const { dragAndDropHooks } = useDragAndDrop({
    getItems: keys =>
      [...keys].map(
        key =>
          ({
            'text/plain': key as CategoryEntity['id'],
          }) as DragItem,
      ),
    renderDropIndicator: target => {
      return (
        <DropIndicator
          target={target}
          className={css({
            '&[data-drop-target]': {
              height: 4,
              backgroundColor: theme.tableBorderSeparator,
              opacity: 1,
              borderRadius: 4,
            },
          })}
        />
      );
    },
    renderDragPreview: items => {
      const draggedGroupId = items[0]['text/plain'];
      const group = categoryGroups.find(c => c.id === draggedGroupId);
      if (!group) {
        throw new Error(
          `Internal error: category group with ID ${draggedGroupId} not found.`,
        );
      }
      return (
        <ExpenseGroupHeader
          categoryGroup={group}
          month={month}
          showBudgetedColumn={showBudgetedColumn}
          show3Columns={show3Columns}
          onEditCategoryGroup={() => {}}
          isCollapsed={() => true}
          onToggleCollapse={() => {}}
          isHidden={false}
        />
      );
    },
    onReorder: e => {
      const [key] = e.keys;
      const groupIdToMove = key as CategoryGroupEntity['id'];
      const groupToMove = categoryGroups.find(c => c.id === groupIdToMove);

      if (!groupToMove) {
        throw new Error(
          `Internal error: category group with ID ${groupIdToMove} not found.`,
        );
      }

      const targetGroupId = e.target.key as CategoryEntity['id'];

      if (e.target.dropPosition === 'before') {
        moveCategoryGroup.mutate({
          id: groupToMove.id,
          targetId: targetGroupId,
        });
      } else if (e.target.dropPosition === 'after') {
        const allExpenseGroups = allCategoryGroups.filter(g => !g.is_income);
        const targetGroupIndex = allExpenseGroups.findIndex(
          c => c.id === targetGroupId,
        );

        if (targetGroupIndex === -1) {
          throw new Error(
            `Internal error: category group with ID ${targetGroupId} not found.`,
          );
        }

        const nextToTargetCategory = allExpenseGroups[targetGroupIndex + 1];

        moveCategoryGroup.mutate({
          id: groupToMove.id,
          // Due to the way `moveCategory` works, we use the category next to the
          // actual target category here because `moveCategory` always shoves the
          // category *before* the target category.
          // On the other hand, using `null` as `targetId` moves the category
          // to the end of the list.
          targetId: nextToTargetCategory?.id || null,
        });
      }
    },
  });

  return (
    <GridList
      aria-label={t('Expense category groups')}
      items={categoryGroups}
      dependencies={[
        month,
        onEditCategoryGroup,
        onEditCategory,
        onBudgetAction,
        show3Columns,
        showBudgetedColumn,
        showHiddenCategories,
        filteredCategoryIds,
        isCollapsed,
        onToggleCollapse,
      ]}
      dragAndDropHooks={dragAndDropHooks}
    >
      {categoryGroup => (
        <ExpenseGroupListItem
          key={categoryGroup.id}
          value={categoryGroup}
          month={month}
          onEditCategoryGroup={onEditCategoryGroup}
          onEditCategory={onEditCategory}
          onBudgetAction={onBudgetAction}
          showBudgetedColumn={showBudgetedColumn}
          show3Columns={show3Columns}
          showHiddenCategories={showHiddenCategories}
          filteredCategoryIds={filteredCategoryIds}
          isCollapsed={isCollapsed}
          onToggleCollapse={onToggleCollapse}
          isHidden={!!categoryGroup.hidden}
        />
      )}
    </GridList>
  );
}
