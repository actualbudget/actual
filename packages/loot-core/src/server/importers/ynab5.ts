// @ts-strict-ignore
import { v4 as uuidv4 } from 'uuid';

import { logger } from '#platform/server/log';
import { send } from '#server/main-app';
import { ruleModel } from '#server/transactions/transaction-rules';
import * as monthUtils from '#shared/months';
import { q } from '#shared/query';
import {
  amountToInteger,
  groupBy,
  roundSplitAmounts,
  sortByKey,
} from '#shared/util';
import type { RecurConfig, RecurPattern, RuleEntity } from '#types/models';

import { runImportSteps } from './progress';
import type { ImportTick } from './progress';
import type {
  Budget,
  Payee,
  ScheduledSubtransaction,
  ScheduledTransaction,
  Subtransaction,
  Transaction,
} from './ynab5-types';

const MAX_RETRY = 20;

function normalizeError(e: unknown): string {
  if (e instanceof Error) {
    return e.message;
  }
  if (typeof e === 'string') {
    return e;
  }
  return String(e);
}

type FlaggedTransaction = Pick<
  Transaction | ScheduledTransaction,
  'flag_name' | 'flag_color' | 'deleted'
>;

const flagColorMap: Record<string, string | null> = {
  red: '#FF6666',
  orange: '#F57C00',
  yellow: '#FBC02D',
  green: '#689F38',
  blue: '#1976D2',
  purple: '#512DA8',
  null: null,
  '': null,
};

function equalsIgnoreCase(stringa: string, stringb: string): boolean {
  return (
    stringa.localeCompare(stringb, undefined, {
      sensitivity: 'base',
    }) === 0
  );
}

function findByNameIgnoreCase<T extends { name: string }>(
  categories: T[],
  name: string,
) {
  return categories.find(cat => equalsIgnoreCase(cat.name, name));
}

function findIdByName<T extends { id: string; name: string }>(
  categories: Array<T>,
  name: string,
) {
  return findByNameIgnoreCase<T>(categories, name)?.id;
}

function amountFromYnab(amount: number) {
  // YNAB5 stores amounts in milliunits (x1000).
  return amountToInteger(amount / 1000);
}

function splitAmountsFromYnab(parent: number, children: number[]) {
  return roundSplitAmounts(
    parent / 1000,
    children.map(amount => amount / 1000),
  );
}

function getDayOfMonth(date: string) {
  return monthUtils.parseDate(date).getDate();
}

function getYnabMonthlyPatterns(dateFirst: string): RecurPattern[] {
  if (getDayOfMonth(dateFirst) !== 31) {
    return [];
  }

  return [
    {
      type: 'day',
      value: -1,
    },
  ];
}

// Use Actual's "specific days" to avoid drifting every 15 days.
// This approximates YNAB's "second occurrence is 15 days after the chosen day"
// by locking to two day-of-month values.
function getYnabTwiceMonthlyPatterns(dateFirst: string): RecurPattern[] {
  const firstDay = getDayOfMonth(dateFirst);
  // Compute the second occurrence as 15 calendar days after the first.
  const secondDay = getDayOfMonth(monthUtils.addDays(dateFirst, 15));

  return [
    { type: 'day', value: firstDay === 31 ? -1 : firstDay },
    { type: 'day', value: secondDay === 31 ? -1 : secondDay },
  ];
}

function mapYnabFrequency(
  frequency: string,
  dateFirst: string,
): {
  frequency: RecurConfig['frequency'];
  interval?: number;
  patterns?: RecurPattern[];
} {
  switch (frequency) {
    case 'daily':
      return { frequency: 'daily' };
    case 'weekly':
      return { frequency: 'weekly' };
    case 'monthly':
      return {
        frequency: 'monthly',
        patterns: getYnabMonthlyPatterns(dateFirst),
      };
    case 'yearly':
      return { frequency: 'yearly' };
    case 'everyOtherWeek':
      return { frequency: 'weekly', interval: 2 };
    case 'every4Weeks':
      return { frequency: 'weekly', interval: 4 };
    case 'everyOtherMonth':
      return {
        frequency: 'monthly',
        interval: 2,
        patterns: getYnabMonthlyPatterns(dateFirst),
      };
    case 'every3Months':
      return {
        frequency: 'monthly',
        interval: 3,
        patterns: getYnabMonthlyPatterns(dateFirst),
      };
    case 'every4Months':
      return {
        frequency: 'monthly',
        interval: 4,
        patterns: getYnabMonthlyPatterns(dateFirst),
      };
    case 'everyOtherYear':
      return { frequency: 'yearly', interval: 2 };
    case 'twiceAMonth': {
      return {
        frequency: 'monthly',
        patterns: getYnabTwiceMonthlyPatterns(dateFirst),
      };
    }
    case 'twiceAYear': {
      return {
        frequency: 'monthly',
        interval: 6,
        patterns: getYnabMonthlyPatterns(dateFirst),
      };
    }
    default:
      throw new Error(`Unsupported scheduled frequency: ${frequency}`);
  }
}

function getScheduleDateValue(
  scheduled: ScheduledTransaction,
): RecurConfig | string {
  const dateFirst = scheduled.date_first;
  const frequency = scheduled.frequency;

  if (frequency === 'never') {
    return scheduled.date_next;
  }

  const mapped = mapYnabFrequency(frequency, dateFirst);
  return {
    frequency: mapped.frequency,
    interval: mapped.interval,
    patterns: mapped.patterns,
    skipWeekend: false,
    weekendSolveMode: 'after',
    endMode: 'never',
    start: dateFirst,
  };
}

function getFlaggedTransactions(data: Budget): FlaggedTransaction[] {
  return [...data.transactions, ...data.scheduled_transactions];
}

function getFlagTag(
  transaction: FlaggedTransaction,
  flagNameConflicts: Set<string>,
): string {
  const tagName = transaction.flag_name?.trim() ?? '';
  const colorKey = transaction.flag_color?.trim() ?? '';

  if (tagName.length === 0) {
    return colorKey.length > 0 ? `#${colorKey}` : '';
  }

  if (flagNameConflicts.has(tagName)) {
    return `#${tagName}-${colorKey}`;
  }

  return `#${tagName}`;
}

function getFlagNameConflicts(data: Budget): Set<string> {
  const colorsByName = new Map<string, Set<string>>();
  const flaggedTransactions = getFlaggedTransactions(data);

  for (const transaction of flaggedTransactions) {
    if (transaction.deleted) {
      continue;
    }

    const tagName = transaction.flag_name?.trim() ?? '';
    const colorKey = transaction.flag_color?.trim() ?? '';
    if (tagName.length === 0 || !flagColorMap[colorKey]) {
      continue;
    }

    let colors = colorsByName.get(tagName);
    if (!colors) {
      colors = new Set();
      colorsByName.set(tagName, colors);
    }
    colors.add(colorKey);
  }

  const conflicts = new Set<string>();
  colorsByName.forEach((colors, name) => {
    if (colors.size > 1) {
      conflicts.add(name);
    }
  });

  return conflicts;
}

function buildTransactionNotes(
  transaction: Transaction | ScheduledTransaction,
  flagNameConflicts: Set<string>,
): string | null {
  const normalizedMemo = transaction.memo?.trim() ?? '';
  const tagText = getFlagTag(transaction, flagNameConflicts);
  const notes = `${normalizedMemo} ${tagText}`.trim();
  return notes.length > 0 ? notes : null;
}

function buildRuleUpdate(
  rule: RuleEntity,
  actions: RuleEntity['actions'],
): RuleEntity {
  return {
    id: rule.id,
    stage: rule.stage ?? null,
    conditionsOp: rule.conditionsOp ?? 'and',
    conditions: rule.conditions,
    actions,
  };
}

function importAccounts(
  data: Budget,
  entityIdMap: Map<string, string>,
  tick: ImportTick,
) {
  return Promise.all(
    data.accounts.map(async account => {
      if (!account.deleted) {
        const id = await send('api/account-create', {
          account: {
            name: account.name,
            offbudget: account.on_budget ? false : true,
            closed: account.closed,
          },
        });
        entityIdMap.set(account.id, id);
        tick();
      }
    }),
  );
}

async function importCategories(
  data: Budget,
  entityIdMap: Map<string, string>,
  tick: ImportTick,
) {
  // Hidden categories are put in its own group by YNAB,
  // so it's already handled.

  const categories = await send('api/categories-get');
  const incomeCatId = findIdByName(categories, 'Income');
  const ynabIncomeCategories = ['To be Budgeted', 'Inflow: Ready to Assign'];

  function checkSpecialCat(cat) {
    if (
      cat.category_group_id ===
      findIdByName(data.category_groups, 'Internal Master Category')
    ) {
      if (
        ynabIncomeCategories.some(ynabIncomeCategory =>
          equalsIgnoreCase(cat.name, ynabIncomeCategory),
        )
      ) {
        return 'income';
      } else {
        return 'internal';
      }
    } else if (
      cat.category_group_id ===
      findIdByName(data.category_groups, 'Credit Card Payments')
    ) {
      return 'creditCard';
    } else if (
      cat.category_group_id === findIdByName(data.category_groups, 'Income')
    ) {
      return 'income';
    }
  }
  // Can't be done in parallel to have
  // correct sort order.

  async function createCategoryGroupWithUniqueName(params: {
    name: string;
    is_income: boolean;
    hidden: boolean;
  }) {
    const baseName = params.hidden ? `${params.name} (hidden)` : params.name;
    let count = 0;

    while (true) {
      const name = count === 0 ? baseName : `${baseName} (${count})`;
      try {
        const id = await send('api/category-group-create', {
          group: { ...params, name },
        });
        return { id, name };
      } catch (e) {
        if (count >= MAX_RETRY) {
          const errorMsg = normalizeError(e);
          throw Error('Unable to create category group: ' + errorMsg);
        }
        count += 1;
      }
    }
  }

  async function createCategoryWithUniqueName(params: {
    name: string;
    group_id: string;
    hidden: boolean;
  }) {
    const baseName = params.hidden ? `${params.name} (hidden)` : params.name;
    let count = 0;

    while (true) {
      const name = count === 0 ? baseName : `${baseName} (${count})`;
      try {
        const id = await send('api/category-create', {
          category: { ...params, name },
        });
        return { id, name };
      } catch (e) {
        if (count >= MAX_RETRY) {
          const errorMsg = normalizeError(e);
          throw Error('Unable to create category: ' + errorMsg);
        }
        count += 1;
      }
    }
  }

  for (const group of data.category_groups) {
    if (!group.deleted) {
      let groupId: string;
      // Ignores internal category and credit cards
      if (
        !equalsIgnoreCase(group.name, 'Internal Master Category') &&
        !equalsIgnoreCase(group.name, 'Credit Card Payments') &&
        !equalsIgnoreCase(group.name, 'Hidden Categories') &&
        !equalsIgnoreCase(group.name, 'Income')
      ) {
        const createdGroup = await createCategoryGroupWithUniqueName({
          name: group.name,
          is_income: false,
          hidden: group.hidden,
        });
        groupId = createdGroup.id;
        entityIdMap.set(group.id, groupId);
        tick();
        if (group.note) {
          void send('notes-save', {
            id: groupId,
            note: group.note,
          });
        }
      }

      if (equalsIgnoreCase(group.name, 'Income')) {
        groupId = incomeCatId;
        entityIdMap.set(group.id, groupId);
      }

      const cats = data.categories.filter(
        cat => cat.category_group_id === group.id,
      );

      for (const cat of cats.reverse()) {
        if (!cat.deleted) {
          // Handles special categories. Starting balance is a payee
          // in YNAB so it's handled in importTransactions
          switch (checkSpecialCat(cat)) {
            case 'income': {
              // doesn't create new category, only assigns id
              const id = incomeCatId;
              entityIdMap.set(cat.id, id);
              break;
            }
            case 'creditCard': // ignores it
            case 'internal': // uncategorized is ignored too, handled by actual
              break;
            default: {
              if (!groupId) {
                break;
              }
              const createdCategory = await createCategoryWithUniqueName({
                name: cat.name,
                group_id: groupId,
                hidden: cat.hidden,
              });
              entityIdMap.set(cat.id, createdCategory.id);
              tick();
              if (cat.note) {
                void send('notes-save', {
                  id: createdCategory.id,
                  note: cat.note,
                });
              }
            }
          }
        }
      }
    }
  }
}

export function importPayees(
  data: Budget,
  entityIdMap: Map<string, string>,
  tick?: ImportTick,
) {
  return Promise.all(
    data.payees.map(async payee => {
      if (!payee.deleted && !payee.transfer_account_id) {
        const id = await send('api/payee-create', {
          payee: { name: payee.name },
        });
        entityIdMap.set(payee.id, id);
        tick?.();
      }
    }),
  );
}

async function importPayeeLocations(
  data: Budget,
  entityIdMap: Map<string, string>,
  tick: ImportTick,
) {
  // If no payee locations data provided, skip import
  if (!data?.payee_locations) {
    logger.log('No payee locations data provided, skipping...');
    return;
  }

  const payeeLocations = data.payee_locations;

  for (const location of payeeLocations) {
    // Skip deleted locations
    if (location.deleted) {
      continue;
    }

    // Get the mapped payee ID
    const actualPayeeId = entityIdMap.get(location.payee_id);
    if (!actualPayeeId) {
      logger.log(`Skipping location for unknown payee: ${location.payee_id}`);
      continue;
    }

    // Validate latitude/longitude before attempting import
    const latitude = parseFloat(location.latitude);
    const longitude = parseFloat(location.longitude);

    if (isNaN(latitude) || isNaN(longitude)) {
      logger.log(
        `Skipping location with invalid coordinates for payee ${actualPayeeId}: lat=${location.latitude}, lng=${location.longitude}`,
      );
      continue;
    }

    try {
      // Create the payee location in Actual
      await send('payee-location-create', {
        payeeId: actualPayeeId,
        latitude,
        longitude,
      });
      tick();
    } catch (error) {
      const errorMessage =
        error instanceof Error
          ? error.message
          : String(error ?? 'Unknown error');
      logger.error(
        `Failed to import location for payee ${actualPayeeId} at (${latitude}, ${longitude}): ${errorMessage}`,
      );
    }
  }
}

function getTagsToCreate(data: Budget, flagNameConflicts: Set<string>) {
  const tagsToCreate = new Map<string, string | null>();
  const flaggedTransactions = getFlaggedTransactions(data);

  for (const transaction of flaggedTransactions) {
    if (transaction.deleted) {
      continue;
    }

    const tagName = transaction.flag_name?.trim() ?? '';
    const colorKey = transaction.flag_color?.trim() ?? '';
    const tagColor = flagColorMap[colorKey] ?? null;

    if (!tagColor) {
      continue;
    }

    if (tagName.length === 0) {
      if (!tagsToCreate.has(colorKey)) {
        tagsToCreate.set(colorKey, tagColor);
      }
      continue;
    }

    const mappedName = flagNameConflicts.has(tagName)
      ? `${tagName}-${colorKey}`
      : tagName;

    if (!tagsToCreate.has(mappedName)) {
      tagsToCreate.set(mappedName, tagColor);
    }
  }

  return tagsToCreate;
}

async function importFlagsAsTags(
  data: Budget,
  flagNameConflicts: Set<string>,
  tick: ImportTick,
): Promise<void> {
  const tagsToCreate = getTagsToCreate(data, flagNameConflicts);

  await Promise.all(
    [...tagsToCreate.entries()].map(async ([tag, color]) => {
      await send('tags-create', {
        tag,
        color,
        description: 'Imported from YNAB',
      });
      tick();
    }),
  );
}

export async function importTransactions(
  data: Budget,
  entityIdMap: Map<string, string>,
  flagNameConflicts: Set<string>,
  tick?: ImportTick,
) {
  const payees = await send('api/payees-get');
  const categories = await send('api/categories-get');
  const incomeCatId = findIdByName(categories, 'Income');
  const startingBalanceCatId = findIdByName(categories, 'Starting Balances'); //better way to do it?

  const startingPayeeYNAB = findIdByName(data.payees, 'Starting Balance');

  const transactionsGrouped = groupBy(data.transactions, 'account_id');
  const subtransactionsGrouped = groupBy(
    data.subtransactions,
    'transaction_id',
  );

  const payeesByTransferAcct = payees
    .filter(payee => payee?.transfer_acct)
    .map(payee => [payee.transfer_acct, payee] as [string, Payee]);
  const payeeTransferAcctHashMap = new Map<string, Payee>(payeesByTransferAcct);
  const orphanTransferMap = new Map<string, Transaction[]>();
  const orphanSubtransfer = [] as Subtransaction[];
  const orphanSubtransferTrxId = [] as string[];
  const orphanSubtransferAcctIdByTrxIdMap = new Map<string, string>();
  const orphanSubtransferDateByTrxIdMap = new Map<string, string>();

  // Go ahead and generate ids for all of the transactions so we can
  // reliably resolve transfers
  // Also identify orphan transfer transactions and subtransactions.
  for (const transaction of data.subtransactions) {
    entityIdMap.set(transaction.id, uuidv4());

    if (transaction.transfer_account_id) {
      orphanSubtransfer.push(transaction);
      orphanSubtransferTrxId.push(transaction.transaction_id);
    }
  }

  for (const transaction of data.transactions) {
    entityIdMap.set(transaction.id, uuidv4());

    if (
      transaction.transfer_account_id &&
      !transaction.transfer_transaction_id
    ) {
      const key =
        transaction.account_id + '#' + transaction.transfer_account_id;
      if (!orphanTransferMap.has(key)) {
        orphanTransferMap.set(key, [transaction]);
      } else {
        orphanTransferMap.get(key).push(transaction);
      }
    }

    if (orphanSubtransferTrxId.includes(transaction.id)) {
      orphanSubtransferAcctIdByTrxIdMap.set(
        transaction.id,
        transaction.account_id,
      );
      orphanSubtransferDateByTrxIdMap.set(transaction.id, transaction.date);
    }
  }

  // Compute link between subtransaction transfers and orphaned transaction
  // transfers. The goal is to match each transfer subtransaction to the related
  // transfer transaction according to the accounts, date, amount and memo.
  const orphanSubtransferMap = orphanSubtransfer.reduce(
    (map, subtransaction) => {
      const key =
        subtransaction.transfer_account_id +
        '#' +
        orphanSubtransferAcctIdByTrxIdMap.get(subtransaction.transaction_id);
      if (!map.has(key)) {
        map.set(key, [subtransaction]);
      } else {
        map.get(key).push(subtransaction);
      }
      return map;
    },
    new Map<string, Subtransaction[]>(),
  );

  // The comparator will be used to order transfer transactions and their
  // corresponding tranfer subtransaction in two aligned list. Hopefully
  // for every list index in the transactions list, the related subtransaction
  // will be at the same index.
  function orphanTransferComparator(
    a: Transaction | Subtransaction,
    b: Transaction | Subtransaction,
  ) {
    // a and b can be a Transaction (having a date attribute) or a
    // Subtransaction (missing that date attribute)

    const date_a =
      'date' in a
        ? a.date
        : orphanSubtransferDateByTrxIdMap.get(a.transaction_id);
    const date_b =
      'date' in b
        ? b.date
        : orphanSubtransferDateByTrxIdMap.get(b.transaction_id);
    // A transaction and the related subtransaction have inverted amounts.
    // To have those in the same order, the subtransaction has to be reversed
    // to have the same amount.
    const amount_a = 'date' in a ? a.amount : -a.amount;
    const amount_b = 'date' in b ? b.amount : -b.amount;

    // Transaction are ordered first by date, then by amount, and lastly by memo
    if (date_a > date_b) return 1;
    if (date_a < date_b) return -1;
    if (amount_a > amount_b) return 1;
    if (amount_a < amount_b) return -1;
    if (a.memo > b.memo) return 1;
    if (a.memo < b.memo) return -1;
    return 0;
  }

  const orphanTrxIdSubtrxIdMap = new Map<string, string>();
  orphanTransferMap.forEach((transactions, key) => {
    const subtransactions = orphanSubtransferMap.get(key);
    if (subtransactions) {
      transactions.sort(orphanTransferComparator);
      subtransactions.sort(orphanTransferComparator);

      // Iterate on the two sorted lists transactions and subtransactions and
      // find matching data to identify the related transaction ids.
      let transactionIdx = 0;
      let subtransactionIdx = 0;
      do {
        switch (
          orphanTransferComparator(
            transactions[transactionIdx],
            subtransactions[subtransactionIdx],
          )
        ) {
          case 0:
            // The current list indexes are matching: the transaction and
            // subtransaction are related (same date, amount and memo)
            orphanTrxIdSubtrxIdMap.set(
              transactions[transactionIdx].id,
              entityIdMap.get(subtransactions[subtransactionIdx].id),
            );
            orphanTrxIdSubtrxIdMap.set(
              subtransactions[subtransactionIdx].id,
              entityIdMap.get(transactions[transactionIdx].id),
            );
            transactionIdx++;
            subtransactionIdx++;
            break;
          case -1:
            // The current list indexes are not matching:
            // The current transaction is "smaller" than the current subtransaction
            // (earlier date, smaller amount, memo value sorted before)
            // So we advance to the next transaction and see if it match with
            // the current subtransaction
            transactionIdx++;
            break;
          case 1:
            // Inverse of the previous case:
            // The current subtransaction is "smaller" than the current transaction
            // So we advance to the next subtransaction
            subtransactionIdx++;
            break;
          default:
            throw new Error(`Unrecognized orphan transfer comparator result`);
        }
      } while (
        transactionIdx < transactions.length &&
        subtransactionIdx < subtransactions.length
      );
    }
  });

  await Promise.all(
    [...transactionsGrouped.keys()].map(async accountId => {
      const transactions = transactionsGrouped.get(accountId);

      const toImport = transactions
        .map(transaction => {
          if (transaction.deleted) {
            return null;
          }

          const subtransactions = subtransactionsGrouped.get(transaction.id);
          const subtransactionAmounts = subtransactions
            ? splitAmountsFromYnab(
                transaction.amount,
                subtransactions.map(subtrans => subtrans.amount),
              )
            : [];

          // Add transaction
          const newTransaction = {
            id: entityIdMap.get(transaction.id),
            account: entityIdMap.get(transaction.account_id),
            date: transaction.date,
            amount: amountFromYnab(transaction.amount),
            category: entityIdMap.get(transaction.category_id) || null,
            cleared: ['cleared', 'reconciled'].includes(transaction.cleared),
            reconciled: transaction.cleared === 'reconciled',
            notes: buildTransactionNotes(transaction, flagNameConflicts),
            imported_id: transaction.import_id || null,
            transfer_id:
              entityIdMap.get(transaction.transfer_transaction_id) ||
              orphanTrxIdSubtrxIdMap.get(transaction.id) ||
              null,
            subtransactions: subtransactions
              ? subtransactions.map((subtrans, index) => {
                  return {
                    id: entityIdMap.get(subtrans.id),
                    amount: subtransactionAmounts[index],
                    category: entityIdMap.get(subtrans.category_id) || null,
                    notes: subtrans.memo,
                    transfer_id:
                      orphanTrxIdSubtrxIdMap.get(subtrans.id) || null,
                    payee: null,
                    imported_payee: null,
                  };
                })
              : null,
            payee: null,
            imported_payee: null,
          };

          // Handle transactions and subtransactions payee
          function transactionPayeeUpdate(
            trx: Transaction | Subtransaction,
            newTrx,
            fallbackPayeeId?: string | null,
          ) {
            if (trx.transfer_account_id) {
              const mappedTransferAccountId = entityIdMap.get(
                trx.transfer_account_id,
              );
              newTrx.payee = payeeTransferAcctHashMap.get(
                mappedTransferAccountId,
              )?.id;
            } else if (trx.payee_id) {
              newTrx.payee = entityIdMap.get(trx.payee_id);
              newTrx.imported_payee = data.payees.find(
                p => !p.deleted && p.id === trx.payee_id,
              )?.name;
            } else if (fallbackPayeeId) {
              newTrx.payee = fallbackPayeeId;
            }
          }

          transactionPayeeUpdate(transaction, newTransaction);
          if (newTransaction.subtransactions) {
            subtransactions.forEach(subtrans => {
              const newSubtransaction = newTransaction.subtransactions.find(
                newSubtrans => newSubtrans.id === entityIdMap.get(subtrans.id),
              );
              transactionPayeeUpdate(
                subtrans,
                newSubtransaction,
                newTransaction.payee,
              );
            });
          }

          // Handle starting balances
          if (
            transaction.payee_id === startingPayeeYNAB &&
            entityIdMap.get(transaction.category_id) === incomeCatId
          ) {
            newTransaction.category = startingBalanceCatId;
            newTransaction.payee = null;
          }
          return newTransaction;
        })
        .filter(x => x);

      await send('api/transactions-add', {
        accountId: entityIdMap.get(accountId),
        transactions: toImport,
        learnCategories: true,
        runTransfers: false,
      });
      tick?.(
        toImport.length,
        data.accounts.find(account => account.id === accountId)?.name,
      );
    }),
  );
}

export async function importScheduledTransactions(
  data: Budget,
  entityIdMap: Map<string, string>,
  flagNameConflicts: Set<string>,
  tick: ImportTick,
) {
  const scheduledTransactions = data.scheduled_transactions;
  const scheduledSubtransactionsGrouped = groupBy(
    data.scheduled_subtransactions,
    'scheduled_transaction_id',
  );
  if (scheduledTransactions.length === 0) {
    return;
  }

  const payees = await send('api/payees-get');
  const payeesByTransferAcct = payees
    .filter(payee => payee?.transfer_acct)
    .map(payee => [payee.transfer_acct, payee] as [string, Payee]);
  const payeeTransferAcctHashMap = new Map<string, Payee>(payeesByTransferAcct);
  const scheduleCategoryMap = new Map<string, string>();
  const scheduleSplitsMap = new Map<string, ScheduledSubtransaction[]>();
  const scheduleSplitAmounts = new Map<string, number[]>();
  const schedulePayeeMap = new Map<string, string>();
  const deferredTicks = new Map<string, ImportTick>();

  async function createScheduleWithUniqueName(params: {
    name: string;
    posts_transaction: boolean;
    payee: string;
    account: string;
    amount: number;
    amountOp: 'is';
    date: RecurConfig | string;
  }) {
    const baseName = params.name;
    let count = 1;

    while (true) {
      try {
        return await send('api/schedule-create', {
          ...params,
          name: params.name,
        });
      } catch (e) {
        if (count >= MAX_RETRY) {
          const errorMsg = normalizeError(e);
          throw Error(errorMsg);
        }
        params.name = `${baseName} (${count})`;
        count += 1;
      }
    }
  }

  async function getRuleForSchedule(
    scheduleId: string,
  ): Promise<RuleEntity | null> {
    const { data: ruleId } = (await send('api/query', {
      query: q('schedules')
        .filter({ id: scheduleId })
        .calculate('rule')
        .serialize(),
    })) as { data: string | null };
    if (!ruleId) {
      return null;
    }

    const { data: ruleData } = (await send('api/query', {
      query: q('rules').filter({ id: ruleId }).select('*').serialize(),
    })) as { data: Array<Record<string, unknown>> };
    const ruleRow = ruleData?.[0];
    if (!ruleRow) {
      return null;
    }

    return ruleModel.toJS(ruleRow);
  }

  for (const scheduled of scheduledTransactions) {
    if (scheduled.deleted) {
      continue;
    }

    const mappedAccountId = entityIdMap.get(scheduled.account_id);
    if (!mappedAccountId) {
      continue;
    }

    const scheduleDate = getScheduleDateValue(scheduled);

    let mappedPayeeId: string | undefined;
    if (scheduled.transfer_account_id) {
      const mappedTransferAccountId = entityIdMap.get(
        scheduled.transfer_account_id,
      );
      mappedPayeeId = mappedTransferAccountId
        ? payeeTransferAcctHashMap.get(mappedTransferAccountId)?.id
        : undefined;
    } else if (scheduled.payee_id) {
      mappedPayeeId = entityIdMap.get(scheduled.payee_id);
    }

    if (!mappedPayeeId) {
      continue;
    }

    const scheduleId = await createScheduleWithUniqueName({
      name: scheduled.memo,
      posts_transaction: false,
      payee: mappedPayeeId,
      account: mappedAccountId,
      amount: amountFromYnab(scheduled.amount),
      amountOp: 'is',
      date: scheduleDate,
    });
    schedulePayeeMap.set(scheduleId, mappedPayeeId);

    const scheduleNotes = buildTransactionNotes(scheduled, flagNameConflicts);
    if (scheduleNotes) {
      const rule = await getRuleForSchedule(scheduleId);
      if (rule) {
        const actions = rule.actions ? [...rule.actions] : [];
        actions.push({
          op: 'set',
          field: 'notes',
          value: scheduleNotes,
        });

        await send('api/rule-update', {
          rule: buildRuleUpdate(rule, actions),
        });
      }
    }

    const scheduledSubtransactions =
      scheduledSubtransactionsGrouped
        .get(scheduled.id)
        ?.filter(subtransaction => !subtransaction.deleted) || [];

    if (scheduledSubtransactions.length > 0) {
      scheduleSplitsMap.set(scheduleId, scheduledSubtransactions);
      scheduleSplitAmounts.set(
        scheduleId,
        splitAmountsFromYnab(
          scheduled.amount,
          scheduledSubtransactions.map(subtransaction => subtransaction.amount),
        ),
      );
      deferredTicks.set(scheduleId, tick);
    } else if (!scheduled.transfer_account_id && scheduled.category_id) {
      const mappedCategoryId = entityIdMap.get(scheduled.category_id);
      if (mappedCategoryId) {
        scheduleCategoryMap.set(scheduleId, mappedCategoryId);
        deferredTicks.set(scheduleId, tick);
      }
    }

    if (!deferredTicks.has(scheduleId)) {
      tick();
    }
  }

  if (scheduleCategoryMap.size > 0 || scheduleSplitsMap.size > 0) {
    for (const [scheduleId, categoryId] of scheduleCategoryMap.entries()) {
      const rule = await getRuleForSchedule(scheduleId);
      if (!rule) {
        deferredTicks.get(scheduleId)?.();
        continue;
      }

      const actions = rule.actions ? [...rule.actions] : [];
      actions.push({
        op: 'set',
        field: 'category',
        value: categoryId,
      });

      await send('api/rule-update', {
        rule: buildRuleUpdate(rule, actions),
      });
      deferredTicks.get(scheduleId)?.();
    }

    for (const [scheduleId, subtransactions] of scheduleSplitsMap.entries()) {
      const rule = await getRuleForSchedule(scheduleId);
      if (!rule) {
        deferredTicks.get(scheduleId)?.();
        continue;
      }

      const actions = rule.actions ? [...rule.actions] : [];
      const parentPayeeId = schedulePayeeMap.get(scheduleId);

      subtransactions.forEach((subtransaction, index) => {
        const splitIndex = index + 1;

        actions.push({
          op: 'set-split-amount',
          value: scheduleSplitAmounts.get(scheduleId)?.[index],
          options: { splitIndex, method: 'fixed-amount' },
        });

        if (subtransaction.memo) {
          actions.push({
            op: 'set',
            field: 'notes',
            value: subtransaction.memo,
            options: { splitIndex },
          });
        }

        if (subtransaction.transfer_account_id) {
          const mappedTransferAccountId = entityIdMap.get(
            subtransaction.transfer_account_id,
          );
          const transferPayeeId = mappedTransferAccountId
            ? payeeTransferAcctHashMap.get(mappedTransferAccountId)?.id
            : undefined;
          if (transferPayeeId) {
            actions.push({
              op: 'set',
              field: 'payee',
              value: transferPayeeId,
              options: { splitIndex },
            });
          }
        } else if (subtransaction.payee_id) {
          const mappedPayeeId = entityIdMap.get(subtransaction.payee_id);
          if (mappedPayeeId) {
            actions.push({
              op: 'set',
              field: 'payee',
              value: mappedPayeeId,
              options: { splitIndex },
            });
          }
        } else if (parentPayeeId) {
          actions.push({
            op: 'set',
            field: 'payee',
            value: parentPayeeId,
            options: { splitIndex },
          });
        }

        if (!subtransaction.transfer_account_id && subtransaction.category_id) {
          const mappedCategoryId = entityIdMap.get(subtransaction.category_id);
          if (mappedCategoryId) {
            actions.push({
              op: 'set',
              field: 'category',
              value: mappedCategoryId,
              options: { splitIndex },
            });
          }
        }
      });

      await send('api/rule-update', {
        rule: buildRuleUpdate(rule, actions),
      });
      deferredTicks.get(scheduleId)?.();
    }
  }
}

async function importBudgets(
  data: Budget,
  entityIdMap: Map<string, string>,
  tick: ImportTick,
) {
  // There should be info in the docs to deal with
  // no credit card category and how YNAB and Actual
  // handle differently the amount To be Budgeted
  // i.e. Actual considers the cc debt while YNAB doesn't
  //
  // Also, there could be a way to set rollover using
  // Deferred Income Subcat and Immediate Income Subcat

  const budgets = sortByKey(data.months, 'month');

  const internalCatIdYnab = findIdByName(
    data.category_groups,
    'Internal Master Category',
  );
  const creditcardCatIdYnab = findIdByName(
    data.category_groups,
    'Credit Card Payments',
  );

  await send('api/batch-budget-start');
  try {
    for (const budget of budgets) {
      const month = monthUtils.monthFromDate(budget.month);

      await Promise.all(
        budget.categories.map(async catBudget => {
          const catId = entityIdMap.get(catBudget.id);
          const amount = amountFromYnab(catBudget.budgeted);

          if (
            !catId ||
            catBudget.category_group_id === internalCatIdYnab ||
            catBudget.category_group_id === creditcardCatIdYnab
          ) {
            return;
          }

          await send('api/budget-set-amount', {
            month,
            categoryId: catId,
            amount,
          });
        }),
      );
      tick();
    }
  } finally {
    await send('api/batch-budget-end');
  }
}

export function parseFile(buffer: Buffer): Budget {
  let data = JSON.parse(buffer.toString());
  if (data.data) {
    data = data.data;
  }
  // YNAB renamed the top-level wrapper from `budget` to `plan` (API v1.78+).
  // Older exports and third-party tools still emit `budget`, so accept both.
  if (data.plan) {
    data = data.plan;
  } else if (data.budget) {
    data = data.budget;
  }

  return data;
}

export function getBudgetName(_filepath: string, data: Budget) {
  return data.budget_name || data.name;
}

export function getCurrencyCode(data: Budget): string {
  return data.currency_format?.iso_code ?? '';
}

export async function doImport(data: Budget) {
  const entityIdMap = new Map<string, string>();
  const flagNameConflicts = getFlagNameConflicts(data);

  await runImportSteps([
    {
      step: 'accounts',
      total: countLive(data.accounts),
      run: tick => importAccounts(data, entityIdMap, tick),
    },
    {
      step: 'categories',
      total: countLive(data.category_groups) + countLive(data.categories),
      run: tick => importCategories(data, entityIdMap, tick),
    },
    {
      step: 'payees',
      total: data.payees.filter(
        payee => !payee.deleted && !payee.transfer_account_id,
      ).length,
      run: tick => importPayees(data, entityIdMap, tick),
    },
    {
      step: 'payee-locations',
      total: countLive(data.payee_locations ?? []),
      run: tick => importPayeeLocations(data, entityIdMap, tick),
    },
    {
      step: 'tags',
      total: getTagsToCreate(data, flagNameConflicts).size,
      run: tick => importFlagsAsTags(data, flagNameConflicts, tick),
    },
    {
      step: 'transactions',
      total: data.transactions.length,
      run: tick =>
        importTransactions(data, entityIdMap, flagNameConflicts, tick),
    },
    {
      step: 'scheduled-transactions',
      total: data.scheduled_transactions.length,
      run: tick =>
        importScheduledTransactions(data, entityIdMap, flagNameConflicts, tick),
    },
    {
      step: 'budgets',
      total: data.months.length,
      run: tick => importBudgets(data, entityIdMap, tick),
    },
  ]);
}

function countLive(entities: { deleted?: boolean }[]) {
  return entities.filter(entity => !entity.deleted).length;
}
