import { vi } from 'vitest';

import * as db from '#server/db';
import type { CleanupTemplate } from '#types/models/cleanup-templates';

import * as actions from './actions';
import { cleanupTemplate } from './cleanup-template';

vi.mock('./actions', () => ({
  getSheetBoolean: vi.fn(async () => false),
  getSheetValue: vi.fn(),
  setBudget: vi.fn(),
  setGoal: vi.fn(),
}));

vi.mock('#server/db', () => ({
  all: vi.fn(),
  first: vi.fn(),
}));

const MONTH = '2026-08';
const GROUP_ID = 'pool-1';

type TestCategory = {
  id: string;
  name: string;
  cleanup_def: CleanupTemplate[];
};

function setup({
  categories,
  sheetValues,
}: {
  categories: TestCategory[];
  sheetValues: Record<string, number>;
}) {
  const sheet = { ...sheetValues };
  vi.mocked(db.all).mockImplementation(async (sql: string) => {
    if (sql.includes('cleanup_groups')) {
      return [{ id: GROUP_ID, name: 'Something' }];
    }
    return categories.map(c => ({
      id: c.id,
      name: c.name,
      is_income: 0,
      cleanup_def: JSON.stringify(c.cleanup_def),
    }));
  });
  // No carryover rows, so overspending never rolls over in these tests.
  vi.mocked(db.first).mockResolvedValue(null);
  vi.mocked(actions.getSheetValue).mockImplementation(
    async (_sheet: string, key: string) => sheet[key] ?? 0,
  );
  vi.mocked(actions.setBudget).mockImplementation(
    async ({ category, amount }) => {
      const change = Number(amount) - (sheet[`budget-${category}`] ?? 0);
      sheet[`budget-${category}`] = Number(amount);
      sheet[`leftover-${category}`] =
        (sheet[`leftover-${category}`] ?? 0) + change;
      sheet['to-budget'] = (sheet['to-budget'] ?? 0) - change;
    },
  );
}

function budgetedFor(categoryId: string) {
  return vi
    .mocked(actions.setBudget)
    .mock.calls.map(([args]) => args)
    .filter(args => args.category === categoryId);
}

describe('cleanupTemplate - named pool sources', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('does not drain a source whose balance is negative', async () => {
    setup({
      categories: [
        {
          id: 'cat-1',
          name: 'Category 1',
          cleanup_def: [{ role: 'sink', groupId: GROUP_ID, weight: 1 }],
        },
        {
          id: 'cat-2',
          name: 'Category 2',
          cleanup_def: [{ role: 'source', groupId: GROUP_ID }],
        },
      ],
      sheetValues: {
        'leftover-cat-1': -1500,
        'budget-cat-1': 6000,
        // Category 2 overspent, so it has nothing to send to the pool.
        'leftover-cat-2': -1000,
        'budget-cat-2': 5000,
        'to-budget': 0,
      },
    });

    await cleanupTemplate({ month: MONTH });

    // Draining the source budgets `budgeted - balance`, which for a negative
    // balance credits the category instead of taking from it (5000 - -1000).
    expect(budgetedFor('cat-2')).not.toContainEqual(
      expect.objectContaining({ amount: 6000 }),
    );
  });

  test('warns that the overspent source has no available funds', async () => {
    setup({
      categories: [
        {
          id: 'cat-1',
          name: 'Category 1',
          cleanup_def: [{ role: 'sink', groupId: GROUP_ID, weight: 1 }],
        },
        {
          id: 'cat-2',
          name: 'Category 2',
          cleanup_def: [{ role: 'source', groupId: GROUP_ID }],
        },
      ],
      sheetValues: {
        'leftover-cat-1': -1500,
        'budget-cat-1': 6000,
        'leftover-cat-2': -1000,
        'budget-cat-2': 5000,
        'to-budget': 0,
      },
    });

    const result = await cleanupTemplate({ month: MONTH });

    expect(result.message).toBe('cleanup-no-funds');
    expect(result.pre ?? '').toContain(
      'Category 2 does not have available funds.',
    );
  });

  test('still drains a source that has positive leftover funds', async () => {
    setup({
      categories: [
        {
          id: 'cat-1',
          name: 'Category 1',
          cleanup_def: [{ role: 'sink', groupId: GROUP_ID, weight: 1 }],
        },
        {
          id: 'cat-2',
          name: 'Category 2',
          cleanup_def: [{ role: 'source', groupId: GROUP_ID }],
        },
      ],
      sheetValues: {
        'leftover-cat-1': 0,
        'budget-cat-1': 6000,
        'leftover-cat-2': 1000,
        'budget-cat-2': 5000,
        'to-budget': 0,
      },
    });

    const result = await cleanupTemplate({ month: MONTH });

    // The source gives up its leftover: 5000 - 1000.
    expect(budgetedFor('cat-2')).toContainEqual(
      expect.objectContaining({ amount: 4000 }),
    );
    expect(result.pre ?? '').not.toContain(
      'Category 2 does not have available funds.',
    );
  });
});

describe('cleanupTemplate - sink distribution rounding', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  function groupSinks(sourceLeftover: number) {
    setup({
      categories: [
        {
          id: 'source',
          name: 'Source',
          cleanup_def: [
            { role: 'source', groupId: GROUP_ID },
          ] satisfies CleanupTemplate[],
        },
        ...['sink-1', 'sink-2', 'sink-3'].map(id => ({
          id,
          name: id,
          cleanup_def: [
            { role: 'sink', groupId: GROUP_ID, weight: 1 },
          ] satisfies CleanupTemplate[],
        })),
      ],
      sheetValues: {
        'leftover-source': sourceLeftover,
        'budget-source': sourceLeftover,
        'leftover-sink-1': 0,
        'budget-sink-1': 0,
        'leftover-sink-2': 0,
        'budget-sink-2': 0,
        'leftover-sink-3': 0,
        'budget-sink-3': 0,
        'to-budget': 0,
      },
    });
  }

  function sinkAmounts(): number[] {
    return ['sink-1', 'sink-2', 'sink-3'].map(id => {
      const amount = budgetedFor(id)[0]?.amount;
      return typeof amount === 'number' ? amount : 0;
    });
  }

  test('group sinks never receive more than the available amount', async () => {
    // 2 cents split three ways: rounding each share independently
    // gives round(2 / 3) = 1 to every sink, allocating 3 in total.
    groupSinks(2);

    await cleanupTemplate({ month: MONTH });

    expect(sinkAmounts()).toEqual([1, 1, 0]);
    expect(sinkAmounts().reduce((sum, amount) => sum + amount, 0)).toBe(2);
  });

  test('group sinks receive the full available amount', async () => {
    // 1 cent split three ways: rounding each share independently
    // gives round(1 / 3) = 0 to every sink, leaving the cent behind.
    groupSinks(1);

    await cleanupTemplate({ month: MONTH });

    expect(sinkAmounts().reduce((sum, amount) => sum + amount, 0)).toBe(1);
  });

  test('group sink shares sum to the available amount for larger amounts', async () => {
    groupSinks(100);

    await cleanupTemplate({ month: MONTH });

    expect(sinkAmounts()).toEqual([34, 33, 33]);
  });

  test('group sinks receive nothing when no funds are available', async () => {
    groupSinks(0);

    await cleanupTemplate({ month: MONTH });

    expect(sinkAmounts()).toEqual([0, 0, 0]);
  });

  test('global sinks never receive more than To Budget', async () => {
    setup({
      categories: ['sink-1', 'sink-2', 'sink-3'].map(id => ({
        id,
        name: id,
        cleanup_def: [
          { role: 'sink', groupId: null, weight: 1 },
        ] satisfies CleanupTemplate[],
      })),
      sheetValues: {
        'leftover-sink-1': 0,
        'budget-sink-1': 0,
        'leftover-sink-2': 0,
        'budget-sink-2': 0,
        'leftover-sink-3': 0,
        'budget-sink-3': 0,
        'to-budget': 2,
      },
    });

    await cleanupTemplate({ month: MONTH });

    expect(sinkAmounts().reduce((sum, amount) => sum + amount, 0)).toBe(2);
  });
});

describe('cleanupTemplate - negative To Budget', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('does not budget a negative amount to cover overspending', async () => {
    setup({
      categories: [{ id: 'bills', name: 'Bills', cleanup_def: [] }],
      sheetValues: {
        'leftover-bills': -300000,
        'budget-bills': 100000,
        // Last month's overspending was larger than this month's income.
        'to-budget': -8873,
      },
    });

    await cleanupTemplate({ month: MONTH });

    expect(budgetedFor('bills')).toEqual([]);
  });

  test('does not take money from sinks', async () => {
    setup({
      categories: [
        {
          id: 'vacation',
          name: 'Vacation',
          cleanup_def: [{ role: 'sink', groupId: null, weight: 1 }],
        },
      ],
      sheetValues: {
        'leftover-vacation': 0,
        'budget-vacation': 50000,
        'to-budget': -8873,
      },
    });

    await cleanupTemplate({ month: MONTH });

    expect(budgetedFor('vacation')).toEqual([]);
  });

  test('still covers part of the overspending when To Budget is positive but short', async () => {
    setup({
      categories: [{ id: 'bills', name: 'Bills', cleanup_def: [] }],
      sheetValues: {
        'leftover-bills': -300000,
        'budget-bills': 100000,
        'to-budget': 50000,
      },
    });

    await cleanupTemplate({ month: MONTH });

    expect(budgetedFor('bills')).toEqual([
      expect.objectContaining({ amount: 150000 }),
    ]);
  });
});

describe('cleanupTemplate - result message', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test.each<{
    scenario: string;
    cleanupDefs: Record<string, CleanupTemplate[]>;
    sheetValues: Record<string, number>;
    expected: { message: string; count?: number };
  }>([
    {
      scenario: 'To Budget covers overspending without any cleanup automations',
      cleanupDefs: { bills: [], food: [], fun: [] },
      sheetValues: {
        'leftover-bills': -300,
        'leftover-food': -200,
        'leftover-fun': 50,
        'to-budget': 1000,
      },
      expected: { message: 'cleanup-budgets-updated', count: 2 },
    },
    {
      scenario: 'To Budget fills a sink without a source',
      cleanupDefs: { savings: [{ role: 'sink', groupId: null, weight: 1 }] },
      sheetValues: { 'to-budget': 1000 },
      expected: { message: 'cleanup-budgets-updated', count: 1 },
    },
    {
      scenario: 'a named pool moves funds between its categories',
      cleanupDefs: {
        bills: [{ role: 'source', groupId: GROUP_ID }],
        savings: [{ role: 'sink', groupId: GROUP_ID, weight: 1 }],
      },
      sheetValues: { 'budget-bills': 500, 'leftover-bills': 500 },
      expected: { message: 'cleanup-budgets-updated', count: 2 },
    },
    {
      scenario: 'overspending uses up everything a source returned',
      cleanupDefs: { bills: [{ role: 'source', groupId: null }], food: [] },
      sheetValues: {
        'budget-bills': 500,
        'leftover-bills': 500,
        'leftover-food': -500,
      },
      expected: { message: 'cleanup-budgets-updated', count: 2 },
    },
    {
      scenario: 'no category needs funds',
      cleanupDefs: { bills: [] },
      sheetValues: { 'to-budget': 1000 },
      expected: { message: 'cleanup-up-to-date' },
    },
  ])('$scenario', async ({ cleanupDefs, sheetValues, expected }) => {
    setup({
      categories: Object.entries(cleanupDefs).map(([id, cleanup_def]) => ({
        id,
        name: id,
        cleanup_def,
      })),
      sheetValues,
    });

    const result = await cleanupTemplate({ month: MONTH });

    expect(result).toEqual({ type: 'message', ...expected });
  });
});
