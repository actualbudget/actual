import type { RuleActionEntity } from '@actual-app/core/types/models';

import { getScheduleCategoryToSave } from './schedule-edit-utils';
import type { ScheduleFormFields } from './ScheduleEditForm';

function fields(category: string | null): ScheduleFormFields {
  return {
    payee: null,
    account: null,
    amount: null,
    amountOp: null,
    date: null,
    category,
    posts_transaction: false,
    custom_upcoming_length: null,
    name: null,
  };
}

const withCategory: RuleActionEntity[] = [
  { op: 'link-schedule', value: 's1' },
  { op: 'set', field: 'category', value: 'c1' },
];

describe('getScheduleCategoryToSave', () => {
  it('saves the category of a new schedule', () => {
    expect(
      getScheduleCategoryToSave({ _actions: withCategory }, fields('c1')),
    ).toBe('c1');
  });

  it('saves a category the user changed or cleared', () => {
    const schedule = { id: 's1', _actions: withCategory };
    expect(getScheduleCategoryToSave(schedule, fields('c2'))).toBe('c2');
    expect(getScheduleCategoryToSave(schedule, fields(null))).toBeNull();
  });

  it('leaves an unchanged category alone', () => {
    expect(
      getScheduleCategoryToSave(
        { id: 's1', _actions: withCategory },
        fields('c1'),
      ),
    ).toBeUndefined();
  });

  it('leaves the category of a rule the form cannot edit alone', () => {
    const schedule = {
      id: 's1',
      _actions: [
        ...withCategory,
        { op: 'set', field: 'category', value: 'c2' },
      ] satisfies RuleActionEntity[],
    };
    expect(getScheduleCategoryToSave(schedule, fields('c3'))).toBeUndefined();
  });
});
