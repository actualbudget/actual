import * as db from '#server/db';
import { handlers } from '#server/main';
import { Action } from '#server/rules/action';
import { Rule } from '#server/rules/rule';
import { getStoredDecimalPlaces, setStoredDecimalPlaces } from '#shared/util';

beforeEach(async () => {
  await global.emptyDatabase()();
  setStoredDecimalPlaces(2);
});

describe('amountDecimalPlaces preference', () => {
  it('changes native precision only while the budget has no transactions', async () => {
    await handlers['preferences/save']({
      id: 'amountDecimalPlaces',
      value: '0',
    });
    expect(getStoredDecimalPlaces()).toBe(0);

    await handlers['preferences/save']({
      id: 'amountDecimalPlaces',
      value: '3',
    });
    expect(getStoredDecimalPlaces()).toBe(3);

    await db.insertAccount({ id: 'acct-1', name: 'Checking' });
    await db.insertTransaction({
      id: 'tx-1',
      account: 'acct-1',
      date: '2026-01-01',
      amount: 1234,
    });

    await expect(
      handlers['preferences/save']({
        id: 'amountDecimalPlaces',
        value: '2',
      }),
    ).rejects.toThrow(/transactions/);
    expect(getStoredDecimalPlaces()).toBe(3);

    // Saving the current precision still succeeds
    await handlers['preferences/save']({
      id: 'amountDecimalPlaces',
      value: '3',
    });

    const tx = await db.getTransaction('tx-1');
    expect(tx?.amount).toBe(1234);
  });

  it.each([
    ['budgeted amount', 'reflect_budgets', 500, null],
    ['goal', 'zero_budgets', 0, 500],
  ])(
    'keeps native precision once the budget has a %s',
    async (_, table, amount, goal) => {
      db.runQuery(
        `INSERT INTO ${table} (id, month, category, amount, goal) VALUES ('202601-cat', 202601, 'cat', ?, ?)`,
        [amount, goal],
      );

      await expect(
        handlers['preferences/save']({
          id: 'amountDecimalPlaces',
          value: '0',
        }),
      ).rejects.toThrow(/goals/);
      expect(getStoredDecimalPlaces()).toBe(2);
    },
  );

  it('rejects invalid amountDecimalPlaces values', async () => {
    await expect(
      handlers['preferences/save']({
        id: 'amountDecimalPlaces',
        value: 'abc',
      }),
    ).rejects.toThrow(/invalid/i);
  });

  it('splits native 0dp and 3dp amounts without hidden sub-unit fractions', () => {
    const remainderRule = new Rule({
      id: 'split-remainder',
      stage: null,
      conditionsOp: 'and',
      conditions: [],
      actions: [
        new Action('set-split-amount', null, null, {
          splitIndex: 1,
          method: 'remainder',
        }),
        new Action('set-split-amount', null, null, {
          splitIndex: 2,
          method: 'remainder',
        }),
        new Action('set-split-amount', null, null, {
          splitIndex: 3,
          method: 'remainder',
        }),
      ],
    });

    // 1000 yen stored at 0dp splits cleanly into 333 / 333 / 334
    const jpyResult = remainderRule.execActions<{
      amount: number;
      subtransactions?: Array<{ amount: number }>;
    }>({ amount: 1000 });
    expect(jpyResult.subtransactions?.map(t => t.amount)).toEqual([
      333, 333, 334,
    ]);

    // 10.000 KWD stored at 3dp (10000 fils) splits cleanly into 3333 / 3333 / 3334
    const kwdResult = remainderRule.execActions<{
      amount: number;
      subtransactions?: Array<{ amount: number }>;
    }>({ amount: 10000 });
    expect(kwdResult.subtransactions?.map(t => t.amount)).toEqual([
      3333, 3333, 3334,
    ]);
  });
});
