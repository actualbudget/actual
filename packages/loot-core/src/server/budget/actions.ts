// @ts-strict-ignore

import * as asyncStorage from '#platform/server/asyncStorage';
import * as db from '#server/db';
import * as sheet from '#server/sheet';
import { batchMessages } from '#server/sync';
import { convertAtMonthRate, getSqlDefaultCurrencyCode } from '#shared/fx/sql';
import { getLocale } from '#shared/locale';
import * as monthUtils from '#shared/months';
import { integerToCurrencyWithDecimal, safeNumber } from '#shared/util';
import type { IntegerAmount } from '#shared/util';
import type { CategoryEntity } from '#types/models';

import { BUDGET_CATEGORY_JOIN } from './budget-category-join';
import {
  getAllCurrencyLines,
  getCurrencyLine,
  getCurrencyLines,
  getLineCategory,
  getLineCurrency,
  getLineFilterSql,
  getSpendingSql,
  isLineStarted,
  storeAutomaticLine,
} from './category-currencies';
import {
  getWeeklyAverageWindow,
  trimWeeklyAverageWindow,
} from './weekly-average';

export async function getSheetValue(
  sheetName: string,
  cell: string,
): Promise<number> {
  const node = sheet.getCell(sheetName, cell);
  return safeNumber(typeof node.value === 'number' ? node.value : 0);
}

export async function getSheetBoolean(
  sheetName: string,
  cell: string,
): Promise<boolean> {
  const node = sheet.getCell(sheetName, cell);
  return typeof node.value === 'boolean' ? node.value : false;
}

// We want to only allow the positive movement of money back and
// forth. buffered should never be allowed to go into the negative,
// and you shouldn't be allowed to pull non-existent money from
// leftover.
function calcBufferedAmount(
  toBudget: number,
  buffered: number,
  amount: number,
): number {
  amount = Math.min(Math.max(amount, -buffered), Math.max(toBudget, 0));
  return buffered + amount;
}

type BudgetTable = 'reflect_budgets' | 'zero_budgets';

export function getBudgetTable(): BudgetTable {
  return isTrackingBudget() ? 'reflect_budgets' : 'zero_budgets';
}

export function isTrackingBudget(): boolean {
  const budgetType = db.firstSync<Pick<db.DbPreference, 'value'>>(
    `SELECT value FROM preferences WHERE id = ?`,
    ['budgetType'],
  );
  const val = budgetType ? budgetType.value : 'envelope';
  return val === 'tracking';
}

function dbMonth(month: string): number {
  return parseInt(month.replace('-', ''));
}

function monthFromDbMonth(month: number): string {
  const monthString = String(month).padStart(6, '0');
  return `${monthString.slice(0, 4)}-${monthString.slice(4)}`;
}

// TODO: complete list of fields.
type BudgetData = {
  is_income: 1 | 0;
  hidden: 1 | 0;
  group_hidden: 1 | 0;
  category: string;
  amount: number;
};

function getBudgetData<T extends BudgetTable>(
  table: T,
  month: string,
): Promise<BudgetData[]> {
  return db.all<
    (db.DbReflectBudget | db.DbZeroBudget) &
      Pick<
        db.DbViewCategoryWithGroupHidden,
        'is_income' | 'hidden' | 'group_hidden'
      >
  >(
    `
    SELECT b.*, c.is_income, c.hidden, g.hidden AS group_hidden
    FROM ${table} b
    ${BUDGET_CATEGORY_JOIN}
    LEFT JOIN category_groups g ON c.cat_group = g.id
    WHERE c.tombstone = 0 AND b.month = ?
  `,
    [month],
  );
}

function getAllMonths(startMonth: string): string[] {
  const { createdMonths } = sheet.get().meta();
  let latest = null;
  for (const month of createdMonths) {
    if (latest == null || month > latest) {
      latest = month;
    }
  }
  return monthUtils.rangeInclusive(startMonth, latest);
}

// TODO: Valid month format in all the functions below

export function getBudget({
  category,
  month,
}: {
  category: string;
  month: string;
}): number {
  const table = getBudgetTable();
  const existing = db.firstSync<db.DbZeroBudget | db.DbReflectBudget>(
    `SELECT * FROM ${table} WHERE month = ? AND category = ?`,
    [dbMonth(month), category],
  );
  return existing ? existing.amount || 0 : 0;
}

export function setBudget({
  category,
  month,
  amount,
}: {
  category: CategoryEntity['id'];
  month: string;
  amount: unknown;
}): Promise<void> {
  amount = safeNumber(typeof amount === 'number' ? amount : 0);
  const table = getBudgetTable();

  // A currency line is budgeted from its first month on
  if (!isLineStarted(category, month)) {
    return Promise.resolve();
  }
  if (amount !== 0) {
    void storeAutomaticLine(category);
  }

  const existing = db.firstSync<
    Pick<db.DbZeroBudget | db.DbReflectBudget, 'id'>
  >(`SELECT id FROM ${table} WHERE month = ? AND category = ?`, [
    dbMonth(month),
    category,
  ]);
  if (existing) {
    return db.update(table, { id: existing.id, amount });
  }
  return db.insert(table, {
    id: `${dbMonth(month)}-${category}`,
    month: dbMonth(month),
    category,
    amount,
  });
}

export function setGoal({ month, category, goal, long_goal }): Promise<void> {
  const table = getBudgetTable();
  if (goal != null || long_goal != null) {
    void storeAutomaticLine(category);
  }
  const existing = db.firstSync<
    Pick<db.DbZeroBudget | db.DbReflectBudget, 'id'>
  >(`SELECT id FROM ${table} WHERE month = ? AND category = ?`, [
    dbMonth(month),
    category,
  ]);
  if (existing) {
    return db.update(table, {
      id: existing.id,
      goal,
      long_goal,
    });
  }
  return db.insert(table, {
    id: `${dbMonth(month)}-${category}`,
    month: dbMonth(month),
    category,
    goal,
    long_goal,
  });
}

export function setBuffer(month: string, amount: unknown): Promise<void> {
  const existing = db.firstSync<Pick<db.DbZeroBudgetMonth, 'id'>>(
    `SELECT id FROM zero_budget_months WHERE id = ?`,
    [month],
  );
  if (existing) {
    return db.update('zero_budget_months', {
      id: existing.id,
      buffered: amount,
    });
  }
  return db.insert('zero_budget_months', { id: month, buffered: amount });
}

function setCarryover(
  table: string,
  category: string,
  month: string,
  flag: boolean,
): Promise<void> {
  if (flag) {
    void storeAutomaticLine(category);
  }
  const existing = db.firstSync<
    Pick<db.DbZeroBudget | db.DbReflectBudget, 'id'>
  >(`SELECT id FROM ${table} WHERE month = ? AND category = ?`, [
    month,
    category,
  ]);
  if (existing) {
    return db.update(table, { id: existing.id, carryover: flag ? 1 : 0 });
  }
  return db.insert(table, {
    id: `${month}-${category}`,
    month,
    category,
    carryover: flag ? 1 : 0,
  });
}

// Actions

export async function copyPreviousMonth({
  month,
}: {
  month: string;
}): Promise<void> {
  const prevMonth = dbMonth(monthUtils.prevMonth(month));
  const table = getBudgetTable();
  const budgetData = await getBudgetData(table, prevMonth.toString());

  await batchMessages(async () => {
    budgetData.forEach(prevBudget => {
      if (prevBudget.is_income === 1 && !isTrackingBudget()) {
        return;
      }
      if (prevBudget.hidden === 1 || prevBudget.group_hidden === 1) {
        return;
      }
      void setBudget({
        category: prevBudget.category,
        month,
        amount: prevBudget.amount,
      });
    });
  });
}

export async function copySinglePreviousMonth({
  month,
  category,
}: {
  month: string;
  category: string;
}): Promise<void> {
  const prevMonth = monthUtils.prevMonth(month);
  const newAmount = await getSheetValue(
    monthUtils.sheetForMonth(prevMonth),
    'budget-' + category,
  );
  await batchMessages(async () => {
    void setBudget({ category, month, amount: newAmount });
  });
}

function getGroupCategories(group: string): Promise<db.DbCategory[]> {
  return db.all<db.DbCategory>(
    `
  SELECT c.*
  FROM categories c
  LEFT JOIN category_groups g ON c.cat_group = g.id
  WHERE c.cat_group = ? AND c.tombstone = 0 AND c.hidden = 0 AND g.hidden = 0
  `,
    [group],
  );
}

export async function copyGroupPreviousMonth({
  month,
  group,
}: {
  month: string;
  group: string;
}): Promise<void> {
  const categories = await getGroupCategories(group);

  await batchMessages(async () => {
    for (const cat of categories) {
      if (cat.is_income === 1 && !isTrackingBudget()) {
        continue;
      }
      await copySinglePreviousMonth({ month, category: cat.id });
    }
  });
}

export async function setGroupNMonthAvg({
  month,
  N,
  group,
}: {
  month: string;
  N: number;
  group: string;
}): Promise<void> {
  const categories = await getGroupCategories(group);

  await batchMessages(async () => {
    for (const cat of categories) {
      if (cat.is_income === 1 && !isTrackingBudget()) {
        continue;
      }
      await setNMonthAvg({ month, N, category: cat.id });
    }
  });
}

export async function copyGroupUntilYearEnd({
  month,
  group,
}: {
  month: string;
  group: string;
}): Promise<void> {
  const categories = await getGroupCategories(group);

  await batchMessages(async () => {
    for (const cat of categories) {
      await copyUntilYearEnd({ month, category: cat.id });
    }
  });
}

export async function setZero({ month }: { month: string }): Promise<void> {
  const categories = await db.all<db.DbViewCategory>(
    'SELECT * FROM v_categories WHERE tombstone = 0',
  );

  await batchMessages(async () => {
    categories.forEach(cat => {
      if (cat.is_income === 1 && !isTrackingBudget()) {
        return;
      }
      for (const id of getBudgetLineIds(cat.id, month)) {
        void setBudget({ category: id, month, amount: 0 });
      }
    });
  });
}

// A category and its currency lines that can be budgeted in `month`
function getBudgetLineIds(categoryId: string, month: string): string[] {
  return [
    categoryId,
    ...getCurrencyLines(categoryId)
      .filter(line => isLineStarted(line.id, month))
      .map(line => line.id),
  ];
}

export async function set3MonthAvg({
  month,
}: {
  month: string;
}): Promise<void> {
  const categories = await db.all<db.DbCategory>(
    `
  SELECT c.*
  FROM categories c
  LEFT JOIN category_groups g ON c.cat_group = g.id
  WHERE c.tombstone = 0 AND c.hidden = 0 AND g.hidden = 0
  `,
  );

  await batchMessages(async () => {
    for (const cat of categories) {
      if (cat.is_income === 1 && !isTrackingBudget()) {
        continue;
      }

      for (const id of getBudgetLineIds(cat.id, month)) {
        let avg = await getCategoryAverage({
          month,
          maxMonths: 3,
          categoryId: id,
        });

        if (cat.is_income === 0) {
          avg *= -1;
        }

        void setBudget({ category: id, month, amount: avg });
      }
    }
  });
}

export async function set12MonthAvg({
  month,
}: {
  month: string;
}): Promise<void> {
  const categories = await db.all<db.DbCategory>(
    `
  SELECT c.*
  FROM categories c
  LEFT JOIN category_groups g ON c.cat_group = g.id
  WHERE c.tombstone = 0 AND c.hidden = 0 AND g.hidden = 0
  `,
  );

  await batchMessages(async () => {
    for (const cat of categories) {
      if (cat.is_income === 1 && !isTrackingBudget()) {
        continue;
      }
      for (const id of getBudgetLineIds(cat.id, month)) {
        await setNMonthAvg({ month, N: 12, category: id });
      }
    }
  });
}

export async function set6MonthAvg({
  month,
}: {
  month: string;
}): Promise<void> {
  const categories = await db.all<db.DbCategory>(
    `
  SELECT c.*
  FROM categories c
  LEFT JOIN category_groups g ON c.cat_group = g.id
  WHERE c.tombstone = 0 AND c.hidden = 0 AND g.hidden = 0
  `,
  );

  await batchMessages(async () => {
    for (const cat of categories) {
      if (cat.is_income === 1 && !isTrackingBudget()) {
        continue;
      }
      for (const id of getBudgetLineIds(cat.id, month)) {
        await setNMonthAvg({ month, N: 6, category: id });
      }
    }
  });
}

export async function setNMonthAvg({
  month,
  N,
  category,
}: {
  month: string;
  N: number;
  category: string;
}): Promise<void> {
  const categoryFromDb = await db.first<Pick<db.DbViewCategory, 'is_income'>>(
    'SELECT is_income FROM v_categories WHERE id = ?',
    [getLineCategory(category)],
  );

  let avg = await getCategoryAverage({
    month,
    maxMonths: N,
    categoryId: category,
  });

  await batchMessages(async () => {
    if (categoryFromDb.is_income === 0) {
      avg *= -1;
    }

    void setBudget({ category, month, amount: avg });
  });
}

export async function getCategoryAverage({
  month,
  maxMonths,
  categoryId,
}: {
  month: string;
  maxMonths: number;
  categoryId: string;
}): Promise<number> {
  const months = await getAverageMonths({
    month,
    maxMonths,
    categoryId,
  });
  if (months.length === 0) {
    return 0;
  }

  let sumAmount = 0;
  for (const prevMonth of months) {
    sumAmount += await getSheetValue(
      monthUtils.sheetForMonth(prevMonth),
      'sum-amount-' + categoryId,
    );
  }
  return Math.round(sumAmount / months.length);
}

// Average weekly spending (signed, like `sum-amount`) over the `numWeeks`
// complete weeks before `month`. See `getWeeklyAverageWindow` for the exact
// window. Weeks before the category's first transaction are left out.
// Not rounded: callers multiply it by the weekday count first, so rounding
// here would drift the monthly amount by up to a few minor units.
export async function getCategoryWeeklyAverage({
  month,
  numWeeks,
  categoryId,
}: {
  month: string;
  numWeeks: number;
  categoryId: string;
}): Promise<number> {
  const fullWindow = getWeeklyAverageWindow({
    month,
    numWeeks,
    today: monthUtils.currentDay(),
  });

  // Same filters and conversion as the `sum-amount` cells so weekly and
  // monthly averages agree on which transactions count, and for how much.
  const { join, amount } = getSpendingSql();
  const firstActivity = await db.first<{ date: number | null }>(
    `SELECT MIN(t.date) AS date
       FROM v_transactions_internal_alive t
       LEFT JOIN accounts a ON a.id = t.account
       ${join}
      WHERE ${getLineFilterSql(categoryId)}
        AND t.date <= ?
        AND a.offbudget = 0`,
    [db.toDateRepr(fullWindow.end)],
  );
  const window = trimWeeklyAverageWindow(
    fullWindow,
    firstActivity?.date == null ? null : db.fromDateRepr(firstActivity.date),
  );
  if (window == null) {
    return 0;
  }

  const total = await db.first<{ amount: number | null }>(
    `SELECT SUM(${amount}) AS amount
       FROM v_transactions_internal_alive t
       LEFT JOIN accounts a ON a.id = t.account
       ${join}
      WHERE ${getLineFilterSql(categoryId)}
        AND t.date >= ?
        AND t.date <= ?
        AND a.offbudget = 0`,
    [db.toDateRepr(window.start), db.toDateRepr(window.end)],
  );

  return safeNumber(total?.amount ?? 0) / window.numWeeks;
}

async function getAverageMonths({
  month,
  maxMonths,
  categoryId,
}: {
  month: string;
  maxMonths: number;
  categoryId: string;
}): Promise<string[]> {
  const firstMonth = getAverageStartMonth(month);
  let firstActivityMonth = await getFirstActivityMonth({
    categoryId,
    endMonth: firstMonth,
  });
  // A currency line has nothing before its first month
  const line = getCurrencyLine(categoryId);
  if (line) {
    const lineStart = monthFromDbMonth(line.startMonth);
    if (firstActivityMonth == null || firstActivityMonth < lineStart) {
      firstActivityMonth = lineStart;
    }
  }
  const months: string[] = [];
  let prevMonth = firstMonth;

  for (let l = 0; l < maxMonths; l++) {
    if (firstActivityMonth != null && prevMonth < firstActivityMonth) {
      break;
    }

    months.push(prevMonth);
    prevMonth = monthUtils.prevMonth(prevMonth);
  }

  return months;
}

function getAverageStartMonth(month: string): string {
  const prevMonth = monthUtils.prevMonth(month);

  if (prevMonth >= monthUtils.currentMonth()) {
    return monthUtils.prevMonth(monthUtils.currentMonth());
  }

  return prevMonth;
}

async function getFirstActivityMonth({
  categoryId,
  endMonth,
}: {
  categoryId: string;
  endMonth: string;
}): Promise<string | null> {
  const table = getBudgetTable();
  const endDbMonth = dbMonth(endMonth);
  // Transactions count where the `sum-amount` cells count them
  const { join } = getSpendingSql();
  const firstActivity = await db.first<{ month: number | null }>(
    `SELECT MIN(month) AS month
       FROM (
         SELECT month
           FROM ${table}
          WHERE category = ? AND month <= ?
         UNION ALL
         SELECT CAST(t.date / 100 AS INTEGER) AS month
           FROM v_transactions_internal_alive t
           LEFT JOIN accounts a ON a.id = t.account
           ${join}
          WHERE ${getLineFilterSql(categoryId)}
            AND CAST(t.date / 100 AS INTEGER) <= ?
            AND a.offbudget = 0
       )`,
    [categoryId, endDbMonth, endDbMonth],
  );

  return firstActivity?.month == null
    ? null
    : monthFromDbMonth(firstActivity.month);
}

// An amount of `from` (a category, a currency line or To Budget) in the
// currency of `to`, at the month's rate
function convertBetweenLines(
  amount: number,
  from: string,
  to: string,
  month: string,
): number {
  return convertAtMonthRate(
    amount,
    getLineCurrency(from),
    getLineCurrency(to),
    month,
  );
}

export async function holdForNextMonth({
  month,
  amount,
}: {
  month: string;
  amount: number;
}): Promise<boolean> {
  const row = await db.first<Pick<db.DbZeroBudgetMonth, 'buffered'>>(
    'SELECT buffered FROM zero_budget_months WHERE id = ?',
    [month],
  );

  const sheetName = monthUtils.sheetForMonth(month);
  const toBudget = await getSheetValue(sheetName, 'to-budget');

  if (toBudget > 0) {
    const bufferedAmount = calcBufferedAmount(
      toBudget,
      (row && row.buffered) || 0,
      amount,
    );

    await setBuffer(month, bufferedAmount);
    return true;
  }
  return false;
}

export async function resetHold({ month }: { month: string }): Promise<void> {
  await setBuffer(month, 0);
}

export async function coverOverspending({
  month,
  to,
  from,
  amount,
  currencyCode,
}: {
  month: string;
  to: CategoryEntity['id'] | 'to-budget';
  from: CategoryEntity['id'] | 'to-budget' | 'overbudgeted';
  amount?: IntegerAmount;
  currencyCode: string;
}): Promise<void> {
  const sheetName = monthUtils.sheetForMonth(month);
  const toBudgeted = await getSheetValue(sheetName, 'budget-' + to);
  const leftoverFrom = await getSheetValue(
    sheetName,
    from === 'to-budget' ? 'to-budget' : 'leftover-' + from,
  );

  // Cover provided amount (can be partial) or full overspending amount, in
  // the currency of the overspent category
  const amountToCover = amount
    ? // Covering in the app provides a positive amount to cover so we invert it here
      -amount
    : await getSheetValue(sheetName, 'leftover-' + to);

  if (amountToCover >= 0 || leftoverFrom <= 0) {
    return;
  }

  // Don't go over the leftover amount of the covering category, in its own
  // currency
  const neededFrom = convertBetweenLines(
    Math.abs(amountToCover),
    to,
    from,
    month,
  );
  const coverableFrom = Math.min(neededFrom, leftoverFrom);
  const covered =
    coverableFrom === neededFrom
      ? Math.abs(amountToCover)
      : convertBetweenLines(coverableFrom, from, to, month);

  await batchMessages(async () => {
    // If we are covering it from the to be budgeted amount, ignore this
    if (from !== 'to-budget') {
      const fromBudgeted = await getSheetValue(sheetName, 'budget-' + from);
      await setBudget({
        category: from,
        month,
        amount: fromBudgeted - coverableFrom,
      });
    }

    await setBudget({
      category: to,
      month,
      amount: toBudgeted + covered,
    });

    await addMovementNotes({
      month,
      amount: coverableFrom,
      receivedAmount: covered,
      to,
      from,
      currencyCode,
    });
  });
}

export async function transferAvailable({
  month,
  amount,
  category,
}: {
  month: string;
  amount: number;
  category: string;
}): Promise<void> {
  const sheetName = monthUtils.sheetForMonth(month);
  const leftover = await getSheetValue(sheetName, 'to-budget');
  amount = Math.max(Math.min(amount, leftover), 0);

  // To Budget is in the default currency
  const budgeted = await getSheetValue(sheetName, 'budget-' + category);
  await setBudget({
    category,
    month,
    amount:
      budgeted + convertBetweenLines(amount, 'to-budget', category, month),
  });
}

export async function coverOverbudgeted({
  month,
  category,
  amount,
  currencyCode,
}: {
  month: string;
  category: string;
  amount?: IntegerAmount;
  currencyCode: string;
}): Promise<void> {
  const sheetName = monthUtils.sheetForMonth(month);
  const categoryBudget = await getSheetValue(sheetName, 'budget-' + category);
  const categoryLeftover = await getSheetValue(
    sheetName,
    'leftover-' + category,
  );

  // Cover provided amount (can be partial) or full overbudgeted amount.
  const amountToCover = amount
    ? // Covering in the app provides a positive amount to cover so we invert it here
      -amount
    : await getSheetValue(sheetName, 'to-budget');

  if (amountToCover >= 0 || categoryLeftover <= 0) {
    return;
  }

  // Don't exceed the available balance of the covering category, in its own
  // currency; To Budget is in the default one.
  const neededAmount = convertBetweenLines(
    Math.abs(amountToCover),
    'to-budget',
    category,
    month,
  );
  const coverableAmount = Math.min(neededAmount, categoryLeftover);

  await batchMessages(async () => {
    await setBudget({
      category,
      month,
      amount: categoryBudget - coverableAmount,
    });

    await addMovementNotes({
      month,
      amount: coverableAmount,
      receivedAmount:
        coverableAmount === neededAmount
          ? Math.abs(amountToCover)
          : convertBetweenLines(coverableAmount, category, 'to-budget', month),
      from: category,
      to: 'overbudgeted',
      currencyCode,
    });
  });
}

export async function transferCategory({
  month,
  amount,
  from,
  to,
  currencyCode,
}: {
  month: string;
  amount: number;
  to: CategoryEntity['id'] | 'to-budget';
  from: CategoryEntity['id'] | 'to-budget';
  currencyCode: string;
}): Promise<void> {
  const sheetName = monthUtils.sheetForMonth(month);
  const fromBudgeted = await getSheetValue(sheetName, 'budget-' + from);

  await batchMessages(async () => {
    await setBudget({ category: from, month, amount: fromBudgeted - amount });

    // The amount is in the currency of `from`
    const receivedAmount = convertBetweenLines(amount, from, to, month);

    // If we are simply moving it back into available cash to budget,
    // don't do anything else
    if (to !== 'to-budget') {
      const toBudgeted = await getSheetValue(sheetName, 'budget-' + to);
      await setBudget({
        category: to,
        month,
        amount: toBudgeted + receivedAmount,
      });
    }

    await addMovementNotes({
      month,
      amount,
      receivedAmount,
      to,
      from,
      currencyCode,
    });
  });
}

export async function copyUntilYearEnd({
  month,
  category,
}: {
  month: string;
  category: string;
}): Promise<void> {
  const amount = await getSheetValue(
    monthUtils.sheetForMonth(month),
    'budget-' + category,
  );

  const yearEnd = monthUtils.getYearEnd(month);
  const { createdMonths } = sheet.get().meta();
  const futureMonths = [...(createdMonths as Set<string>)]
    .filter(m => m > month && m <= yearEnd)
    .sort();

  await batchMessages(async () => {
    for (const futureMonth of futureMonths) {
      void setBudget({ category, month: futureMonth, amount });
    }
  });
}

export async function setCategoryCarryover({
  startMonth,
  category,
  flag,
}: {
  startMonth: string;
  category: string;
  flag: boolean;
}): Promise<void> {
  const table = getBudgetTable();
  const months = getAllMonths(startMonth);

  await batchMessages(async () => {
    for (const month of months) {
      void setCarryover(table, category, dbMonth(month).toString(), flag);
    }
  });
}

function addNewLine(notes?: string) {
  return !notes ? '' : `${notes}\n`;
}

// A currency line's amounts start with its code, as amounts in another
// currency are shown everywhere else
function formatLineAmount(
  amount: number,
  line: string,
  currencyCode: string,
): string {
  const lineCurrency = getCurrencyLine(line)?.currency;
  return lineCurrency
    ? `${lineCurrency} ${integerToCurrencyWithDecimal(amount, lineCurrency)}`
    : integerToCurrencyWithDecimal(amount, currencyCode);
}

async function addMovementNotes({
  month,
  amount,
  receivedAmount = amount,
  to,
  from,
  currencyCode,
}: {
  month: string;
  amount: number;
  // What `to` received, in its currency
  receivedAmount?: number;
  to: CategoryEntity['id'] | 'to-budget' | 'overbudgeted';
  from: CategoryEntity['id'] | 'to-budget';
  currencyCode: string;
}) {
  const displayAmount = formatLineAmount(amount, from, currencyCode);
  // Not a line, 'overbudgeted' is in the default currency
  const toCurrency = getLineCurrency(to);
  const displayReceived =
    getLineCurrency(from) === toCurrency
      ? ''
      : ` (${formatLineAmount(receivedAmount, to, currencyCode)})`;

  const monthBudgetNotesId = `budget-${month}`;
  const existingMonthBudgetNotes = addNewLine(
    db.firstSync<Pick<db.DbNote, 'note'>>(
      `SELECT n.note FROM notes n WHERE n.id = ?`,
      [monthBudgetNotesId],
    )?.note,
  );

  const locale = getLocale(await asyncStorage.getItem('language'));
  const displayDay = monthUtils.format(
    monthUtils.currentDate(),
    'MMMM dd',
    locale,
  );
  const categories = await db.getCategories(
    [from, to]
      .filter(c => c !== 'to-budget' && c !== 'overbudgeted')
      .map(getLineCategory),
  );
  // A currency line is named after its category and currency
  const getName = (id: string) => {
    const name = categories.find(c => c.id === getLineCategory(id))?.name;
    const line = getCurrencyLine(id);
    return line ? `${name} (${line.currency})` : name;
  };

  const fromCategoryName = from === 'to-budget' ? 'To Budget' : getName(from);

  const toCategoryName =
    to === 'to-budget'
      ? 'To Budget'
      : to === 'overbudgeted'
        ? 'Overbudgeted'
        : getName(to);

  const note = `Reassigned ${displayAmount} from ${fromCategoryName} → ${toCategoryName}${displayReceived} on ${displayDay}`;

  await db.update('notes', {
    id: monthBudgetNotesId,
    note: `${existingMonthBudgetNotes}- ${note}`,
  });
}

export async function resetIncomeCarryover({
  month,
}: {
  month: string;
}): Promise<void> {
  const table = getBudgetTable();
  const categories = await db.all<db.DbViewCategory>(
    'SELECT * FROM v_categories WHERE is_income = 1 AND tombstone = 0',
  );

  await batchMessages(async () => {
    for (const category of categories) {
      for (const id of getBudgetLineIds(category.id, month)) {
        await setCarryover(table, id, dbMonth(month).toString(), false);
      }
    }
  });
}

// Removes a currency line from its category. Each month's budget moves into
// the category at the month's rate, which is what To Budget counted for it,
// and the line's spending counts in the category again. Both budget types
// are updated, so switching type later finds no leftover amounts.
export async function removeCurrencyLine({ id }: { id: string }) {
  const line = getCurrencyLine(id);
  if (!line) {
    return;
  }
  const defaultCurrency = getSqlDefaultCurrencyCode();

  await batchMessages(async () => {
    for (const table of ['zero_budgets', 'reflect_budgets'] as const) {
      const budgets = db.runQuery<
        Pick<db.DbZeroBudget, 'id' | 'month' | 'amount' | 'carryover'>
      >(
        `SELECT id, month, amount, carryover FROM ${table} WHERE category = ?`,
        [line.id],
        true,
      );
      for (const budget of budgets) {
        const month = monthFromDbMonth(budget.month);
        if (budget.amount) {
          const value = convertAtMonthRate(
            budget.amount,
            line.currency,
            defaultCurrency,
            month,
          );
          const own = db.firstSync<Pick<db.DbZeroBudget, 'id' | 'amount'>>(
            `SELECT id, amount FROM ${table} WHERE month = ? AND category = ?`,
            [budget.month, line.category],
          );
          if (own) {
            await db.update(table, {
              id: own.id,
              amount: safeNumber((own.amount || 0) + value),
            });
          } else {
            await db.insert(table, {
              id: `${budget.month}-${line.category}`,
              month: budget.month,
              category: line.category,
              amount: value,
            });
          }
        }
        if (budget.amount || budget.carryover) {
          await db.update(table, { id: budget.id, amount: 0, carryover: 0 });
        }
      }
    }
    // A line that is only there for its currency's spending has no row
    if (!line.automatic) {
      await db.deleteCategoryCurrency({ id: line.id });
    }
  });
}

// Clears the budgets of every currency line of the given categories and
// removes the lines, when the categories are deleted. Their budgets are
// moved by the category transfer, if any.
export async function clearCurrencyLinesOf(categoryIds: string[]) {
  const ids = new Set(categoryIds);
  await batchMessages(async () => {
    for (const line of getAllCurrencyLines()) {
      if (!ids.has(line.category)) {
        continue;
      }
      for (const table of ['zero_budgets', 'reflect_budgets'] as const) {
        const budgets = db.runQuery<Pick<db.DbZeroBudget, 'id'>>(
          `SELECT id FROM ${table}
            WHERE category = ? AND (amount != 0 OR carryover != 0)`,
          [line.id],
          true,
        );
        for (const budget of budgets) {
          await db.update(table, { id: budget.id, amount: 0, carryover: 0 });
        }
      }
      if (!line.automatic) {
        await db.deleteCategoryCurrency({ id: line.id });
      }
    }
  });
}
