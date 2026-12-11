import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import * as db from '#server/db';
import * as sheet from '#server/sheet';
import type { CleanupTemplate } from '#types/models/cleanup-templates';
import type { Template } from '#types/models/templates';

import { app } from './app';
import {
  migrateNoteTemplates,
  unmigrateCategoryAutomations,
} from './template-migration';
import { getCategoriesWithTemplates } from './template-notes';

type StoredCategory = {
  templates: Template[] | null;
  cleanup: CleanupTemplate[] | null;
  settings: { source: string; autoMigrate?: boolean } | null;
  note: string | null;
};

async function setNote(id: string, note: string) {
  await db.update('notes', { id, note });
}

async function addCategory(id: string, name: string, note?: string) {
  await db.insertCategory({ id, name, cat_group: 'group1', is_income: 0 });
  if (note != null) {
    await setNote(id, note);
  }
}

async function readCategory(id: string): Promise<StoredCategory> {
  const row = await db.first<{
    goal_def: string | null;
    cleanup_def: string | null;
    template_settings: string | null;
    note: string | null;
  }>(
    `SELECT c.goal_def, c.cleanup_def, c.template_settings, n.note
       FROM categories c LEFT JOIN notes n ON n.id = c.id
      WHERE c.id = ?`,
    [id],
  );
  if (!row) {
    throw new Error(`Category ${id} not found`);
  }
  return {
    templates: row.goal_def ? JSON.parse(row.goal_def) : null,
    cleanup: row.cleanup_def ? JSON.parse(row.cleanup_def) : null,
    settings: row.template_settings ? JSON.parse(row.template_settings) : null,
    note: row.note,
  };
}

async function setupDatabase() {
  await db.insertCategoryGroup({
    id: 'income-group',
    name: 'Income',
    is_income: 1,
  });
  await db.insertCategory({
    id: 'salary',
    name: 'Salary',
    cat_group: 'income-group',
    is_income: 1,
  });
  await db.insertCategoryGroup({ id: 'group1', name: 'Bills', is_income: 0 });
  db.runQuery(
    `INSERT INTO schedules (id, name, rule, tombstone) VALUES ('sched-1', 'Rent', 'rule-1', 0)`,
  );
  await sheet.loadSpreadsheet(db);
}

describe('migrateNoteTemplates', () => {
  beforeEach(async () => {
    await global.emptyDatabase()();
    await setupDatabase();
  });
  afterEach(global.emptyDatabase());

  it('moves templates and cleanups out of the note and into the category', async () => {
    await addCategory(
      'cat1',
      'Groceries',
      [
        'Weekly shop',
        '',
        'Food budget',
        '#template 50 up to 200',
        '#goal 500',
        '#cleanup source',
        '',
        'Receipts are in the drawer #1234',
      ].join('\n'),
    );

    const result = await migrateNoteTemplates();

    expect(result).toEqual({
      migrated: [{ id: 'cat1', name: 'Groceries' }],
      skipped: [],
    });
    const stored = await readCategory('cat1');
    expect(stored.settings).toEqual({ source: 'ui' });
    expect(stored.templates).toEqual([
      {
        type: 'limit',
        amount: 200,
        hold: false,
        period: 'monthly',
        directive: 'template',
        priority: null,
      },
      {
        type: 'periodic',
        amount: 50,
        period: { period: 'month', amount: 1 },
        starting: '',
        directive: 'template',
        priority: 0,
        description: 'Food budget',
      },
      expect.objectContaining({ type: 'goal', amount: 500 }),
    ]);
    expect(stored.cleanup).toEqual([{ role: 'source', groupId: null }]);
    expect(stored.note).toBe('Weekly shop\n\nReceipts are in the drawer #1234');
  });

  it('stores ids in place of schedule and income category names', async () => {
    await addCategory(
      'cat1',
      'Rent',
      '#template schedule Rent\n#template 10% of Salary',
    );

    await migrateNoteTemplates();

    const { templates } = await readCategory('cat1');
    expect(templates).toEqual([
      expect.objectContaining({ type: 'schedule', scheduleId: 'sched-1' }),
      expect.objectContaining({ type: 'percentage', category: 'salary' }),
    ]);
  });

  it('keeps words written before a template on the same line', async () => {
    await addCategory('cat1', 'Rent', 'Rent: #template 50\n- #template 20');

    await migrateNoteTemplates();

    expect((await readCategory('cat1')).note).toBe('Rent:');
  });

  it('leaves a category alone when one of its lines cannot be read', async () => {
    const note = 'About this category\n#template 50\n#template nonsense';
    await addCategory('cat1', 'Groceries', note);
    await addCategory('cat2', 'Tagged', 'Paid from the #templates account');
    await addCategory('cat3', 'Fine', '#template 10');

    const result = await migrateNoteTemplates();

    expect(result.migrated).toEqual([{ id: 'cat3', name: 'Fine' }]);
    expect(result.skipped).toHaveLength(2);
    expect(result.skipped).toEqual(
      expect.arrayContaining([
        { id: 'cat1', name: 'Groceries', lines: ['#template nonsense'] },
        {
          id: 'cat2',
          name: 'Tagged',
          lines: ['Paid from the #templates account'],
        },
      ]),
    );
    const stored = await readCategory('cat1');
    expect(stored.note).toBe(note);
    expect(stored.settings).toEqual({ source: 'notes' });
    expect(stored.templates).toBeNull();
  });

  it('leaves a category alone when a schedule name matches nothing', async () => {
    await addCategory('cat1', 'Power', '#template schedule Electricity');

    const result = await migrateNoteTemplates();

    expect(result.skipped).toEqual([
      {
        id: 'cat1',
        name: 'Power',
        lines: ['#template schedule Electricity'],
      },
    ]);
  });

  it('leaves switched back, already migrated and envelope income categories alone', async () => {
    await addCategory('switched', 'Switched', '#template 10');
    await db.updateWithSchema('categories', {
      id: 'switched',
      template_settings: { source: 'notes', autoMigrate: false },
    });
    await addCategory('migrated', 'Migrated', '#template 10');
    await db.updateWithSchema('categories', {
      id: 'migrated',
      template_settings: { source: 'ui' },
    });
    await setNote('salary', '#template 10');

    const result = await migrateNoteTemplates();

    expect(result).toEqual({ migrated: [], skipped: [] });
    expect((await readCategory('switched')).note).toBe('#template 10');
    expect((await readCategory('migrated')).note).toBe('#template 10');
    expect((await readCategory('salary')).note).toBe('#template 10');
  });

  it('does nothing on a second run', async () => {
    await addCategory('cat1', 'Groceries', '#template 50');

    await migrateNoteTemplates();
    const first = await readCategory('cat1');
    const result = await migrateNoteTemplates();

    expect(result).toEqual({ migrated: [], skipped: [] });
    expect(await readCategory('cat1')).toEqual(first);
  });

  it('shares one cleanup group between categories that name it', async () => {
    await addCategory('cat1', 'One', '#cleanup Fun source');
    await addCategory('cat2', 'Two', '#cleanup fun sink 2');

    await migrateNoteTemplates();

    const one = await readCategory('cat1');
    const two = await readCategory('cat2');
    expect(one.cleanup?.[0].groupId).toBeTruthy();
    expect(two.cleanup).toEqual([
      { role: 'sink', groupId: one.cleanup?.[0].groupId, weight: 2 },
    ]);
    expect(
      await db.all(`SELECT name FROM cleanup_groups WHERE tombstone = 0`),
    ).toEqual([{ name: 'fun' }]);
  });

  it('leaves a category alone when a cleanup line cannot be read', async () => {
    const note = '#template 50\n#cleanup sink sink';
    await addCategory('cat1', 'Groceries', note);
    await addCategory('cat2', 'Only cleanup', '#cleanup sink sink');

    const result = await migrateNoteTemplates();

    expect(result.migrated).toEqual([]);
    expect(result.skipped).toEqual(
      expect.arrayContaining([
        { id: 'cat1', name: 'Groceries', lines: ['#cleanup sink sink'] },
        { id: 'cat2', name: 'Only cleanup', lines: ['#cleanup sink sink'] },
      ]),
    );
    expect((await readCategory('cat1')).note).toBe(note);
  });
});

describe('saving automations for a category that runs from notes', () => {
  beforeEach(async () => {
    await global.emptyDatabase()();
    await setupDatabase();
  });
  afterEach(global.emptyDatabase());

  const monthly: Template = {
    type: 'periodic',
    amount: 75,
    period: { period: 'month', amount: 1 },
    starting: '',
    directive: 'template',
    priority: 0,
  };

  it('removes the template lines from the note', async () => {
    await addCategory('cat1', 'Groceries', 'Keep me\n\n#template 50');

    await app.handlers['budget/set-category-automations']({
      categoriesWithTemplates: [{ id: 'cat1', templates: [monthly] }],
      settings: { source: 'ui' },
    });

    const stored = await readCategory('cat1');
    expect(stored.note).toBe('Keep me');
    expect(stored.templates).toEqual([monthly]);
    expect(stored.settings).toEqual({ source: 'ui' });
  });

  it('leaves the note alone when a line cannot be read', async () => {
    await addCategory('cat1', 'Groceries', '#template 50\n#cleanup sink sink');

    await app.handlers['budget/set-category-automations']({
      categoriesWithTemplates: [{ id: 'cat1', templates: [monthly] }],
      settings: { source: 'ui' },
    });

    expect((await readCategory('cat1')).note).toBe(
      '#template 50\n#cleanup sink sink',
    );
  });

  it('leaves the note of an automations category untouched', async () => {
    await addCategory('cat1', 'Groceries', '#template 50');
    await db.updateWithSchema('categories', {
      id: 'cat1',
      template_settings: { source: 'ui' },
    });

    await app.handlers['budget/set-category-automations']({
      categoriesWithTemplates: [{ id: 'cat1', templates: [monthly] }],
      settings: { source: 'ui' },
    });

    expect((await readCategory('cat1')).note).toBe('#template 50');
  });
});

describe('checking templates', () => {
  beforeEach(async () => {
    await global.emptyDatabase()();
    await setupDatabase();
  });
  afterEach(global.emptyDatabase());

  it('passes when migrated automations are valid', async () => {
    await addCategory('cat1', 'Rent', '#template schedule Rent');
    await migrateNoteTemplates();

    expect(await app.handlers['budget/check-templates']()).toEqual({
      type: 'message',
      message: 'templates-check-passed',
    });
  });

  it('reports a deleted schedule and template lines left in the notes of an automations category', async () => {
    await addCategory('cat1', 'Rent', '#template schedule Rent');
    await migrateNoteTemplates();
    db.runQuery(`UPDATE schedules SET tombstone = 1`);
    await setNote('cat1', 'Reminder\n#template 20');

    const result = await app.handlers['budget/check-templates']();

    expect(result.message).toBe('template-errors');
    expect(result.pre).toBe(
      [
        'Rent: #template 20\nThis line is ignored because the category uses automations',
        'Rent: Schedule Rent does not exist',
      ].join('\n\n'),
    );
  });
});

describe('unmigrateCategoryAutomations', () => {
  beforeEach(async () => {
    await global.emptyDatabase()();
    await setupDatabase();
  });
  afterEach(global.emptyDatabase());

  it('runs the category from its notes again and keeps it out of later migrations', async () => {
    const note =
      'Food budget\n#template-2 50\n#template 120 by 2030-06 repeat every 1 months\n#cleanup sink';
    await addCategory('cat1', 'Groceries', note);
    const [{ templates: original }] = await getCategoriesWithTemplates();

    await migrateNoteTemplates();
    const { errors } = await unmigrateCategoryAutomations({
      categoryId: 'cat1',
      note,
    });

    expect(errors).toEqual([]);
    const stored = await readCategory('cat1');
    expect(stored.settings).toEqual({ source: 'notes', autoMigrate: false });
    expect(stored.note).toBe(note);
    expect(stored.templates).toEqual(original);
    expect(stored.cleanup).toEqual([
      { role: 'sink', groupId: null, weight: 1 },
    ]);
    expect(await migrateNoteTemplates()).toEqual({ migrated: [], skipped: [] });
  });

  it('writes nothing when the text has a line that cannot be read', async () => {
    await addCategory('cat1', 'Groceries', '#template 50');
    await migrateNoteTemplates();
    const before = await readCategory('cat1');

    const { errors } = await unmigrateCategoryAutomations({
      categoryId: 'cat1',
      note: '#template nonsense',
    });

    expect(errors).toEqual(['#template nonsense']);
    expect(await readCategory('cat1')).toEqual(before);
  });
});
