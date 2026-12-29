import * as db from '#server/db';
import type {
  RuleConditionEntity,
  TransactionFilterEntity,
} from '#types/models';

import { app } from './app';

const payeeCondition: RuleConditionEntity = {
  field: 'payee',
  op: 'is',
  value: 'payee-1',
  type: 'id',
};

const amountCondition: RuleConditionEntity = {
  field: 'amount',
  op: 'gt',
  value: 1000,
  options: { inflow: true, outflow: false },
};

beforeEach(async () => {
  await global.emptyDatabase()();
});

async function getFilterRow(id: string) {
  return await db.first<db.DbTransactionFilter>(
    'SELECT * FROM transaction_filters WHERE id = ?',
    [id],
  );
}

function savedFilter(
  fields: Partial<TransactionFilterEntity>,
): TransactionFilterEntity {
  return {
    id: 'existing',
    name: 'Existing',
    conditionsOp: 'and',
    conditions: [payeeCondition],
    tombstone: false,
    ...fields,
  };
}

describe('filters app', () => {
  describe('filter-create', () => {
    it('stores the filter and returns its id', async () => {
      const id = await app.handlers['filter-create']({
        state: {
          name: 'Groceries',
          conditions: [payeeCondition, amountCondition],
          conditionsOp: 'or',
        },
        filters: [],
      });

      const row = await getFilterRow(id);
      expect(row).toMatchObject({
        id,
        name: 'Groceries',
        conditions_op: 'or',
        tombstone: 0,
      });
      expect(JSON.parse(row?.conditions ?? '')).toEqual([
        payeeCondition,
        amountCondition,
      ]);
    });

    it('requires a name and at least one condition', async () => {
      await expect(
        app.handlers['filter-create']({
          state: { name: '', conditions: [payeeCondition] },
          filters: [],
        }),
      ).rejects.toThrow('Filter name is required');

      await expect(
        app.handlers['filter-create']({
          state: { name: 'Groceries', conditions: [] },
          filters: [],
        }),
      ).rejects.toThrow('Conditions are required');

      await expect(
        app.handlers['filter-create']({
          state: { name: 'Groceries' },
          filters: [],
        }),
      ).rejects.toThrow('Conditions are required');
    });

    it('rejects a name that is already taken', async () => {
      await app.handlers['filter-create']({
        state: { name: 'Groceries', conditions: [payeeCondition] },
        filters: [],
      });

      await expect(
        app.handlers['filter-create']({
          state: { name: 'Groceries', conditions: [amountCondition] },
          filters: [],
        }),
      ).rejects.toThrow('There is already a filter named Groceries');
    });

    it('rejects conditions that another saved filter already has', async () => {
      const sameOptionsInOtherOrder: RuleConditionEntity = {
        ...amountCondition,
        options: { outflow: false, inflow: true },
      };

      await expect(
        app.handlers['filter-create']({
          state: {
            name: 'Groceries',
            conditions: [amountCondition],
            conditionsOp: 'and',
          },
          filters: [savedFilter({ conditions: [sameOptionsInOtherOrder] })],
        }),
      ).rejects.toThrow(
        'Duplicate filter warning: conditions already exist. Filter name: Existing',
      );
    });

    it('ignores deleted filters and filters with other conditions', async () => {
      const id = await app.handlers['filter-create']({
        state: {
          name: 'Groceries',
          conditions: [payeeCondition],
          conditionsOp: 'and',
        },
        filters: [
          savedFilter({ id: 'deleted', tombstone: true }),
          savedFilter({ id: 'other', conditions: [amountCondition] }),
        ],
      });

      expect(await getFilterRow(id)).toMatchObject({ name: 'Groceries' });
    });
  });

  describe('filter-update', () => {
    it('renames a filter without matching its own conditions', async () => {
      const id = await app.handlers['filter-create']({
        state: {
          name: 'Groceries',
          conditions: [payeeCondition],
          conditionsOp: 'and',
        },
        filters: [],
      });

      await app.handlers['filter-update']({
        state: {
          id,
          name: 'Food',
          conditions: [payeeCondition],
          conditionsOp: 'and',
        },
        filters: [savedFilter({ id, name: 'Groceries' })],
      });

      expect(await getFilterRow(id)).toMatchObject({ name: 'Food' });
    });

    it('requires conditions', async () => {
      const id = await app.handlers['filter-create']({
        state: { name: 'Groceries', conditions: [payeeCondition] },
        filters: [],
      });

      await expect(
        app.handlers['filter-update']({
          state: { id, name: 'Food' },
          filters: [],
        }),
      ).rejects.toThrow('Conditions are required');
      expect(await getFilterRow(id)).toMatchObject({ name: 'Groceries' });
    });

    it('rejects the name of another filter', async () => {
      await app.handlers['filter-create']({
        state: { name: 'Groceries', conditions: [payeeCondition] },
        filters: [],
      });
      const id = await app.handlers['filter-create']({
        state: { name: 'Bills', conditions: [amountCondition] },
        filters: [],
      });

      await expect(
        app.handlers['filter-update']({
          state: { id, name: 'Groceries', conditions: [amountCondition] },
          filters: [],
        }),
      ).rejects.toThrow('There is already a filter named Groceries');
    });
  });
});
