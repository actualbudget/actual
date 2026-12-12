import type { ObjectExpression } from '#shared/query';

import type { RecurConfig, ScheduleEntity } from './schedule';

export type NewRuleEntity = {
  stage: 'pre' | null | 'post';
  conditionsOp: 'or' | 'and';
  conditions: RuleConditionEntity[];
  actions: RuleActionEntity[];
  tombstone?: boolean;
};

export type RuleEntity = {
  id: string;
} & NewRuleEntity;

export type RuleConditionOp = RuleConditionEntity['op'];

export type FieldValueTypes = {
  account: string;
  account_group: string;
  amount: number;
  category: string;
  category_group: string;
  date: string | RecurConfig;
  notes: string;
  payee: string;
  payee_name: string;
  imported_payee: string;
  saved: string;
  transfer: boolean;
  has_suggestions: boolean;
  parent: boolean;
  cleared: boolean;
  reconciled: boolean;
};

type BaseConditionEntity<
  Field extends keyof FieldValueTypes,
  Op extends RuleConditionOp,
> = {
  field: Field;
  op: Op;
  value: Op extends 'oneOf' | 'notOneOf'
    ? Array<FieldValueTypes[Field]>
    : Op extends 'isbetween'
      ? Field extends 'date'
        ? { num1: string; num2: string }
        : { num1: number; num2: number }
      : FieldValueTypes[Field];
  options?: {
    inflow?: boolean;
    outflow?: boolean;
    month?: boolean;
    year?: boolean;
  };
  conditionsOp?: 'and' | 'or';
  type?: 'id' | 'boolean' | 'date' | 'number' | 'string';
  customName?: string;
  queryFilter?: ObjectExpression;
};

export type RuleConditionEntity =
  | BaseConditionEntity<
      'account',
      | 'is'
      | 'isNot'
      | 'oneOf'
      | 'notOneOf'
      | 'contains'
      | 'doesNotContain'
      | 'matches'
      | 'onBudget'
      | 'offBudget'
    >
  | BaseConditionEntity<
      'category',
      | 'is'
      | 'isNot'
      | 'oneOf'
      | 'notOneOf'
      | 'contains'
      | 'doesNotContain'
      | 'matches'
    >
  | BaseConditionEntity<
      'category_group',
      | 'is'
      | 'isNot'
      | 'oneOf'
      | 'notOneOf'
      | 'contains'
      | 'doesNotContain'
      | 'matches'
    >
  | BaseConditionEntity<
      'account_group',
      | 'is'
      | 'isNot'
      | 'oneOf'
      | 'notOneOf'
      | 'contains'
      | 'doesNotContain'
      | 'matches'
    >
  | BaseConditionEntity<
      'amount',
      'is' | 'isapprox' | 'isbetween' | 'gt' | 'gte' | 'lt' | 'lte'
    >
  | BaseConditionEntity<
      'date',
      'is' | 'isapprox' | 'isbetween' | 'gt' | 'gte' | 'lt' | 'lte'
    >
  | BaseConditionEntity<
      'notes',
      | 'is'
      | 'isNot'
      | 'contains'
      | 'doesNotContain'
      | 'matches'
      | 'hasTags'
      | 'hasAnyTag'
    >
  | BaseConditionEntity<
      'payee',
      | 'is'
      | 'isNot'
      | 'oneOf'
      | 'notOneOf'
      | 'contains'
      | 'doesNotContain'
      | 'matches'
    >
  | BaseConditionEntity<
      'imported_payee',
      | 'is'
      | 'isNot'
      | 'oneOf'
      | 'notOneOf'
      | 'contains'
      | 'doesNotContain'
      | 'matches'
    >
  | BaseConditionEntity<'saved', 'is'>
  | BaseConditionEntity<'cleared', 'is'>
  | BaseConditionEntity<'reconciled', 'is'>
  | BaseConditionEntity<'transfer', 'is'>
  | BaseConditionEntity<'has_suggestions', 'is'>;

export type RuleActionEntity =
  | SetRuleActionEntity
  | SetSplitAmountRuleActionEntity
  | LinkScheduleRuleActionEntity
  | PrependNoteRuleActionEntity
  | AppendNoteRuleActionEntity
  | DeleteTransactionRuleActionEntity;

export type SetRuleActionEntity = {
  field: string;
  // `suggest` stores the value as a pending suggestion instead
  op: 'set' | 'suggest';
  value: unknown;
  options?: {
    template?: string;
    formula?: string;
    splitIndex?: number;
  };
  type?: string;
};

export type SetSplitAmountRuleActionEntity = {
  op: 'set-split-amount';
  value: number | null;
  options?: {
    splitIndex?: number;
    method: 'fixed-amount' | 'fixed-percent' | 'formula' | 'remainder';
    formula?: string;
  };
};

export type LinkScheduleRuleActionEntity = {
  op: 'link-schedule';
  value: ScheduleEntity['id'];
};

export type PrependNoteRuleActionEntity = {
  op: 'prepend-notes';
  value: string;
};

export type AppendNoteRuleActionEntity = {
  op: 'append-notes';
  value: string;
};

export type DeleteTransactionRuleActionEntity = {
  op: 'delete-transaction';
  value: string;
};
