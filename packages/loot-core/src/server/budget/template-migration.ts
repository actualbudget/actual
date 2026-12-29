import * as db from '#server/db';
import { batchMessages } from '#server/sync';
import { normalizeTemplates } from '#shared/templates';
import type { CategoryEntity } from '#types/models';
import type { CleanupTemplate } from '#types/models/cleanup-templates';
import type { Template } from '#types/models/templates';

import { isTrackingBudget } from './actions';
import { tombstoneOrphanCleanupGroups } from './cleanup-groups';
import {
  parseCleanupNoteLines,
  resolveCleanupRows,
  storeNoteCleanups,
} from './cleanup-template-notes';
import type { ParsedCleanupRow } from './cleanup-template-notes';
import { storeTemplates } from './goal-template';
import { getActiveSchedules, getNoteMigrationCandidates } from './statements';
import { parseTemplateNote, storeNoteTemplates } from './template-notes';

export type NoteMigrationResult = {
  migrated: { id: string; name: string }[];
  skipped: { id: string; name: string; lines: string[] }[];
};

type ParsedNote = {
  templates: Template[];
  cleanupRows: ParsedCleanupRow[];
  unreadableLines: string[];
  unresolvedLines: string[];
  strippedNote: string;
  hasDirectives: boolean;
};

type NameLookups = Parameters<typeof normalizeTemplates>[1];

function hasWords(text: string): boolean {
  return /[\p{L}\p{N}]/u.test(text);
}

function stripLines(
  lines: string[],
  removed: ReadonlySet<number>,
  directives: ReadonlySet<number>,
): string {
  const kept: string[] = [];
  let justRemoved = false;

  lines.forEach((line, index) => {
    if (removed.has(index)) {
      justRemoved = true;
      if (directives.has(index)) {
        const leading = line.substring(0, line.indexOf('#')).trimEnd();
        if (hasWords(leading)) {
          kept.push(leading);
          justRemoved = false;
        }
      }
      return;
    }
    const isBlank = line.trim() === '';
    const followsBlank =
      kept.length === 0 || kept[kept.length - 1].trim() === '';
    if (isBlank && justRemoved && followsBlank) {
      return;
    }
    kept.push(line);
    justRemoved = false;
  });

  while (kept.length > 0 && kept[kept.length - 1].trim() === '') {
    kept.pop();
  }
  while (kept.length > 0 && kept[0].trim() === '') {
    kept.shift();
  }
  return kept.join('\n');
}

function parseNote(note: string, lookups: NameLookups): ParsedNote {
  const lines = note.split('\n');
  const parsed = parseTemplateNote(note);
  const cleanup = parseCleanupNoteLines(note);

  const { templates, unresolved } = normalizeTemplates(
    parsed.templates.filter(template => template.type !== 'error'),
    lookups,
  );

  const unreadableLines = parsed.templates.flatMap((template, index) =>
    template.type === 'error'
      ? [lines[parsed.directiveLines[index]].trim()]
      : [],
  );
  unreadableLines.push(...cleanup.failedLines);
  const unresolvedLines = parsed.templates.flatMap((template, index) =>
    unresolved.includes(template)
      ? [lines[parsed.directiveLines[index]].trim()]
      : [],
  );

  const directives = new Set([
    ...parsed.directiveLines,
    ...cleanup.lineIndexes.filter(
      index => !cleanup.failedLines.includes(lines[index].trim()),
    ),
  ]);
  const removed = new Set([...directives, ...parsed.descriptionLines]);

  return {
    templates,
    cleanupRows: cleanup.rows,
    unreadableLines,
    unresolvedLines,
    strippedNote:
      removed.size > 0 ? stripLines(lines, removed, directives) : note,
    hasDirectives: directives.size > 0 || cleanup.failedLines.length > 0,
  };
}

async function getNameLookups(): Promise<NameLookups> {
  const schedules = await getActiveSchedules();
  const categories = await db.getCategories();
  return {
    schedules,
    incomeCategories: categories.filter(category => category.is_income === 1),
  };
}

export async function migrateNoteTemplates({
  categoryIds,
}: { categoryIds?: string[] } = {}): Promise<NoteMigrationResult> {
  const result: NoteMigrationResult = { migrated: [], skipped: [] };
  const candidates = await getNoteMigrationCandidates(categoryIds);
  if (candidates.length === 0) {
    return result;
  }

  const isTracking = isTrackingBudget();
  const lookups = await getNameLookups();
  const ready: {
    id: string;
    templates: Template[];
    cleanupRows: ParsedCleanupRow[];
    note: string;
  }[] = [];

  for (const { id, name, is_income, note } of candidates) {
    if (!note || (is_income === 1 && !isTracking)) {
      continue;
    }
    const parsed = parseNote(note, lookups);
    if (!parsed.hasDirectives) {
      continue;
    }
    const blockingLines = [
      ...parsed.unreadableLines,
      ...parsed.unresolvedLines,
    ];
    if (blockingLines.length > 0) {
      result.skipped.push({ id, name, lines: blockingLines });
      continue;
    }
    ready.push({
      id,
      templates: parsed.templates,
      cleanupRows: parsed.cleanupRows,
      note: parsed.strippedNote,
    });
    result.migrated.push({ id, name });
  }

  if (ready.length === 0) {
    return result;
  }

  const categoriesWithTemplates: {
    id: string;
    templates: Template[];
    cleanup: CleanupTemplate[];
  }[] = [];
  for (const { id, templates, cleanupRows } of ready) {
    categoriesWithTemplates.push({
      id,
      templates,
      cleanup: await resolveCleanupRows(cleanupRows),
    });
  }

  await batchMessages(async () => {
    await storeTemplates({
      categoriesWithTemplates,
      settings: { source: 'ui' },
      sweepCleanupGroups: false,
    });
    for (const { id, note } of ready) {
      await db.update('notes', { id, note });
    }
  });
  await tombstoneOrphanCleanupGroups();

  return result;
}

export async function stripMigratedNotes(
  categoryIds: CategoryEntity['id'][],
  store: () => Promise<void>,
): Promise<void> {
  const candidates = await getNoteMigrationCandidates(categoryIds, {
    includeSwitchedBack: true,
  });
  const lookups: NameLookups = { schedules: [], incomeCategories: [] };
  const strippedNotes: { id: CategoryEntity['id']; note: string }[] = [];
  for (const { id, note } of candidates) {
    if (!note) {
      continue;
    }
    const { strippedNote, unreadableLines } = parseNote(note, lookups);
    if (unreadableLines.length === 0 && strippedNote !== note) {
      strippedNotes.push({ id, note: strippedNote });
    }
  }
  await store();
  for (const strippedNote of strippedNotes) {
    await db.update('notes', strippedNote);
  }
}

export async function unmigrateCategoryAutomations({
  categoryId,
  note,
}: {
  categoryId: CategoryEntity['id'];
  note: string;
}): Promise<{ errors: string[] }> {
  const { unreadableLines } = parseNote(note, {
    schedules: [],
    incomeCategories: [],
  });
  if (unreadableLines.length > 0) {
    return { errors: unreadableLines };
  }

  await db.update('notes', { id: categoryId, note });
  await db.updateWithSchema('categories', {
    id: categoryId,
    template_settings: { source: 'notes', autoMigrate: false },
  });
  if (parseTemplateNote(note).templates.length === 0) {
    await storeTemplates({
      categoriesWithTemplates: [{ id: categoryId, templates: [] }],
    });
  }
  await storeNoteTemplates([categoryId]);
  await storeNoteCleanups([categoryId]);

  return { errors: [] };
}
