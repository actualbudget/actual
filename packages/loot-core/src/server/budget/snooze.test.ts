import * as db from '#server/db';
import * as sheet from '#server/sheet';
import { clearUndo, undo } from '#server/undo';
import * as monthUtils from '#shared/months';

import { app } from './app';
import { createAllBudgets } from './base';

const month = monthUtils.currentMonth();
const nextMonth = monthUtils.nextMonth(month);

beforeEach(async () => {
  await global.emptyDatabase()();
  clearUndo();
});

async function setupBudget(budgetType: 'envelope' | 'tracking') {
  await db.insertCategoryGroup({ id: 'income', name: 'Income', is_income: 1 });
  await db.insertCategoryGroup({ id: 'expenses', name: 'Expenses' });
  for (const id of ['dining', 'groceries']) {
    await db.insertCategory({ id, name: id, cat_group: 'expenses' });
    await app.handlers['budget/set-category-automations']({
      categoriesWithTemplates: [
        {
          id,
          templates: [
            {
              type: 'periodic',
              amount: 100,
              period: { period: 'month', amount: 1 },
              starting: '2016-01-01',
              directive: 'template',
              priority: 0,
            },
          ],
        },
      ],
      settings: { source: 'ui' },
    });
  }
  db.runQuery("INSERT INTO preferences (id, value) VALUES ('budgetType', ?)", [
    budgetType,
  ]);
  await sheet.loadSpreadsheet(db);
  sheet.get().meta().budgetType = budgetType;
  await createAllBudgets();
}

async function getCell(cell: string, inMonth = month) {
  await sheet.waitOnSpreadsheet();
  return sheet.getCellValue(monthUtils.sheetForMonth(inMonth), cell);
}

describe.each(['envelope', 'tracking'] as const)(
  'snoozed categories (%s)',
  budgetType => {
    beforeEach(() => setupBudget(budgetType));

    it('keep their budget when templates run, until the next month', async () => {
      await app.handlers['budget/budget-amount']({
        category: 'dining',
        month,
        amount: 2500,
      });
      await app.handlers['budget/set-snoozed']({
        category: 'dining',
        month,
        flag: true,
      });

      await app.handlers['budget/overwrite-goal-template']({ month });
      await app.handlers['budget/overwrite-goal-template']({
        month: nextMonth,
      });

      expect(await getCell('budget-dining')).toBe(2500);
      expect(await getCell('budget-groceries')).toBe(10000);
      expect(await getCell('budget-dining', nextMonth)).toBe(10000);

      await app.handlers['budget/set-snoozed']({
        category: 'dining',
        month,
        flag: false,
      });
      await app.handlers['budget/overwrite-goal-template']({ month });

      expect(await getCell('budget-dining')).toBe(10000);
    });

    it('are left alone when only they are selected', async () => {
      await app.handlers['budget/set-snoozed']({
        category: 'dining',
        month,
        flag: true,
      });

      await app.handlers['budget/apply-single-template']({
        category: 'dining',
        month,
      });

      expect(await getCell('budget-dining')).toBe(0);
      expect(await getCell('budget-groceries')).toBe(0);
    });

    it('wake up again on undo', async () => {
      await app.handlers['budget/set-snoozed']({
        category: 'dining',
        month,
        flag: true,
      });
      expect(await getCell('snoozed-dining')).toBe(true);

      await undo();

      expect(await getCell('snoozed-dining')).toBe(false);
    });
  },
);

it('end of month cleanup neither drains nor fills snoozed categories', async () => {
  await setupBudget('envelope');
  await db.insertCategory({
    id: 'savings',
    name: 'savings',
    cat_group: 'expenses',
  });
  await db.updateWithSchema('categories', {
    id: 'dining',
    cleanup_def: JSON.stringify([{ role: 'source', groupId: null }]),
    template_settings: { source: 'ui' },
  });
  for (const id of ['groceries', 'savings']) {
    await db.updateWithSchema('categories', {
      id,
      cleanup_def: JSON.stringify([{ role: 'sink', groupId: null, weight: 1 }]),
      template_settings: { source: 'ui' },
    });
  }
  await db.insertCategory({
    id: 'salary',
    name: 'salary',
    cat_group: 'income',
  });
  await db.insertAccount({ id: 'bank', name: 'bank' });
  await db.insertTransaction({
    date: `${month}-01`,
    amount: 9000,
    account: 'bank',
    category: 'salary',
  });
  await app.handlers['budget/budget-amount']({
    category: 'dining',
    month,
    amount: 5000,
  });
  for (const category of ['dining', 'groceries']) {
    await app.handlers['budget/set-snoozed']({ category, month, flag: true });
  }

  await app.handlers['budget/cleanup-goal-template']({ month });

  expect(await getCell('budget-dining')).toBe(5000);
  expect(await getCell('budget-groceries')).toBe(0);
  expect(await getCell('budget-savings')).toBe(4000);
});
