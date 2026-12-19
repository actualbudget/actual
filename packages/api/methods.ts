import { send } from '@actual-app/core/platform/client/connection';
import type {
  APIAutomation,
  APICategoryCleanup,
} from '@actual-app/core/server/api-automations';
import type {
  APIAccountEntity,
  APIAccountGroupEntity,
  APICategoryEntity,
  APICategoryGroupEntity,
  APIFileEntity,
  APIPayeeEntity,
  APIRuleEntity,
  APIScheduleEntity,
  APITagEntity,
} from '@actual-app/core/server/api-models';
import type { ImportableBudgetType } from '@actual-app/core/server/importers/index';
import type { Query } from '@actual-app/core/shared/query';
import type { ImportTransactionsOpts } from '@actual-app/core/types/api-handlers';
import type {
  DashboardPageEntity,
  DashboardWidgetEntity,
  ImportTransactionEntity,
  NoteEntity,
  RuleEntity,
  SuggestionField,
  SuggestionValues,
  TransactionEntity,
} from '@actual-app/core/types/models';
import type { SyncedPrefs } from '@actual-app/core/types/prefs';
import type { EverythingButIdOptional } from '@actual-app/core/types/util';

export { q } from './app/query';

export async function runImport(
  budgetName: APIFileEntity['name'],
  func: () => Promise<void>,
) {
  await send('api/start-import', { budgetName });
  try {
    await func();
  } catch (e) {
    await send('api/abort-import');
    throw e;
  }
  await send('api/finish-import');
}

export async function loadBudget(budgetId: string) {
  return send('api/load-budget', { id: budgetId });
}

export async function downloadBudget(
  syncId: string,
  { password }: { password?: string } = {},
) {
  return send('api/download-budget', { syncId, password });
}

export async function getBudgets() {
  return send('api/get-budgets');
}

/**
 * Import a budget from an exported file — an Actual `.zip` export, or a
 * YNAB4/YNAB5 export. Accepts either a path to the file on the engine's
 * filesystem, or the raw file contents. Loads the imported budget and
 * returns its id.
 */
export async function importBudget(
  input: string | ArrayBuffer | Uint8Array,
  {
    type = 'actual',
    filename,
  }: { type?: ImportableBudgetType; filename?: string } = {},
): Promise<{ id: string }> {
  const result =
    typeof input === 'string'
      ? await send('import-budget', { filepath: input, type })
      : await send('import-budget', {
          buffer: toArrayBuffer(input),
          filename,
          type,
        });

  if (result.error) {
    throw new Error(`Error importing budget: ${result.error}`);
  }
  if (!result.id) {
    throw new Error('Error importing budget: no budget was loaded');
  }
  return { id: result.id };
}

/** Export the currently-loaded budget as a zip buffer. */
export async function exportBudget(): Promise<Uint8Array> {
  const result = await send('export-budget');

  if ('error' in result) {
    throw new Error(`Error exporting budget: ${result.error}`);
  }
  if (!result.data) {
    throw new Error('Error exporting budget: no data was returned');
  }
  return new Uint8Array(result.data);
}

function toArrayBuffer(data: ArrayBuffer | Uint8Array): ArrayBuffer {
  if (data instanceof Uint8Array) {
    // Copy into a fresh ArrayBuffer so that views into a larger (possibly
    // shared) buffer are not sent across the worker boundary as-is.
    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    return copy.buffer;
  }
  return data;
}

export async function sync() {
  return send('api/sync');
}

/**
 * Run bank sync for one account, or for every linked account when no
 * `accountId` is given. Resolves with the ids of the transactions the sync
 * reconciled, so callers can tell an idle sync from one that imported
 * something without querying the transaction table themselves.
 */
export async function runBankSync(args?: {
  accountId: APIAccountEntity['id'];
}) {
  return send('api/bank-sync', args);
}

export async function batchBudgetUpdates(func: () => Promise<void>) {
  await send('api/batch-budget-start');
  try {
    await func();
  } finally {
    await send('api/batch-budget-end');
  }
}

/**
 * @deprecated Please use `aqlQuery` instead.
 * This function will be removed in a future release.
 */
export function runQuery(query: Query) {
  return send('api/query', { query: query.serialize() });
}

export function aqlQuery(query: Query) {
  return send('api/query', { query: query.serialize() });
}

export function getBudgetMonths() {
  return send('api/budget-months');
}

export function getBudgetMonth(month: string) {
  return send('api/budget-month', { month });
}

export function setBudgetAmount(
  month: string,
  categoryId: APICategoryEntity['id'],
  value: number,
) {
  return send('api/budget-set-amount', { month, categoryId, amount: value });
}

export function setBudgetCarryover(
  month: string,
  categoryId: APICategoryEntity['id'],
  flag: boolean,
) {
  return send('api/budget-set-carryover', { month, categoryId, flag });
}

export function addTransactions(
  accountId: APIAccountEntity['id'],
  transactions: Omit<ImportTransactionEntity, 'account'>[],
  {
    learnCategories = false,
    runTransfers = false,
  }: { learnCategories?: boolean; runTransfers?: boolean } = {},
) {
  return send('api/transactions-add', {
    accountId,
    transactions,
    learnCategories,
    runTransfers,
  });
}

export function importTransactions(
  accountId: APIAccountEntity['id'],
  transactions: ImportTransactionEntity[],
  opts: ImportTransactionsOpts = {
    defaultCleared: true,
    dryRun: false,
  },
) {
  return send('api/transactions-import', {
    accountId,
    transactions,
    isPreview: opts.dryRun,
    opts,
  });
}

export function getTransactions(
  accountId: APIAccountEntity['id'],
  startDate: string,
  endDate: string,
) {
  return send('api/transactions-get', { accountId, startDate, endDate });
}

export function updateTransaction(
  id: TransactionEntity['id'],
  fields: Partial<TransactionEntity>,
) {
  return send('api/transaction-update', { id, fields });
}

export function deleteTransaction(id: TransactionEntity['id']) {
  return send('api/transaction-delete', { id });
}

/**
 * Proposes field values for a transaction without changing it. They appear
 * as suggestions in the register until accepted or dismissed. Suggestions
 * for other fields are kept.
 */
export function suggestTransactionChanges(
  id: TransactionEntity['id'],
  suggestions: SuggestionValues,
  { sourceId, confidence }: { sourceId?: string; confidence?: number } = {},
) {
  return send('api/transaction-suggest', {
    id,
    suggestions,
    sourceId,
    confidence,
  });
}

/**
 * Applies pending suggestions. Reconciled transactions are skipped with a
 * `needs-confirmation` result unless `allowReconciled` is set.
 */
export function acceptSuggestions(
  ids: TransactionEntity['id'][],
  fields?: SuggestionField[],
  { allowReconciled = false }: { allowReconciled?: boolean } = {},
) {
  return send('api/transactions-accept-suggestions', {
    ids,
    fields,
    allowReconciled,
  });
}

export function dismissSuggestions(
  ids: TransactionEntity['id'][],
  fields?: SuggestionField[],
) {
  return send('api/transactions-dismiss-suggestions', { ids, fields });
}

export function mergeTransactions(
  ids: [TransactionEntity['id'], TransactionEntity['id']],
) {
  return send('api/transactions-merge', { ids });
}

export function getAccounts() {
  return send('api/accounts-get');
}

export function createAccount(
  account: Omit<APIAccountEntity, 'id'>,
  initialBalance?: number,
) {
  return send('api/account-create', { account, initialBalance });
}

export function updateAccount(
  id: APIAccountEntity['id'],
  fields: Partial<APIAccountEntity>,
) {
  return send('api/account-update', { id, fields });
}

export function closeAccount(
  id: APIAccountEntity['id'],
  transferAccountId?: APIAccountEntity['id'],
  transferCategoryId?: APICategoryEntity['id'],
) {
  return send('api/account-close', {
    id,
    transferAccountId,
    transferCategoryId,
  });
}

export function reopenAccount(id: APIAccountEntity['id']) {
  return send('api/account-reopen', { id });
}

export function deleteAccount(id: APIAccountEntity['id']) {
  return send('api/account-delete', { id });
}

export function getAccountBalance(id: APIAccountEntity['id'], cutoff?: Date) {
  return send('api/account-balance', { id, cutoff });
}

export function getAccountGroups() {
  return send('api/account-groups-get');
}

export function createAccountGroup(group: Omit<APIAccountGroupEntity, 'id'>) {
  return send('api/account-group-create', { group });
}

export function updateAccountGroup(
  id: APIAccountGroupEntity['id'],
  fields: Partial<Omit<APIAccountGroupEntity, 'id'>>,
) {
  return send('api/account-group-update', { id, fields });
}

export function deleteAccountGroup(id: APIAccountGroupEntity['id']) {
  return send('api/account-group-delete', { id });
}

export function getCategoryGroups(options: { hidden?: boolean } = {}) {
  return send('api/category-groups-get', options);
}

export function createCategoryGroup(group: Omit<APICategoryGroupEntity, 'id'>) {
  return send('api/category-group-create', { group });
}

export function updateCategoryGroup(
  id: APICategoryGroupEntity['id'],
  fields: Partial<APICategoryGroupEntity>,
) {
  return send('api/category-group-update', { id, fields });
}

export function deleteCategoryGroup(
  id: APICategoryGroupEntity['id'],
  transferCategoryId?: APICategoryEntity['id'],
) {
  return send('api/category-group-delete', { id, transferCategoryId });
}

export function getCategories(options: { hidden?: boolean } = {}) {
  return send('api/categories-get', options);
}

export function createCategory(category: Omit<APICategoryEntity, 'id'>) {
  return send('api/category-create', { category });
}

export function updateCategory(
  id: APICategoryEntity['id'],
  fields: Partial<APICategoryEntity>,
) {
  return send('api/category-update', { id, fields });
}

export function deleteCategory(
  id: APICategoryEntity['id'],
  transferCategoryId?: APICategoryEntity['id'],
) {
  return send('api/category-delete', { id, transferCategoryId });
}

export function getNote(id: NoteEntity['id']) {
  return send('api/note-get', { id });
}

export function updateNote(id: NoteEntity['id'], note: NoteEntity['note']) {
  return send('api/note-update', { id, note });
}

export function getCommonPayees() {
  return send('api/common-payees-get');
}

export function getPayees() {
  return send('api/payees-get');
}

export function createPayee(payee: Omit<APIPayeeEntity, 'id'>) {
  return send('api/payee-create', { payee });
}

export function updatePayee(
  id: APIPayeeEntity['id'],
  fields: Partial<APIPayeeEntity>,
) {
  return send('api/payee-update', { id, fields });
}

export function deletePayee(id: APIPayeeEntity['id']) {
  return send('api/payee-delete', { id });
}

export function getTags() {
  return send('api/tags-get');
}

export function createTag(tag: Omit<APITagEntity, 'id'>) {
  return send('api/tag-create', { tag });
}

export function updateTag(
  id: APITagEntity['id'],
  fields: Partial<Omit<APITagEntity, 'id'>>,
) {
  return send('api/tag-update', { id, fields });
}

export function deleteTag(id: APITagEntity['id']) {
  return send('api/tag-delete', { id });
}

export function mergePayees(
  targetId: APIPayeeEntity['id'],
  mergeIds: APIPayeeEntity['id'][],
) {
  return send('api/payees-merge', { targetId, mergeIds });
}

export function getRules() {
  return send('api/rules-get');
}

export function getPayeeRules(id: RuleEntity['id']) {
  return send('api/payee-rules-get', { id });
}

export function createRule(rule: Omit<APIRuleEntity, 'id'>) {
  return send('api/rule-create', { rule });
}

export function updateRule(rule: APIRuleEntity) {
  return send('api/rule-update', { rule });
}

export function deleteRule(id: RuleEntity['id']) {
  return send('api/rule-delete', id);
}

export function holdBudgetForNextMonth(month: string, amount: number) {
  return send('api/budget-hold-for-next-month', { month, amount });
}

export function resetBudgetHold(month: string) {
  return send('api/budget-reset-hold', { month });
}

export function applyCategoryTemplate(
  month: string,
  categoryId: APICategoryEntity['id'],
) {
  return send('api/budget-apply-category-template', { month, categoryId });
}

export function getCategoryTemplateAmount(
  month: string,
  categoryId: APICategoryEntity['id'],
) {
  return send('api/budget-get-category-template-amount', {
    month,
    categoryId,
  });
}

export function getCategoryAutomations(categoryId: APICategoryEntity['id']) {
  return send('api/category-automations-get', { categoryId });
}

export function setCategoryAutomations(
  categoryId: APICategoryEntity['id'],
  automations: APIAutomation[],
) {
  return send('api/category-automations-set', { categoryId, automations });
}

export function getCategoryAutomationCleanup(
  categoryId: APICategoryEntity['id'],
) {
  return send('api/category-automation-cleanup-get', { categoryId });
}

export function setCategoryAutomationCleanup(
  categoryId: APICategoryEntity['id'],
  cleanup: APICategoryCleanup[],
) {
  return send('api/category-automation-cleanup-set', { categoryId, cleanup });
}

export function getAutomationCleanupGroups() {
  return send('api/automation-cleanup-groups-get');
}

export function createAutomationCleanupGroup(name: string) {
  return send('api/automation-cleanup-group-create', { name });
}

export function createSchedule(schedule: Omit<APIScheduleEntity, 'id'>) {
  return send('api/schedule-create', schedule);
}

export function updateSchedule(
  id: APIScheduleEntity['id'],
  fields: Partial<APIScheduleEntity>,
  resetNextDate?: boolean,
) {
  return send('api/schedule-update', {
    id,
    fields,
    resetNextDate,
  });
}

export function deleteSchedule(scheduleId: APIScheduleEntity['id']) {
  return send('api/schedule-delete', scheduleId);
}

export function getSchedules() {
  return send('api/schedules-get');
}

export function getScheduleDates(
  date: APIScheduleEntity['date'],
  options: { start?: string; end?: string; count?: number } = {},
) {
  return send('api/schedule-dates-get', { date, ...options });
}

export function getIDByName(
  type: 'accounts' | 'schedules' | 'categories' | 'payees',
  name: string,
) {
  return send('api/get-id-by-name', { type, name });
}

export function getServerVersion() {
  return send('api/get-server-version');
}

/** Read the budget's synced preferences (number format, currency, etc.). */
export function getPreferences(): Promise<SyncedPrefs> {
  return send('preferences/get');
}

export function setPreference<T extends keyof SyncedPrefs>(
  id: T,
  value: SyncedPrefs[T] | undefined,
): Promise<void> {
  return send('preferences/save', { id, value });
}

export function getDashboardPages(): Promise<DashboardPageEntity[]> {
  return send('dashboard-get-pages');
}

export function createDashboardPage(name: string) {
  return send('dashboard-create', { name });
}

export function renameDashboardPage(id: string, name: string) {
  return send('dashboard-rename', { id, name });
}

export function deleteDashboardPage(id: string) {
  return send('dashboard-delete', id);
}

export function resetDashboard(id: string) {
  return send('dashboard-reset', id);
}

export function getDashboardWidgets(
  pageId?: string,
): Promise<DashboardWidgetEntity[]> {
  return send('dashboard-get-widgets', { pageId });
}

type BaseAddDashboardWidgetInput<W extends DashboardWidgetEntity> = Omit<
  W,
  'id' | 'tombstone' | 'meta' | 'x' | 'y'
> &
  ({ x: number; y: number } | { x?: never; y?: never }) & {
    id?: string;
  } & (null extends W['meta'] ? { meta?: W['meta'] } : { meta: W['meta'] });

export type AddDashboardWidgetInput = DashboardWidgetEntity extends infer W
  ? W extends DashboardWidgetEntity
    ? BaseAddDashboardWidgetInput<W>
    : never
  : never;

export function addDashboardWidget(
  widget: AddDashboardWidgetInput,
): Promise<void> {
  return send('dashboard-add-widget', {
    meta: null,
    ...widget,
  });
}

export function updateDashboardWidget(
  widget: EverythingButIdOptional<Omit<DashboardWidgetEntity, 'tombstone'>>,
) {
  return send('dashboard-update-widget', widget);
}

export function removeDashboardWidget(id: string) {
  return send('dashboard-remove-widget', id);
}

export function updateDashboard(
  widgets: EverythingButIdOptional<Omit<DashboardWidgetEntity, 'tombstone'>>[],
) {
  return send('dashboard-update', widgets);
}

export function copyDashboardWidget(id: string, targetDashboardPageId: string) {
  return send('dashboard-copy-widget', { id, targetDashboardPageId });
}
