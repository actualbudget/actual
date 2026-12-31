import type { TransactionEntity } from '@actual-app/core/types/models';

import { createRuleFromTransactions } from './createRuleFromTransactions';

function makeTransaction(
  fields: Partial<TransactionEntity> & Pick<TransactionEntity, 'id'>,
): TransactionEntity {
  return { account: 'checking', amount: -1000, date: '2026-12-01', ...fields };
}

const split = [
  makeTransaction({
    id: 'parent',
    is_parent: true,
    payee: 'kroger',
    imported_payee: 'KROGER #123',
    amount: -12000,
  }),
  makeTransaction({
    id: 'child-1',
    is_child: true,
    parent_id: 'parent',
    payee: 'kroger',
    amount: -8000,
    category: 'food',
  }),
  makeTransaction({
    id: 'child-2',
    is_child: true,
    parent_id: 'parent',
    payee: 'kroger',
    amount: -4000,
    category: 'household',
  }),
];

const splitRule = {
  stage: null,
  conditionsOp: 'and',
  conditions: [
    { field: 'imported_payee', op: 'is', value: 'KROGER #123', type: 'string' },
    { field: 'amount', op: 'isapprox', value: -12000, type: 'number' },
  ],
  actions: [
    {
      op: 'set-split-amount',
      value: -8000,
      options: { splitIndex: 1, method: 'fixed-amount' },
    },
    {
      op: 'set',
      field: 'category',
      value: 'food',
      type: 'id',
      options: { splitIndex: 1 },
    },
    {
      op: 'set-split-amount',
      value: -4000,
      options: { splitIndex: 2, method: 'fixed-amount' },
    },
    {
      op: 'set',
      field: 'category',
      value: 'household',
      type: 'id',
      options: { splitIndex: 2 },
    },
  ],
};

describe('createRuleFromTransactions', () => {
  describe('with one transaction', () => {
    it('matches the imported payee and the amount, and sets the category', () => {
      const transaction = makeTransaction({
        id: 'netflix-1',
        payee: 'netflix',
        imported_payee: 'NETFLIX.COM',
        amount: -1599,
        category: 'subscriptions',
      });

      expect(createRuleFromTransactions([transaction])).toEqual({
        stage: null,
        conditionsOp: 'and',
        conditions: [
          {
            field: 'imported_payee',
            op: 'is',
            value: 'NETFLIX.COM',
            type: 'string',
          },
          { field: 'amount', op: 'isapprox', value: -1599, type: 'number' },
        ],
        actions: [
          {
            op: 'set',
            field: 'category',
            value: 'subscriptions',
            type: 'id',
            options: { splitIndex: 0 },
          },
        ],
      });
    });

    it('matches the payee when there is no imported payee', () => {
      const transaction = makeTransaction({
        id: 'netflix-1',
        payee: 'netflix',
        amount: -1599,
      });

      expect(createRuleFromTransactions([transaction]).conditions[0]).toEqual({
        field: 'payee',
        op: 'is',
        value: 'netflix',
        type: 'id',
      });
    });

    it('recreates the splits of a split transaction', () => {
      expect(createRuleFromTransactions(split)).toEqual(splitRule);
    });
  });
});
