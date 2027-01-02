import React from 'react';
import type { ComponentPropsWithoutRef } from 'react';
import { useTranslation } from 'react-i18next';

import { Menu } from '@actual-app/components/menu';
import type { MenuItemObject } from '@actual-app/components/menu';

import { useFeatureFlag } from '#hooks/useFeatureFlag';

export type BudgetMenuActions = {
  isSnoozed?: boolean;
  onCopyLastMonthAverage: () => void;
  onSetMonthsAverage: (numberOfMonths: number) => void;
  onApplyBudgetTemplate: () => void;
  onCopyUntilYearEnd: () => void;
  /** Left out for a category group, which can't be snoozed */
  onSetSnoozed?: (isSnoozed: boolean) => void;
};

export function useBudgetMenu({
  isSnoozed,
  onCopyLastMonthAverage,
  onSetMonthsAverage,
  onApplyBudgetTemplate,
  onCopyUntilYearEnd,
  onSetSnoozed,
}: BudgetMenuActions) {
  const { t } = useTranslation();
  const isGoalTemplatesEnabled = useFeatureFlag('goalTemplatesEnabled');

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
        onSetSnoozed?.(!isSnoozed);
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
    ...(isGoalTemplatesEnabled && onSetSnoozed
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
  isSnoozed,
  onCopyLastMonthAverage,
  onSetMonthsAverage,
  onApplyBudgetTemplate,
  onCopyUntilYearEnd,
  onSetSnoozed,
  ...props
}: BudgetMenuProps) {
  const { items, onMenuSelect } = useBudgetMenu({
    isSnoozed,
    onCopyLastMonthAverage,
    onSetMonthsAverage,
    onApplyBudgetTemplate,
    onCopyUntilYearEnd,
    onSetSnoozed,
  });

  return (
    <Menu
      // Menu tracks the keyboard selection by index, which shifts with the items
      key={String(isSnoozed)}
      {...props}
      onMenuSelect={onMenuSelect}
      items={items}
    />
  );
}
