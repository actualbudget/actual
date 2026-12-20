// @ts-strict-ignore

import { v4 as uuidv4 } from 'uuid';

import { logger } from '#platform/server/log';
import { aqlQuery, schemaConfig } from '#server/aql';
import * as db from '#server/db';
import {
  getAccount,
  getCategory,
  getPayee,
  getPayeeByName,
  insertPayee,
} from '#server/db';
import { getMappings } from '#server/db/mappings';
import { RuleError } from '#server/errors';
import { ensureFormulaPreferencesLoaded } from '#server/formulas/bootstrap';
import { requiredFields, toDateRepr } from '#server/models';
import {
  Action,
  Condition,
  execActions,
  iterateIds,
  migrateIds,
  rankRules,
  Rule,
  RuleIndexer,
  withoutAmountActions,
} from '#server/rules';
import {
  collectFormulasFromActions,
  extractBalanceOfLiterals,
  resolveAccountIdForBalanceOf,
} from '#server/rules/balanceOfFormula';
import { addSyncListener, batchMessages } from '#server/sync';
import { getRecordedAmountPrecision } from '#server/util/currency';
import {
  addDays,
  currentDay,
  dayFromDate,
  parseDate,
  subDays,
} from '#shared/months';
import { escapeAqlString, q } from '#shared/query';
import { getApproxNumberThreshold, sortNumbers } from '#shared/rules';
import { extractScheduleConds, getScheduledAmount } from '#shared/schedules';
import { extractTagsForFilter, makeTagAqlRegex } from '#shared/tags';
import { ungroupTransaction } from '#shared/transactions';
import { escapeLikePattern } from '#shared/unicodeLike';
import { fastSetMerge, partitionByField } from '#shared/util';
import type {
  RuleActionEntity,
  RuleEntity,
  TransactionEntity,
} from '#types/models';

import {
  accountEncoding,
  preflightTransactionWrites,
  sameEncoding,
  scheduleConditionAccount,
} from './foreign-guard';

import { batchUpdateTransactions } from '.';

// TODO: Detect if it looks like the user is creating a rename rule
// and prompt to create it in the pre phase instead
// * We could also make the "create rule" button a dropdown that
//   provides different "templates" like "create renaming rule"

export { iterateIds } from '#server/rules';

let allRules;
let unlistenSync;
let firstcharIndexer;
let payeeIndexer;

export function resetState() {
  allRules = new Map();
  firstcharIndexer = new RuleIndexer({
    field: 'imported_payee',
    method: 'firstchar',
  });
  payeeIndexer = new RuleIndexer({ field: 'payee' });
}

// Database functions

function invert(obj) {
  return Object.fromEntries(
    Object.entries(obj).map(entry => {
      return [entry[1], entry[0]];
    }),
  );
}

const internalFields = schemaConfig.views.transactions.fields;
const publicFields = invert(schemaConfig.views.transactions.fields);

function fromInternalField<T extends { field: string }>(obj: T): T {
  return {
    ...obj,
    field: publicFields[obj.field] || obj.field,
  };
}

function toInternalField<T extends { field: string }>(obj: T): T {
  return {
    ...obj,
    field: internalFields[obj.field] || obj.field,
  };
}

function parseArray(str) {
  let value;
  try {
    value = typeof str === 'string' ? JSON.parse(str) : str;
  } catch {
    throw new RuleError('internal', 'Cannot parse rule json');
  }

  if (!Array.isArray(value)) {
    throw new RuleError('internal', 'Rule json must be an array');
  }
  return value;
}

export function parseConditionsOrActions(str) {
  return str ? parseArray(str).map(item => fromInternalField(item)) : [];
}

export function serializeConditionsOrActions(arr) {
  return JSON.stringify(arr.map(item => toInternalField(item)));
}

export const ruleModel = {
  validate(rule, { update }: { update?: boolean } = {}) {
    requiredFields('rules', rule, ['conditions', 'actions'], update);

    if (!update || 'stage' in rule) {
      if (
        rule.stage !== 'pre' &&
        rule.stage !== 'post' &&
        rule.stage !== null
      ) {
        throw new Error('Invalid rule stage: ' + rule.stage);
      }
    }
    if (!update || 'conditionsOp' in rule) {
      if (!['and', 'or'].includes(rule.conditionsOp)) {
        throw new Error('Invalid rule conditionsOp: ' + rule.conditionsOp);
      }
    }

    return rule;
  },

  toJS(row) {
    const { conditions, conditions_op, actions, ...fields } = row;
    return {
      ...fields,
      conditionsOp: conditions_op,
      conditions: parseConditionsOrActions(conditions),
      actions: parseConditionsOrActions(actions),
    };
  },

  fromJS(rule) {
    const { conditions, conditionsOp, actions, ...row } = rule;
    if (conditionsOp) {
      row.conditions_op = conditionsOp;
    }
    if (Array.isArray(conditions)) {
      row.conditions = serializeConditionsOrActions(conditions);
    }
    if (Array.isArray(actions)) {
      row.actions = serializeConditionsOrActions(actions);
    }
    return row;
  },
};

export function makeRule(data) {
  let rule;
  try {
    rule = new Rule(ruleModel.toJS(data));
  } catch (e) {
    logger.warn('Invalid rule', e);
    if (e instanceof RuleError) {
      return null;
    }
    throw e;
  }

  // This is needed because we map ids on the fly, and they might
  // not be persisted into the db. Mappings allow items to
  // transparently merge with other items
  migrateIds(rule, getMappings());

  return rule;
}

export async function loadRules() {
  resetState();

  const rules = await db.all<db.DbRule>(`
    SELECT * FROM rules
      WHERE conditions IS NOT NULL AND actions IS NOT NULL AND tombstone = 0
  `);

  for (let i = 0; i < rules.length; i++) {
    const desc = rules[i];
    // These are old stages, can be removed before release
    if (desc.stage === 'cleanup' || desc.stage === 'modify') {
      desc.stage = 'pre';
    }

    const rule = makeRule(desc);
    if (rule) {
      allRules.set(rule.id, rule);
      firstcharIndexer.index(rule);
      payeeIndexer.index(rule);
    }
  }

  if (unlistenSync) {
    unlistenSync();
  }
  unlistenSync = addSyncListener(onApplySync);
}

export function getRules() {
  // This can simply return the in-memory data
  return [...allRules.values()];
}

/**
 * A schedule's amounts are stored in its account's encoding (none: base).
 * Callers send whole condition lists, so a retained amount cannot be told
 * from a new one: a schedule's encoding never changes. Foreign schedules
 * cannot create splits until foreign splits exist.
 */
type RuleWriteOptions = {
  /**
   * A currency correction re-encoding this schedule in the same batch as its
   * account: rows whose links the batch clears are not yet cleared in SQL,
   * and the corrected account already has its target encoding.
   */
  currencyCorrection?: {
    unlinked: ReadonlySet<string>;
    account: string;
    encoding: { currency: string | null; precision: number };
  };
};

export async function validateScheduleRule(
  rule: {
    id?: string;
    conditions?: Array<{ op?: string; field?: string; value?: unknown }>;
    actions?: Array<{
      op?: string;
      field?: string;
      value?: unknown;
      options?: { splitIndex?: number };
    }>;
  },
  options: RuleWriteOptions = {},
) {
  const stored = rule.id
    ? await db.first<{ conditions: string | null; actions: string | null }>(
        'SELECT conditions, actions FROM rules WHERE id = ?',
        [rule.id],
      )
    : null;
  const ownsSchedule =
    rule.id != null &&
    (await db.first('SELECT id FROM schedules WHERE rule = ?', [rule.id])) !=
      null;
  const actions =
    rule.actions ?? (stored?.actions ? JSON.parse(stored.actions) : []);
  if (!ownsSchedule && !actions.some(action => action.op === 'link-schedule')) {
    return;
  }
  const conditions =
    rule.conditions ??
    (stored?.conditions ? JSON.parse(stored.conditions) : []);
  const correction = options.currencyCorrection;
  // The override in accountEncoding's form: the budget currency has no
  // recorded precision.
  const encodingOf = async (account: string | null) =>
    correction && account === correction.account
      ? correction.encoding.currency === null
        ? { currency: null, precision: null }
        : correction.encoding
      : accountEncoding(account);
  const encoding = await encodingOf(scheduleConditionAccount(conditions));

  if (ownsSchedule && rule.conditions && stored?.conditions) {
    const previous = await encodingOf(
      scheduleConditionAccount(JSON.parse(stored.conditions)),
    );
    if (!sameEncoding(previous, encoding)) {
      throw new Error('schedule-account-encoding-change');
    }
    // A schedule gaining an account must not strand linked transactions in
    // another encoding (an accountless schedule may link any).
    const accountId = scheduleConditionAccount(conditions);
    if (accountId) {
      const linked = await db.all<{ id: string; acct: string }>(
        `SELECT t.id, t.acct FROM transactions t
           JOIN schedules s ON s.id = t.schedule
           WHERE s.rule = ? AND t.tombstone = 0`,
        [rule.id],
      );
      const unlinked = options.currencyCorrection?.unlinked;
      for (const { id, acct } of linked) {
        if (unlinked?.has(id)) continue;
        if (!sameEncoding(await encodingOf(acct), encoding)) {
          throw new Error('schedule-currency-mismatch');
        }
      }
    }
  }

  // The posting amount condition, as posting finds it, must have the shape
  // its operator needs.
  const amount = extractScheduleConds(conditions).amount;
  const value = amount?.value as
    | number
    | { num1?: unknown; num2?: unknown }
    | null
    | undefined;
  if (
    amount &&
    (amount.op === 'isbetween'
      ? typeof value !== 'object' ||
        value === null ||
        !Number.isSafeInteger(value.num1) ||
        !Number.isSafeInteger(value.num2)
      : (amount.op === 'is' || amount.op === 'isapprox') &&
        !Number.isSafeInteger(value))
  ) {
    throw new Error('schedule-amount-invalid');
  }

  // A transfer to another encoding is an exchange: it must be the payee
  // condition, so the schedule's endpoints are fixed, and its leg can be
  // neither split nor given another payee.
  const transferEncoding = async (id: unknown) => {
    if (typeof id !== 'string') return null;
    const payee = await db.first<{ transfer_acct: string | null }>(
      'SELECT transfer_acct FROM payees WHERE id = ?',
      [id],
    );
    return payee?.transfer_acct ? await encodingOf(payee.transfer_acct) : null;
  };
  const crossesEncoding = async (id: unknown) => {
    const target = await transferEncoding(id);
    return target !== null && !sameEncoding(target, encoding);
  };
  const payeeActions = actions.filter(
    action =>
      action.op === 'set' &&
      (action.field === 'payee' || action.field === 'description'),
  );
  for (const action of payeeActions) {
    if (await crossesEncoding(action.value)) {
      throw new Error('multicurrency-transfer-unavailable');
    }
  }
  const payeeCondition = conditions.find(
    cond =>
      cond.op === 'is' &&
      (cond.field === 'payee' || cond.field === 'description'),
  );
  const splits = actions.some(
    action => action.op === 'set-split-amount' || !!action.options?.splitIndex,
  );
  // A payee list, or a further payee condition (reachable in an "or" rule),
  // that can reach a cross-encoding transfer has no fixed endpoint, so it
  // may neither split nor change the payee.
  for (const cond of conditions) {
    if (
      cond !== payeeCondition &&
      (cond.op === 'oneOf' || cond.op === 'is') &&
      (cond.field === 'payee' || cond.field === 'description')
    ) {
      const ids = cond.op === 'is' ? [cond.value] : cond.value;
      if (!Array.isArray(ids)) continue;
      for (const id of ids) {
        if (!(await crossesEncoding(id))) continue;
        if (payeeActions.length > 0) {
          throw new Error('multicurrency-transfer-unavailable');
        }
        if (splits) {
          throw new Error('foreign-split-unavailable');
        }
      }
    }
  }
  // An account an action moves the posting to must share the schedule's
  // encoding, or posting refuses it.
  for (const action of actions) {
    if (
      action.op === 'set' &&
      (action.field === 'account' || action.field === 'acct') &&
      typeof action.value === 'string' &&
      !sameEncoding(await encodingOf(action.value), encoding)
    ) {
      throw new Error('rule-account-incompatible');
    }
  }
  if (payeeCondition && (await crossesEncoding(payeeCondition.value))) {
    if (payeeActions.length > 0) {
      throw new Error('multicurrency-transfer-unavailable');
    }
    if (splits) {
      throw new Error('foreign-split-unavailable');
    }
    // An exchange posts a nonzero amount, judged as posting computes it. Only
    // the rule that owns or creates the schedule defines that amount; other
    // rules linking it only match transactions.
    const linked = actions
      .filter(action => action.op === 'link-schedule')
      .map(action => action.value);
    const createsSchedule =
      linked.length > 0 &&
      (await db.first(
        `SELECT id FROM schedules WHERE id IN (${linked.map(() => '?').join(', ')})`,
        linked,
      )) == null;
    const scheduled =
      typeof value === 'number'
        ? value
        : value
          ? getScheduledAmount({
              num1: Number(value.num1),
              num2: Number(value.num2),
            })
          : 0;
    if ((ownsSchedule || createsSchedule) && scheduled === 0) {
      throw new Error('schedule-amount-invalid');
    }
  }
  if (
    encoding.currency !== null &&
    // Actions with a split index create split children.
    splits
  ) {
    throw new Error('foreign-split-unavailable');
  }
}

export async function insertRule(
  rule: Omit<RuleEntity, 'id'> & { id?: string },
) {
  rule = ruleModel.validate(rule);
  await validateScheduleRule(rule);
  return db.insertWithUUID('rules', ruleModel.fromJS(rule));
}

export async function updateRule(rule, options: RuleWriteOptions = {}) {
  rule = ruleModel.validate(rule, { update: true });
  await validateScheduleRule(rule, options);
  return db.update('rules', ruleModel.fromJS(rule));
}

export async function deleteRule(id: string) {
  const schedule = await db.first<Pick<db.DbSchedule, 'id'>>(
    'SELECT id FROM schedules WHERE rule = ?',
    [id],
  );

  if (schedule) {
    return false;
  }

  await db.delete_('rules', id);
  return true;
}

// Sync projections

function onApplySync(oldValues, newValues) {
  newValues.forEach((items, table) => {
    if (table === 'rules') {
      items.forEach(newValue => {
        const oldRule = allRules.get(newValue.id);

        if (newValue.tombstone === 1) {
          // Deleted, need to remove it from in-memory
          const rule = allRules.get(newValue.id);
          if (rule) {
            allRules.delete(rule.getId());
            firstcharIndexer.remove(rule);
            payeeIndexer.remove(rule);
          }
        } else {
          // Inserted/updated
          const rule = makeRule(newValue);
          if (rule) {
            if (oldRule) {
              firstcharIndexer.remove(oldRule);
              payeeIndexer.remove(oldRule);
            }
            allRules.set(newValue.id, rule);
            firstcharIndexer.index(rule);
            payeeIndexer.index(rule);
          }
        }
      });
    }
  });

  // If any of the mapping tables have changed, we need to refresh the
  // ids
  const tables = [...newValues.keys()];
  if (tables.find(table => table.indexOf('mapping') !== -1)) {
    getRules().forEach(rule => {
      migrateIds(rule, getMappings());
    });
  }
}

export async function getRuleIdFromScheduleId(
  scheduleId: string,
): Promise<string | null> {
  const row = await db.first<Pick<db.DbSchedule, 'rule'>>(
    'SELECT rule FROM schedules WHERE id = ?',
    [scheduleId],
  );

  return row?.rule || null;
}

/**
 * The transaction a schedule's own rule evaluates, or null when it must not
 * run. A schedule with an account only matches transactions in that
 * account's encoding, whatever its condition operators (`or` included); a
 * foreign schedule's amount conditions compare native amounts. Ordinary
 * rules and accountless schedules read the base amount.
 */
function scheduleConditionView(
  rule: Rule,
  trans,
  accountsMap: Map<string, db.DbAccount>,
  scheduleRuleIds: string[],
) {
  if (!scheduleRuleIds.includes(rule.id)) return trans;
  const accountId = scheduleConditionAccount(rule.conditions);
  const scheduleAccount = accountId ? accountsMap.get(accountId) : null;
  if (!scheduleAccount) return trans;
  const account = accountsMap.get(trans.account);
  if (
    (account?.currency ?? null) !== (scheduleAccount.currency ?? null) ||
    (account?.currency_precision ?? null) !==
      (scheduleAccount.currency_precision ?? null)
  ) {
    return null;
  }
  return scheduleAccount.currency == null
    ? trans
    : { ...trans, amount: trans.transaction_amount };
}

export async function getAllRuleIdsFromSchedules(
  excluding: string,
): Promise<string[]> {
  const rows = await db.all<Pick<db.DbSchedule, 'rule'>>(
    'SELECT rule FROM schedules',
  );

  // map all rule ids, filter out null/undefined, and de-dupe if needed
  const ruleIds = rows
    .map(r => r.rule)
    .filter((rule): rule is string => !!rule)
    .filter(ruleId => ruleId !== excluding);

  return ruleIds;
}

export async function getCompletedScheduleRuleIds(): Promise<Set<string>> {
  const rows = await db.all<Pick<db.DbSchedule, 'rule'>>(
    'SELECT rule FROM schedules WHERE completed = 1 AND tombstone = 0',
  );

  return new Set(
    rows.map(r => r.rule).filter((rule): rule is string => !!rule),
  );
}

// Runner
const NULLABLE_RULE_FIELDS = ['payee', 'category'] as const;

export async function runRules(
  trans,
  accounts: Map<string, db.DbAccount> | null = null,
  amountPrecision = getRecordedAmountPrecision(),
  stagePayee?: StagePayee,
) {
  await ensureFormulaPreferencesLoaded();

  let accountsMap: Map<string, db.DbAccount> = null;
  if (accounts === null) {
    accountsMap = new Map(
      (await db.getAccounts()).map(account => [account.id, account]),
    );
  } else {
    accountsMap = accounts;
  }

  const rules = rankRules(
    fastSetMerge(
      firstcharIndexer.getApplicableRules(trans),
      payeeIndexer.getApplicableRules(trans),
    ),
  );

  // Bank sync and the client can leave `payee` or `category` out entirely
  // when the transaction has none. A condition never matches a missing
  // field, so a "payee is nothing" rule would silently skip such a
  // transaction. Match against null instead, and drop the field again
  // afterwards so the returned shape matches the input.
  const missingNullableFields = NULLABLE_RULE_FIELDS.filter(
    field => trans[field] === undefined,
  );
  const normalizedTrans = { ...trans };
  for (const field of missingNullableFields) {
    normalizedTrans[field] = null;
  }

  let finalTrans = await prepareTransactionForRules(
    normalizedTrans,
    accountsMap,
    { includeBalance: false },
  );
  const isForeign = accountsMap.get(trans.account)?.currency != null;
  let lastCategoryIdForGroup: string | null = finalTrans.category ?? null;
  let lastAccountIdForGroup: string | null = finalTrans.account ?? null;

  // The running balance is a query over every earlier transaction in
  // the account, so fetch it at most once, and only for a rule that is
  // about to run and actually reads it. `rules` is only the candidates
  // from the indexers, so checking their actions up front isn't enough.
  let hasBalance = false;
  async function ensureBalanceFor(rule: { actions: Action[] }) {
    if (!hasBalance && trans.account && actionsReferenceBalance(rule.actions)) {
      finalTrans.balance = await getRunningBalanceBeforeTransaction(
        trans,
        trans.account,
      );
      hasBalance = true;
    }
  }

  let scheduleRuleID = '';
  // Check if a schedule is attached to this transaction and if so get the rule ID attached to that schedule.
  if (trans.schedule != null) {
    const ruleId = await getRuleIdFromScheduleId(trans.schedule);
    if (ruleId != null) {
      scheduleRuleID = ruleId;
    }
  }

  const RuleIdsLinkedToSchedules =
    await getAllRuleIdsFromSchedules(scheduleRuleID);

  // Completed schedules are kept around for reference, so their rules must
  // not link new transactions that happen to match.
  const completedScheduleRuleIds = await getCompletedScheduleRuleIds();

  const formulaStrings = rules.flatMap(rule =>
    collectFormulasFromActions(rule.actions),
  );
  finalTrans._balanceOfPrefetched = await prefetchBalanceOfForTransaction(
    finalTrans,
    accountsMap,
    formulaStrings,
  );

  for (let i = 0; i < rules.length; i++) {
    // If there is a scheduleRuleID (meaning this transaction came from a schedule) then exclude rules linked to other schedules.
    if (scheduleRuleID !== '') {
      if (rules[i].id === scheduleRuleID) {
        // bypass condition checking to run the rule even if the transaction date falls outside of the schedule's date range.
        await ensureBalanceFor(rules[i]);
        const changes = rules[i].execActions(finalTrans, amountPrecision, {
          skipAmountActions: isForeign,
        });
        finalTrans = Object.assign({}, finalTrans, changes);
        await resolvePayeeNameForRules(finalTrans, stagePayee);
        lastCategoryIdForGroup = await refreshCategoryGroupIfChanged(
          finalTrans,
          lastCategoryIdForGroup,
        );
        lastAccountIdForGroup = await refreshAccountGroupIfChanged(
          finalTrans,
          lastAccountIdForGroup,
          accountsMap,
        );
      } else if (RuleIdsLinkedToSchedules.includes(rules[i].id)) {
        // skip all other rules that are linked to other schedules.
        continue;
      } else {
        // if a rule is not linked to a schedule, run it.
        if (rules[i].evalConditions(finalTrans)) {
          await ensureBalanceFor(rules[i]);
          finalTrans = Object.assign(
            {},
            finalTrans,
            rules[i].execActions(finalTrans, amountPrecision, {
              skipAmountActions: isForeign,
            }),
          );
        }
        await resolvePayeeNameForRules(finalTrans, stagePayee);
        lastCategoryIdForGroup = await refreshCategoryGroupIfChanged(
          finalTrans,
          lastCategoryIdForGroup,
        );
        lastAccountIdForGroup = await refreshAccountGroupIfChanged(
          finalTrans,
          lastAccountIdForGroup,
          accountsMap,
        );
      }
    } else if (completedScheduleRuleIds.has(rules[i].id)) {
      // Completed schedules must not link new transactions.
      continue;
    } else {
      // if there is no scheduleRuleID then just run all rules.
      const view = scheduleConditionView(
        rules[i],
        finalTrans,
        accountsMap,
        RuleIdsLinkedToSchedules,
      );
      if (view && rules[i].evalConditions(view)) {
        await ensureBalanceFor(rules[i]);
        finalTrans = Object.assign(
          {},
          finalTrans,
          rules[i].execActions(finalTrans, amountPrecision, {
            skipAmountActions: isForeign,
          }),
        );
      }
      await resolvePayeeNameForRules(finalTrans, stagePayee);
      lastCategoryIdForGroup = await refreshCategoryGroupIfChanged(
        finalTrans,
        lastCategoryIdForGroup,
      );
      lastAccountIdForGroup = await refreshAccountGroupIfChanged(
        finalTrans,
        lastAccountIdForGroup,
        accountsMap,
      );
    }
  }

  const result = await finalizeTransactionForRules(finalTrans, stagePayee);
  for (const field of missingNullableFields) {
    if (result[field] === null) {
      delete result[field];
    }
  }
  return result;
}

function conditionSpecialCases(cond: Condition | null): Condition | null {
  if (!cond) {
    return cond;
  }

  //special cases that require multiple conditions
  if (cond.op === 'is' && cond.field === 'category' && cond.value === null) {
    return new Condition(
      'and',
      cond.field,
      [
        cond,
        new Condition('is', 'transfer', false, null),
        new Condition('is', 'parent', false, null),
      ],
      {},
    );
  } else if (
    cond.op === 'isNot' &&
    cond.field === 'category' &&
    cond.value === null
  ) {
    return new Condition(
      'and',
      cond.field,
      [cond, new Condition('is', 'parent', false, null)],
      {},
    );
  }
  return cond;
}

// This does the inverse: finds all the transactions matching a rule
export function conditionsToAQL(
  conditions,
  {
    recurDateBounds = 100,
    applySpecialCases = true,
    // A foreign schedule's amount conditions compare native amounts.
    amountField = 'amount',
  }: {
    recurDateBounds?: number;
    applySpecialCases?: boolean;
    amountField?: 'amount' | 'transaction_amount';
  } = {},
) {
  const errors = [];

  conditions = conditions
    .map(cond => {
      if (cond instanceof Condition) {
        return cond;
      }

      try {
        return new Condition(cond.op, cond.field, cond.value, cond.options);
      } catch (e) {
        errors.push(e.type || 'internal');
        logger.log('conditionsToAQL: invalid condition: ' + e.message);
        return null;
      }
    })
    .map(cond => (applySpecialCases ? conditionSpecialCases(cond) : cond))
    .filter(Boolean);

  // rule -> actualql
  const mapConditionToActualQL = cond => {
    const { type, options } = cond;
    let { field, op, value } = cond;

    const getValue = value => {
      if (type === 'number') {
        return value.value;
      }
      return value;
    };

    if (field === 'transfer' && op === 'is') {
      field = 'transfer_id';
      if (value) {
        op = 'isNot';
        value = null;
      } else {
        value = null;
      }
    } else if (field === 'parent' && op === 'is') {
      field = 'is_parent';
      if (value) {
        op = 'true';
      } else {
        op = 'false';
      }
    } else if (field === 'category_group') {
      field = 'category.group';
    } else if (field === 'account_group') {
      field = 'account.account_group_id';
    } else if (field === 'amount') {
      field = amountField;
    }

    if (
      ['contains', 'doesNotContain'].includes(op) &&
      typeof value === 'string'
    ) {
      value = escapeLikePattern(value);
    }

    // Tag conditions build their own regex from the value.
    if (!['hasTags', 'hasAnyTag'].includes(op)) {
      const escape = v => (typeof v === 'string' ? escapeAqlString(v) : v);
      value = Array.isArray(value) ? value.map(escape) : escape(value);
    }

    const apply = (field, aqlOp, value) => {
      if (type === 'number') {
        if (options) {
          if (options.outflow) {
            return {
              $and: [
                { [amountField]: { $lt: 0 } },
                { [field]: { $transform: '$neg', [aqlOp]: value } },
              ],
            };
          } else if (options.inflow) {
            return {
              $and: [
                { [amountField]: { $gt: 0 } },
                { [field]: { [aqlOp]: value } },
              ],
            };
          }
        }

        return { [amountField]: { [aqlOp]: value } };
      } else if (type === 'string') {
        return {
          [field]: {
            $transform: !['hasTags', 'hasAnyTag'].includes(op)
              ? '$lower'
              : undefined,
            [aqlOp]: value,
          },
        };
      } else if (type === 'date') {
        return { [field]: { [aqlOp]: value.date } };
      }
      return { [field]: { [aqlOp]: value } };
    };

    // A split child matches whatever its parent's note matches: note
    // conditions are checked against the row's own note and its parent's,
    // combined the way the operator demands (OR for matches, AND for
    // exclusions). Display is untouched - only filters see this (#4381).
    if (
      field === 'notes' &&
      [
        'is',
        'contains',
        'matches',
        'doesNotContain',
        'hasTags',
        'hasAnyTag',
      ].includes(op)
    ) {
      const onSelf = (transform, aqlOp, val) => ({
        notes: { $transform: transform, [aqlOp]: val },
      });
      // Only rows that actually have a parent inherit anything. The guard is
      // dropped for negative matches: a row without a parent must still pass
      // a "does not contain" filter.
      const onParent = (transform, aqlOp, val, guarded = true) => {
        const pred = {
          notes: {
            $transform: transform
              ? { [transform]: { $parentNotes: '$' } }
              : { $parentNotes: '$' },
            [aqlOp]: val,
          },
        };
        return guarded ? { $and: [{ parent_id: { $ne: null } }, pred] } : pred;
      };

      switch (op) {
        case 'is':
          // An empty note means "null or empty string" upstream; keep that
          // shape for the row itself. A parent's note only widens a non-empty
          // value.
          if (value === '') {
            return {
              $or: [onSelf('$lower', '$eq', null), onSelf('$lower', '$eq', '')],
            };
          }
          return {
            $or: [
              onSelf('$lower', '$eq', value),
              onParent('$lower', '$eq', value),
            ],
          };
        case 'contains':
          return {
            $or: [
              onSelf('$lower', '$like', '%' + value + '%'),
              onParent('$lower', '$like', '%' + value + '%'),
            ],
          };
        case 'matches':
          return {
            $or: [
              onSelf('$lower', '$regexp', value),
              onParent('$lower', '$regexp', value),
            ],
          };
        case 'doesNotContain':
          return {
            $and: [
              onSelf('$lower', '$notlike', '%' + value + '%'),
              onParent('$lower', '$notlike', '%' + value + '%', false),
            ],
          };
        case 'hasTags': {
          const tags = extractTagsForFilter(value);
          if (tags.length === 0) {
            return { id: null };
          }
          return {
            $and: tags.map(tag => ({
              $or: [
                onSelf(undefined, '$regexp', makeTagAqlRegex(tag)),
                onParent(undefined, '$regexp', makeTagAqlRegex(tag)),
              ],
            })),
          };
        }
        case 'hasAnyTag': {
          const tags = extractTagsForFilter(value);
          if (tags.length === 0) {
            return { id: null };
          }
          return {
            $or: tags.flatMap(tag => [
              onSelf(undefined, '$regexp', makeTagAqlRegex(tag)),
              onParent(undefined, '$regexp', makeTagAqlRegex(tag)),
            ]),
          };
        }
        default:
          break;
      }
    }

    switch (op) {
      case 'isapprox':
      case 'is':
        if (type === 'date') {
          if (value.type === 'recur') {
            const dates = value.schedule
              .occurrences({ take: recurDateBounds })
              .toArray()
              .map(d => dayFromDate(d.date));

            return {
              $or: dates.map(d => {
                if (op === 'isapprox') {
                  return {
                    $and: [
                      { date: { $gte: subDays(d, 2) } },
                      { date: { $lte: addDays(d, 2) } },
                    ],
                  };
                }
                return { date: d };
              }),
            };
          } else {
            if (op === 'isapprox') {
              const fullDate = parseDate(value.date);
              const high = addDays(fullDate, 2);
              const low = subDays(fullDate, 2);

              return {
                $and: [{ date: { $gte: low } }, { date: { $lte: high } }],
              };
            } else {
              switch (value.type) {
                case 'date':
                  return { date: value.date };
                case 'month': {
                  const low = value.date + '-00';
                  const high = value.date + '-99';
                  return {
                    $and: [{ date: { $gte: low } }, { date: { $lte: high } }],
                  };
                }
                case 'year': {
                  const low = value.date + '-00-00';
                  const high = value.date + '-99-99';
                  return {
                    $and: [{ date: { $gte: low } }, { date: { $lte: high } }],
                  };
                }
                default:
              }
            }
          }
        } else if (type === 'number') {
          const number = value.value;
          if (op === 'isapprox') {
            const threshold = getApproxNumberThreshold(number);

            return {
              $and: [
                apply(field, '$gte', number - threshold),
                apply(field, '$lte', number + threshold),
              ],
            };
          }
          return apply(field, '$eq', number);
        } else if (type === 'string') {
          if (value === '') {
            return {
              $or: [apply(field, '$eq', null), apply(field, '$eq', '')],
            };
          }
        }
        return apply(field, '$eq', value);
      case 'isNot':
        return apply(field, '$ne', value);

      case 'isbetween': {
        const [low, high] = sortNumbers(value.num1, value.num2);
        if (type === 'number') {
          // The sign handling mirrors `Condition.eval`, which only rejects
          // the opposite sign and so keeps a zero amount inside either an
          // outflow or an inflow range. Outflows are negated first, so both
          // bounds read as positive magnitudes.
          if (options?.outflow) {
            return {
              $and: [
                { amount: { $lte: 0 } },
                { [field]: { $transform: '$neg', $gte: low } },
                { [field]: { $transform: '$neg', $lte: high } },
              ],
            };
          }
          if (options?.inflow) {
            return {
              $and: [
                { amount: { $gte: 0 } },
                { [field]: { $gte: low } },
                { [field]: { $lte: high } },
              ],
            };
          }
          return {
            $and: [{ amount: { $gte: low } }, { amount: { $lte: high } }],
          };
        }
        // Dates carry plain `YYYY-MM-DD` bounds, which compare directly
        return {
          [field]: [{ $gte: low }, { $lte: high }],
        };
      }
      case 'contains':
        // Running contains with id will automatically reach into
        // the `name` of the referenced table and do a string match
        return apply(
          type === 'id' ? field + '.name' : field,
          '$like',
          '%' + value + '%',
        );
      case 'matches':
        // Running contains with id will automatically reach into
        // the `name` of the referenced table and do a regex match
        return apply(type === 'id' ? field + '.name' : field, '$regexp', value);
      case 'doesNotContain':
        // Running contains with id will automatically reach into
        // the `name` of the referenced table and do a string match
        return apply(
          type === 'id' ? field + '.name' : field,
          '$notlike',
          '%' + value + '%',
        );
      case 'oneOf':
        const values = value;
        if (values.length === 0) {
          // This forces it to match nothing
          return { id: null };
        }
        return { $or: values.map(v => apply(field, '$eq', v)) };

      case 'hasTags': {
        const tagValues = extractTagsForFilter(value);

        if (tagValues.length === 0) {
          // No `#tag` patterns in the input — match nothing rather than
          // returning an empty `$and` (which would match every row).
          return { id: null };
        }

        return {
          $and: tagValues.map(v => apply(field, '$regexp', makeTagAqlRegex(v))),
        };
      }

      case 'hasAnyTag': {
        const tagValues = extractTagsForFilter(value);
        if (tagValues.length === 0) {
          return { id: null };
        }
        return {
          $or: tagValues.map(v => apply(field, '$regexp', makeTagAqlRegex(v))),
        };
      }

      case 'notOneOf':
        const notValues = value;
        if (notValues.length === 0) {
          // This forces it to match nothing
          return { id: null };
        }
        return { $and: notValues.map(v => apply(field, '$ne', v)) };
      case 'gt':
        return apply(field, '$gt', getValue(value));
      case 'gte':
        return apply(field, '$gte', getValue(value));
      case 'lt':
        return apply(field, '$lt', getValue(value));
      case 'lte':
        return apply(field, '$lte', getValue(value));
      case 'true':
        return apply(field, '$eq', true);
      case 'false':
        return apply(field, '$eq', false);
      case 'and':
        return {
          $and: getValue(value).map(subExpr => mapConditionToActualQL(subExpr)),
        };

      case 'onBudget':
        return { 'account.offbudget': false };
      case 'offBudget':
        return { 'account.offbudget': true };

      default:
        throw new Error('Unhandled operator: ' + op);
    }
  };

  const filters = conditions.map(mapConditionToActualQL);
  return { filters, errors };
}

export async function applyActions(
  transactions: TransactionEntity[],
  actions: Array<Action | RuleActionEntity>,
) {
  await ensureFormulaPreferencesLoaded();

  const parsedActions = actions
    .map(action => {
      if (action instanceof Action) {
        return action;
      }

      try {
        if (action.op === 'set-split-amount') {
          return new Action(action.op, null, action.value, action.options);
        } else if (action.op === 'link-schedule') {
          return new Action(action.op, null, action.value, null);
        } else if (
          action.op === 'prepend-notes' ||
          action.op === 'append-notes'
        ) {
          return new Action(action.op, null, action.value, null);
        } else if (action.op === 'delete-transaction') {
          return new Action(action.op, null, null, null);
        }

        return new Action(
          action.op,
          action.field,
          action.value,
          action.options,
        );
      } catch (e) {
        logger.log('Action error', e);
        return null;
      }
    })
    .filter(Boolean);

  if (parsedActions.length !== actions.length) {
    // An error happened while parsing
    return null;
  }

  const accounts: db.DbAccount[] = await db.getAccounts();
  const accountsMap = new Map(accounts.map(account => [account.id, account]));
  const includeBalance = actionsReferenceBalance(parsedActions);
  const transactionsForRules = await Promise.all(
    transactions.map(transaction =>
      prepareTransactionForRules(transaction, accountsMap, { includeBalance }),
    ),
  );

  const formulaStrings = collectFormulasFromActions(parsedActions);
  const balanceOfPrefetchResults = await Promise.all(
    transactionsForRules.map(trans =>
      prefetchBalanceOfForTransaction(trans, accountsMap, formulaStrings),
    ),
  );
  transactionsForRules.forEach((trans, i) => {
    trans._balanceOfPrefetched = balanceOfPrefetchResults[i];
  });

  const amountPrecision = getRecordedAmountPrecision();
  const updated = transactionsForRules.flatMap(trans => {
    const isForeign = accountsMap.get(trans.account)?.currency != null;
    return ungroupTransaction(
      execActions(
        isForeign ? withoutAmountActions(parsedActions) : parsedActions,
        trans,
        amountPrecision,
      ),
    );
  });

  // Payees named by actions are staged and created only after the whole
  // request validates.
  const stagedPayees = new Map<string, { id: string; name: string }>();
  const stagePayee: StagePayee = async name => {
    const key = name.toLowerCase();
    const staged = stagedPayees.get(key) ?? { id: uuidv4(), name };
    stagedPayees.set(key, staged);
    return staged.id;
  };
  const finalized: TransactionEntity[] = [];
  for (const trans of updated) {
    finalized.push(await finalizeTransactionForRules(trans, stagePayee));
  }

  await preflightTransactionWrites({ updated: finalized });
  const usedPayeeIds = new Set(finalized.map(trans => trans.payee));
  await batchMessages(async () => {
    for (const payee of stagedPayees.values()) {
      if (usedPayeeIds.has(payee.id)) {
        await insertPayee(payee);
      }
    }
  });

  return batchUpdateTransactions({ updated: finalized });
}

export function getRulesForPayee(payeeId) {
  const rules = new Set<Rule>();
  iterateIds(getRules(), 'payee', (rule, id) => {
    if (id === payeeId) {
      rules.add(rule);
    }
  });

  return rankRules([...rules]);
}

function* getIsSetterRules(
  stage,
  condField,
  actionField,
  { condValue, actionValue }: { condValue?: string; actionValue?: string },
) {
  const rules = getRules();
  for (let i = 0; i < rules.length; i++) {
    const rule = rules[i];

    if (
      rule.stage === stage &&
      rule.actions.length === 1 &&
      rule.actions[0].op === 'set' &&
      rule.actions[0].field === actionField &&
      (actionValue === undefined || rule.actions[0].value === actionValue) &&
      rule.conditions.length === 1 &&
      (rule.conditions[0].op === 'is' || rule.conditions[0].op === 'isNot') &&
      rule.conditions[0].field === condField &&
      (condValue === undefined || rule.conditions[0].value === condValue)
    ) {
      yield rule.serialize();
    }
  }

  return null;
}
function* getOneOfSetterRules(
  stage,
  condField,
  actionField,
  { condValue, actionValue }: { condValue?: string; actionValue: string },
) {
  const rules = getRules();
  for (let i = 0; i < rules.length; i++) {
    const rule = rules[i];

    if (
      rule.stage === stage &&
      rule.actions.length === 1 &&
      rule.actions[0].op === 'set' &&
      rule.actions[0].field === actionField &&
      (actionValue == null || rule.actions[0].value === actionValue) &&
      rule.conditions.length === 1 &&
      rule.conditions[0].op === 'oneOf' &&
      rule.conditions[0].field === condField &&
      (condValue == null || rule.conditions[0].value.indexOf(condValue) !== -1)
    ) {
      yield rule.serialize();
    }
  }

  return null;
}

export async function updatePayeeRenameRule(fromNames: string[], to: string) {
  const renameRule = getOneOfSetterRules('pre', 'imported_payee', 'payee', {
    actionValue: to,
  }).next().value;

  // Note that we don't check for existing rules that set this
  // `imported_payee` to something else. It's important to do
  // that for categories because categories will be changes frequently
  // for the same payee, but renames won't be changed much. It's a use
  // case we could improve in the future, but this is fine for now.

  if (renameRule) {
    const condition = renameRule.conditions[0];
    const newValue = [
      ...fastSetMerge(
        new Set(condition.value),
        new Set(fromNames.filter(name => name !== '')),
      ),
    ];
    const rule = {
      ...renameRule,
      conditions: [{ ...condition, value: newValue }],
    };
    await updateRule(rule);
    return renameRule.id;
  } else {
    const rule = new Rule({
      stage: 'pre',
      conditionsOp: 'and',
      conditions: [{ op: 'oneOf', field: 'imported_payee', value: fromNames }],
      actions: [{ op: 'set', field: 'payee', value: to }],
    });
    return insertRule(rule.serialize());
  }
}

export function getProbableCategory(transactions) {
  const scores = new Map();

  transactions.forEach(trans => {
    if (trans.category) {
      scores.set(trans.category, (scores.get(trans.category) || 0) + 1);
    }
  });

  const winner = transactions.reduce((winner, trans) => {
    const score = scores.get(trans.category);
    if (!winner || score > winner.score) {
      return { score, category: trans.category };
    }
    return winner;
  }, null);

  return winner.score >= 3 ? winner.category : null;
}

export async function updateCategoryRules(transactions) {
  if (transactions.length === 0) {
    return;
  }

  const payeeIds = new Set(transactions.map(trans => trans.payee));
  const transIds = new Set(transactions.map(trans => trans.id));

  // It's going to be quickest to get the oldest date and then query
  // all transactions since then so we can work in memory
  let oldestDate = null;
  for (let i = 0; i < transactions.length; i++) {
    if (oldestDate === null || transactions[i].date < oldestDate) {
      oldestDate = transactions[i].date;
    }
  }

  // We look 6 months behind to include any other transaction. This
  // makes it so we, 1. don't have to load in all transactions ever
  // and 2. "forget" really old transactions which might be nice and
  // 3. don't have to individually run a query for each payee
  oldestDate = subDays(oldestDate, 180);

  // Also look 180 days in the future to get any future transactions
  // (this might change when we think about scheduled transactions)
  const register = await db.all<db.DbViewTransaction>(
    `SELECT t.* FROM v_transactions t
     LEFT JOIN accounts a ON a.id = t.account
     LEFT JOIN payees p ON p.id = t.payee
     WHERE date >= ? AND date <= ? AND is_parent = 0 AND a.closed = 0 AND p.learn_categories = 1
     ORDER BY date DESC`,
    [toDateRepr(oldestDate), toDateRepr(addDays(currentDay(), 180))],
  );

  const allTransactions = partitionByField(register, 'payee');
  const categoriesToSet = new Map();

  for (const payeeId of payeeIds) {
    // Don't do anything if payee is null
    if (payeeId) {
      const latestTrans = (allTransactions.get(payeeId) || []).slice(0, 5);

      // Check if one of the latest transactions was one that was
      // updated. We only want to update anything if so.
      if (latestTrans.find(trans => transIds.has(trans.id))) {
        const category = getProbableCategory(latestTrans);
        if (category) {
          categoriesToSet.set(payeeId, category);
        }
      }
    }
  }

  await batchMessages(async () => {
    for (const [payeeId, category] of categoriesToSet.entries()) {
      const ruleSetters = [
        ...getIsSetterRules(null, 'payee', 'category', {
          condValue: payeeId,
        }),
      ];

      if (ruleSetters.length > 0) {
        // If there are existing rules, change all of them to the new
        // category (if they aren't already using it). We set all of
        // them because it's possible that multiple rules exist
        // because 2 clients made them independently. Not really a big
        // deal, but to make sure our update gets applied set it to
        // all of them
        for (const rule of ruleSetters) {
          const action = rule.actions[0];
          if (action.value !== category) {
            await updateRule({
              ...rule,
              actions: [{ ...action, value: category }],
            });
          }
        }
      } else if (
        !getOneOfSetterRules(null, 'payee', 'category', {
          condValue: payeeId,
          actionValue: category,
        }).next().value
      ) {
        // No existing rules (and no "one of" rule that already sets this
        // category for the payee), so create one
        const newRule = new Rule({
          stage: null,
          conditionsOp: 'and',
          conditions: [{ op: 'is', field: 'payee', value: payeeId }],
          actions: [{ op: 'set', field: 'category', value: category }],
        });
        await insertRule(newRule.serialize());
      }
    }
  });
}

export type TransactionForRules = TransactionEntity & {
  payee_name?: string;
  _account?: db.DbAccount;
  balance?: number;
  _category_name?: string;
  _account_name?: string;
  /** The transaction's category's group id; see prepareTransactionForRules */
  category_group?: string;
  /** The transaction's account's group id; see prepareTransactionForRules */
  account_group?: string | null;
  parent_amount?: number;
  parent_notes?: string;
  parent_imported_payee?: string;
  parent_payee?: string;
  parent_account?: string;
  /**
   * Prefetched integer balances for BALANCE_OF("…") in rule formulas; converted
   * to amounts at the formula boundary in executeFormulaSync, cleared in finalize
   */
  _balanceOfPrefetched?: Map<string, number>;
};

/**
 * Running balance for `accountId` before the current transaction row (same cutoff as `balance`).
 */
export async function getRunningBalanceBeforeTransaction(
  trans: TransactionEntity,
  accountId: string,
): Promise<number> {
  const dateBoundary = trans.date ?? currentDay();
  let query = q('transactions')
    .filter({ account: accountId, is_parent: false })
    .options({ splits: 'inline' });

  if (trans.id) {
    query = query.filter({ id: { $ne: trans.id } });
  }

  const sameDayFilter =
    trans.sort_order != null
      ? {
          $and: [
            { date: dateBoundary },
            { sort_order: { $lt: trans.sort_order } },
          ],
        }
      : {
          $and: [
            { date: dateBoundary },
            {
              $or: [
                { sort_order: { $ne: null } }, // ordered items come before null sort_order
                ...(trans.id ? [{ id: { $lt: trans.id } }] : []), // among nulls, tie-break by id
              ],
            },
          ],
        };

  const { data: balance } = await aqlQuery(
    query
      .filter({ $or: [{ date: { $lt: dateBoundary } }, sameDayFilter] })
      .calculate({ $sum: '$amount' }),
  );

  return balance ?? 0;
}

export async function prefetchBalanceOfForTransaction(
  trans: TransactionEntity,
  accountsMap: Map<string, db.DbAccount>,
  formulas: string[],
): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  const literals = new Set<string>();
  for (const f of formulas) {
    for (const lit of extractBalanceOfLiterals(f)) {
      literals.add(lit);
    }
  }
  for (const literal of literals) {
    const accountId = resolveAccountIdForBalanceOf(literal, accountsMap);
    if (accountId) {
      map.set(
        literal,
        await getRunningBalanceBeforeTransaction(trans, accountId),
      );
    } else {
      map.set(literal, 0);
    }
  }
  return map;
}

const BALANCE_VARIABLE = /\bbalance\b/i;

// Whether any of these actions can read the transaction's running
// balance: Handlebars templates via `{{balance}}` and formulas via the
// `balance` variable. `BALANCE_OF(...)` is a different, prefetched value
// and does not count.
export function actionsReferenceBalance(
  actions: Array<{ options?: { template?: string; formula?: string } }>,
): boolean {
  return actions.some(action => {
    const { template, formula } = action.options ?? {};
    return (
      (typeof template === 'string' && BALANCE_VARIABLE.test(template)) ||
      (typeof formula === 'string' && BALANCE_VARIABLE.test(formula))
    );
  });
}

export async function prepareTransactionForRules(
  trans: TransactionEntity,
  accounts: Map<string, db.DbAccount> | null = null,
  { includeBalance = true }: { includeBalance?: boolean } = {},
): Promise<TransactionForRules> {
  const r: TransactionForRules = { ...trans };
  if (trans.payee) {
    const payee = await getPayee(trans.payee);
    if (payee) {
      r.payee_name = payee.name;
    }
  }

  r.balance = 0;

  if (trans.account) {
    if (accounts !== null && accounts.has(trans.account)) {
      r._account = accounts.get(trans.account);
      r._account_name = r._account?.name || '';
    } else {
      r._account = await getAccount(trans.account);
      r._account_name = r._account?.name || '';
    }

    if (includeBalance) {
      r.balance = await getRunningBalanceBeforeTransaction(
        trans,
        trans.account,
      );
    }
  }

  if (trans.category) {
    const category = await getCategory(trans.category);
    if (category) {
      r._category_name = category.name;

      // Populate the group id so a `category_group` rule condition can
      // actually match. Previously this was never set here, so
      // Condition.eval()'s `object['category_group']` lookup always
      // came back undefined and the condition silently never matched
      // during live rule application (import/manual entry). The
      // query/report path (conditionsToAQL) was unaffected, since it
      // maps the field to a real join (`category.group`) instead of
      // reading this property.
      r.category_group = category.cat_group;
    }
  }

  r.account_group = r._account?.account_group_id ?? null;

  return r;
}

/** Lets importers defer payee creation until the whole request validates. */
export type StagePayee = (name: string) => Promise<string>;

async function resolvePayeeNameForRules(
  trans: TransactionEntity | TransactionForRules,
  stagePayee?: StagePayee,
): Promise<void> {
  if (!('payee_name' in trans) || trans.payee !== 'new') {
    return;
  }

  if (trans.payee_name) {
    let payee_id = (await getPayeeByName(trans.payee_name))?.id;
    payee_id ??= stagePayee
      ? await stagePayee(trans.payee_name)
      : await insertPayee({
          name: trans.payee_name,
        });

    trans.payee = payee_id;
  } else {
    trans.payee = null;
  }
}

/**
 * `category_group` is only computed once, in prepareTransactionForRules,
 * before any rules have run. Since rules apply as a chain and an earlier
 * rule's action can change (or clear) `category`, a later rule's
 * `category_group` condition would otherwise read a stale group id left
 * over from before that change. Called after every rule application in
 * the runRules loop; only re-resolves the group when `category` has
 * actually changed since the last check, to avoid a database lookup on
 * every rule when category was untouched.
 */
async function refreshCategoryGroupIfChanged(
  trans: TransactionForRules,
  lastCategoryId: string | null,
): Promise<string | null> {
  const currentCategoryId = trans.category ?? null;
  if (currentCategoryId === lastCategoryId) {
    return lastCategoryId;
  }

  if (currentCategoryId) {
    const category = await getCategory(currentCategoryId);
    trans.category_group = category?.cat_group;
  } else {
    delete trans.category_group;
  }

  return currentCategoryId;
}

async function refreshAccountGroupIfChanged(
  trans: TransactionForRules,
  lastAccountId: string | null,
  accounts: Map<string, db.DbAccount>,
): Promise<string | null> {
  const currentAccountId = trans.account ?? null;
  if (currentAccountId === lastAccountId) {
    return lastAccountId;
  }

  const account =
    currentAccountId == null
      ? null
      : (accounts.get(currentAccountId) ??
        (await getAccount(currentAccountId)));
  trans.account_group = account?.account_group_id ?? null;

  return currentAccountId;
}

export async function finalizeTransactionForRules(
  trans: TransactionEntity | TransactionForRules,
  stagePayee?: StagePayee,
): Promise<TransactionEntity> {
  if ('payee_name' in trans) {
    await resolvePayeeNameForRules(trans, stagePayee);
    delete trans.payee_name;
  }

  if ('balance' in trans) {
    delete trans.balance;
  }

  // Synthetic field used only for `category_group` condition matching;
  // never a real transaction column, so strip it before the
  // transaction is returned/persisted.
  if ('category_group' in trans) {
    delete trans.category_group;
  }

  if ('account_group' in trans) {
    delete trans.account_group;
  }

  if ('_balanceOfPrefetched' in trans) {
    delete trans._balanceOfPrefetched;
  }

  for (const field of [
    'parent_amount',
    'parent_notes',
    'parent_imported_payee',
    'parent_payee',
    'parent_account',
  ] as const) {
    if (field in trans) {
      delete trans[field];
    }
  }

  if (trans.subtransactions?.length) {
    trans.subtransactions.forEach(stx => {
      if ('balance' in stx) {
        delete stx.balance;
      }

      if ('_balanceOfPrefetched' in stx) {
        delete stx._balanceOfPrefetched;
      }

      for (const field of [
        'parent_amount',
        'parent_notes',
        'parent_imported_payee',
        'parent_payee',
        'parent_account',
      ] as const) {
        if (field in stx) {
          delete stx[field];
        }
      }
    });
  }

  return trans;
}
