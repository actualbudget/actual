import { logger } from '#platform/server/log';
import { aqlQuery } from '#server/aql';
import * as db from '#server/db';
import { batchMessages } from '#server/sync';
import * as monthUtils from '#shared/months';
import { q } from '#shared/query';
import { isTemplateExpired } from '#shared/templates';
import type { CategoryEntity, CategoryGroupEntity } from '#types/models';
import type { CleanupTemplate } from '#types/models/cleanup-templates';
import type { Template } from '#types/models/templates';

import { getSheetValue, isTrackingBudget, setBudget, setGoal } from './actions';
import { CategoryTemplateContext } from './category-template-context';
import { tombstoneOrphanCleanupGroups } from './cleanup-groups';
import { withoutSnoozed } from './snooze';
import type { TemplateNotification } from './template-notification';

export function distributeRemainder(
  templateContexts: CategoryTemplateContext[],
  availBudget: number,
): number {
  let remainderContexts = templateContexts.filter(c => c.hasRemainder());
  while (availBudget > 0 && remainderContexts.length > 0) {
    let remainderWeight = 0;
    remainderContexts.forEach(
      context => (remainderWeight += context.getRemainderWeight()),
    );
    const perWeight = availBudget / remainderWeight;
    const beforePass = availBudget;
    remainderContexts.forEach(context => {
      availBudget -= context.runRemainder(availBudget, perWeight);
    });
    if (availBudget === beforePass) break;
    remainderContexts = templateContexts.filter(c => c.hasRemainder());
  }
  return availBudget;
}

export async function storeTemplates({
  categoriesWithTemplates,
  settings,
  month,
  sweepCleanupGroups = true,
}: {
  categoriesWithTemplates: {
    id: string;
    templates: Template[];
    cleanup?: CleanupTemplate[];
  }[];
  settings?: CategoryEntity['template_settings'];
  sweepCleanupGroups?: boolean;
  /** Also record each category's goal for this month, without budgeting it */
  month?: string;
}): Promise<void> {
  let touchedCleanup = false;
  await batchMessages(async () => {
    for (const { id, templates, cleanup } of categoriesWithTemplates) {
      const goalDefs = templates.length > 0 ? JSON.stringify(templates) : null;
      const update: Record<string, unknown> = {
        id,
        goal_def: goalDefs,
      };
      if (settings) {
        update.template_settings = settings;
      }
      if (cleanup !== undefined) {
        update.cleanup_def =
          cleanup.length > 0 ? JSON.stringify(cleanup) : null;
        touchedCleanup = true;
      }
      await db.updateWithSchema('categories', update);
    }
  });
  if (touchedCleanup && sweepCleanupGroups) {
    await tombstoneOrphanCleanupGroups();
  }
  if (month) {
    const isTracking = isTrackingBudget();
    const { data: categories }: { data: CategoryEntity[] } = await aqlQuery(
      q('categories')
        .filter({ id: { $oneof: categoriesWithTemplates.map(({ id }) => id) } })
        .select('*'),
    );
    const skippedIds = new Set(
      categories.filter(c => !acceptsTemplates(c, isTracking)).map(c => c.id),
    );
    const goals: TemplateGoal[] = [];
    for (const { id, templates } of categoriesWithTemplates) {
      if (skippedIds.has(id)) continue;
      goals.push(await getMonthGoal(month, id, templates));
    }
    await setGoals(month, goals);
  }
}

export async function applyTemplate({
  month,
}: {
  month: string;
}): Promise<TemplateNotification> {
  const categoryTemplates = await getTemplates();
  const ret = await processTemplate(month, false, categoryTemplates, []);
  return ret;
}

export async function overwriteTemplate({
  month,
}: {
  month: string;
}): Promise<TemplateNotification> {
  const categoryTemplates = await getTemplates();
  const ret = await processTemplate(month, true, categoryTemplates, []);
  return ret;
}

export async function applyMultipleCategoryTemplates({
  month,
  categoryIds,
}: {
  month: string;
  categoryIds: Array<CategoryEntity['id']>;
}) {
  const { data: categoryData }: { data: CategoryEntity[] } = await aqlQuery(
    q('categories')
      .filter({ id: { $oneof: categoryIds } })
      .select('*'),
  );
  const categoryTemplates = await getTemplates(c => categoryIds.includes(c.id));
  const ret = await processTemplate(
    month,
    true,
    categoryTemplates,
    categoryData,
  );
  return ret;
}

export async function applySingleCategoryTemplate({
  month,
  category,
}: {
  month: string;
  category: CategoryEntity['id'];
}) {
  const { data: categoryData }: { data: CategoryEntity[] } = await aqlQuery(
    q('categories').filter({ id: category }).select('*'),
  );
  const categoryTemplates = await getTemplates(c => c.id === category);
  const ret = await processTemplate(
    month,
    true,
    categoryTemplates,
    categoryData,
  );
  return ret;
}

export async function checkStoredTemplates(): Promise<string[]> {
  const { data: categories }: { data: CategoryEntity[] } = await aqlQuery(
    q('categories')
      .filter({ goal_def: { $ne: null } })
      .select('*'),
  );
  const errors: string[] = [];
  for (const category of categories) {
    if (category.template_settings?.source !== 'ui' || !category.goal_def) {
      continue;
    }
    const templates: Template[] = JSON.parse(category.goal_def);
    try {
      await CategoryTemplateContext.checkByAndSchedule(templates);
      await CategoryTemplateContext.checkPercentage(templates);
    } catch (e) {
      errors.push(
        `${category.name}: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }
  return errors;
}

// Income categories only take templates in tracking budgets
function acceptsTemplates(category: CategoryEntity, isTracking: boolean) {
  return isTracking || !category.is_income;
}

async function getCategories(): Promise<CategoryEntity[]> {
  const { data: categoryGroups }: { data: CategoryGroupEntity[] } =
    await aqlQuery(q('category_groups').filter({ hidden: false }).select('*'));

  return categoryGroups.flatMap(g => g.categories || []).filter(c => !c.hidden);
}

async function getTemplates(
  filter: (category: CategoryEntity) => boolean = () => true,
): Promise<Record<CategoryEntity['id'], Template[]>> {
  //retrieves template definitions from the database
  const { data: categoriesWithGoalDef }: { data: CategoryEntity[] } =
    await aqlQuery(
      q('categories')
        .filter({ goal_def: { $ne: null } })
        .select('*'),
    );

  const categoryTemplates: Record<CategoryEntity['id'], Template[]> = {};
  for (const categoryWithGoalDef of categoriesWithGoalDef.filter(filter)) {
    if (!categoryWithGoalDef.goal_def) continue;
    categoryTemplates[categoryWithGoalDef.id] = JSON.parse(
      categoryWithGoalDef.goal_def,
    );
  }
  return categoryTemplates;
}

export async function getTemplatesForCategory(
  categoryId: CategoryEntity['id'],
): Promise<Record<CategoryEntity['id'], Template[]>> {
  return getTemplates(c => c.id === categoryId);
}

type TemplateBudget = {
  category: CategoryEntity['id'];
  budgeted: number;
};

async function setBudgets(month: string, templateBudget: TemplateBudget[]) {
  await batchMessages(async () => {
    templateBudget.forEach(element => {
      void setBudget({
        category: element.category,
        month,
        amount: element.budgeted,
      });
    });
  });
}

type TemplateGoal = {
  category: CategoryEntity['id'];
  goal: number | null;
  longGoal: number | null;
};

async function setGoals(month: string, templateGoal: TemplateGoal[]) {
  await batchMessages(async () => {
    templateGoal.forEach(element => {
      void setGoal({
        month,
        category: element.category,
        goal: element.goal,
        long_goal: element.longGoal,
      });
    });
  });
}

type ComputedTemplates = {
  contexts: CategoryTemplateContext[];
  errors: string[];
  orphanGoals: TemplateGoal[];
  warnings: string[];
};

async function computeTemplates(
  month: string,
  force: boolean,
  categoryTemplates: Record<CategoryEntity['id'], Template[]>,
  categories: CategoryEntity[],
  skipAvailableClamp: boolean = false,
): Promise<ComputedTemplates> {
  // setup categories
  const isTracking = isTrackingBudget();
  categories = categories.filter(c => acceptsTemplates(c, isTracking));

  // setup categories to process
  const templateContexts: CategoryTemplateContext[] = [];
  let availBudget = await getSheetValue(
    monthUtils.sheetForMonth(month),
    isTracking ? `total-saved` : `to-budget`,
  );
  const prioritiesSet = new Set<number>();
  const errors: string[] = [];
  const orphanGoals: TemplateGoal[] = [];
  const warnings: string[] = [];
  const currentMonth = monthUtils.currentMonth();
  for (const category of categories) {
    const { id } = category;
    const sheetName = monthUtils.sheetForMonth(month);
    const templates = categoryTemplates[id];
    const budgeted = await getSheetValue(sheetName, `budget-${id}`);
    const existingGoal = await getSheetValue(sheetName, `goal-${id}`);

    // only run categories that are unbudgeted or if we are forcing it
    if ((budgeted === 0 || force) && templates) {
      try {
        const templateContext = await CategoryTemplateContext.init(
          templates,
          category,
          month,
          budgeted,
          skipAvailableClamp,
        );
        // budgeting ahead of a target that hasn't passed yet isn't worth a nudge
        templateContext
          .getExpiredTemplates()
          .filter(t => isTemplateExpired(t, currentMonth))
          .forEach(t => {
            warnings.push(
              `${category.name}: Ignoring ${t.amount} by ${t.month} because the target month has passed. You can remove it.`,
            );
          });
        if (templateContext.hasOnlyExpiredTemplates()) {
          if (existingGoal !== null) {
            orphanGoals.push({ category: id, goal: null, longGoal: null });
          }
          continue;
        }
        // don't use the funds that are not from templates
        if (!templateContext.isGoalOnly()) {
          availBudget += budgeted;
        }
        availBudget += templateContext.getLimitExcess();
        templateContext.getPriorities().forEach(p => prioritiesSet.add(p));
        templateContexts.push(templateContext);
      } catch (e) {
        errors.push(
          `${category.name}: ${e instanceof Error ? e.message : String(e)}`,
        );
      }

      // do a reset of the goals that are orphaned
    } else if (existingGoal !== null && !templates) {
      orphanGoals.push({
        category: id,
        goal: null,
        longGoal: null,
      });
    }
  }

  if (errors.length > 0) {
    return { contexts: templateContexts, errors, orphanGoals, warnings };
  }

  const priorities = new Int32Array([...prioritiesSet]).sort((a, b) => a - b);
  // run each priority level
  for (const priority of priorities) {
    const availStart = availBudget;
    for (const templateContext of templateContexts) {
      const budget = await templateContext.runTemplatesForPriority(
        priority,
        availBudget,
        availStart,
      );
      availBudget -= budget;
    }
  }

  distributeRemainder(templateContexts, availBudget);

  return { contexts: templateContexts, errors, orphanGoals, warnings };
}

async function processTemplate(
  month: string,
  force: boolean,
  categoryTemplates: Record<CategoryEntity['id'], Template[]>,
  categories: CategoryEntity[] = [],
): Promise<TemplateNotification> {
  const { contexts, errors, orphanGoals, warnings } = await computeTemplates(
    month,
    force,
    categoryTemplates,
    await withoutSnoozed(
      month,
      categories.length > 0 ? categories : await getCategories(),
    ),
  );
  const notice: Pick<TemplateNotification, 'type' | 'sticky' | 'pre'> =
    warnings.length > 0
      ? { type: 'warning', sticky: true, pre: warnings.join(`\n\n`) }
      : { type: 'message' };

  if (contexts.length === 0 && errors.length === 0) {
    if (orphanGoals.length > 0) {
      await setGoals(month, orphanGoals);
    }
    return {
      ...notice,
      message: 'templates-up-to-date',
    };
  }
  if (errors.length > 0) {
    return {
      sticky: true,
      message: 'template-errors',
      pre: errors.join(`\n\n`),
    };
  }

  const budgetList: TemplateBudget[] = [];
  const goalList: TemplateGoal[] = [...orphanGoals];
  contexts.forEach(context => {
    const values = context.getValues();
    budgetList.push({
      category: context.category.id,
      budgeted: values.budgeted,
    });
    goalList.push({
      category: context.category.id,
      goal: values.goal,
      longGoal: values.longGoal ? 1 : null,
    });
  });
  await setBudgets(month, budgetList);
  await setGoals(month, goalList);

  return {
    ...notice,
    message: 'templates-applied',
    count: contexts.length,
  };
}

export type DryRunCategoryResult = {
  budgeted: number;
  perTemplate: number[];
  goal: number | null;
  longGoal: boolean;
  errors: string[];
};

export async function dryRunCategoryTemplate({
  month,
  categoryId,
  templates,
}: {
  month: string;
  categoryId: CategoryEntity['id'];
  templates: Template[];
}): Promise<DryRunCategoryResult> {
  // The projection answers "how much do these templates demand" — it
  // skips the priority clamp so future months (where To Budget is empty)
  // still show the templates' intended amount instead of 0.
  const empty: DryRunCategoryResult = {
    budgeted: 0,
    perTemplate: templates.map(() => 0),
    goal: null,
    longGoal: false,
    errors: [],
  };
  const { data: categoryData }: { data: CategoryEntity[] } = await aqlQuery(
    q('categories').filter({ id: categoryId }).select('*'),
  );
  if (categoryData.length === 0) return empty;
  const { contexts, errors } = await computeTemplates(
    month,
    true,
    { [categoryId]: templates },
    categoryData,
    true,
  );
  const ctx = contexts.find(c => c.category.id === categoryId);
  if (!ctx) return { ...empty, errors };
  const values = ctx.getValues();
  return {
    budgeted: values.budgeted,
    perTemplate: templates.map(t => values.perTemplateContribution.get(t) ?? 0),
    goal: values.goal,
    longGoal: !!values.longGoal,
    errors,
  };
}

// Records the goal the automations editor projects for the month, so it
// shows up without running the templates
async function getMonthGoal(
  month: string,
  categoryId: CategoryEntity['id'],
  templates: Template[],
): Promise<TemplateGoal> {
  const noGoal = { category: categoryId, goal: null, longGoal: null };
  if (templates.length === 0) return noGoal;
  try {
    const { goal, longGoal } = await dryRunCategoryTemplate({
      month,
      categoryId,
      templates,
    });
    return { category: categoryId, goal, longGoal: longGoal ? 1 : null };
  } catch (e) {
    logger.warn(`Could not work out the goal for category ${categoryId}`, e);
    return noGoal;
  }
}
