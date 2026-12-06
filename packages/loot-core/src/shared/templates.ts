import type {
  LimitTemplate,
  PercentageTemplate,
  ScheduleTemplate,
  SimpleTemplate,
  Template,
} from '#types/models/templates';

import * as monthUtils from './months';

type NamedSchedule = { id: string; name?: string | null };
type NamedCategory = { id: string; name: string };

type TemplateLimit = NonNullable<SimpleTemplate['limit']>;

const SPECIAL_PERCENTAGE_SOURCES = new Set(['all income', 'available funds']);

function limitTemplate(
  limit: TemplateLimit,
  description?: string,
): LimitTemplate {
  return {
    type: 'limit',
    amount: limit.amount,
    hold: limit.hold === true,
    period: limit.period,
    ...(limit.start ? { start: limit.start } : {}),
    directive: 'template',
    priority: null,
    ...(description ? { description } : {}),
  };
}

function normalizeSimple(template: SimpleTemplate): Template[] {
  const { monthly, limit, description, priority } = template;
  const hasMonthly = monthly != null && monthly !== 0;
  const normalized: Template[] = [];

  if (limit) {
    normalized.push(limitTemplate(limit, hasMonthly ? undefined : description));
    if (monthly == null) {
      normalized.push({ type: 'refill', directive: 'template', priority });
    }
  }

  if (hasMonthly || (monthly === 0 && limit == null)) {
    normalized.push({
      type: 'periodic',
      amount: monthly,
      period: { period: 'month', amount: 1 },
      starting: '',
      directive: 'template',
      priority,
      ...(description ? { description } : {}),
    });
  }

  return normalized;
}

function resolveSchedule(
  template: ScheduleTemplate,
  schedules: readonly NamedSchedule[],
): ScheduleTemplate | null {
  if (template.scheduleId) {
    const schedule = schedules.find(s => s.id === template.scheduleId);
    return schedule
      ? { ...template, name: schedule.name ?? template.name }
      : null;
  }
  const name = template.name?.trim();
  if (!name) {
    return null;
  }
  const matches = schedules.filter(s => s.name?.trim() === name);
  if (matches.length !== 1) {
    return null;
  }
  return {
    ...template,
    scheduleId: matches[0].id,
    name: matches[0].name ?? template.name,
  };
}

function resolvePercentage(
  template: PercentageTemplate,
  incomeCategories: readonly NamedCategory[],
): PercentageTemplate | null {
  const source = template.category.toLocaleLowerCase();
  if (
    SPECIAL_PERCENTAGE_SOURCES.has(source) ||
    incomeCategories.some(c => c.id === template.category)
  ) {
    return template;
  }
  const matches = incomeCategories.filter(
    c => c.name.toLocaleLowerCase() === source,
  );
  if (matches.length !== 1) {
    return null;
  }
  return { ...template, category: matches[0].id };
}

export function normalizeTemplates(
  templates: Template[],
  {
    schedules,
    incomeCategories,
  }: {
    schedules: readonly NamedSchedule[];
    incomeCategories: readonly NamedCategory[];
  },
): { templates: Template[]; unresolved: Template[] } {
  const unresolved: Template[] = [];

  const normalized = templates.flatMap((template): Template[] => {
    switch (template.type) {
      case 'simple':
        return normalizeSimple(template);
      case 'schedule': {
        const resolved = resolveSchedule(template, schedules);
        if (!resolved) {
          unresolved.push(template);
          return [template];
        }
        return [resolved];
      }
      case 'percentage': {
        const resolved = resolvePercentage(template, incomeCategories);
        if (!resolved) {
          unresolved.push(template);
          return [template];
        }
        return [resolved];
      }
      case 'periodic':
      case 'remainder': {
        const { limit, ...base } = template;
        return limit ? [base, limitTemplate(limit)] : [base];
      }
      default:
        return [template];
    }
  });

  return { templates: normalized, unresolved };
}

// A one-off `by` or `spend` target stops applying after its month. Repeating
// targets roll forward instead, so they never expire.
export function isTemplateExpired(template: Template, month: string): boolean {
  return (
    (template.type === 'by' || template.type === 'spend') &&
    !template.repeat &&
    !template.annual &&
    monthUtils.differenceInCalendarMonths(`${template.month}`, month) < 0
  );
}
