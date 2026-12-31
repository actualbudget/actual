import type {
  NewRuleEntity,
  RuleActionEntity,
  RuleConditionEntity,
  TransactionEntity,
} from '@actual-app/core/types/models';

export function createRuleFromTransactions(
  transactions: TransactionEntity[],
): NewRuleEntity {
  const ruleTransaction = transactions[0];
  const childTransactions = transactions.filter(
    t => t.parent_id === ruleTransaction.id,
  );

  const payeeCondition = ruleTransaction.imported_payee
    ? ({
        field: 'imported_payee',
        op: 'is',
        value: ruleTransaction.imported_payee,
        type: 'string',
      } satisfies RuleConditionEntity)
    : ({
        field: 'payee',
        op: 'is',
        value: ruleTransaction.payee!,
        type: 'id',
      } satisfies RuleConditionEntity);
  const amountCondition = {
    field: 'amount',
    op: 'isapprox',
    value: ruleTransaction.amount,
    type: 'number',
  } satisfies RuleConditionEntity;

  return {
    stage: null,
    conditionsOp: 'and',
    conditions: [payeeCondition, amountCondition],
    actions: [
      ...(childTransactions.length === 0
        ? [
            {
              op: 'set',
              field: 'category',
              value: ruleTransaction.category,
              type: 'id',
              options: {
                splitIndex: 0,
              },
            } satisfies RuleActionEntity,
          ]
        : []),
      ...childTransactions.flatMap((sub, index) => [
        {
          op: 'set-split-amount',
          value: sub.amount,
          options: {
            splitIndex: index + 1,
            method: 'fixed-amount',
          },
        } satisfies RuleActionEntity,
        {
          op: 'set',
          field: 'category',
          value: sub.category,
          type: 'id',
          options: {
            splitIndex: index + 1,
          },
        } satisfies RuleActionEntity,
      ]),
    ],
  } satisfies NewRuleEntity;
}
