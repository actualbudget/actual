import * as db from '#server/db';
import type { Template } from '#types/models/templates';

import { parse } from './goal-template.pegjs';
import {
  getActiveSchedules,
  getAutomationCategoriesWithNotes,
  getCategoriesWithTemplateNotes,
  resetCategoryGoalDefsWithNoTemplates,
} from './statements';
import type { CategoryWithTemplateNote } from './statements';
import {
  checkNoteTemplates,
  storeNoteTemplates,
  unparse,
} from './template-notes';

vi.mock('#server/db');
vi.mock('./statements');

function mockGetTemplateNotesForCategories(
  templateNotes: CategoryWithTemplateNote[],
) {
  vi.mocked(getCategoriesWithTemplateNotes).mockResolvedValue(templateNotes);
}

function mockGetActiveSchedules(schedules: db.DbSchedule[]) {
  vi.mocked(getActiveSchedules).mockResolvedValue(schedules);
}

function mockDbUpdate() {
  vi.mocked(db.updateWithSchema).mockResolvedValue(undefined);
}

describe('storeNoteTemplates', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(db.all).mockResolvedValue([]);
  });

  const testCases = [
    {
      description: 'Stores templates for categories with valid template notes',
      mockTemplateNotes: [
        {
          id: 'cat1',
          name: 'Category 1',
          note: '#template 10',
        },
      ],
      expectedTemplates: [
        {
          type: 'simple',
          monthly: 10,
          limit: null,
          priority: 0,
          directive: 'template',
        },
      ],
    },
    {
      description:
        'Stores negative templates for categories with valid template notes',
      mockTemplateNotes: [
        {
          id: 'cat1',
          name: 'Category 1',
          note: '#template -103.23',
        },
      ],
      expectedTemplates: [
        {
          type: 'simple',
          monthly: -103.23,
          limit: null,
          priority: 0,
          directive: 'template',
        },
      ],
    },
    {
      description:
        'Stores template when prefix is used with valid template notes',
      mockTemplateNotes: [
        {
          id: 'cat1',
          name: 'Category 1',
          note: 'test: #template 12',
        },
      ],
      expectedTemplates: [
        {
          type: 'simple',
          monthly: 12,
          limit: null,
          priority: 0,
          directive: 'template',
        },
      ],
    },
    {
      description:
        'Stores templates for categories with valid goal directive template notes',
      mockTemplateNotes: [
        {
          id: 'cat1',
          name: 'Category 1',
          note: '#goal 10',
        },
      ],
      expectedTemplates: [
        {
          type: 'goal',
          amount: 10,
          priority: null,
          directive: 'goal',
        },
      ],
    },
    {
      description: 'Does not store empty template notes',
      mockTemplateNotes: [{ id: 'cat1', name: 'Category 1', note: '' }],
      expectedTemplates: [],
    },
    {
      description: 'Does not store non template notes',
      mockTemplateNotes: [
        { id: 'cat1', name: 'Category 1', note: 'Not a template note' },
      ],
      expectedTemplates: [],
    },
    {
      description: 'Captures a description above a template',
      mockTemplateNotes: [
        {
          id: 'cat1',
          name: 'Category 1',
          note: 'Car insurance\n#template 10',
        },
      ],
      expectedTemplates: [
        {
          type: 'simple',
          monthly: 10,
          limit: null,
          priority: 0,
          directive: 'template',
          description: 'Car insurance',
        },
      ],
    },
    {
      description: 'Captures a multi-line description above a template',
      mockTemplateNotes: [
        {
          id: 'cat1',
          name: 'Category 1',
          note: 'Line one\nLine two\n#template 10',
        },
      ],
      expectedTemplates: [
        {
          type: 'simple',
          monthly: 10,
          limit: null,
          priority: 0,
          directive: 'template',
          description: 'Line one\nLine two',
        },
      ],
    },
    {
      description: 'Ignores prose separated from the template by a blank line',
      mockTemplateNotes: [
        {
          id: 'cat1',
          name: 'Category 1',
          note: 'Just a note\n\n#template 10',
        },
      ],
      expectedTemplates: [
        {
          type: 'simple',
          monthly: 10,
          limit: null,
          priority: 0,
          directive: 'template',
        },
      ],
    },
    {
      description: 'Only attaches a description to the template directly below',
      mockTemplateNotes: [
        {
          id: 'cat1',
          name: 'Category 1',
          note: 'Groceries\n#template 10\n#template-2 20',
        },
      ],
      expectedTemplates: [
        {
          type: 'simple',
          monthly: 10,
          limit: null,
          priority: 0,
          directive: 'template',
          description: 'Groceries',
        },
        {
          type: 'simple',
          monthly: 20,
          limit: null,
          priority: 2,
          directive: 'template',
        },
      ],
    },
  ];

  it.each(testCases)(
    '$description',
    async ({ mockTemplateNotes, expectedTemplates }) => {
      // Given
      mockGetTemplateNotesForCategories(mockTemplateNotes);
      mockDbUpdate();

      // When
      await storeNoteTemplates();

      // Then
      if (expectedTemplates.length === 0) {
        expect(db.updateWithSchema).not.toHaveBeenCalled();
        expect(resetCategoryGoalDefsWithNoTemplates).toHaveBeenCalled();
        return;
      }

      mockTemplateNotes.forEach(({ id }) => {
        expect(db.updateWithSchema).toHaveBeenCalledWith('categories', {
          id,
          goal_def: JSON.stringify(expectedTemplates),
        });
      });
      expect(resetCategoryGoalDefsWithNoTemplates).toHaveBeenCalled();
    },
  );
});

describe('checkTemplates', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const testCases = [
    {
      description: 'Returns success message when templates pass',
      mockTemplateNotes: [
        {
          id: 'cat1',
          name: 'Category 1',
          note: '#template 10',
        },
        {
          id: 'cat1',
          name: 'Category 1',
          note: '#template schedule Mock Schedule 1',
        },
      ],
      mockSchedules: mockSchedules(),
      expected: {
        type: 'message',
        message: 'templates-check-passed',
      },
    },
    {
      description: 'Skips notes that are not templates',
      mockTemplateNotes: [
        {
          id: 'cat1',
          name: 'Category 1',
          note: 'Not a template note',
        },
      ],
      mockSchedules: mockSchedules(),
      expected: {
        type: 'message',
        message: 'templates-check-passed',
      },
    },
    {
      description: 'Returns errors for templates with parsing errors',
      mockTemplateNotes: [
        {
          id: 'cat1',
          name: 'Category 1',
          note: '#template broken template',
        },
      ],
      mockSchedules: mockSchedules(),
      expected: {
        sticky: true,
        message: 'template-errors',
        pre: 'Category 1: #template broken template',
      },
    },
    {
      description: 'Returns errors for non-existent schedules',
      mockTemplateNotes: [
        {
          id: 'cat1',
          name: 'Category 1',
          note: '#template schedule Non-existent Schedule',
        },
      ],
      mockSchedules: mockSchedules(),
      expected: {
        sticky: true,
        message: 'template-errors',
        pre: 'Category 1: Schedule "Non-existent Schedule" does not exist',
      },
    },
    {
      description: 'Returns errors for invalid increase schedule adjustments',
      mockTemplateNotes: [
        {
          id: 'cat1',
          name: 'Category 1',
          note: '#template schedule Mock Schedule 1 [increase 1001%]',
        },
      ],
      mockSchedules: mockSchedules(),
      expected: {
        sticky: true,
        message: 'template-errors',
        pre: 'Category 1: #template schedule Mock Schedule 1 [increase 1001%]\nError: Invalid adjustment percentage (1001%). Must be between -100% and 1000%',
      },
    },
    {
      description: 'Returns errors for invalid decrease schedule adjustments',
      mockTemplateNotes: [
        {
          id: 'cat1',
          name: 'Category 1',
          note: '#template schedule Mock Schedule 1 [decrease 101%]',
        },
      ],
      mockSchedules: mockSchedules(),
      expected: {
        sticky: true,
        message: 'template-errors',
        pre: 'Category 1: #template schedule Mock Schedule 1 [decrease 101%]\nError: Invalid adjustment percentage (-101%). Must be between -100% and 1000%',
      },
    },
  ];

  it.each(testCases)(
    '$description',
    async ({ mockTemplateNotes, mockSchedules, expected }) => {
      // Given
      mockGetTemplateNotesForCategories(mockTemplateNotes);
      mockGetActiveSchedules(mockSchedules);
      vi.mocked(getAutomationCategoriesWithNotes).mockResolvedValue([]);

      // When
      const result = await checkNoteTemplates();

      // Then
      expect(result.join('\n\n')).toEqual(expected.pre ?? '');
    },
  );
});

function mockSchedules(): db.DbSchedule[] {
  return [
    {
      id: 'mock-schedule-1',
      rule: 'mock-rule',
      active: 1,
      completed: 0,
      posts_transaction: 0,
      tombstone: 0,
      name: 'Mock Schedule 1',
      custom_upcoming_length: null,
      sort_order: 0,
    },
    {
      id: 'mock-schedule-2',
      rule: 'mock-rule',
      active: 1,
      completed: 0,
      posts_transaction: 0,
      tombstone: 0,
      name: 'Mock Schedule 2',
      custom_upcoming_length: null,
      sort_order: 0,
    },
  ];
}

describe('unparse/parse round-trip', () => {
  const cases: string[] = [
    // simple
    '#template 10',
    '#template up to 50',
    '#template up to 25 per day hold',
    '#template up to 100 per week starting 2025-01-01',
    '#template-2 123.45',
    // schedule
    '#template schedule Rent',
    '#template schedule full Mortgage',
    '#template schedule Netflix [increase 10%]',
    '#template schedule full Groceries [decrease 5%]',
    // percentage
    '#template 50% of Utilities',
    '#template 75% of previous Dining Out',
    // periodic
    '#template 200 repeat every 2 months starting 2025-06-01',
    '#template 300 repeat every week starting 2025-01-07',
    '#template 400 repeat every year starting 2025-01-01 up to 50',
    '#template 100 repeat every 1 months starting 2026-04-01',
    // by / spend
    '#template 500 by 2025-12',
    '#template 600 by 2025-11 repeat every month',
    '#template 700 by 2025-10 repeat every 2 months',
    '#template 800 by 2025-09 repeat every year',
    '#template 900 by 2025-08 repeat every 3 years',
    '#template 1000 by 2025-07 spend from 2025-01 repeat every month',
    '#template 1100 by 2025-06 spend from 2025-02 repeat every 2 months',
    // remainder
    '#template remainder',
    '#template remainder 2',
    '#template remainder 3 up to 10',
    // average
    '#template average 6 months',
    '#template-5 average 12 months',
    '#template-2 average 4 weeks on friday [increase 10%]',
    // copy
    '#template copy from 3 months ago',
    '#template copy from 6 months ago',
    // goal
    '#goal 1234',
  ];

  it.each(cases)('round-trips: %s', async original => {
    const parsed: Template = parse(original);
    const serialized = await unparse([parsed]);
    const reparsed: Template = parse(serialized);

    expect(parsed).toEqual(reparsed);
  });
});

describe('negative amounts', () => {
  it.each([
    '#template -100 by 2026-12',
    '#template -100 by 2026-12 repeat every month',
    '#template -100 by 2026-12 spend from 2026-10',
  ])('rejects a negative `by` or `spend` target: %s', line => {
    expect(() => parse(line)).toThrow();
  });

  it('still allows a negative periodic template', () => {
    expect(
      parse('#template -100 repeat every 2 months starting 2026-01-01'),
    ).toMatchObject({ type: 'periodic', amount: -100 });
  });
});

describe('unparse automations made in the editor', () => {
  it('keeps a monthly repeat on a `by` target', async () => {
    const template: Template = {
      type: 'by',
      amount: 120,
      month: '2030-06',
      annual: false,
      repeat: 1,
      directive: 'template',
      priority: 0,
    };

    const serialized = await unparse([template]);

    expect(serialized).toBe('#template 120 by 2030-06 repeat every 1 months');
    expect(parse(serialized)).toMatchObject({ annual: false, repeat: 1 });
  });

  it('writes a monthly amount with no start date as a plain amount', async () => {
    const serialized = await unparse([
      {
        type: 'periodic',
        amount: 50,
        period: { period: 'month', amount: 1 },
        starting: '',
        directive: 'template',
        priority: 2,
      },
    ]);

    expect(serialized).toBe('#template-2 50');
  });
});

describe('unparse limit templates', () => {
  it('serializes refill limits to notes syntax', async () => {
    const serialized = await unparse([
      {
        type: 'limit',
        amount: 150,
        hold: false,
        period: 'monthly',
        directive: 'template',
        priority: null,
      },
      {
        type: 'refill',
        directive: 'template',
        priority: 2,
      },
    ]);

    expect(serialized).toBe('#template-2 up to 150');
  });

  it('serializes non-refill limits with a zero base amount', async () => {
    const serialized = await unparse([
      {
        type: 'limit',
        amount: 200,
        hold: false,
        period: 'monthly',
        directive: 'template',
        priority: null,
      },
    ]);

    expect(serialized).toBe('#template 0 up to 200');
  });
});

describe('unparse descriptions', () => {
  it('writes a description above the template line', async () => {
    const serialized = await unparse([
      {
        type: 'simple',
        monthly: 10,
        priority: 0,
        directive: 'template',
        description: 'Car insurance',
      },
    ]);

    expect(serialized).toBe('Car insurance\n#template 10');
  });

  it('writes a multi-line description', async () => {
    const serialized = await unparse([
      {
        type: 'goal',
        amount: 100,
        directive: 'goal',
        description: 'Rainy day fund\nfor emergencies',
      },
    ]);

    expect(serialized).toBe('Rainy day fund\nfor emergencies\n#goal 100');
  });

  it('drops blank lines so the note stays re-parseable', async () => {
    const serialized = await unparse([
      {
        type: 'simple',
        monthly: 10,
        priority: 0,
        directive: 'template',
        description: 'first\n\nsecond',
      },
    ]);

    expect(serialized).toBe('first\nsecond\n#template 10');
  });
});

describe('periodic template intervals', () => {
  it.each(['days', 'weeks', 'months', 'years'])(
    'rejects a zero-%s interval in legacy notes',
    unit => {
      expect(() =>
        parse(`#template 100 repeat every 0 ${unit} starting 2026-09-01`),
      ).toThrow();
    },
  );
  it.each(['days', 'weeks', 'months', 'years'])(
    'continues to parse positive %s intervals',
    unit => {
      expect(
        parse(`#template 100 repeat every 2 ${unit} starting 2026-09-01`),
      ).toMatchObject({
        type: 'periodic',
        period: { amount: 2 },
      });
    },
  );
  it.each(['002', '000'])('rejects an interval with leading zeroes (%s)', n => {
    expect(() =>
      parse(`#template 100 repeat every ${n} days starting 2026-09-01`),
    ).toThrow();
  });
});
