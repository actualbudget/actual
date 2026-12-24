import {
  extractScheduleConds,
  getScheduleCategory,
  isScheduleCategoryEditable,
} from '@actual-app/core/shared/schedules';
import type {
  RuleConditionEntity,
  RuleConditionOp,
  ScheduleEntity,
} from '@actual-app/core/types/models';
import { t } from 'i18next';

import type { ScheduleFormFields } from './ScheduleEditForm';

// The category to save with the schedule. `undefined` leaves the rule's
// category alone: when the form cannot edit it, and when the user did not
// change it, so a newer change made in Rules or on another device is kept.
export function getScheduleCategoryToSave(
  schedule: Partial<ScheduleEntity>,
  fields: ScheduleFormFields,
): string | null | undefined {
  if (!isScheduleCategoryEditable(schedule._actions)) {
    return undefined;
  }
  // A new schedule has no rule yet, so its category is always saved
  if (
    schedule.id &&
    fields.category === getScheduleCategory(schedule._actions)
  ) {
    return undefined;
  }
  return fields.category;
}

export function updateScheduleConditions(
  schedule: Partial<ScheduleEntity>,
  fields: ScheduleFormFields,
): { error?: string; conditions?: RuleConditionEntity[] } {
  const conds = extractScheduleConds(schedule._conditions);

  const updateCond = (
    cond: ReturnType<typeof extractScheduleConds>[keyof ReturnType<
      typeof extractScheduleConds
    >],
    op: RuleConditionOp,
    field: string,
    value: (typeof fields)[keyof typeof fields],
  ) => {
    if (cond) {
      return { ...cond, value };
    }

    if (value != null || field === 'payee') {
      return { op, field, value };
    }

    return null;
  };

  // Validate
  if (fields.date == null) {
    return { error: t('Date is required'), conditions: [] };
  }

  if (fields.amount == null) {
    return { error: t('A valid amount is required'), conditions: [] };
  }

  return {
    conditions: [
      updateCond(conds.payee, 'is', 'payee', fields.payee),
      updateCond(conds.account, 'is', 'account', fields.account),
      updateCond(conds.date, 'isapprox', 'date', fields.date),
      // We don't use `updateCond` for amount because we want to
      // overwrite it completely
      {
        op: (fields.amountOp || 'isapprox') as RuleConditionOp,
        field: 'amount',
        value: fields.amount,
      },
    ].filter((val): val is RuleConditionEntity => val != null),
  };
}
