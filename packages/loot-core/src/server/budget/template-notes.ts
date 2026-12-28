import * as monthUtils from '#shared/months';
import { toText } from '#shared/to-text';
import type { RefillTemplate, Template } from '#types/models/templates';

import { parseCleanupNoteLines } from './cleanup-template-notes';
import { storeTemplates } from './goal-template';
import { parse } from './goal-template.pegjs';
import {
  getActiveSchedules,
  getAutomationCategoriesWithNotes,
  getCategoriesWithTemplateNotes,
  resetCategoryGoalDefsWithNoTemplates,
} from './statements';
import type { CategoryWithTemplateNote } from './statements';

export const TEMPLATE_PREFIX = '#template';
export const GOAL_PREFIX = '#goal';
const CLEANUP_PREFIX = '#cleanup';

export async function storeNoteTemplates(
  categoryIds?: string[],
): Promise<void> {
  const categoriesWithTemplates = await getCategoriesWithTemplates(categoryIds);

  await storeTemplates({ categoriesWithTemplates });

  await resetCategoryGoalDefsWithNoTemplates(categoryIds);
}

type CategoryWithTemplateNotes = {
  id: string;
  name: string;
  templates: Template[];
};

export async function checkNoteTemplates(): Promise<string[]> {
  const categoryWithTemplates = await getCategoriesWithTemplates();
  const schedules = await getActiveSchedules();
  const scheduleNames = schedules.map(({ name }) => name);
  const errors: string[] = [];

  categoryWithTemplates.forEach(({ name, templates }) => {
    templates.forEach(template => {
      if (template.type === 'error') {
        // Only show detailed error for adjustment-related errors
        if (template.error && template.error.includes('adjustment')) {
          errors.push(`${name}: ${template.line}\nError: ${template.error}`);
        } else {
          errors.push(`${name}: ${template.line}`);
        }
      } else if (
        template.type === 'schedule' &&
        template.name &&
        !scheduleNames.includes(template.name)
      ) {
        errors.push(`${name}: Schedule "${template.name}" does not exist`);
      }
    });
  });

  const automationCategories = await getAutomationCategoriesWithNotes();
  automationCategories.forEach(({ name, note }) => {
    const lines = note.split('\n');
    const ignored = [
      ...parseTemplateNote(note).directiveLines,
      ...parseCleanupNoteLines(note).lineIndexes,
    ].sort((a, b) => a - b);
    ignored.forEach(index => {
      errors.push(
        `${name}: ${lines[index].trim()}\nThis line is ignored because the category uses automations`,
      );
    });
  });

  return errors;
}

export type ParsedTemplateNote = {
  templates: Template[];
  directiveLines: number[];
  descriptionLines: number[];
};

export function parseTemplateNote(note: string): ParsedTemplateNote {
  const templates: Template[] = [];
  const directiveLines: number[] = [];
  const descriptionLines: number[] = [];
  // Non-directive lines directly above a template line are kept as that
  // template's description. A blank line or a different directive ends the
  // block.
  let pendingDescription: { index: number; text: string }[] = [];

  note.split('\n').forEach((line, index) => {
    const trimmedLine = line.substring(line.indexOf('#')).trim();
    const isTemplateLine =
      trimmedLine.startsWith(TEMPLATE_PREFIX) ||
      trimmedLine.startsWith(GOAL_PREFIX);

    if (!isTemplateLine) {
      if (line.trim() === '' || trimmedLine.startsWith(CLEANUP_PREFIX)) {
        pendingDescription = [];
      } else {
        pendingDescription.push({ index, text: line.trimEnd() });
      }
      return;
    }

    const description =
      pendingDescription.length > 0
        ? pendingDescription.map(({ text }) => text).join('\n')
        : undefined;
    descriptionLines.push(...pendingDescription.map(d => d.index));
    directiveLines.push(index);
    pendingDescription = [];

    try {
      const parsedTemplate: Template = parse(trimmedLine);

      // Validate schedule adjustments
      if (
        (parsedTemplate.type === 'average' ||
          parsedTemplate.type === 'weeklyAverage' ||
          parsedTemplate.type === 'schedule') &&
        parsedTemplate.adjustment !== undefined
      ) {
        if (parsedTemplate.adjustmentType === 'percent') {
          if (
            parsedTemplate.adjustment <= -100 ||
            parsedTemplate.adjustment > 1000
          ) {
            throw new Error(
              `Invalid adjustment percentage (${parsedTemplate.adjustment}%). Must be between -100% and 1000%`,
            );
          }
        } else if (parsedTemplate.adjustmentType === 'fixed') {
          //placeholder for potential validation of amount/fixed adjustments
        }
      }

      templates.push(
        description ? { ...parsedTemplate, description } : parsedTemplate,
      );
    } catch (e: unknown) {
      const errorTemplate: Template = {
        type: 'error',
        directive: 'error',
        line,
        error: e instanceof Error ? e.message : toText(e),
      };
      templates.push(
        description ? { ...errorTemplate, description } : errorTemplate,
      );
    }
  });

  return { templates, directiveLines, descriptionLines };
}

export async function getCategoriesWithTemplates(
  categoryIds?: string[],
): Promise<CategoryWithTemplateNotes[]> {
  const templatesForCategory: CategoryWithTemplateNotes[] = [];
  const templateNotes = await getCategoriesWithTemplateNotes(categoryIds);

  templateNotes.forEach(({ id, name, note }: CategoryWithTemplateNote) => {
    if (!note) {
      return;
    }

    const { templates } = parseTemplateNote(note);

    if (!templates.length) {
      return;
    }

    templatesForCategory.push({ id, name, templates });
  });

  return templatesForCategory;
}

function prefixFromPriority(priority: number | null): string {
  // Priority 0 is the parser's "unset" default and serializes without a suffix.
  return priority === null || priority === 0
    ? TEMPLATE_PREFIX
    : `${TEMPLATE_PREFIX}-${priority}`;
}

function templateToLine(
  template: Template,
  refill: RefillTemplate | undefined,
): string | null {
  if (template.type === 'error') {
    return null;
  }

  if (template.type === 'goal') {
    return `${GOAL_PREFIX} ${template.amount}`;
  }

  const prefix = prefixFromPriority(template.priority);

  switch (template.type) {
    case 'simple': {
      // Simple template syntax: #template[-prio] simple [monthly N] [limit]
      let result = prefix;
      if (template.monthly != null) {
        result += ` ${template.monthly}`;
      }
      if (template.limit) {
        result += ` ${limitToString(template.limit)}`;
      }
      return result.trim();
    }
    case 'schedule': {
      // schedule syntax: #template[-prio] schedule <name> [full] [ [increase/decrease N%] ]
      let result = `${prefix} schedule`;
      if (template.full) {
        result += ' full';
      }
      result += ` ${template.name}`;
      if (template.adjustment !== undefined) {
        result += ` ${adjustmentToString(template)}`;
      }
      return result;
    }
    case 'percentage': {
      // #template[-prio] <percent>% of [previous ]<category>
      const prev = template.previous ? 'previous ' : '';
      return `${prefix} ${trimTrailingZeros(template.percent)}% of ${prev}${template.category}`.trim();
    }
    case 'periodic': {
      // #template[-prio] <amount> repeat every <n> <period>(s) starting <date> [limit]
      const isMonthly =
        template.period.period === 'month' && template.period.amount === 1;
      let result: string;
      if (!template.starting && isMonthly) {
        result = `${prefix} ${template.amount}`;
      } else {
        const periodPart = periodToString(template.period);
        const starting =
          template.starting ||
          monthUtils.firstDayOfMonth(monthUtils.currentDay());
        result = `${prefix} ${template.amount} repeat every ${periodPart} starting ${starting}`;
      }
      if (template.limit) {
        result += ` ${limitToString(template.limit)}`;
      }
      return result;
    }
    case 'by':
    case 'spend': {
      // #template[-prio] <amount> by <month> [spend from <month>] [repeat every <...>]
      let result = `${prefix} ${template.amount} by ${template.month}`;
      if (template.type === 'spend' && template.from) {
        result += ` spend from ${template.from}`;
      }
      // repeat info
      if (template.annual !== undefined) {
        const repeatInfo = repeatToString(template.annual, template.repeat);
        if (repeatInfo) {
          result += ` repeat every ${repeatInfo}`;
        }
      }
      return result;
    }
    case 'remainder': {
      // #template remainder [weight] [limit]
      let result = `${prefix} remainder`;
      if (template.weight !== undefined && template.weight !== 1) {
        result += ` ${template.weight}`;
      }
      if (template.limit) {
        result += ` ${limitToString(template.limit)}`;
      }
      return result;
    }
    case 'average': {
      // #template average <numMonths> months [increase/decrease {number|number%}]
      let result = `${prefix} average ${template.numMonths} months`;
      if (template.adjustment !== undefined) {
        result += ` ${adjustmentToString(template)}`;
      }
      return result;
    }
    case 'weeklyAverage': {
      // #template average <numWeeks> weeks on <weekday> [increase/decrease {number|number%}]
      let result = `${prefix} average ${template.numWeeks} weeks on ${template.weekday}`;
      if (template.adjustment !== undefined) {
        result += ` ${adjustmentToString(template)}`;
      }
      return result;
    }
    case 'copy': {
      // #template copy from <lookBack> months ago [limit]
      return `${prefix} copy from ${template.lookBack} months ago`;
    }
    case 'limit': {
      if (!refill) {
        // #template 0 up to <limit>
        return `${prefix} 0 ${limitToString(template)}`;
      }
      // #template up to <limit>
      const mergedPrefix = prefixFromPriority(refill.priority);
      return `${mergedPrefix} ${limitToString(template)}`;
    }
    // No 'refill' support since a refill requires a limit
    default:
      return null;
  }
}

export async function unparse(templates: Template[]): Promise<string> {
  // Refill will be merged into the limit template if both exist
  // Assumption: at most one limit and one refill template per category
  const refill = templates.find(t => t.type === 'refill');
  const withoutRefill = templates.filter(t => t.type !== 'refill');

  return withoutRefill
    .flatMap(template => {
      const line = templateToLine(template, refill);
      if (line == null) {
        return [];
      }
      const descriptionLines = (template.description ?? '')
        .split('\n')
        .map(descriptionLine => descriptionLine.trimEnd())
        .filter(descriptionLine => descriptionLine !== '');
      return [...descriptionLines, line];
    })
    .join('\n');
}

function limitToString(limit: {
  amount: number;
  hold: boolean;
  period?: 'daily' | 'weekly' | 'monthly';
  start?: string | undefined;
}): string {
  switch (limit.period) {
    case 'weekly': {
      // Needs start date per grammar
      const base = `up to ${limit.amount} per week starting ${limit.start}`;
      return limit.hold ? `${base} hold` : base;
    }
    case 'daily': {
      const base = `up to ${limit.amount} per day`;
      return limit.hold ? `${base} hold` : base;
    }
    case 'monthly':
    default: {
      const base = `up to ${limit.amount}`;
      return limit.hold ? `${base} hold` : base;
    }
  }
}

function adjustmentToString({
  adjustment = 0,
  adjustmentType,
}: {
  adjustment?: number;
  adjustmentType?: 'percent' | 'fixed';
}): string {
  const op = adjustment >= 0 ? 'increase' : 'decrease';
  const type = adjustmentType === 'percent' ? '%' : '';
  return `[${op} ${Math.abs(adjustment)}${type}]`;
}

function periodToString(p: {
  period: 'day' | 'week' | 'month' | 'year';
  amount: number;
}): string {
  return `${p.amount} ${p.period}s`;
}

function repeatToString(annual?: boolean, repeat?: number): string | null {
  if (annual === undefined) return null;
  if (annual) {
    if (!repeat || repeat === 1) return 'year';
    return `${repeat} years`;
  }
  if (!repeat) return 'month';
  return `${repeat} months`;
}

function trimTrailingZeros(n: number): string {
  const s = n.toString();
  if (!s.includes('.')) return s;
  return s.replace(/\.0+$/, '').replace(/(\.[0-9]*[1-9])0+$/, '$1');
}
