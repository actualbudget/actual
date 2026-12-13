import { normalizeTemplates } from '@actual-app/core/shared/templates';
import type {
  CategoryEntity,
  ScheduleEntity,
} from '@actual-app/core/types/models';
import type { Template } from '@actual-app/core/types/models/templates';

import { createAutomationEntry } from '#components/budget/goals/automationExamples';
import type { AutomationEntry } from '#components/budget/goals/automationExamples';
import type { DisplayTemplateType } from '#components/budget/goals/constants';

function getDisplayTypeFromTemplate(template: Template): DisplayTemplateType {
  switch (template.type) {
    case 'percentage':
      return 'percentage';
    case 'schedule':
      return 'schedule';
    case 'periodic':
    case 'simple':
      return 'fixed';
    case 'limit':
      return 'limit';
    case 'refill':
      return 'refill';
    case 'average':
    case 'weeklyAverage':
    case 'copy':
      return 'historical';
    case 'by':
    case 'spend':
      return 'by';
    case 'remainder':
      return 'remainder';
    case 'goal':
      return 'goal';
    case 'error':
      throw new Error(`Unsupported template type reached migration`);
    default: {
      const _exhaustive: never = template;
      void _exhaustive;
      throw new Error(`Unhandled template type`);
    }
  }
}

export function migrateTemplatesToAutomations(
  templates: Template[],
  schedules: readonly ScheduleEntity[] = [],
  incomeCategories: readonly Pick<CategoryEntity, 'id' | 'name'>[] = [],
): AutomationEntry[] {
  const { templates: normalized } = normalizeTemplates(templates, {
    schedules,
    incomeCategories,
  });

  return normalized.map(template =>
    createAutomationEntry(template, getDisplayTypeFromTemplate(template)),
  );
}
