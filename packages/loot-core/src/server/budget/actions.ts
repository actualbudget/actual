// @ts-strict-ignore

import * as asyncStorage from '#platform/server/asyncStorage';
import * as db from '#server/db';
import * as sheet from '#server/sheet';
import { batchMessages } from '#server/sync';
import { getForNextMonthCoverable } from '#shared/future-buffer';
import { getLocale } from '#shared/locale';
import * as monthUtils from '#shared/months';
import { integerToCurrencyWithDecimal, safeNumber } from '#shared/util';
import type { IntegerAmount } from '#shared/util';
import type { CategoryEntity } from '#types/models';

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

export const FUTURE_BUFFER_PREF = 'futureBufferMode';

// The month automatic mode was turned on, or empty in manual mode
export async function getFutureBufferStart(): Promise<string> {
  const row = await db.first<Pick<db.DbPreference, 'value'>>(
    'SELECT value FROM preferences WHERE id = ?',
    [FUTURE_BUFFER_PREF],
  );
  return row?.value ?? '';
}

// Automatic mode sets a managed month's buffer, so the manual hold controls
// write nothing there
function isManagedMonth(month: string): boolean {
  const managed = sheet
    .get()
    .getCellValueLoose(monthUtils.sheetForMonth(month), 'buffered-managed');
  return managed === true;
}

export function dbMonth(month: string): number {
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
    LEFT JOIN categories c ON b.category = c.id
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

  const existing = db.firstSync<
    Pick<db.DbZeroBudget | db.DbReflectBudget, 'id'>
  >(`SELECT id FROM ${table} WHERE month = ? AND category = ?`, [
    dbMonth(month),
    category,
  ]);
  if (existing) {
    return db.update(table, { id: existing.id, amount });
  }
  // Sync creates the row with a NULL carryover, which continues the previous
  // month's rollover. Sending one would overwrite a flag set on another device.
  return db.insert(table, {
    id: `${dbMonth(month)}-${category}`,
    month: dbMonth(month),
    category,
    amount,
  });
}

export function setGoal({ month, category, goal, long_goal }): Promise<void> {
  const table = getBudgetTable();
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

export async function setBuffer(
  month: string,
  amount: unknown,
  {
    frozen,
    overwrite = false,
  }: {
    frozen?: boolean;
    // Write the amount even when it matches, so it also replaces an older
    // hold from another device that hasn't synced here yet
    overwrite?: boolean;
  } = {},
): Promise<void> {
  const existing = db.firstSync<
    Pick<db.DbZeroBudgetMonth, 'id' | 'buffered' | 'frozen'>
  >(`SELECT id, buffered, frozen FROM zero_budget_months WHERE id = ?`, [
    month,
  ]);
  const { buffered = 0, frozen: storedFrozen = 0 } = existing ?? {};

  // Only write the columns that change, so this doesn't send a message that
  // could overwrite another device's edit to the other column
  const changes: Partial<db.DbZeroBudgetMonth> = {};
  if (overwrite || amount !== buffered) {
    changes.buffered = amount as number;
  }
  if (frozen !== undefined && (frozen ? 1 : 0) !== storedFrozen) {
    changes.frozen = frozen ? 1 : 0;
  }
  if (Object.keys(changes).length === 0) {
    return;
  }

  if (existing) {
    return db.update('zero_budget_months', { id: existing.id, ...changes });
  }
  return db.insert('zero_budget_months', { id: month, ...changes });
}

export function setCarryover(
  table: string,
  category: string,
  month: string,
  flag: boolean,
): Promise<void> {
  const existing = db.firstSync<
    Pick<db.DbZeroBudget | db.DbReflectBudget, 'id'>
  >(`SELECT id FROM ${table} WHERE month = ? AND category = ?`, [
    month,
    category,
  ]);
  // On is stored as 2, so following months keep it (see `createCategory`
  // in base.ts). Older versions read only 1 as on, so they show it as off.
  const carryover = flag ? 2 : 0;
  if (existing) {
    return db.update(table, { id: existing.id, carryover });
  }
  return db.insert(table, {
    id: `${month}-${category}`,
    month,
    category,
    carryover,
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
      void setBudget({ category: cat.id, month, amount: 0 });
    });
  });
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

      let avg = await getCategoryAverage({
        month,
        maxMonths: 3,
        categoryId: cat.id,
      });

      if (cat.is_income === 0) {
        avg *= -1;
      }

      void setBudget({ category: cat.id, month, amount: avg });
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
      await setNMonthAvg({ month, N: 12, category: cat.id });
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
      await setNMonthAvg({ month, N: 6, category: cat.id });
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
    [category],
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

  const firstActivity = await db.first<{ date: number | null }>(
    `SELECT MIN(t.date) AS date
       FROM v_transactions_internal_alive t
       LEFT JOIN accounts a ON a.id = t.account
      WHERE t.category = ?
        AND t.date <= ?
        AND a.offbudget = 0`,
    [categoryId, db.toDateRepr(fullWindow.end)],
  );
  const window = trimWeeklyAverageWindow(
    fullWindow,
    firstActivity?.date == null ? null : db.fromDateRepr(firstActivity.date),
  );
  if (window == null) {
    return 0;
  }

  // Same filters as the `sum-amount` cells so weekly and monthly averages
  // agree on which transactions count.
  const total = await db.first<{ amount: number | null }>(
    `SELECT SUM(t.amount) AS amount
       FROM v_transactions_internal_alive t
       LEFT JOIN accounts a ON a.id = t.account
      WHERE t.category = ?
        AND t.date >= ?
        AND t.date <= ?
        AND a.offbudget = 0`,
    [categoryId, db.toDateRepr(window.start), db.toDateRepr(window.end)],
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
  const firstActivityMonth = await getFirstActivityMonth({
    categoryId,
    endMonth: firstMonth,
  });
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
          WHERE t.category = ?
            AND CAST(t.date / 100 AS INTEGER) <= ?
            AND a.offbudget = 0
       )`,
    [categoryId, endDbMonth, categoryId, endDbMonth],
  );

  return firstActivity?.month == null
    ? null
    : monthFromDbMonth(firstActivity.month);
}

export async function holdForNextMonth({
  month,
  amount,
}: {
  month: string;
  amount: number;
}): Promise<boolean> {
  if (isManagedMonth(month)) {
    return false;
  }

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

export async function resetHold({
  month,
}: {
  month: string;
}): Promise<boolean> {
  if (isManagedMonth(month)) {
    return false;
  }

  await setBuffer(month, 0);
  return true;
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
  from: CategoryEntity['id'] | 'to-budget' | 'for-next-month' | 'overbudgeted';
  amount?: IntegerAmount;
  currencyCode: string;
}): Promise<void> {
  const sheetName = monthUtils.sheetForMonth(month);
  const toBudgeted = await getSheetValue(sheetName, 'budget-' + to);
  const leftoverFrom =
    from === 'for-next-month'
      ? to === 'to-budget'
        ? 0
        : getForNextMonthCoverable({
            managed: isManagedMonth(month),
            forNextMonth: await getSheetValue(sheetName, 'buffered-selected'),
            balance: await getSheetValue(sheetName, 'leftover-' + to),
            carryover: await getSheetBoolean(sheetName, 'carryover-' + to),
          })
      : await getSheetValue(
          sheetName,
          from === 'to-budget' ? 'to-budget' : 'leftover-' + from,
        );

  // Cover provided amount (can be partial) or full overspending amount.
  const amountToCover = amount
    ? // Covering in the app provides a positive amount to cover so we invert it here
      -amount
    : await getSheetValue(sheetName, 'leftover-' + to);

  if (amountToCover >= 0 || leftoverFrom <= 0) {
    return;
  }

  // Don't go over the leftover amount of the covering category
  const coverableAmount = Math.min(Math.abs(amountToCover), leftoverFrom);

  await batchMessages(async () => {
    // To Budget and "For next month" aren't categories, so there's no
    // budget to take it from
    if (from !== 'to-budget' && from !== 'for-next-month') {
      const fromBudgeted = await getSheetValue(sheetName, 'budget-' + from);
      await setBudget({
        category: from,
        month,
        amount: fromBudgeted - coverableAmount,
      });
    }

    await setBudget({
      category: to,
      month,
      amount: toBudgeted + coverableAmount,
    });

    await addMovementNotes({
      month,
      amount: coverableAmount,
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

  const budgeted = await getSheetValue(sheetName, 'budget-' + category);
  await setBudget({ category, month, amount: budgeted + amount });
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

  // Don't exceed the available balance of the covering category.
  const coverableAmount = Math.min(Math.abs(amountToCover), categoryLeftover);

  await batchMessages(async () => {
    await setBudget({
      category,
      month,
      amount: categoryBudget - coverableAmount,
    });

    await addMovementNotes({
      month,
      amount: coverableAmount,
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

    // If we are simply moving it back into available cash to budget,
    // don't do anything else
    if (to !== 'to-budget') {
      const toBudgeted = await getSheetValue(sheetName, 'budget-' + to);
      await setBudget({ category: to, month, amount: toBudgeted + amount });
    }

    await addMovementNotes({
      month,
      amount,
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
  const dbMonths = months.map(month => dbMonth(month).toString());

  // The budget range shrinks on reload when far-future amounts are cleared,
  // which can leave saved flags beyond the latest created month. Update those
  // too so they don't flip rollover back when the range grows again.
  const afterMonth =
    months.length > 0
      ? dbMonth(months[months.length - 1])
      : dbMonth(startMonth) - 1;
  const staleFlag = flag ? 'carryover = 0' : 'carryover != 0';
  const extraRows = await db.all<{ month: number }>(
    `SELECT DISTINCT month FROM ${table}
     WHERE category = ? AND month > ? AND ${staleFlag}`,
    [category, afterMonth],
  );
  for (const row of extraRows) {
    dbMonths.push(row.month.toString());
  }

  await batchMessages(async () => {
    for (const month of dbMonths) {
      await setCarryover(table, category, month, flag);
    }
  });
}

function addNewLine(notes?: string) {
  return !notes ? '' : `${notes}\n`;
}

async function addMovementNotes({
  month,
  amount,
  to,
  from,
  currencyCode,
}: {
  month: string;
  amount: number;
  to: CategoryEntity['id'] | 'to-budget' | 'overbudgeted';
  from: CategoryEntity['id'] | 'to-budget' | 'for-next-month';
  currencyCode: string;
}) {
  const displayAmount = integerToCurrencyWithDecimal(amount, currencyCode);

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
    [from, to].filter(
      c => c !== 'to-budget' && c !== 'for-next-month' && c !== 'overbudgeted',
    ),
  );

  const fromCategoryName =
    from === 'to-budget'
      ? 'To Budget'
      : from === 'for-next-month'
        ? 'For next month'
        : categories.find(c => c.id === from)?.name;

  const toCategoryName =
    to === 'to-budget'
      ? 'To Budget'
      : to === 'overbudgeted'
        ? 'Overbudgeted'
        : categories.find(c => c.id === to)?.name;

  const note = `Reassigned ${displayAmount} from ${fromCategoryName} → ${toCategoryName} on ${displayDay}`;

  await db.update('notes', {
    id: monthBudgetNotesId,
    note: `${existingMonthBudgetNotes}- ${note}`,
  });
}

export async function resetIncomeCarryover({
  month,
}: {
  month: string;
}): Promise<boolean> {
  if (isManagedMonth(month)) {
    return false;
  }

  const table = getBudgetTable();
  const categories = await db.all<db.DbViewCategory>(
    'SELECT * FROM v_categories WHERE is_income = 1 AND tombstone = 0',
  );
  const sheetName = monthUtils.sheetForMonth(month);
  const nextMonth = dbMonth(monthUtils.nextMonth(month)).toString();

  await batchMessages(async () => {
    for (const category of categories) {
      // The reset only covers this month. If next month continues this
      // month's chain, start the chain again there so it doesn't end here.
      const chain = await getSheetBoolean(
        sheetName,
        `carryover-chain-${category.id}`,
      );
      const next = db.firstSync<
        Pick<db.DbZeroBudget | db.DbReflectBudget, 'carryover'>
      >(`SELECT carryover FROM ${table} WHERE month = ? AND category = ?`, [
        nextMonth,
        category.id,
      ]);
      if (chain && next?.carryover !== 0 && next?.carryover !== 2) {
        await setCarryover(table, category.id, nextMonth, true);
      }

      await setCarryover(table, category.id, dbMonth(month).toString(), false);
    }
  });
  return true;
}
