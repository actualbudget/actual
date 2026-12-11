// @ts-strict-ignore
import { getClock } from '@actual-app/crdt';

import * as connection from '#platform/server/connection';
import { logger } from '#platform/server/log';
import {
  getBankSyncError,
  getDownloadError,
  getSyncError,
  getTestKeyError,
} from '#shared/errors';
import { getSqlDefaultCurrencyCode } from '#shared/fx/sql';
import * as monthUtils from '#shared/months';
import { q } from '#shared/query';
import {
  deleteTransaction,
  ungroupTransactions,
  updateTransaction,
} from '#shared/transactions';
import { integerToAmount } from '#shared/util';
import type { Handlers } from '#types/handlers';
import type {
  AccountEntity,
  CategoryEntity,
  CategoryGroupEntity,
  RecurConfig,
  ScheduleEntity,
} from '#types/models';
import type { ServerHandlers } from '#types/server-handlers';

import type { SyncResponse } from './accounts/app';
import { addTransactions } from './accounts/sync';
import {
  automationsToExternal,
  automationsToInternal,
  checkPercentageTotals,
  cleanupToInternal,
} from './api-automations';
import type { APICleanupGroup } from './api-automations';
import {
  accountGroupModel,
  accountModel,
  budgetModel,
  categoryGroupModel,
  categoryModel,
  exchangeRateModel,
  payeeModel,
  remoteFileModel,
  ruleModel,
  scheduleModel,
  tagModel,
} from './api-models';
import type { AmountOPType, APIScheduleEntity } from './api-models';
import { aqlQuery } from './aql';
import { isTrackingBudget } from './budget/actions';
import {
  fromLineMonth,
  getCurrencyLine,
  getCurrencyLines,
  isLineStarted,
} from './budget/category-currencies';
import { CategoryTemplateContext } from './budget/category-template-context';
import { getNoteTemplates } from './budget/text-templates';
import * as cloudStorage from './cloud-storage';
import type { RemoteFile } from './cloud-storage';
import * as db from './db';
import { APIError, withErrorCode } from './errors';
import {
  checkAccountCurrencyChange,
  checkMultipleCurrenciesEnabled,
} from './fx/accountCurrency';
import { runMutator } from './mutators';
import * as prefs from './prefs';
import { getScheduleDates } from './schedules/occurrences';
import * as sheet from './sheet';
import { batchMessages, setSyncingMode } from './sync';

let IMPORT_MODE = false;

// The API is different in two ways: we never want undo enabled, and
// we also need to notify the UI manually if stuff has changed (if
// they are connecting to an already running instance, the UI should
// update). The wrapper handles that.
function withMutation<Params extends Array<unknown>, ReturnType>(
  handler: (...args: Params) => Promise<ReturnType>,
) {
  return (...args: Params) => {
    return runMutator(
      async () => {
        const latestTimestamp = getClock().timestamp.toString();
        const result = await handler(...args);

        const rows = await db.all<Pick<db.DbCrdtMessage, 'dataset'>>(
          'SELECT DISTINCT dataset FROM messages_crdt WHERE timestamp > ?',
          [latestTimestamp],
        );

        // Only send the sync event if anybody else is connected
        if (connection.getNumClients() > 1) {
          connection.send('sync-event', {
            type: 'success',
            tables: rows.map(row => row.dataset),
          });
        }

        return result;
      },
      { undoDisabled: true },
    );
  };
}

let handlers = {} as unknown as Handlers;

async function validateMonth(month) {
  if (!month.match(/^\d{4}-\d{2}$/)) {
    throw APIError('Invalid month format, use YYYY-MM: ' + month);
  }

  if (!IMPORT_MODE) {
    const { start, end } = await handlers['get-budget-bounds']();
    const range = monthUtils.rangeInclusive(start, end);
    if (!range.includes(month)) {
      throw APIError('No budget exists for month: ' + month);
    }
  }
}

async function validateExpenseCategory(debug, id) {
  if (id == null) {
    throw APIError(`${debug}: category id is required`);
  }

  const row = await db.first<Pick<db.DbCategory, 'is_income'>>(
    'SELECT is_income FROM categories WHERE id = ?',
    [id],
  );

  if (!row) {
    throw APIError(`${debug}: category "${id}" does not exist`);
  }

  if (row.is_income !== 0) {
    throw APIError(`${debug}: category "${id}" is not an expense category`);
  }
}

// A `#template` line that fails to parse becomes an error template, which the
// template runner skips, so it is rejected here instead.
async function getCategoryTemplates(debug, categoryId) {
  // A note's templates are parsed in memory rather than stored in `goal_def`,
  // so reading them writes nothing. Applying stores them itself.
  const { source } = await db.first<{ source: string }>(
    `SELECT COALESCE(JSON_EXTRACT(template_settings, '$.source'), 'notes') AS source
       FROM categories WHERE id = ?`,
    [categoryId],
  );
  const templates =
    source === 'ui'
      ? ((await handlers['budget/get-category-automations'](categoryId))[
          categoryId
        ] ?? [])
      : ((await getNoteTemplates([categoryId]))[0]?.templates ?? []);
  if (templates.length === 0) {
    throw APIError(`${debug}: category "${categoryId}" has no template`);
  }
  const parseErrors = templates.flatMap(template =>
    template.type === 'error'
      ? [`${template.line}\nError: ${template.error}`]
      : [],
  );
  if (parseErrors.length > 0) {
    throw APIError(`${debug}: ${parseErrors.join('\n\n')}`);
  }
  return templates;
}

function validateDay(name: string, value: string) {
  if (typeof value !== 'string' || !monthUtils.isValidYearMonthDay(value)) {
    throw APIError(`Invalid ${name}, use YYYY-MM-DD: ${value}`);
  }
}

function validateScheduleDate(date: RecurConfig | string) {
  if (typeof date === 'string') {
    validateDay('schedule date', date);
    return;
  }
  if (date == null || typeof date !== 'object') {
    throw APIError('date must be a YYYY-MM-DD string or a RecurConfig');
  }

  validateDay('recurrence start date', date.start);
  if (
    date.interval != null &&
    !(Number.isInteger(date.interval) && date.interval > 0)
  ) {
    throw APIError(`interval must be a positive integer: ${date.interval}`);
  }
  if (date.endMode === 'on_date') {
    validateDay('recurrence end date', date.endDate);
  }
  if (
    date.endMode === 'after_n_occurrences' &&
    !(Number.isInteger(date.endOccurrences) && date.endOccurrences > 0)
  ) {
    throw APIError(
      `endOccurrences must be a positive integer: ${date.endOccurrences}`,
    );
  }
}

function checkFileOpen() {
  if (!(prefs.getPrefs() || {}).id) {
    throw APIError('No budget file is open');
  }
}

// Account currencies and exchange rates can only be set while multiple
// currencies are on, which also needs a default currency they support
function checkMultiCurrencyEnabled() {
  try {
    checkMultipleCurrenciesEnabled();
  } catch {
    throw APIError(
      'Multiple currencies are not enabled: turn on the currency and multiCurrency feature flags and set a default currency',
    );
  }
}

let batchPromise = null;

handlers['api/batch-budget-start'] = async function () {
  if (batchPromise) {
    throw APIError('Cannot start a batch process: batch already started');
  }

  // If we are importing, all we need to do is start a raw database
  // transaction. Updating spreadsheet cells doesn't go through the
  // syncing layer in that case.
  if (IMPORT_MODE) {
    void db.asyncTransaction(() => {
      return new Promise((resolve, reject) => {
        batchPromise = { resolve, reject };
      });
    });
  } else {
    void batchMessages(() => {
      return new Promise((resolve, reject) => {
        batchPromise = { resolve, reject };
      });
    });
  }
};

handlers['api/batch-budget-end'] = async function () {
  if (!batchPromise) {
    throw APIError('Cannot end a batch process: no batch started');
  }

  batchPromise.resolve();
  batchPromise = null;
};

handlers['api/load-budget'] = async function ({ id }) {
  const { id: currentId } = prefs.getPrefs() || {};

  if (currentId !== id) {
    connection.send('start-load');
    const { error } = await handlers['load-budget']({ id });

    if (!error) {
      connection.send('finish-load');
    } else {
      connection.send('show-budgets');

      throw withErrorCode(new Error(getSyncError(error, id)), error);
    }
  }
};

handlers['api/download-budget'] = async function ({ syncId, password }) {
  const { id: currentId } = prefs.getPrefs() || {};
  if (currentId) {
    await handlers['close-budget']();
  }

  const budgets = await handlers['get-budgets']();
  const localBudget = budgets.find(b => b.groupId === syncId);
  let remoteBudget: RemoteFile;

  // Load a remote file if we could not find the file locally
  if (!localBudget) {
    const files = await handlers['get-remote-files']();
    if (!files) {
      throw withErrorCode(
        new Error('Could not get remote files'),
        'network-failure',
      );
    }
    const file = files.find(f => f.groupId === syncId);
    if (!file) {
      throw withErrorCode(
        new Error(
          `Budget "${syncId}" not found. Check the sync id of your budget in the Advanced section of the settings page.`,
        ),
        'budget-not-found',
      );
    }

    remoteBudget = file;
  }

  const activeFile = remoteBudget ? remoteBudget : localBudget;

  // Set the e2e encryption keys
  if (activeFile.encryptKeyId) {
    if (!password) {
      throw withErrorCode(
        new Error(
          `File ${activeFile.name} is encrypted. Please provide a password.`,
        ),
        'missing-key',
      );
    }

    const result = await handlers['key-test']({
      cloudFileId: remoteBudget ? remoteBudget.fileId : localBudget.cloudFileId,
      password,
    });
    if (result.error) {
      throw withErrorCode(
        new Error(getTestKeyError(result.error)),
        result.error.reason,
      );
    }
  }

  // Sync the local budget file
  if (localBudget) {
    await handlers['load-budget']({ id: localBudget.id });
    const result = await handlers['sync-budget']();
    if (result.error) {
      throw withErrorCode(
        new Error(
          getSyncError(result.error.reason, localBudget.id, result.error.meta),
        ),
        result.error.reason,
      );
    }
    return;
  }

  // Download the remote file (no need to perform a sync as the file will already be up-to-date)
  const result = await handlers['download-budget']({
    cloudFileId: remoteBudget.fileId,
    localId: budgets.find(b => b.cloudFileId === remoteBudget.fileId)?.id,
  });
  if (result.error) {
    logger.log('Full error details', result.error);
    throw withErrorCode(
      new Error(getDownloadError(result.error)),
      result.error.reason,
    );
  }
  await handlers['load-budget']({ id: result.id });
};

handlers['api/get-budgets'] = async function () {
  const budgets = await handlers['get-budgets']();
  const files = (await handlers['get-remote-files']()) || [];
  return [
    ...budgets.map(file => budgetModel.toExternal(file)),
    ...files.map(file => remoteFileModel.toExternal(file)).filter(file => file),
  ];
};

handlers['api/sync'] = async function () {
  const { id } = prefs.getPrefs();
  const result = await handlers['sync-budget']();
  if (result.error) {
    throw withErrorCode(
      new Error(getSyncError(result.error.reason, id, result.error.meta)),
      result.error.reason,
    );
  }
};

handlers['api/bank-sync'] = async function (args) {
  const batchSync = args?.accountId == null;
  const allErrors = [];
  // `accounts-bank-sync` and `simplefin-batch-sync` already reconcile each
  // account and report what that produced. Collect it here so API consumers can
  // tell "synced, nothing new" from "synced, transactions are waiting" without
  // diffing the transaction table themselves.
  const newTransactions = [];
  const matchedTransactions = [];
  const updatedAccounts = [];

  // Appended one at a time rather than spread: these lists are as long as the
  // sync is big, and spreading a large array into push() passes every element
  // as an argument. `allErrors` above is bounded by the account count, so it
  // keeps the spread it already used.
  const collect = (res: SyncResponse) => {
    for (const id of res.newTransactions) newTransactions.push(id);
    for (const id of res.matchedTransactions) matchedTransactions.push(id);
    for (const id of res.updatedAccounts) updatedAccounts.push(id);
  };

  if (!batchSync) {
    const res = await handlers['accounts-bank-sync']({
      ids: [args.accountId],
    });

    allErrors.push(...res.errors);
    collect(res);
  } else {
    const accountsData = await handlers['accounts-get']();
    const accountIdsToSync = accountsData.map(a => a.id);
    const simpleFinAccounts = accountsData.filter(
      a => a.account_sync_source === 'simpleFin',
    );
    const simpleFinAccountIds = simpleFinAccounts.map(a => a.id);

    if (simpleFinAccounts.length >= 1) {
      const res = await handlers['simplefin-batch-sync']({
        ids: simpleFinAccountIds,
      });

      res.forEach(a => {
        allErrors.push(...a.res.errors);
        collect(a.res);
      });
    }

    const res = await handlers['accounts-bank-sync']({
      ids: accountIdsToSync.filter(a => !simpleFinAccountIds.includes(a)),
    });

    allErrors.push(...res.errors);
    collect(res);
  }

  const errors = allErrors.filter(e => e != null);
  if (errors.length > 0) {
    throw withErrorCode(new Error(getBankSyncError(errors[0])), errors[0].code);
  }

  return { newTransactions, matchedTransactions, updatedAccounts };
};

handlers['api/start-import'] = async function ({ budgetName }) {
  // Notify UI to close budget
  await handlers['close-budget']();

  // Create the budget
  await handlers['create-budget']({ budgetName, avoidUpload: true });

  // Clear out the default expense categories
  db.runQuery('DELETE FROM categories WHERE is_income = 0');
  db.runQuery('DELETE FROM category_groups WHERE is_income = 0');

  // Turn syncing off
  setSyncingMode('import');

  connection.send('start-import');
  IMPORT_MODE = true;
};

handlers['api/finish-import'] = async function () {
  checkFileOpen();

  sheet.get().markCacheDirty();

  // We always need to fully reload the app. Importing doesn't touch
  // the spreadsheet, but we can't just recreate the spreadsheet
  // either; there is other internal state that isn't created
  const { id } = prefs.getPrefs();
  await handlers['close-budget']();
  await handlers['load-budget']({ id });

  await handlers['get-budget-bounds']();
  await sheet.waitOnSpreadsheet();

  await cloudStorage.upload().catch(err => {
    logger.warn('cloudStorage.upload failed during finish-import', err);
  });

  connection.send('finish-import');
  IMPORT_MODE = false;
};

handlers['api/abort-import'] = async function () {
  if (IMPORT_MODE) {
    checkFileOpen();

    const { id } = prefs.getPrefs();

    await handlers['close-budget']();
    await handlers['delete-budget']({ id });
    connection.send('show-budgets');
  }

  IMPORT_MODE = false;
};

handlers['api/query'] = async function ({ query }) {
  checkFileOpen();
  return aqlQuery(query);
};

handlers['api/budget-months'] = async function () {
  checkFileOpen();
  const { start, end } = await handlers['get-budget-bounds']();
  return monthUtils.rangeInclusive(start, end);
};

handlers['api/budget-month'] = async function ({ month }) {
  checkFileOpen();
  await validateMonth(month);

  const { data: groups }: { data: CategoryGroupEntity[] } = await aqlQuery(
    q('category_groups').select('*'),
  );
  const sheetName = monthUtils.sheetForMonth(month);

  function value(name) {
    const v = sheet.get().getCellValue(sheetName, name);
    return v === '' ? 0 : v;
  }

  // The values of a category, named after their cells. A category budgeted
  // in several currencies reports its totals, in the default currency, and
  // each currency in its own.
  function categoryValues(
    cat: CategoryEntity,
    fields: Record<string, 'budget' | 'sum-amount' | 'leftover' | 'carryover'>,
  ) {
    const lines = getCurrencyLines(cat.id);
    const valuesOf = (id: string, total: boolean) =>
      Object.fromEntries(
        Object.entries(fields).map(([field, cell]) => [
          field,
          value(
            `${total && cell !== 'carryover' ? `${cell}-total` : cell}-${id}`,
          ),
        ]),
      );
    return {
      ...categoryModel.toExternal(cat),
      ...valuesOf(cat.id, lines.length > 0),
      ...(lines.length > 0 && {
        currencies: [
          {
            currency: getSqlDefaultCurrencyCode(),
            ...valuesOf(cat.id, false),
          },
          ...lines.map(line => ({
            currency: line.currency,
            ...valuesOf(line.id, false),
          })),
        ],
      }),
    };
  }

  // This is duplicated from main.js because the return format is
  // different (for now)
  return {
    month,
    incomeAvailable: value('available-funds') as number,
    lastMonthOverspent: value('last-month-overspent') as number,
    forNextMonth: value('buffered') as number,
    totalBudgeted: value('total-budgeted') as number,
    toBudget: value('to-budget') as number,

    fromLastMonth: value('from-last-month') as number,
    totalIncome: value('total-income') as number,
    totalSpent: value('total-spent') as number,
    totalBalance: value('total-leftover') as number,

    categoryGroups: groups.map(group => {
      if (group.is_income) {
        if (isTrackingBudget()) {
          return {
            ...categoryGroupModel.toExternal(group),
            budgeted: value(`group-budget-${group.id}`),
            received: value(`group-sum-amount-${group.id}`),
            balance: value(`group-leftover-${group.id}`),

            categories: group.categories.map(cat =>
              categoryValues(cat, {
                budgeted: 'budget',
                received: 'sum-amount',
                balance: 'leftover',
                carryover: 'carryover',
              }),
            ),
          };
        }

        return {
          ...categoryGroupModel.toExternal(group),
          received: value('total-income'),

          categories: group.categories.map(cat =>
            categoryValues(cat, { received: 'sum-amount' }),
          ),
        };
      }

      return {
        ...categoryGroupModel.toExternal(group),
        budgeted: value(`group-budget-${group.id}`),
        spent: value(`group-sum-amount-${group.id}`),
        balance: value(`group-leftover-${group.id}`),

        categories: group.categories.map(cat =>
          categoryValues(cat, {
            budgeted: 'budget',
            spent: 'sum-amount',
            balance: 'leftover',
            carryover: 'carryover',
          }),
        ),
      };
    }),
  };
};

// The budget line of a category in `currency` in `month`: the category
// itself for the default currency, or one of its currency lines
function getBudgetLineId(
  categoryId: string,
  month: string,
  currency?: string,
): string {
  if (currency == null || currency === getSqlDefaultCurrencyCode()) {
    return categoryId;
  }
  const line = getCurrencyLine(db.getCategoryCurrencyId(categoryId, currency));
  if (!line) {
    throw APIError(`The category has no ${currency} line`);
  }
  if (!isLineStarted(line.id, month)) {
    throw APIError(
      `The ${currency} line of the category starts in ${fromLineMonth(line.startMonth)}`,
    );
  }
  return line.id;
}

handlers['api/budget-set-amount'] = withMutation(async function ({
  month,
  categoryId,
  amount,
  currency,
}) {
  checkFileOpen();
  return handlers['budget/budget-amount']({
    month,
    category: getBudgetLineId(categoryId, month, currency),
    amount,
  });
});

handlers['api/budget-set-carryover'] = withMutation(async function ({
  month,
  categoryId,
  flag,
  currency,
}) {
  checkFileOpen();
  await validateMonth(month);
  await validateExpenseCategory('budget-set-carryover', categoryId);
  return handlers['budget/set-carryover']({
    startMonth: month,
    category: getBudgetLineId(categoryId, month, currency),
    flag,
  });
});

handlers['api/budget-hold-for-next-month'] = withMutation(async function ({
  month,
  amount,
}) {
  checkFileOpen();
  await validateMonth(month);
  if (amount <= 0) {
    throw APIError('Amount to hold needs to be greater than 0');
  }
  return handlers['budget/hold-for-next-month']({
    month,
    amount,
  });
});

handlers['api/budget-reset-hold'] = withMutation(async function ({ month }) {
  checkFileOpen();
  await validateMonth(month);
  return handlers['budget/reset-hold']({ month });
});

handlers['api/budget-apply-category-template'] = withMutation(async function ({
  month,
  categoryId,
}) {
  checkFileOpen();
  await validateMonth(month);
  await validateExpenseCategory('budget-apply-category-template', categoryId);
  await getCategoryTemplates('budget-apply-category-template', categoryId);
  const result = await handlers['budget/apply-single-template']({
    month,
    category: categoryId,
  });
  if (result.message === 'template-errors') {
    throw APIError(`budget-apply-category-template: ${result.pre}`);
  }
  // The templates were checked above, so a category is always applied.
  if (result.message !== 'templates-applied') {
    throw APIError(
      `budget-apply-category-template: unexpected result "${result.message}"`,
    );
  }
});

handlers['api/budget-get-category-template-amount'] = async function ({
  month,
  categoryId,
}) {
  checkFileOpen();
  await validateMonth(month);
  await validateExpenseCategory(
    'budget-get-category-template-amount',
    categoryId,
  );
  const templates = await getCategoryTemplates(
    'budget-get-category-template-amount',
    categoryId,
  );
  const { budgeted, errors } = await handlers[
    'budget/dry-run-category-template'
  ]({
    month,
    categoryId,
    templates,
  });
  if (errors.length > 0) {
    throw APIError(
      `budget-get-category-template-amount: ${errors.join('\n\n')}`,
    );
  }
  return budgeted;
};

async function usesAutomations(categoryId) {
  const { source } = await db.first<{ source: string }>(
    `SELECT COALESCE(JSON_EXTRACT(template_settings, '$.source'), 'notes') AS source
       FROM categories WHERE id = ?`,
    [categoryId],
  );
  return source === 'ui';
}

async function getAutomationsByCategoryId(categoryId) {
  const stored = await handlers['budget/get-category-automations'](categoryId);
  return stored[categoryId] ?? [];
}

handlers['api/category-automations-get'] = async function ({ categoryId }) {
  checkFileOpen();
  await validateExpenseCategory('category-automations-get', categoryId);
  if (!(await usesAutomations(categoryId))) {
    return [];
  }
  const templates = await getAutomationsByCategoryId(categoryId);
  const resolved = [];
  for (const template of templates) {
    if (template.type !== 'schedule') {
      resolved.push(template);
      continue;
    }
    const name = template.name?.trim() ?? '';
    let matches: Pick<db.DbSchedule, 'id' | 'name'>[] = [];
    if (template.scheduleId) {
      matches = await db.all(
        'SELECT id, name FROM schedules WHERE id = ? AND tombstone = 0',
        [template.scheduleId],
      );
    } else if (name !== '') {
      matches = await db.all(
        'SELECT id, name FROM schedules WHERE TRIM(name) = ? AND tombstone = 0',
        [name],
      );
    }
    if (matches.length !== 1) {
      resolved.push({ ...template, scheduleId: undefined });
      continue;
    }
    resolved.push({
      ...template,
      scheduleId: matches[0].id,
      name: matches[0].name ?? template.name,
    });
  }
  return automationsToExternal(resolved);
};

handlers['api/category-automations-set'] = withMutation(async function ({
  categoryId,
  automations,
}) {
  checkFileOpen();
  await validateExpenseCategory('category-automations-set', categoryId);
  const templates = automationsToInternal(
    'category-automations-set',
    automations,
  );
  for (const template of templates) {
    if (template.type === 'schedule') {
      const schedule = await db.first<Pick<db.DbSchedule, 'name'>>(
        'SELECT name FROM schedules WHERE id = ? AND tombstone = 0',
        [template.scheduleId],
      );
      if (schedule?.name) {
        template.name = schedule.name;
      }
    }
    if (
      template.type === 'percentage' &&
      !['all income', 'available funds'].includes(
        template.category.toLowerCase(),
      )
    ) {
      const byId = await db.first<Pick<db.DbCategory, 'id'>>(
        'SELECT id FROM categories WHERE is_income = 1 AND tombstone = 0 AND id = ?',
        [template.category],
      );
      if (!byId) {
        const named = await db.all<Pick<db.DbCategory, 'id'>>(
          `SELECT id FROM categories
             WHERE is_income = 1 AND tombstone = 0 AND UNICODE_LOWER(name) = ?`,
          [template.category.toLowerCase()],
        );
        if (named.length > 1) {
          throw APIError(
            `category-automations-set: more than one income category is named "${template.category}", use its id`,
          );
        }
        if (named.length === 1) {
          template.category = named[0].id;
        }
      }
    }
  }
  checkPercentageTotals('category-automations-set', templates);
  try {
    await CategoryTemplateContext.checkByAndSchedule(templates);
    await CategoryTemplateContext.checkPercentage(templates);
  } catch (error) {
    throw APIError(
      `category-automations-set: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (!(await usesAutomations(categoryId))) {
    await handlers['budget/store-note-cleanups']([categoryId]);
  }
  await handlers['budget/set-category-automations']({
    categoriesWithTemplates: [{ id: categoryId, templates }],
    settings: { source: 'ui' },
    month: monthUtils.currentMonth(),
  });
});

handlers['api/category-automation-cleanup-get'] = async function ({
  categoryId,
}) {
  checkFileOpen();
  await validateExpenseCategory('category-automation-cleanup-get', categoryId);
  if (!(await usesAutomations(categoryId))) {
    return [];
  }
  const { cleanup_def } = await db.first<Pick<db.DbCategory, 'cleanup_def'>>(
    'SELECT cleanup_def FROM categories WHERE id = ?',
    [categoryId],
  );
  return cleanup_def ? JSON.parse(cleanup_def) : [];
};

handlers['api/category-automation-cleanup-set'] = withMutation(async function ({
  categoryId,
  cleanup,
}) {
  checkFileOpen();
  await validateExpenseCategory('category-automation-cleanup-set', categoryId);
  if (!(await usesAutomations(categoryId))) {
    throw APIError(
      `category-automation-cleanup-set: category "${categoryId}" does not use automations yet, call setCategoryAutomations first`,
    );
  }
  const groups = await db.all<Pick<db.DbCleanupGroup, 'id' | 'tombstone'>>(
    'SELECT id, tombstone FROM cleanup_groups',
  );
  const rows = cleanupToInternal(
    'category-automation-cleanup-set',
    cleanup,
    new Set(groups.map(group => group.id)),
  );
  for (const { id, tombstone } of groups) {
    if (tombstone && rows.some(row => row.groupId === id)) {
      await db.update('cleanup_groups', { id, tombstone: 0 });
    }
  }
  await handlers['budget/set-category-automations']({
    categoriesWithTemplates: [
      {
        id: categoryId,
        templates: await getAutomationsByCategoryId(categoryId),
        cleanup: rows,
      },
    ],
    settings: { source: 'ui' },
  });
});

handlers['api/automation-cleanup-groups-get'] = async function () {
  checkFileOpen();
  return db.all<APICleanupGroup>(
    'SELECT id, name FROM cleanup_groups WHERE tombstone = 0 ORDER BY name',
  );
};

handlers['api/automation-cleanup-group-create'] = withMutation(async function ({
  name,
}) {
  checkFileOpen();
  if (typeof name !== 'string' || name.trim() === '') {
    throw APIError('automation-cleanup-group-create: a name is required');
  }
  const { id } = await handlers['budget/create-cleanup-group']({ name });
  return id;
});

handlers['api/transactions-export'] = async function ({
  transactions,
  categoryGroups,
  payees,
  accounts,
}) {
  checkFileOpen();
  return handlers['transactions-export']({
    transactions,
    categoryGroups,
    payees,
    accounts,
  });
};

handlers['api/transactions-import'] = withMutation(async function ({
  accountId,
  transactions,
  isPreview = false,
  opts,
}) {
  checkFileOpen();
  return handlers['transactions-import']({
    accountId,
    transactions,
    isPreview,
    opts,
  });
});

handlers['api/transactions-add'] = withMutation(async function ({
  accountId,
  transactions,
  runTransfers = false,
  learnCategories = false,
}) {
  checkFileOpen();
  await addTransactions(accountId, transactions, {
    runTransfers,
    learnCategories,
  });
  return 'ok' as const;
});

handlers['api/transactions-get'] = async function ({
  accountId,
  startDate,
  endDate,
}) {
  checkFileOpen();
  const { data } = await aqlQuery(
    q('transactions')
      .filter({
        $and: [
          accountId && { account: accountId },
          startDate && { date: { $gte: startDate } },
          endDate && { date: { $lte: endDate } },
        ].filter(Boolean),
      })
      .select('*')
      .options({ splits: 'grouped' }),
  );
  return data;
};

handlers['api/transaction-update'] = withMutation(async function ({
  id,
  fields,
}) {
  checkFileOpen();
  const { data } = await aqlQuery(
    q('transactions').filter({ id }).select('*').options({ splits: 'grouped' }),
  );
  const transactions = ungroupTransactions(data);

  const existing = transactions.find(t => t.id === id);
  if (!existing) {
    return [];
  }

  // `fields` is partial; updateTransaction replaces a split child wholesale
  const { diff } = updateTransaction(transactions, { ...existing, ...fields });
  return (await handlers['transactions-batch-update'](diff))['updated'];
});

handlers['api/transaction-delete'] = withMutation(async function ({ id }) {
  checkFileOpen();
  const { data } = await aqlQuery(
    q('transactions').filter({ id }).select('*').options({ splits: 'grouped' }),
  );
  const transactions = ungroupTransactions(data);

  if (transactions.length === 0) {
    return [];
  }

  const { diff } = deleteTransaction(transactions, id);
  return (await handlers['transactions-batch-update'](diff))['deleted'];
});

handlers['api/transactions-merge'] = withMutation(async function ({ ids }) {
  checkFileOpen();
  return handlers['transactions-merge'](ids.map(id => ({ id })));
});

handlers['api/accounts-get'] = async function () {
  checkFileOpen();
  const accounts: AccountEntity[] = await handlers['accounts-get']();
  return accounts.map(account => accountModel.toExternal(account));
};

handlers['api/account-create'] = withMutation(async function ({
  account,
  initialBalance = null,
}) {
  checkFileOpen();
  if (account.currency != null) {
    accountModel.validateCurrency(account.currency);
    checkMultiCurrencyEnabled();
  }
  return handlers['account-create']({
    name: account.name,
    offBudget: account.offbudget,
    closed: account.closed,
    currency: account.currency ?? null,
    // Current the API expects an amount but it really should expect
    // an integer
    balance: initialBalance != null ? integerToAmount(initialBalance) : null,
  });
});

handlers['api/account-update'] = withMutation(async function ({ id, fields }) {
  checkFileOpen();
  // @ts-expect-error - fix me
  const { currency, ...otherFields } = accountModel.fromExternal(fields);
  // Scripts can write back an account as they read it, so a currency it
  // already has is left as it is
  const isCurrencyChanged =
    currency !== undefined && (await checkAccountCurrencyChange(id, currency));
  if (isCurrencyChanged) {
    checkMultiCurrencyEnabled();
  }
  return db.updateAccount({
    id,
    ...otherFields,
    ...(isCurrencyChanged && { currency }),
  });
});

handlers['api/account-close'] = withMutation(async function ({
  id,
  transferAccountId,
  transferCategoryId,
}) {
  checkFileOpen();
  return handlers['account-close']({
    id,
    transferAccountId,
    categoryId: transferCategoryId,
  });
});

handlers['api/account-reopen'] = withMutation(async function ({ id }) {
  checkFileOpen();
  return handlers['account-reopen']({ id });
});

handlers['api/account-delete'] = withMutation(async function ({ id }) {
  checkFileOpen();
  return handlers['account-close']({ id, forced: true });
});

handlers['api/account-balance'] = withMutation(async function ({
  id,
  cutoff = new Date(),
}) {
  checkFileOpen();
  return handlers['account-balance']({ id, cutoff });
});

handlers['api/account-groups-get'] = async function () {
  checkFileOpen();
  const groups = await handlers['account-groups-get']();
  return groups.map(group => accountGroupModel.toExternal(group));
};

handlers['api/account-group-create'] = withMutation(async function ({ group }) {
  checkFileOpen();
  return handlers['account-group-create']({ name: group.name });
});

handlers['api/account-group-update'] = withMutation(async function ({
  id,
  fields,
}) {
  checkFileOpen();
  const group = accountGroupModel.fromExternal(fields);
  if (group.name == null) {
    throw APIError('Account group name is required');
  }
  return handlers['account-group-update']({ id, name: group.name });
});

handlers['api/account-group-delete'] = withMutation(async function ({ id }) {
  checkFileOpen();
  await handlers['account-group-delete']({ id });
});

handlers['api/exchange-rates-get'] = async function () {
  checkFileOpen();
  const exchangeRates = await handlers['exchange-rates-get']();
  return exchangeRates.map(exchangeRate =>
    exchangeRateModel.toExternal(exchangeRate),
  );
};

handlers['api/exchange-rate-create'] = withMutation(async function ({
  exchangeRate,
}) {
  checkFileOpen();
  checkMultiCurrencyEnabled();
  if (exchangeRate == null || typeof exchangeRate !== 'object') {
    throw APIError('exchangeRate is required');
  }
  return handlers['exchange-rate-create']({
    from_currency: exchangeRate.from_currency,
    to_currency: exchangeRate.to_currency,
    rate: exchangeRate.rate,
    date: exchangeRate.date,
  });
});

handlers['api/exchange-rate-update'] = withMutation(async function ({
  id,
  fields,
}) {
  checkFileOpen();
  checkMultiCurrencyEnabled();
  if (fields == null || typeof fields !== 'object') {
    throw APIError('fields is required');
  }
  await handlers['exchange-rate-update']({
    id,
    ...(fields.from_currency !== undefined && {
      from_currency: fields.from_currency,
    }),
    ...(fields.to_currency !== undefined && {
      to_currency: fields.to_currency,
    }),
    ...(fields.rate !== undefined && { rate: fields.rate }),
    ...(fields.date !== undefined && { date: fields.date }),
  });
});

handlers['api/exchange-rate-delete'] = withMutation(async function ({ id }) {
  checkFileOpen();
  await handlers['exchange-rate-delete']({ id });
});

handlers['api/categories-get'] = async function ({
  hidden,
}: { hidden?: boolean } = {}) {
  checkFileOpen();
  const result = await handlers['get-categories']({ hidden });
  return result.list.map(category => categoryModel.toExternal(category));
};

handlers['api/category-groups-get'] = async function ({
  hidden,
}: { hidden?: boolean } = {}) {
  checkFileOpen();
  const groups = await handlers['get-category-groups']({ hidden });
  return groups.map(group => categoryGroupModel.toExternal(group));
};

handlers['api/category-group-create'] = withMutation(async function ({
  group,
}) {
  checkFileOpen();
  return handlers['category-group-create']({
    name: group.name,
    hidden: group.hidden,
  });
});

handlers['api/category-group-update'] = withMutation(async function ({
  id,
  fields,
}) {
  checkFileOpen();
  return handlers['category-group-update']({
    id,
    // @ts-expect-error - fix me
    ...categoryGroupModel.fromExternal(fields),
  });
});

handlers['api/category-group-delete'] = withMutation(async function ({
  id,
  transferCategoryId,
}) {
  checkFileOpen();
  return handlers['category-group-delete']({
    id,
    transferId: transferCategoryId,
  });
});

handlers['api/category-create'] = withMutation(async function ({ category }) {
  checkFileOpen();
  return handlers['category-create']({
    name: category.name,
    groupId: category.group_id,
    isIncome: category.is_income,
    hidden: category.hidden,
  });
});

handlers['api/category-update'] = withMutation(async function ({ id, fields }) {
  checkFileOpen();
  return handlers['category-update']({
    id,
    // @ts-expect-error - fix me
    ...categoryModel.fromExternal(fields),
  });
});

handlers['api/category-delete'] = withMutation(async function ({
  id,
  transferCategoryId,
}) {
  checkFileOpen();
  return handlers['category-delete']({
    id,
    transferId: transferCategoryId,
  });
});

handlers['api/note-get'] = async function ({ id }) {
  checkFileOpen();
  return handlers['notes-get']({ id });
};

handlers['api/note-update'] = withMutation(async function ({ id, note }) {
  checkFileOpen();
  return handlers['notes-save']({ id, note });
});

handlers['api/common-payees-get'] = async function () {
  checkFileOpen();
  const payees = await handlers['common-payees-get']();
  return payees.map(payee => payeeModel.toExternal(payee));
};

handlers['api/payees-get'] = async function () {
  checkFileOpen();
  const payees = await handlers['payees-get']();
  return payees.map(payee => payeeModel.toExternal(payee));
};

handlers['api/payee-create'] = withMutation(async function ({ payee }) {
  checkFileOpen();
  return handlers['payee-create']({ name: payee.name });
});

handlers['api/payee-update'] = withMutation(async function ({ id, fields }) {
  checkFileOpen();
  return handlers['payees-batch-change']({
    // @ts-expect-error - fix me
    updated: [{ id, ...payeeModel.fromExternal(fields) }],
  });
});

handlers['api/payee-delete'] = withMutation(async function ({ id }) {
  checkFileOpen();
  return handlers['payees-batch-change']({ deleted: [{ id }] });
});

handlers['api/payees-merge'] = withMutation(async function ({
  targetId,
  mergeIds,
}) {
  checkFileOpen();
  return handlers['payees-merge']({ targetId, mergeIds });
});

handlers['api/tags-get'] = async function () {
  checkFileOpen();
  const tags = await handlers['tags-get']();
  return tags.map(tag => tagModel.toExternal(tag));
};

handlers['api/tag-create'] = withMutation(async function ({ tag }) {
  checkFileOpen();
  const result = await handlers['tags-create']({
    tag: tag.tag,
    color: tag.color,
    description: tag.description,
  });
  return result.id;
});

handlers['api/tag-update'] = withMutation(async function ({ id, fields }) {
  checkFileOpen();
  await handlers['tags-update']({ id, ...tagModel.fromExternal(fields) });
});

handlers['api/tag-delete'] = withMutation(async function ({ id }) {
  checkFileOpen();
  await handlers['tags-delete']({ id });
});

handlers['api/payee-location-create'] = withMutation(async function ({
  payeeId,
  latitude,
  longitude,
}) {
  checkFileOpen();
  return handlers['payee-location-create']({ payeeId, latitude, longitude });
});

handlers['api/payee-locations-get'] = async function ({ payeeId }) {
  checkFileOpen();
  return handlers['payee-locations-get']({ payeeId });
};

handlers['api/payee-location-delete'] = withMutation(async function ({ id }) {
  checkFileOpen();
  return handlers['payee-location-delete']({ id });
});

handlers['api/payees-get-nearby'] = async function ({
  latitude,
  longitude,
  maxDistance,
}) {
  checkFileOpen();
  return handlers['payees-get-nearby']({ latitude, longitude, maxDistance });
};

handlers['api/rules-get'] = async function () {
  checkFileOpen();
  return handlers['rules-get']();
};

handlers['api/payee-rules-get'] = async function ({ id }) {
  checkFileOpen();
  return handlers['payees-get-rules']({ id });
};

handlers['api/rule-create'] = withMutation(async function ({ rule }) {
  checkFileOpen();
  const addedRule = await handlers['rule-add'](ruleModel.fromExternal(rule));

  if ('error' in addedRule) {
    throw APIError('Failed creating a new rule', addedRule.error);
  }

  return addedRule;
});

handlers['api/rule-update'] = withMutation(async function ({ rule }) {
  checkFileOpen();
  const updatedRule = await handlers['rule-update'](
    ruleModel.fromExternal(rule),
  );

  if ('error' in updatedRule) {
    throw APIError('Failed updating the rule', updatedRule.error);
  }

  return updatedRule;
});

handlers['api/rule-delete'] = withMutation(async function (id) {
  checkFileOpen();
  return handlers['rule-delete'](id);
});

handlers['api/schedules-get'] = async function () {
  checkFileOpen();
  const { data } = await aqlQuery(q('schedules').select('*'));
  const schedules = data as ScheduleEntity[];
  return schedules.map(schedule => scheduleModel.toExternal(schedule));
};

handlers['api/schedule-dates-get'] = async function ({
  date,
  start = monthUtils.currentDay(),
  end,
  count,
}) {
  validateScheduleDate(date);
  validateDay('start date', start);
  if (end != null) {
    validateDay('end date', end);
    if (end < start) {
      throw APIError(`end (${end}) is before start (${start})`);
    }
  }
  if (count != null && !(Number.isInteger(count) && count >= 0)) {
    throw APIError(`count must be a non-negative integer: ${count}`);
  }

  try {
    return getScheduleDates(date, { start, end, count });
  } catch (error) {
    throw APIError(`Cannot expand schedule date: ${error.message}`);
  }
};

handlers['api/schedule-create'] = withMutation(async function (
  schedule: Omit<APIScheduleEntity, 'id'>,
) {
  checkFileOpen();
  const internalSchedule = scheduleModel.fromExternal({ ...schedule, id: '' });
  const partialSchedule = {
    name: internalSchedule.name,
    posts_transaction: internalSchedule.posts_transaction,
  };
  return handlers['schedule/create']({
    schedule: partialSchedule,
    conditions: internalSchedule._conditions,
  });
});

handlers['api/schedule-update'] = withMutation(async function ({
  id,
  fields,
  resetNextDate,
}) {
  checkFileOpen();
  const { data } = await aqlQuery(q('schedules').filter({ id }).select('*'));
  if (!data || data.length === 0) {
    throw APIError(`Schedule ${id} not found`);
  }

  const sched = data[0] as ScheduleEntity;
  let conditionsUpdated = false;
  // Find all indices to avoid direct assignment
  const payeeIndex = sched._conditions.findIndex(c => c.field === 'payee');
  const accountIndex = sched._conditions.findIndex(c => c.field === 'account');
  const dateIndex = sched._conditions.findIndex(c => c.field === 'date');
  const amountIndex = sched._conditions.findIndex(c => c.field === 'amount');

  for (const key in fields) {
    const typedKey = key as keyof APIScheduleEntity;
    const value = fields[typedKey];

    switch (typedKey) {
      case 'name': {
        const newName = String(value);
        const { data: existing } = await aqlQuery(
          q('schedules').filter({ name: ':name' }).select('*'),
          { name: newName },
        );
        if (!existing || existing.length === 0 || existing[0].id === sched.id) {
          sched.name = newName;
          conditionsUpdated = true;
        } else {
          throw APIError(`There is already a schedule named: ${newName}`);
        }
        break;
      }
      case 'next_date':
      case 'completed': {
        throw APIError(
          `Field ${typedKey} is system-managed and not user-editable.`,
        );
      }
      case 'posts_transaction': {
        sched.posts_transaction = Boolean(value);
        conditionsUpdated = true;
        break;
      }
      case 'payee': {
        if (payeeIndex !== -1) {
          sched._conditions[payeeIndex].value = value;
          conditionsUpdated = true;
        } else {
          sched._conditions.push({
            field: 'payee',
            op: 'is',
            value: String(value),
          });
          conditionsUpdated = true;
        }
        break;
      }
      case 'account': {
        if (accountIndex !== -1) {
          sched._conditions[accountIndex].value = value;
          conditionsUpdated = true;
        } else {
          sched._conditions.push({
            field: 'account',
            op: 'is',
            value: String(value),
          });
          conditionsUpdated = true;
        }
        break;
      }
      case 'amountOp': {
        if (amountIndex !== -1) {
          let convertedOp: AmountOPType;
          switch (value) {
            case 'is':
              convertedOp = 'is';
              break;
            case 'isapprox':
              convertedOp = 'isapprox';
              break;
            case 'isbetween':
              convertedOp = 'isbetween';
              break;
            default:
              throw APIError(
                `Invalid amount operator: ${String(value)}. Expected: is, isapprox, or isbetween`,
              );
          }
          sched._conditions[amountIndex].op = convertedOp;
          conditionsUpdated = true;
        } else {
          throw APIError(`Ammount can not be found. There is a bug here`);
        }
        break;
      }
      case 'amount': {
        if (amountIndex !== -1) {
          sched._conditions[amountIndex].value = value;
          conditionsUpdated = true;
        } else {
          throw APIError(`Ammount can not be found. There is a bug here`);
        }
        break;
      }
      case 'date': {
        if (dateIndex !== -1) {
          sched._conditions[dateIndex].value = value;
          conditionsUpdated = true;
        } else {
          throw APIError(
            `Date can not be found. Schedules can not be created without a date there is a bug here`,
          );
        }
        break;
      }
      default: {
        throw APIError(`Unhandled field: ${typedKey}`);
      }
    }
  }

  if (conditionsUpdated) {
    return handlers['schedule/update']({
      schedule: {
        id: sched.id,
        posts_transaction: sched.posts_transaction,
        name: sched.name,
      },
      conditions: sched._conditions,
      resetNextDate,
    });
  } else {
    return sched.id;
  }
});

handlers['api/schedule-delete'] = withMutation(async function (id: string) {
  checkFileOpen();
  return handlers['schedule/delete']({ id });
});

handlers['api/get-id-by-name'] = async function ({ type, name }) {
  checkFileOpen();

  const allowedTypes = ['payees', 'categories', 'schedules', 'accounts'];

  if (!allowedTypes.includes(type)) {
    throw APIError('Provide a valid type');
  }

  const { data } = await aqlQuery(
    q(type).filter({ name: ':name' }).select('*'),
    { name },
  );

  if (!data || data.length === 0) {
    throw APIError(`Not found: ${type} with name ${name}`);
  }

  return data[0].id;
};

handlers['api/get-server-version'] = async function () {
  return handlers['get-server-version']();
};

export function installAPI(serverHandlers: ServerHandlers) {
  const merged = Object.assign({}, serverHandlers, handlers);
  handlers = merged as Handlers;
  return merged;
}
