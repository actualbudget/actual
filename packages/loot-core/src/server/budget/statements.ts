import * as db from '#server/db';
import type { DbSchedule } from '#server/db';

import { GOAL_PREFIX, TEMPLATE_PREFIX } from './template-notes';

export async function resetCategoryGoalDefsWithNoTemplates(
  categoryIds?: string[],
): Promise<void> {
  if (categoryIds?.length === 0) return;
  const scopeClause = categoryIds
    ? `AND id IN (${categoryIds.map(() => '?').join(',')})`
    : '';
  await db.run(
    `
      UPDATE categories
      SET goal_def = NULL
      WHERE id NOT IN (SELECT n.id
                       FROM notes n
                       WHERE lower(note) LIKE '%${TEMPLATE_PREFIX}%'
                          OR lower(note) LIKE '%${GOAL_PREFIX}%')
        AND COALESCE(JSON_EXTRACT(template_settings, '$.source'), 'notes') <> 'ui'
        ${scopeClause}
    `,
    categoryIds ?? [],
  );
}

export type CategoryWithTemplateNote = {
  id: string;
  name: string;
  note: string;
};

export async function getCategoriesWithTemplateNotes(
  categoryIds?: string[],
): Promise<CategoryWithTemplateNote[]> {
  if (categoryIds?.length === 0) return [];
  const scopeClause = categoryIds
    ? `AND c.id IN (${categoryIds.map(() => '?').join(',')})`
    : '';
  return await db.all<
    Pick<db.DbCategory, 'id' | 'name'> & Pick<db.DbNote, 'note'>
  >(
    `
      SELECT c.id AS id, c.name as name, n.note AS note
      FROM notes n
             JOIN categories c ON n.id = c.id
      WHERE c.id = n.id
        AND c.tombstone = 0
        AND COALESCE(JSON_EXTRACT(c.template_settings, '$.source'), 'notes') <> 'ui'
        AND (lower(note) LIKE '%${TEMPLATE_PREFIX}%'
        OR lower(note) LIKE '%${GOAL_PREFIX}%')
        ${scopeClause}
    `,
    categoryIds ?? [],
  );
}

export type NoteMigrationCandidate = {
  id: string;
  name: string;
  is_income: 1 | 0;
  note: string | null;
};

export async function getNoteMigrationCandidates(
  categoryIds?: string[],
  { includeSwitchedBack = false }: { includeSwitchedBack?: boolean } = {},
): Promise<NoteMigrationCandidate[]> {
  if (categoryIds?.length === 0) return [];
  const scopeClause = categoryIds
    ? `AND c.id IN (${categoryIds.map(() => '?').join(',')})`
    : '';
  const switchedBackClause = includeSwitchedBack
    ? ''
    : `AND COALESCE(JSON_EXTRACT(c.template_settings, '$.autoMigrate'), 1) <> 0`;
  return await db.all<NoteMigrationCandidate>(
    `
      SELECT c.id AS id, c.name AS name, c.is_income AS is_income, n.note AS note
      FROM categories c
             JOIN notes n ON n.id = c.id
      WHERE c.tombstone = 0
        AND COALESCE(JSON_EXTRACT(c.template_settings, '$.source'), 'notes') <> 'ui'
        ${switchedBackClause}
        ${scopeClause}
      ORDER BY c.sort_order, c.id
    `,
    categoryIds ?? [],
  );
}

export async function getAutomationCategoriesWithNotes(): Promise<
  CategoryWithTemplateNote[]
> {
  return await db.all<CategoryWithTemplateNote>(
    `
      SELECT c.id AS id, c.name AS name, n.note AS note
      FROM categories c
             JOIN notes n ON n.id = c.id
      WHERE c.tombstone = 0
        AND n.note IS NOT NULL
        AND JSON_EXTRACT(c.template_settings, '$.source') = 'ui'
      ORDER BY c.sort_order, c.id
    `,
  );
}

export async function getActiveSchedules() {
  return await db.all<
    Pick<
      DbSchedule,
      | 'id'
      | 'rule'
      | 'active'
      | 'completed'
      | 'posts_transaction'
      | 'tombstone'
      | 'name'
    >
  >(
    'SELECT id, rule, active, completed, posts_transaction, tombstone, name from schedules WHERE name NOT NULL AND tombstone = 0',
  );
}
