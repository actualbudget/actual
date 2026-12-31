import type {
  NewRuleEntity,
  RuleActionEntity,
  RuleConditionEntity,
  TransactionEntity,
} from '@actual-app/core/types/models';

export function createRuleFromTransactions(
  transactions: TransactionEntity[],
  selectedIds: string[],
): NewRuleEntity {
  const selectedIdSet = new Set(selectedIds);
  const selected = transactions.filter(t => selectedIdSet.has(t.id));
  // A split counts once, whether its parent, its children or both are selected
  const selectedCount = new Set(selected.map(t => t.parent_id ?? t.id)).size;

  return selectedCount < 2
    ? createRuleFromOneTransaction(transactions)
    : createRuleFromSeveralTransactions(transactions, selected);
}

function createRuleFromOneTransaction(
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

function createRuleFromSeveralTransactions(
  transactions: TransactionEntity[],
  selected: TransactionEntity[],
): NewRuleEntity {
  const payeesById = new Map(transactions.map(t => [t.id, t.payee]));
  // A payee rule can never match transfers or transactions without a payee,
  // so they don't count towards the category either
  const matchable = selected.flatMap(transaction => {
    const payee =
      transaction.payee ??
      (transaction.parent_id ? payeesById.get(transaction.parent_id) : null);
    return transaction.transfer_id || !payee ? [] : [{ transaction, payee }];
  });

  const payees = [...new Set(matchable.map(({ payee }) => payee))];
  const payeeCondition =
    payees.length === 1
      ? ({
          field: 'payee',
          op: 'is',
          value: payees[0],
          type: 'id',
        } satisfies RuleConditionEntity)
      : ({
          field: 'payee',
          op: 'oneOf',
          value: payees,
          type: 'id',
        } satisfies RuleConditionEntity);

  // A split parent's category is spread over its children, so none is shared
  const hasSplit = matchable.some(({ transaction }) => transaction.is_parent);
  const categories = new Set(
    matchable.flatMap(({ transaction }) =>
      transaction.category ? [transaction.category] : [],
    ),
  );
  const sharedCategory =
    !hasSplit && categories.size === 1 ? [...categories][0] : null;

  return {
    stage: null,
    conditionsOp: 'and',
    conditions: [payeeCondition],
    actions: [
      {
        op: 'set',
        field: 'category',
        value: sharedCategory,
        type: 'id',
        options: {
          splitIndex: 0,
        },
      } satisfies RuleActionEntity,
    ],
  } satisfies NewRuleEntity;
}
