import type { Template } from '#types/models/templates';

import { isTemplateExpired, normalizeTemplates } from './templates';

describe('isTemplateExpired', () => {
  const by: Template = {
    type: 'by',
    amount: 100,
    month: '2026-10',
    directive: 'template',
    priority: 1,
  };

  it('expires a one-off `by` target after its month', () => {
    expect(isTemplateExpired(by, '2026-11')).toBe(true);
  });

  it('expires a one-off `spend` target after its month', () => {
    expect(
      isTemplateExpired(
        { ...by, type: 'spend', from: '2026-09' } satisfies Template,
        '2026-11',
      ),
    ).toBe(true);
  });

  it('keeps a target in or before its month', () => {
    expect(isTemplateExpired(by, '2026-10')).toBe(false);
    expect(isTemplateExpired(by, '2026-09')).toBe(false);
  });

  it('never expires a repeating target', () => {
    expect(isTemplateExpired({ ...by, repeat: 6 }, '2027-11')).toBe(false);
    expect(isTemplateExpired({ ...by, annual: true }, '2027-11')).toBe(false);
  });

  it('never expires other template types', () => {
    expect(
      isTemplateExpired(
        {
          type: 'periodic',
          amount: 100,
          period: { period: 'month', amount: 1 },
          starting: '2026-01-01',
          directive: 'template',
          priority: 1,
        },
        '2027-11',
      ),
    ).toBe(false);
  });
});

describe('normalizeTemplates', () => {
  const lookups = {
    schedules: [
      { id: 'sched-1', name: 'Rent' },
      { id: 'sched-2', name: 'Gym' },
      { id: 'sched-3', name: 'Gym' },
    ],
    incomeCategories: [{ id: 'income-1', name: 'Salary' }],
  };

  it('turns a monthly amount into a monthly automation with no start date', () => {
    const { templates, unresolved } = normalizeTemplates(
      [
        {
          type: 'simple',
          monthly: 50,
          directive: 'template',
          priority: 2,
          description: 'Food',
        },
      ],
      lookups,
    );

    expect(unresolved).toEqual([]);
    expect(templates).toEqual([
      {
        type: 'periodic',
        amount: 50,
        period: { period: 'month', amount: 1 },
        starting: '',
        directive: 'template',
        priority: 2,
        description: 'Food',
      },
    ]);
  });

  it('turns a limit with no amount into a balance cap and a refill', () => {
    const { templates } = normalizeTemplates(
      [
        {
          type: 'simple',
          limit: { amount: 200, hold: true, period: 'monthly' },
          directive: 'template',
          priority: 1,
        },
      ],
      lookups,
    );

    expect(templates).toEqual([
      {
        type: 'limit',
        amount: 200,
        hold: true,
        period: 'monthly',
        directive: 'template',
        priority: null,
      },
      { type: 'refill', directive: 'template', priority: 1 },
    ]);
  });

  it('moves a limit off a repeating amount into its own balance cap', () => {
    const { templates } = normalizeTemplates(
      [
        {
          type: 'periodic',
          amount: 10,
          period: { period: 'week', amount: 1 },
          starting: '2026-01-05',
          limit: { amount: 80, hold: false, period: 'monthly' },
          directive: 'template',
          priority: 0,
        },
      ],
      lookups,
    );

    expect(templates.map(template => template.type)).toEqual([
      'periodic',
      'limit',
    ]);
    expect(templates[0]).not.toHaveProperty('limit');
  });

  it('replaces schedule and income category names with ids', () => {
    const { templates, unresolved } = normalizeTemplates(
      [
        {
          type: 'schedule',
          name: 'Rent',
          directive: 'template',
          priority: 0,
        },
        {
          type: 'percentage',
          percent: 10,
          previous: false,
          category: 'salary',
          directive: 'template',
          priority: 0,
        },
        {
          type: 'percentage',
          percent: 5,
          previous: false,
          category: 'all income',
          directive: 'template',
          priority: 0,
        },
      ],
      lookups,
    );

    expect(unresolved).toEqual([]);
    expect(templates).toMatchObject([
      { type: 'schedule', scheduleId: 'sched-1', name: 'Rent' },
      { type: 'percentage', category: 'income-1' },
      { type: 'percentage', category: 'all income' },
    ]);
  });

  it('reports names that match nothing or more than one thing', () => {
    const missing: Template = {
      type: 'schedule',
      name: 'Electricity',
      directive: 'template',
      priority: 0,
    };
    const ambiguous: Template = {
      type: 'schedule',
      name: 'Gym',
      directive: 'template',
      priority: 0,
    };
    const unknownIncome: Template = {
      type: 'percentage',
      percent: 10,
      previous: false,
      category: 'Bonus',
      directive: 'template',
      priority: 0,
    };

    const { templates, unresolved } = normalizeTemplates(
      [missing, ambiguous, unknownIncome],
      lookups,
    );

    expect(unresolved).toEqual([missing, ambiguous, unknownIncome]);
    expect(templates).toEqual([missing, ambiguous, unknownIncome]);
  });
});
