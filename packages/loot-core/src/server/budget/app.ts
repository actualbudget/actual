import { createApp } from '#server/app';
import { aqlQuery } from '#server/aql';
import * as db from '#server/db';
import { APIError } from '#server/errors';
import { categoryGroupModel, categoryModel } from '#server/models';
import { mutator } from '#server/mutators';
import * as sheet from '#server/sheet';
import { resolveName } from '#server/spreadsheet/util';
import { batchMessages } from '#server/sync';
import { undoable } from '#server/undo';
import * as monthUtils from '#shared/months';
import { q } from '#shared/query';
import type { CategoryEntity, CategoryGroupEntity } from '#types/models';

import * as actions from './actions';
import * as budget from './base';
import { baseSlotCategories, baseSlotLanes } from './base-slots';
import * as cleanupGroupActions from './cleanup-groups';
import * as cleanupActions from './cleanup-template';
import { editEffects } from './edit-effects';
import type { FxMonth } from './fx-valuation';
import * as goalActions from './goal-template';
import {
  chooseLaneOwner,
  deleteAffectedCategories,
  deleteAffectedCategory,
  deleteBaseChild,
  deletePocket,
  isPocketAffected,
  mergeLane,
  moveInheritedBalance,
  pocketHistoryRequiresTransfer,
  reenterPocketAmount,
  routeToPockets,
} from './pocket-deletion';
import {
  finalizePockets,
  setPocketBudget,
  transferPocketAmount,
} from './pocket-flows';
import {
  readCategoryPockets,
  readPockets,
  reservationsBridge,
} from './pocket-readers';
import type {
  CategoryPocketsMonth,
  ReservationsBridge,
} from './pocket-readers';
import { createPocket, setSlotMeta } from './pockets';
import { sortCategories } from './sort-categories';
import type { TemplateNotification } from './template-notification';
import * as textTemplates from './text-templates';

function afterRefresh<Args extends unknown[], Result>(
  refresh: () => Promise<unknown>,
  action: (...args: Args) => Promise<Result>,
) {
  const undoableAction = undoable(action);
  return async (...args: Args): Promise<Result> => {
    await refresh();
    return undoableAction(...args);
  };
}

const applyTemplate = afterRefresh(
  textTemplates.refreshNoteTemplates,
  goalActions.applyTemplate,
);
const overwriteTemplate = afterRefresh(
  textTemplates.refreshNoteTemplates,
  goalActions.overwriteTemplate,
);
const applyMultipleCategoryTemplates = afterRefresh(
  textTemplates.refreshNoteTemplates,
  goalActions.applyMultipleCategoryTemplates,
);
const applySingleCategoryTemplate = afterRefresh(
  textTemplates.refreshNoteTemplates,
  goalActions.applySingleCategoryTemplate,
);
const cleanupTemplate = afterRefresh(
  textTemplates.refreshNoteCleanups,
  cleanupActions.cleanupTemplate,
);

async function checkTemplates(): Promise<TemplateNotification> {
  const errors = [
    ...(await textTemplates.checkNoteTemplates()),
    ...(await goalActions.checkStoredTemplates()),
  ];
  if (errors.length > 0) {
    return {
      sticky: true,
      message: 'template-errors',
      pre: errors.join('\n\n'),
    };
  }
  return {
    type: 'message',
    message: 'templates-check-passed',
  };
}

async function setCategoryAutomations(
  args: Parameters<typeof goalActions.storeTemplates>[0],
): Promise<void> {
  if (args.settings?.source === 'ui') {
    await textTemplates.stripMigratedNotes(
      args.categoriesWithTemplates.map(({ id }) => id),
      () => goalActions.storeTemplates(args),
    );
    return;
  }
  await goalActions.storeTemplates(args);
}

export type BudgetHandlers = {
  'budget/budget-amount': typeof actions.setBudget;
  'budget/edit-effects': typeof editEffects;
  'budget/fx-valuation': typeof monthFxValuation;
  'budget/copy-previous-month': typeof actions.copyPreviousMonth;
  'budget/copy-single-month': typeof actions.copySinglePreviousMonth;
  'budget/copy-group-previous-month': typeof actions.copyGroupPreviousMonth;
  'budget/set-zero': typeof actions.setZero;
  'budget/set-3month-avg': typeof actions.set3MonthAvg;
  'budget/set-6month-avg': typeof actions.set6MonthAvg;
  'budget/set-12month-avg': typeof actions.set12MonthAvg;
  'budget/set-n-month-avg': typeof actions.setNMonthAvg;
  'budget/set-group-n-month-avg': typeof actions.setGroupNMonthAvg;
  'budget/check-templates': typeof checkTemplates;
  'budget/apply-goal-template': typeof applyTemplate;
  'budget/apply-multiple-templates': typeof applyMultipleCategoryTemplates;
  'budget/overwrite-goal-template': typeof overwriteTemplate;
  'budget/apply-single-template': typeof applySingleCategoryTemplate;
  'budget/cleanup-goal-template': typeof cleanupTemplate;
  'budget/hold-for-next-month': typeof actions.holdForNextMonth;
  'budget/reset-hold': typeof actions.resetHold;
  'budget/cover-overspending': typeof actions.coverOverspending;
  'budget/transfer-available': typeof actions.transferAvailable;
  'budget/cover-overbudgeted': typeof actions.coverOverbudgeted;
  'budget/transfer-category': typeof actions.transferCategory;
  'budget/copy-until-year-end': typeof actions.copyUntilYearEnd;
  'budget/copy-group-until-year-end': typeof actions.copyGroupUntilYearEnd;
  'budget/set-carryover': typeof actions.setCategoryCarryover;
  'budget/pocket-create': typeof createPocket;
  'budget/slot-meta-set': typeof setSlotMeta;
  'budget/pocket-budget-set': typeof setPocketBudget;
  'budget/pocket-transfer': typeof transferPocketAmount;
  'budget/pockets-finalize': typeof finalizePockets;
  'budget/pocket-delete': typeof deletePocket;
  'budget/base-child-delete': typeof deleteBaseChild;
  'budget/route-to-pockets': typeof routeToPockets;
  'budget/pocket-merge': typeof mergeLane;
  'budget/pocket-choose-owner': typeof chooseLaneOwner;
  'budget/pocket-move-inherited': typeof moveInheritedBalance;
  'budget/pocket-reenter': typeof reenterPocketAmount;
  'budget/base-slot-lanes': typeof baseSlotLanes;
  'budget/base-slot-categories': typeof baseSlotCategories;
  'budget/reset-income-carryover': typeof actions.resetIncomeCarryover;
  'get-categories': typeof getCategories;
  'get-budget-bounds': typeof getBudgetBounds;
  'envelope-budget-month': typeof envelopeBudgetMonth;
  'tracking-budget-month': typeof trackingBudgetMonth;
  'category-create': typeof createCategory;
  'category-update': typeof updateCategory;
  'category-move': typeof moveCategory;
  'categories-sort': typeof sortCategories;
  'category-delete': typeof deleteCategory;
  'get-category-groups': typeof getCategoryGroups;
  'category-group-create': typeof createCategoryGroup;
  'category-group-update': typeof updateCategoryGroup;
  'category-group-move': typeof moveCategoryGroup;
  'category-group-delete': typeof deleteCategoryGroup;
  'must-category-transfer': typeof isCategoryTransferRequired;
  'budget/get-category-automations': typeof goalActions.getTemplatesForCategory;
  'budget/set-category-automations': typeof setCategoryAutomations;
  'budget/dry-run-category-template': typeof goalActions.dryRunCategoryTemplate;
  'budget/store-note-templates': typeof textTemplates.refreshNoteTemplates;
  'budget/store-note-cleanups': typeof textTemplates.refreshNoteCleanups;
  'budget/migrate-note-templates': typeof textTemplates.migrateNoteTemplates;
  'budget/unmigrate-category-automations': typeof textTemplates.unmigrateCategoryAutomations;
  'budget/render-note-templates': typeof textTemplates.renderTemplatesAsText;
  'budget/create-cleanup-group': typeof cleanupGroupActions.createCleanupGroup;
};

export const app = createApp<BudgetHandlers>();

app.method('budget/budget-amount', mutator(undoable(actions.setBudget)));
app.method('budget/pocket-create', mutator(undoable(createPocket)));
app.method('budget/slot-meta-set', mutator(undoable(setSlotMeta)));
app.method('budget/pocket-budget-set', mutator(undoable(setPocketBudget)));
app.method('budget/pocket-transfer', mutator(undoable(transferPocketAmount)));
app.method('budget/pockets-finalize', mutator(undoable(finalizePockets)));
app.method('budget/pocket-delete', mutator(undoable(deletePocket)));
app.method('budget/base-child-delete', mutator(undoable(deleteBaseChild)));
app.method('budget/route-to-pockets', mutator(undoable(routeToPockets)));
app.method('budget/pocket-merge', mutator(undoable(mergeLane)));
app.method('budget/pocket-choose-owner', mutator(undoable(chooseLaneOwner)));
app.method(
  'budget/pocket-move-inherited',
  mutator(undoable(moveInheritedBalance)),
);
app.method('budget/pocket-reenter', mutator(undoable(reenterPocketAmount)));
app.method('budget/base-slot-lanes', baseSlotLanes);
app.method('budget/base-slot-categories', baseSlotCategories);
app.method('budget/edit-effects', editEffects);
app.method('budget/fx-valuation', monthFxValuation);
app.method(
  'budget/copy-previous-month',
  mutator(undoable(actions.copyPreviousMonth)),
);
app.method(
  'budget/copy-single-month',
  mutator(undoable(actions.copySinglePreviousMonth)),
);
app.method(
  'budget/copy-group-previous-month',
  mutator(undoable(actions.copyGroupPreviousMonth)),
);
app.method('budget/set-zero', mutator(undoable(actions.setZero)));
app.method('budget/set-3month-avg', mutator(undoable(actions.set3MonthAvg)));
app.method('budget/set-6month-avg', mutator(undoable(actions.set6MonthAvg)));
app.method('budget/set-12month-avg', mutator(undoable(actions.set12MonthAvg)));
app.method('budget/set-n-month-avg', mutator(undoable(actions.setNMonthAvg)));
app.method(
  'budget/set-group-n-month-avg',
  mutator(undoable(actions.setGroupNMonthAvg)),
);
app.method('budget/check-templates', mutator(undoable(checkTemplates)));
app.method('budget/apply-goal-template', mutator(applyTemplate));
app.method(
  'budget/apply-multiple-templates',
  mutator(applyMultipleCategoryTemplates),
);
app.method('budget/overwrite-goal-template', mutator(overwriteTemplate));
app.method(
  'budget/apply-single-template',
  mutator(applySingleCategoryTemplate),
);
app.method('budget/cleanup-goal-template', mutator(cleanupTemplate));
app.method(
  'budget/hold-for-next-month',
  mutator(undoable(actions.holdForNextMonth)),
);
app.method('budget/reset-hold', mutator(undoable(actions.resetHold)));
app.method(
  'budget/cover-overspending',
  mutator(undoable(actions.coverOverspending)),
);
app.method(
  'budget/transfer-available',
  mutator(undoable(actions.transferAvailable)),
);
app.method(
  'budget/cover-overbudgeted',
  mutator(undoable(actions.coverOverbudgeted)),
);
app.method(
  'budget/transfer-category',
  mutator(undoable(actions.transferCategory)),
);
app.method(
  'budget/copy-until-year-end',
  mutator(undoable(actions.copyUntilYearEnd)),
);
app.method(
  'budget/copy-group-until-year-end',
  mutator(undoable(actions.copyGroupUntilYearEnd)),
);
app.method(
  'budget/set-carryover',
  mutator(undoable(actions.setCategoryCarryover)),
);
app.method(
  'budget/reset-income-carryover',
  mutator(undoable(actions.resetIncomeCarryover)),
);
app.method('get-categories', getCategories);
app.method('get-budget-bounds', getBudgetBounds);
app.method('envelope-budget-month', envelopeBudgetMonth);
app.method('tracking-budget-month', trackingBudgetMonth);
app.method('category-create', mutator(undoable(createCategory)));
app.method('category-update', mutator(undoable(updateCategory)));
app.method('category-move', mutator(undoable(moveCategory)));
app.method('categories-sort', mutator(undoable(sortCategories)));
app.method('category-delete', mutator(undoable(deleteCategory)));
app.method('get-category-groups', getCategoryGroups);
app.method('category-group-create', mutator(undoable(createCategoryGroup)));
app.method('category-group-update', mutator(undoable(updateCategoryGroup)));
app.method('category-group-move', mutator(undoable(moveCategoryGroup)));
app.method('category-group-delete', mutator(undoable(deleteCategoryGroup)));
app.method('must-category-transfer', isCategoryTransferRequired);

app.method(
  'budget/get-category-automations',
  goalActions.getTemplatesForCategory,
);
app.method(
  'budget/set-category-automations',
  mutator(undoable(setCategoryAutomations)),
);
app.method(
  'budget/dry-run-category-template',
  goalActions.dryRunCategoryTemplate,
);
app.method(
  'budget/store-note-templates',
  mutator(textTemplates.refreshNoteTemplates),
);
app.method(
  'budget/store-note-cleanups',
  mutator(textTemplates.refreshNoteCleanups),
);
app.method(
  'budget/migrate-note-templates',
  mutator(textTemplates.migrateNoteTemplates),
);
app.method(
  'budget/unmigrate-category-automations',
  mutator(undoable(textTemplates.unmigrateCategoryAutomations)),
);
app.method('budget/render-note-templates', textTemplates.renderTemplatesAsText);
app.method(
  'budget/create-cleanup-group',
  mutator(undoable(cleanupGroupActions.createCleanupGroup)),
);

// Server must return AQL entities not the raw DB data
async function getCategories({ hidden }: { hidden?: boolean } = {}) {
  const categoryGroups = await getCategoryGroups({ hidden });
  let list: CategoryEntity[];
  if (hidden === true) {
    // A hidden category can live in a visible group, so when the caller
    // explicitly asks for hidden categories the flat list must look beyond
    // the (already hidden-filtered) groups returned above.
    const { data }: { data: CategoryEntity[] } = await aqlQuery(
      q('categories').filter({ hidden: true }).select('*'),
    );
    list = data;
  } else {
    list = categoryGroups.flatMap(g => g.categories ?? []);
  }
  return {
    grouped: categoryGroups,
    list,
  };
}

async function getBudgetBounds() {
  return await budget.createAllBudgets();
}

async function envelopeBudgetMonth({ month }: { month: string }) {
  const groups = await db.getCategoriesGrouped();
  const sheetName = monthUtils.sheetForMonth(month);

  function value(name: string) {
    const v = sheet.getCellValue(sheetName, name);
    return { value: v === '' ? 0 : v, name: resolveName(sheetName, name) };
  }

  let values = [
    value('available-funds'),
    value('last-month-overspent'),
    value('buffered'),
    value('total-budgeted'),
    value('to-budget'),

    value('from-last-month'),
    value('total-income'),
    value('total-spent'),
    value('total-leftover'),
  ];

  for (const group of groups) {
    const categories = group.categories ?? [];

    if (group.is_income) {
      values.push(value('total-income'));

      for (const cat of categories) {
        values.push(value(`sum-amount-${cat.id}`));
      }
    } else {
      values = values.concat([
        value(`group-budget-${group.id}`),
        value(`group-sum-amount-${group.id}`),
        value(`group-leftover-${group.id}`),
      ]);

      for (const cat of categories) {
        values = values.concat([
          value(`budget-${cat.id}`),
          value(`sum-amount-${cat.id}`),
          value(`leftover-${cat.id}`),
          value(`carryover-${cat.id}`),
          value(`goal-${cat.id}`),
          value(`long-goal-${cat.id}`),
        ]);
      }
    }
  }

  // Each category with currency pockets also reports its slot totals, the
  // valued balance and its pockets, under a name no sheet cell uses.
  const pockets: Array<{ name: string; value: CategoryPocketsMonth }> = [];
  for (const [id, entry] of await readCategoryPockets(month)) {
    pockets.push({
      name: resolveName(sheetName, `category-pockets-${id}`),
      value: entry,
    });
  }
  return [...values, ...pockets];
}

async function trackingBudgetMonth({ month }: { month: string }) {
  const groups = await db.getCategoriesGrouped();
  const sheetName = monthUtils.sheetForMonth(month);

  function value(name: string) {
    const v = sheet.getCellValue(sheetName, name);
    return { value: v === '' ? 0 : v, name: resolveName(sheetName, name) };
  }

  let values = [
    value('total-budgeted'),
    value('total-budget-income'),
    value('total-saved'),
    value('total-income'),
    value('total-spent'),
    value('real-saved'),
    value('total-leftover'),
  ];

  for (const group of groups) {
    values = values.concat([
      value(`group-budget-${group.id}`),
      value(`group-sum-amount-${group.id}`),
      value(`group-leftover-${group.id}`),
    ]);

    const categories = group.categories ?? [];

    for (const cat of categories) {
      values = values.concat([
        value(`budget-${cat.id}`),
        value(`sum-amount-${cat.id}`),
        value(`leftover-${cat.id}`),
        value(`goal-${cat.id}`),
        value(`long-goal-${cat.id}`),
      ]);

      if (!group.is_income) {
        values.push(value(`carryover-${cat.id}`));
      }
    }
  }

  return values;
}

async function createCategory({
  name,
  groupId,
  isIncome,
  hidden,
}: {
  name: string;
  groupId: CategoryGroupEntity['id'];
  isIncome?: boolean;
  hidden?: boolean;
}): Promise<CategoryEntity['id']> {
  if (!groupId) {
    throw APIError('Creating a category: groupId is required');
  }

  return await db.insertCategory({
    name: name.trim(),
    cat_group: groupId,
    is_income: isIncome ? 1 : 0,
    hidden: hidden ? 1 : 0,
  });
}

async function updateCategory(category: CategoryEntity): Promise<void> {
  try {
    // The API types `fields` as a Partial, and db.update() only writes the
    // keys it is given, so a partial that omits `name` must stay omitted
    // rather than being trimmed into a TypeError (#8857).
    if (category.group !== undefined) {
      if (!category.group) {
        throw APIError('Updating a category: groupId is required');
      }

      const existingGroup = await db.first<{ id: string }>(
        `SELECT id FROM category_groups
       WHERE id = ? AND tombstone = 0`,
        [category.group],
      );

      if (!existingGroup) {
        throw APIError('Updating a category: category group does not exist');
      }
    }

    const payload = {
      ...category,
      ...(category.name !== undefined && {
        name: category.name.trim(),
      }),
    };

    const update = categoryModel.toDb(payload, { update: true });

    const hasWritableField = Object.keys(update).some(key => key !== 'id');

    if (!hasWritableField) {
      throw APIError('No fields to update');
    }

    await db.updateCategory(update);
  } catch (e) {
    if (
      e instanceof Error &&
      e.message.toLowerCase().includes('unique constraint')
    ) {
      throw new Error(
        `A category with the name "${category.name}" already exists.`,
        { cause: e },
      );
    }
    throw e;
  }
}

async function moveCategory({
  id,
  groupId,
  targetId,
}: {
  id: CategoryEntity['id'];
  groupId: CategoryGroupEntity['id'];
  targetId: CategoryEntity['id'] | null;
}): Promise<void> {
  await batchMessages(async () => {
    await db.moveCategory(id, groupId, targetId);
  });
}

async function deleteCategory({
  id,
  transferId,
}: {
  id: CategoryEntity['id'];
  transferId?: CategoryEntity['id'] | null;
}): Promise<void> {
  await batchMessages(async () => {
    const row = await db.first<Pick<db.DbCategory, 'is_income'>>(
      'SELECT is_income FROM categories WHERE id = ?',
      [id],
    );
    if (!row) {
      throw new Error(`Category with id ${id} not found.`);
    }

    const transfer =
      transferId &&
      (await db.first<Pick<db.DbCategory, 'is_income'>>(
        'SELECT is_income FROM categories WHERE id = ?',
        [transferId],
      ));

    if (transferId && !transfer) {
      throw new Error(`Transfer category with id ${transferId} not found.`);
    } else if (
      transferId &&
      row &&
      transfer &&
      row.is_income !== transfer.is_income
    ) {
      throw new Error('Cannot transfer between income and expense categories.');
    }

    // A category with currency pockets, later base lanes or inherited
    // lanes retires its lanes instead of transferring envelope budgets
    // (MC-10). Tracking budgets still transfer their own assignments.
    if (isPocketAffected(id)) {
      if (row.is_income === 0 && transferId && isTracking()) {
        await budget.doTransfer([id], transferId);
      }
      await deleteAffectedCategory(id, transferId);
      return;
    }

    // Update spreadsheet values if it's an expense category
    // TODO: We should do this for income too if it's a tracking budget
    if (row.is_income === 0) {
      if (transferId) {
        await budget.doTransfer([id], transferId);
      }
    }

    await db.deleteCategory({ id }, transferId);
  });
}

// Server must return AQL entities not the raw DB data
async function getCategoryGroups({ hidden }: { hidden?: boolean } = {}) {
  const baseQuery = q('category_groups').select('*');
  const query = hidden === undefined ? baseQuery : baseQuery.filter({ hidden });
  const { data: categoryGroups }: { data: CategoryGroupEntity[] } =
    await aqlQuery(query);
  if (hidden === undefined) {
    return categoryGroups;
  }
  return categoryGroups.map(g => ({
    ...g,
    categories: g.categories?.filter(c => Boolean(c.hidden) === hidden),
  }));
}

async function createCategoryGroup({
  name,
  isIncome,
  hidden,
}: {
  name: CategoryGroupEntity['name'];
  isIncome?: CategoryGroupEntity['is_income'];
  hidden?: CategoryGroupEntity['hidden'];
}): Promise<CategoryGroupEntity['id']> {
  return await db.insertCategoryGroup({
    name,
    is_income: isIncome ? 1 : 0,
    hidden: hidden ? 1 : 0,
  });
}

async function updateCategoryGroup(group: CategoryGroupEntity) {
  await db.updateCategoryGroup(categoryGroupModel.toDb(group));
}

async function moveCategoryGroup({
  id,
  targetId,
}: {
  id: CategoryGroupEntity['id'];
  targetId: CategoryGroupEntity['id'] | null;
}): Promise<void> {
  await batchMessages(async () => {
    await db.moveCategoryGroup(id, targetId);
  });
}

async function deleteCategoryGroup({
  id,
  transferId,
}: {
  id: CategoryGroupEntity['id'];
  transferId?: CategoryGroupEntity['id'] | null;
}): Promise<void> {
  const groupCategories = await db.all<Pick<db.DbCategory, 'id'>>(
    'SELECT id FROM categories WHERE cat_group = ? AND tombstone = 0',
    [id],
  );

  // Categories with currency pockets, later base lanes or inherited lanes
  // retire their lanes; the others transfer their budgets (MC-10). Tracking
  // budgets transfer every category's own assignment.
  const affected = groupCategories.filter(c => isPocketAffected(c.id));
  const transferred = isTracking()
    ? groupCategories
    : groupCategories.filter(c => !affected.includes(c));

  await batchMessages(async () => {
    if (transferId && (affected.length === 0 || transferred.length > 0)) {
      await budget.doTransfer(
        transferred.map(c => c.id),
        transferId,
      );
    }
    if (affected.length > 0) {
      await deleteAffectedCategories(
        affected.map(c => c.id),
        transferId,
      );
    }
    await db.deleteCategoryGroup({ id }, transferId);
  });
}

function isTracking() {
  return budget.getBudgetType() === 'tracking';
}

async function isCategoryTransferRequired({
  id,
}: {
  id: CategoryEntity['id'];
}) {
  const res = db.runQuery<{ count: number }>(
    `SELECT count(t.id) as count FROM transactions t
       LEFT JOIN category_mapping cm ON cm.id = t.category
       WHERE cm.transferId = ? AND t.tombstone = 0`,
    [id],
    true,
  );

  // If there are transactions with this category, return early since
  // we already know it needs to be tranferred
  if (res[0].count !== 0) {
    return true;
  }

  // History in any lane the category owns or shows (MC-10).
  if (isPocketAffected(id) && pocketHistoryRequiresTransfer(id)) {
    return true;
  }

  // If there are any non-zero budget values, also force the user to
  // transfer the category.
  return [...(sheet.get().meta().createdMonths as Set<string>)].some(month => {
    const sheetName = monthUtils.sheetForMonth(month);
    const value = sheet.get().getCellValue(sheetName, 'budget-' + id);

    return value != null && value !== 0;
  });
}

/**
 * One month's valuation bridge for its display (MC-8.2), with the currency
 * pocket reservations explained, from one snapshot.
 */
async function monthFxValuation({
  month,
}: {
  month: string;
}): Promise<FxMonth & { reservations?: ReservationsBridge | null }> {
  const { snapshot, valuation, reservations: walked } = await readPockets();
  const reservations = reservationsBridge(snapshot, walked, month);
  // The bridge needs the months before it for its latest resolved close.
  const range = snapshot.createdMonths.filter(m => m <= month);
  const bridge = valuation(range.length > 0 ? range : [month]).find(
    entry => entry.month === month,
  );
  return {
    ...(bridge ?? {
      month,
      opening: 0,
      closing: 0,
      flows: 0,
      posted: 0,
      broughtForward: 0,
      incomplete: false,
      unavailableReason: null,
      accounts: [],
    }),
    reservations,
  };
}
