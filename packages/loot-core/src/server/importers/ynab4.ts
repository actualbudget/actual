// @ts-strict-ignore
import { v4 as uuidv4 } from 'uuid';

import { logger } from '#platform/server/log';
import { setBuffer } from '#server/budget/actions';
import { send } from '#server/main-app';
import { safeUnzip } from '#server/util/zip';
import * as monthUtils from '#shared/months';
import { amountToInteger, groupBy, sortByKey } from '#shared/util';

import { runImportSteps } from './progress';
import type { ImportTick } from './progress';
import type * as YNAB4 from './ynab4-types';

// Importer

async function importAccounts(
  data: YNAB4.YFull,
  entityIdMap: Map<string, string>,
  tick: ImportTick,
) {
  const accounts = sortByKey(data.accounts, 'sortableIndex');

  return Promise.all(
    accounts.map(async account => {
      if (!account.isTombstone) {
        const id = await send('api/account-create', {
          account: {
            name: account.accountName,
            offbudget: account.onBudget ? false : true,
            closed: account.hidden ? true : false,
          },
        });
        entityIdMap.set(account.entityId, id);
        tick();
      }
    }),
  );
}

async function importCategories(
  data: YNAB4.YFull,
  entityIdMap: Map<string, string>,
  tick: ImportTick,
) {
  const masterCategories = sortByKey(data.masterCategories, 'sortableIndex');

  await Promise.all(
    masterCategories.map(async masterCategory => {
      if (
        masterCategory.type === 'OUTFLOW' &&
        !masterCategory.isTombstone &&
        masterCategory.subCategories &&
        masterCategory.subCategories.some(cat => !cat.isTombstone)
      ) {
        const id = await send('api/category-group-create', {
          group: {
            name: masterCategory.name,
            is_income: false,
          },
        });
        entityIdMap.set(masterCategory.entityId, id);
        tick();
        if (masterCategory.note) {
          void send('notes-save', {
            id,
            note: masterCategory.note,
          });
        }

        if (masterCategory.subCategories) {
          const subCategories = sortByKey(
            masterCategory.subCategories,
            'sortableIndex',
          );
          subCategories.reverse();

          // This can't be done in parallel because sort order depends
          // on insertion order
          for (const category of subCategories) {
            if (!category.isTombstone) {
              let categoryName = category.name;

              // Hidden categories have the parent category entity id
              // appended to the end of the sub category name.
              // The format is 'MasterCategory ` SubCategory ` entityId'.
              // Remove the id to shorten the name.
              if (masterCategory.name === 'Hidden Categories') {
                const categoryNameParts = categoryName.split(' ` ');

                // Remove the last part, which is the entityId.
                categoryNameParts.pop();

                // Join the remaining parts with a slash between them.
                categoryName = categoryNameParts.join('/').trim();
              }

              const id = await send('api/category-create', {
                category: {
                  name: categoryName,
                  group_id: entityIdMap.get(category.masterCategoryId),
                },
              });
              entityIdMap.set(category.entityId, id);
              tick();
              if (category.note) {
                void send('notes-save', {
                  id,
                  note: category.note,
                });
              }
            }
          }
        }
      }
    }),
  );
}

async function importPayees(
  data: YNAB4.YFull,
  entityIdMap: Map<string, string>,
  tick: ImportTick,
) {
  for (const payee of data.payees) {
    if (!payee.isTombstone) {
      const id = await send('api/payee-create', {
        payee: {
          name: payee.name,
          transfer_acct: entityIdMap.get(payee.targetAccountId) || null,
        },
      });

      // TODO: import payee rules

      entityIdMap.set(payee.entityId, id);
      tick();
    }
  }
}

export async function importTransactions(
  data: YNAB4.YFull,
  entityIdMap: Map<string, string>,
  tick: ImportTick,
) {
  const categories = await send('api/categories-get');
  const incomeCategoryId: string = categories.find(
    cat => cat.name === 'Income',
  ).id;
  const accounts = await send('api/accounts-get');
  const payees = await send('api/payees-get');

  function getCategory(id: string) {
    if (id == null || id === 'Category/__Split__') {
      return null;
    } else if (
      id === 'Category/__ImmediateIncome__' ||
      id === 'Category/__DeferredIncome__'
    ) {
      return incomeCategoryId;
    }
    return entityIdMap.get(id);
  }

  function isOffBudget(acctId: string) {
    const acct = accounts.find(acct => acct.id === acctId);
    if (!acct) {
      throw new Error('Could not find account for transaction when importing');
    }
    return acct.offbudget;
  }

  // Go ahead and generate ids for all of the transactions so we can
  // reliably resolve transfers
  for (const transaction of data.transactions) {
    entityIdMap.set(transaction.entityId, uuidv4());

    if (transaction.subTransactions) {
      for (const subTransaction of transaction.subTransactions) {
        entityIdMap.set(subTransaction.entityId, uuidv4());
      }
    }
  }

  const transactionsGrouped = groupBy(data.transactions, 'accountId');

  await Promise.all(
    [...transactionsGrouped.keys()].map(async accountId => {
      const transactions = transactionsGrouped.get(accountId);

      const toImport = transactions
        .map(transaction => {
          if (transaction.isTombstone) {
            return null;
          }

          const id = entityIdMap.get(transaction.entityId);

          function transferProperties(t: YNAB4.SubTransaction) {
            const transferId = entityIdMap.get(t.transferTransactionId) || null;

            let payee = null;
            let imported_payee = null;
            if (transferId) {
              payee = payees.find(
                p => p.transfer_acct === entityIdMap.get(t.targetAccountId),
              ).id;
            } else {
              payee = entityIdMap.get(t.payeeId);
              imported_payee = data.payees.find(
                p => p.entityId === t.payeeId,
              )?.name;
            }

            return {
              transfer_id: transferId,
              ...(payee != null ? { payee } : {}),
              imported_payee,
            };
          }

          const newTransaction = {
            id,
            amount: amountToInteger(transaction.amount),
            category: isOffBudget(entityIdMap.get(accountId))
              ? null
              : getCategory(transaction.categoryId),
            date: transaction.date,
            notes: transaction.memo || null,
            cleared:
              transaction.cleared === 'Cleared' ||
              transaction.cleared === 'Reconciled',
            reconciled: transaction.cleared === 'Reconciled',
            ...transferProperties(transaction),

            subtransactions:
              transaction.subTransactions &&
              transaction.subTransactions
                .filter(st => !st.isTombstone)
                .map(t => {
                  return {
                    id: entityIdMap.get(t.entityId),
                    amount: amountToInteger(t.amount),
                    category: getCategory(t.categoryId),
                    notes: t.memo || null,
                    ...transferProperties(t),
                  };
                }),
          };

          return newTransaction;
        })
        .filter(x => x);

      await send('api/transactions-add', {
        accountId: entityIdMap.get(accountId),
        transactions: toImport,
        learnCategories: true,
        runTransfers: false,
      });
      tick(
        toImport.length,
        data.accounts.find(account => account.entityId === accountId)
          ?.accountName,
      );
    }),
  );
}

function fillInBudgets(
  data: YNAB4.YFull,
  categoryBudgets: YNAB4.MonthlySubCategoryBudget[],
) {
  // YNAB only contains entries for categories that have been actually
  // budgeted. That would be fine except that we need to set the
  // "carryover" flag on each month when carrying debt across months.
  // To make sure our system has a chance to set this flag on each
  // category, make sure a budget exists for every category of every
  // month.
  const budgets: {
    budgeted: number;
    categoryId: string;
    overspendingHandling?: string;
  }[] = [...categoryBudgets];
  data.masterCategories.forEach(masterCategory => {
    if (masterCategory.subCategories) {
      masterCategory.subCategories.forEach(category => {
        if (!budgets.find(b => b.categoryId === category.entityId)) {
          budgets.push({
            budgeted: 0,
            categoryId: category.entityId,
          });
        }
      });
    }
  });
  return budgets;
}

export function getBudgetNotes(
  budget: YNAB4.MonthlyBudget,
  entityIdMap: Map<string, string>,
): { id: string; note: string }[] {
  const month = monthUtils.monthFromDate(budget.month);
  const notes: { id: string; note: string }[] = [];

  if (typeof budget.note === 'string' && budget.note.length > 0) {
    notes.push({ id: `budget-${month}`, note: budget.note });
  }

  for (const categoryBudget of budget.monthlySubCategoryBudgets) {
    const categoryId = entityIdMap.get(categoryBudget.categoryId);
    if (
      !categoryBudget.isTombstone &&
      categoryId &&
      typeof categoryBudget.note === 'string' &&
      categoryBudget.note.length > 0
    ) {
      notes.push({ id: `${categoryId}-${month}`, note: categoryBudget.note });
    }
  }

  return notes;
}

function getDeferredIncomeByMonth(data: YNAB4.YFull) {
  const accounts = new Set(
    data.accounts
      .filter(account => account.onBudget && !account.isTombstone)
      .map(account => account.entityId),
  );
  const totals = new Map<string, number>();

  for (const transaction of data.transactions) {
    if (transaction.isTombstone || !accounts.has(transaction.accountId)) {
      continue;
    }

    // Split lines use the parent's date and replace its amount.
    const splits = transaction.subTransactions?.filter(t => !t.isTombstone);
    for (const line of splits?.length ? splits : [transaction]) {
      if (line.categoryId === 'Category/__DeferredIncome__') {
        const month = monthUtils.monthFromDate(transaction.date);
        totals.set(
          month,
          (totals.get(month) ?? 0) + amountToInteger(line.amount),
        );
      }
    }
  }
  return totals;
}

async function importBudgets(
  data: YNAB4.YFull,
  entityIdMap: Map<string, string>,
  tick: ImportTick,
) {
  const budgets = sortByKey(data.monthlyBudgets, 'month');

  await send('api/batch-budget-start');
  try {
    for (const budget of budgets) {
      for (const note of getBudgetNotes(budget, entityIdMap)) {
        await send('notes-save', note);
      }

      const filled = fillInBudgets(
        data,
        budget.monthlySubCategoryBudgets.filter(b => !b.isTombstone),
      );

      await Promise.all(
        filled.map(async catBudget => {
          const amount = amountToInteger(catBudget.budgeted);
          const catId = entityIdMap.get(catBudget.categoryId);
          const month = monthUtils.monthFromDate(budget.month);
          if (!catId) {
            return;
          }

          await send('api/budget-set-amount', {
            month,
            categoryId: catId,
            amount,
          });

          if (catBudget.overspendingHandling === 'AffectsBuffer') {
            await send('api/budget-set-carryover', {
              month,
              categoryId: catId,
              flag: false,
            });
          } else if (catBudget.overspendingHandling === 'Confined') {
            await send('api/budget-set-carryover', {
              month,
              categoryId: catId,
              flag: true,
            });
          }
        }),
      );
      tick();
    }

    // The interactive hold action checks available funds, but the spreadsheet
    // is only recalculated after import. Restore each month's hold directly.
    for (const [month, amount] of getDeferredIncomeByMonth(data)) {
      if (amount > 0) {
        await setBuffer(month, amount);
      }
    }
  } finally {
    await send('api/batch-budget-end');
  }
}

function estimateRecentness(str: string) {
  // The "recentness" is the total amount of changes that this device
  // is aware of, which is estimated by summing up all of the version
  // numbers that its aware of. This works because version numbers are
  // increasing integers.
  return str.split(',').reduce((total, version) => {
    const [_, number] = version.split('-');
    return total + parseInt(number);
  }, 0);
}

function findLatestDevice(
  zipped: Record<string, Uint8Array>,
  entries: string[],
): string {
  let devices = entries
    .map(entry => {
      const contents = Buffer.from(zipped[entry]).toString('utf8');

      let data;
      try {
        data = JSON.parse(contents);
      } catch {
        return null;
      }

      if (data.hasFullKnowledge) {
        return {
          deviceGUID: data.deviceGUID,
          shortName: data.shortDeviceId,
          recentness: estimateRecentness(data.knowledge),
        };
      }

      return null;
    })
    .filter(x => x);

  devices = sortByKey(devices, 'recentness');
  return devices[devices.length - 1].deviceGUID;
}

export async function doImport(data: YNAB4.YFull) {
  const entityIdMap = new Map<string, string>();

  await runImportSteps([
    {
      step: 'accounts',
      total: countLive(data.accounts),
      run: tick => importAccounts(data, entityIdMap, tick),
    },
    {
      step: 'categories',
      total:
        countLive(data.masterCategories) +
        data.masterCategories.reduce(
          (count, group) => count + countLive(group.subCategories ?? []),
          0,
        ),
      run: tick => importCategories(data, entityIdMap, tick),
    },
    {
      step: 'payees',
      total: countLive(data.payees),
      run: tick => importPayees(data, entityIdMap, tick),
    },
    {
      step: 'transactions',
      total: data.transactions.length,
      run: tick => importTransactions(data, entityIdMap, tick),
    },
    {
      step: 'budgets',
      total: data.monthlyBudgets.length,
      run: tick => importBudgets(data, entityIdMap, tick),
    },
  ]);
}

export function getBudgetName(filepath) {
  let unixFilepath = filepath.replace(/\\/g, '/');

  if (!/\.zip/.test(unixFilepath)) {
    return null;
  }

  unixFilepath = unixFilepath.replace(/\.zip$/, '').replace(/.ynab4$/, '');

  // Most budgets are named like "Budget~51938D82.ynab4" but sometimes
  // they are only "Budget.ynab4". We only want to grab the name
  // before the ~ if it exists.
  const m = unixFilepath.match(/([^/~]+)[^/]*$/);
  if (!m) {
    return null;
  }
  return m[1];
}

function getFile(entries: string[], path: string) {
  const files = entries.filter(e => e === path);
  if (files.length === 0) {
    throw new Error('Could not find file: ' + path);
  }
  if (files.length >= 2) {
    throw new Error('File name matches multiple files: ' + path);
  }
  return files[0];
}

function join(...paths: string[]): string {
  return paths.slice(1).reduce(
    (full, path) => {
      return full + '/' + path.replace(/^\//, '');
    },
    paths[0].replace(/\/$/, ''),
  );
}

export function parseFile(buffer: Buffer): YNAB4.YFull {
  let zipped: Record<string, Uint8Array>;
  try {
    zipped = safeUnzip(buffer);
  } catch (e) {
    logger.log(e);
    throw new Error('Error reading zip file', { cause: e });
  }
  const entries = Object.keys(zipped);

  let root = '';
  const dirMatch = entries[0].match(/([^/]*\.ynab4)/);
  if (dirMatch) {
    root = dirMatch[1] + '/';
  }

  const metaStr = Buffer.from(zipped[getFile(entries, root + 'Budget.ymeta')]);
  const meta = JSON.parse(metaStr.toString('utf8'));
  const budgetPath = join(root, meta.relativeDataFolderName);

  const deviceFiles = entries.filter(e =>
    e.startsWith(join(budgetPath, 'devices')),
  );
  const deviceGUID = findLatestDevice(zipped, deviceFiles);

  const yfullPath = join(budgetPath, deviceGUID, 'Budget.yfull');
  let contents;
  try {
    contents = Buffer.from(zipped[getFile(entries, yfullPath)]).toString(
      'utf8',
    );
  } catch (e) {
    logger.log(e);
    throw new Error('Error reading Budget.yfull file', { cause: e });
  }

  try {
    return JSON.parse(contents);
  } catch {
    throw new Error('Error parsing Budget.yfull file');
  }
}

function countLive(entities: { isTombstone?: boolean }[]) {
  return entities.filter(entity => !entity.isTombstone).length;
}
