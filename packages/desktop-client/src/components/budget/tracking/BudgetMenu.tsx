import React from 'react';
import type { ComponentPropsWithoutRef } from 'react';
import { useTranslation } from 'react-i18next';

import { Menu } from '@actual-app/components/menu';
import type { MenuItemObject } from '@actual-app/components/menu';

import { useCategory } from '#hooks/useCategory';
import { useFeatureFlag } from '#hooks/useFeatureFlag';
import { trackingBudget } from '#spreadsheet/bindings';

import { useTrackingSheetValue } from './TrackingBudgetComponents';

export type BudgetMenuActions = {
  /** Left out for a category group, which can't be snoozed */
  categoryId?: string;
  onCopyLastMonthAverage: () => void;
  onSetMonthsAverage: (numberOfMonths: number) => void;
  onApplyBudgetTemplate: () => void;
  onCopyUntilYearEnd: () => void;
  onSnooze?: (flag: boolean) => void;
};

export function useBudgetMenu({
  categoryId,
  onCopyLastMonthAverage,
  onSetMonthsAverage,
  onApplyBudgetTemplate,
  onCopyUntilYearEnd,
  onSnooze,
}: BudgetMenuActions) {
  const { t } = useTranslation();
  const isGoalTemplatesEnabled = useFeatureFlag('goalTemplatesEnabled');
  const { data: category } = useCategory(categoryId);
  const isSnoozed = Boolean(
    useTrackingSheetValue(trackingBudget.catSnoozed(categoryId)),
  );
  const hasAutomations =
    !!category?.goal_def?.length || !!category?.cleanup_def?.length;

  const onMenuSelect = (name: string) => {
    switch (name) {
      case 'copy-single-last':
        onCopyLastMonthAverage?.();
        break;
      case 'set-single-3-avg':
        onSetMonthsAverage?.(3);
        break;
      case 'set-single-6-avg':
        onSetMonthsAverage?.(6);
        break;
      case 'set-single-12-avg':
        onSetMonthsAverage?.(12);
        break;
      case 'apply-single-category-template':
        onApplyBudgetTemplate?.();
        break;
      case 'copy-until-year-end':
        onCopyUntilYearEnd?.();
        break;
      case 'snooze':
        onSnooze?.(!isSnoozed);
        break;
      default:
        throw new Error(`Unrecognized menu item: ${name}`);
    }
  };

  const items: MenuItemObject<string>[] = [
    {
      name: 'copy-single-last',
      text: t("Copy last month's budget"),
    },
    {
      name: 'set-single-3-avg',
      text: t('Set to 3 month average'),
    },
    {
      name: 'set-single-6-avg',
      text: t('Set to 6 month average'),
    },
    {
      name: 'set-single-12-avg',
      text: t('Set to yearly average'),
    },
    {
      name: 'copy-until-year-end',
      text: t('Copy until year end'),
    },
    ...(isGoalTemplatesEnabled && !isSnoozed
      ? [
          {
            name: 'apply-single-category-template',
            text: t('Overwrite with template'),
          },
        ]
      : []),
    ...(isGoalTemplatesEnabled && (hasAutomations || isSnoozed)
      ? [
          {
            name: 'snooze',
            text: isSnoozed
              ? t('Resume automations')
              : t('Snooze for this month'),
          },
        ]
      : []),
  ];

  return { items, onMenuSelect };
}

type BudgetMenuProps = Omit<
  ComponentPropsWithoutRef<typeof Menu>,
  'onMenuSelect' | 'items'
> &
  BudgetMenuActions;

export function BudgetMenu({
  categoryId,
  onCopyLastMonthAverage,
  onSetMonthsAverage,
  onApplyBudgetTemplate,
  onCopyUntilYearEnd,
  onSnooze,
  ...props
}: BudgetMenuProps) {
  const { items, onMenuSelect } = useBudgetMenu({
    categoryId,
    onCopyLastMonthAverage,
    onSetMonthsAverage,
    onApplyBudgetTemplate,
    onCopyUntilYearEnd,
    onSnooze,
  });

  return <Menu {...props} onMenuSelect={onMenuSelect} items={items} />;
}
