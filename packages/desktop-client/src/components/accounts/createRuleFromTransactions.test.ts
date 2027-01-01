import type { TransactionEntity } from '@actual-app/core/types/models';

import { createRuleFromTransactions } from './createRuleFromTransactions';

function makeTransaction(
  fields: Partial<TransactionEntity> & Pick<TransactionEntity, 'id'>,
): TransactionEntity {
  return { account: 'checking', amount: -1000, date: '2026-12-01', ...fields };
}

function createRuleFromAll(transactions: TransactionEntity[]) {
  return createRuleFromTransactions(
    transactions,
    transactions.map(t => t.id),
  );
}

function setCategory(value: string | null) {
  return {
    op: 'set',
    field: 'category',
    value,
    type: 'id',
    options: { splitIndex: 0 },
  };
}

const netflix = makeTransaction({
  id: 'netflix-1',
  payee: 'netflix',
  imported_payee: 'NETFLIX.COM',
  amount: -1599,
  category: 'subscriptions',
});

const spotify = makeTransaction({
  id: 'spotify-1',
  payee: 'spotify',
  amount: -1099,
  category: 'subscriptions',
});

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
      expect(createRuleFromTransactions([netflix], ['netflix-1'])).toEqual({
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
        actions: [setCategory('subscriptions')],
      });
    });

    it('matches the payee when there is no imported payee', () => {
      expect(
        createRuleFromTransactions([spotify], ['spotify-1']).conditions[0],
      ).toEqual({ field: 'payee', op: 'is', value: 'spotify', type: 'id' });
    });

    it('recreates the splits of a split transaction', () => {
      expect(createRuleFromTransactions(split, ['parent'])).toEqual(splitRule);
    });

    it('recreates the whole split when only one of its children is selected', () => {
      expect(createRuleFromTransactions(split, ['child-2'])).toEqual(splitRule);
    });

    it('counts a split selected with its children as one transaction', () => {
      expect(
        createRuleFromTransactions(split, ['parent', 'child-1', 'child-2']),
      ).toEqual(splitRule);
    });

    it('counts two children of the same split as one transaction', () => {
      expect(createRuleFromTransactions(split, ['child-1', 'child-2'])).toEqual(
        splitRule,
      );
    });

    it('ignores selected ids that are not transactions', () => {
      expect(
        createRuleFromTransactions(
          [netflix],
          ['netflix-1', 'preview/schedule-1/2026-12-24'],
        ),
      ).toEqual(createRuleFromTransactions([netflix], ['netflix-1']));
    });
  });

  describe('with several transactions', () => {
    it('matches any of the payees without the amount, and sets their shared category', () => {
      expect(createRuleFromAll([netflix, spotify])).toEqual({
        stage: null,
        conditionsOp: 'and',
        conditions: [
          {
            field: 'payee',
            op: 'oneOf',
            value: ['netflix', 'spotify'],
            type: 'id',
          },
        ],
        actions: [setCategory('subscriptions')],
      });
    });

    it('lists each payee once', () => {
      const secondNetflix = { ...netflix, id: 'netflix-2' };

      expect(
        createRuleFromAll([netflix, secondNetflix, spotify]).conditions,
      ).toEqual([
        {
          field: 'payee',
          op: 'oneOf',
          value: ['netflix', 'spotify'],
          type: 'id',
        },
      ]);
    });

    it('matches the payee with "is" when all transactions share one payee', () => {
      const secondNetflix = { ...netflix, id: 'netflix-2' };

      expect(createRuleFromAll([netflix, secondNetflix]).conditions).toEqual([
        { field: 'payee', op: 'is', value: 'netflix', type: 'id' },
      ]);
    });

    it('leaves the category empty when the categories differ', () => {
      const music = { ...spotify, category: 'music' };

      expect(createRuleFromAll([netflix, music]).actions).toEqual([
        setCategory(null),
      ]);
    });

    it('ignores uncategorized transactions when finding the shared category', () => {
      const uncategorized = { ...spotify, category: undefined };

      expect(createRuleFromAll([uncategorized, netflix]).actions).toEqual([
        setCategory('subscriptions'),
      ]);
    });

    it('leaves out transactions without a payee, including their category', () => {
      const withoutPayee = makeTransaction({
        id: 'cinema-1',
        payee: null,
        category: 'entertainment',
      });

      const rule = createRuleFromAll([netflix, withoutPayee, spotify]);

      expect(rule.conditions).toEqual([
        {
          field: 'payee',
          op: 'oneOf',
          value: ['netflix', 'spotify'],
          type: 'id',
        },
      ]);
      expect(rule.actions).toEqual([setCategory('subscriptions')]);
    });

    it('leaves the payees and the category empty when no transaction has a payee', () => {
      const groceries = [
        makeTransaction({ id: 'cash-1', payee: null, category: 'food' }),
        makeTransaction({ id: 'cash-2', payee: null, category: 'food' }),
      ];

      const rule = createRuleFromAll(groceries);

      expect(rule.conditions).toEqual([
        { field: 'payee', op: 'oneOf', value: [], type: 'id' },
      ]);
      expect(rule.actions).toEqual([setCategory(null)]);
    });

    it('leaves out transfers', () => {
      const transfer = makeTransaction({
        id: 'transfer-1',
        payee: 'savings-transfer-payee',
        transfer_id: 'transfer-2',
        category: 'savings',
      });

      const rule = createRuleFromAll([netflix, transfer, spotify]);

      expect(rule.conditions).toEqual([
        {
          field: 'payee',
          op: 'oneOf',
          value: ['netflix', 'spotify'],
          type: 'id',
        },
      ]);
      expect(rule.actions).toEqual([setCategory('subscriptions')]);
    });

    it('keeps the rule for several transactions when only one is left after leaving some out', () => {
      const transfer = makeTransaction({
        id: 'transfer-1',
        payee: 'savings-transfer-payee',
        transfer_id: 'transfer-2',
      });

      expect(createRuleFromAll([netflix, transfer])).toEqual({
        stage: null,
        conditionsOp: 'and',
        conditions: [
          { field: 'payee', op: 'is', value: 'netflix', type: 'id' },
        ],
        actions: [setCategory('subscriptions')],
      });
    });

    it('uses only the selected children of a split', () => {
      const aldi = makeTransaction({
        id: 'aldi-1',
        payee: 'aldi',
        category: 'food',
      });

      const rule = createRuleFromTransactions(
        [...split, aldi],
        ['child-1', 'aldi-1'],
      );

      expect(rule.conditions).toEqual([
        { field: 'payee', op: 'oneOf', value: ['kroger', 'aldi'], type: 'id' },
      ]);
      expect(rule.actions).toEqual([setCategory('food')]);
    });

    it('leaves out a selected child without its own payee, including its category', () => {
      const [parent, child, sibling] = split;
      const childWithoutPayee = { ...child, payee: null };

      const rule = createRuleFromTransactions(
        [parent, childWithoutPayee, sibling, netflix],
        ['child-1', 'netflix-1'],
      );

      expect(rule.conditions).toEqual([
        { field: 'payee', op: 'is', value: 'netflix', type: 'id' },
      ]);
      expect(rule.actions).toEqual([setCategory('subscriptions')]);
    });

    it('leaves the category empty and adds no splits when a split transaction is selected', () => {
      const rule = createRuleFromTransactions(
        [...split, netflix],
        ['parent', 'netflix-1'],
      );

      expect(rule.conditions).toEqual([
        {
          field: 'payee',
          op: 'oneOf',
          value: ['kroger', 'netflix'],
          type: 'id',
        },
      ]);
      expect(rule.actions).toEqual([setCategory(null)]);
    });
  });
});
