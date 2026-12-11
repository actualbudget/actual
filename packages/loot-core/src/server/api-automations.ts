import { getRecordedAmountPrecision } from '#server/util/currency';
import * as monthUtils from '#shared/months';
import { amountToInteger, integerToAmount } from '#shared/util';
import type { CleanupTemplate } from '#types/models/cleanup-templates';
import type { Template, Weekday } from '#types/models/templates';

import { APIError } from './errors';

type Described = { description?: string };
type Prioritised = Described & { priority?: number };
type Adjusted = { adjustment?: number; adjustmentType?: 'percent' | 'fixed' };

export type APIAutomation =
  | (Prioritised & {
      type: 'periodic';
      amount: number;
      period: { period: 'day' | 'week' | 'month' | 'year'; amount: number };
      starting?: string;
    })
  | (Prioritised & {
      type: 'by';
      amount: number;
      month: string;
      annual?: boolean;
      repeat?: number;
    })
  | (Prioritised & {
      type: 'spend';
      amount: number;
      month: string;
      from: string;
      annual?: boolean;
      repeat?: number;
    })
  | (Prioritised &
      Adjusted & {
        type: 'schedule';
        scheduleId?: string;
        name?: string;
        full?: boolean;
      })
  | (Prioritised & Adjusted & { type: 'average'; numMonths: number })
  | (Prioritised &
      Adjusted & { type: 'weeklyAverage'; numWeeks: number; weekday: Weekday })
  | (Prioritised & { type: 'copy'; lookBack: number })
  | (Prioritised & {
      type: 'percentage';
      percent: number;
      category: string;
      previous?: boolean;
    })
  | (Prioritised & { type: 'refill' })
  | (Described & { type: 'remainder'; weight?: number })
  | (Described & {
      type: 'limit';
      amount: number;
      period: 'daily' | 'weekly' | 'monthly';
      hold?: boolean;
      start?: string;
    })
  | (Described & { type: 'goal'; amount: number });

export type APICategoryCleanup =
  | { role: 'source'; groupId?: string | null }
  | { role: 'sink'; groupId?: string | null; weight?: number }
  | { role: 'overspend'; groupId: string };

export type APICleanupGroup = { id: string; name: string };

const WEEKDAYS: readonly Weekday[] = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];

type Input = Record<string, unknown>;

function isRecord(value: unknown): value is Input {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function fail(debug: string, index: number, message: string): never {
  throw APIError(`${debug}: automation ${index + 1} ${message}`);
}

function createReader(debug: string, index: number, input: Input) {
  function integer(
    field: string,
    { min, max }: { min?: number; max?: number } = {},
  ): number {
    const value = input[field];
    if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
      fail(debug, index, `needs an integer "${field}"`);
    }
    if (min != null && value < min) {
      fail(debug, index, `needs "${field}" of at least ${min}`);
    }
    if (max != null && value > max) {
      fail(debug, index, `needs "${field}" of at most ${max}`);
    }
    return value;
  }

  function optionalInteger(
    field: string,
    options?: { min?: number; max?: number },
  ): number | undefined {
    return input[field] == null ? undefined : integer(field, options);
  }

  function optionalBoolean(field: string): boolean | undefined {
    const value = input[field];
    if (value == null) {
      return undefined;
    }
    if (typeof value !== 'boolean') {
      fail(debug, index, `needs a boolean "${field}"`);
    }
    return value;
  }

  function text(field: string): string {
    const value = input[field];
    if (typeof value !== 'string' || value === '') {
      fail(debug, index, `needs a "${field}"`);
    }
    return value;
  }

  function oneOf<Option extends string>(
    field: string,
    options: readonly Option[],
  ): Option {
    const value = input[field];
    const match = options.find(option => option === value);
    if (match == null) {
      fail(debug, index, `needs "${field}" to be one of ${options.join(', ')}`);
    }
    return match;
  }

  function month(field: string): string {
    const value = input[field];
    if (typeof value !== 'string' || !monthUtils.isValidYearMonth(value)) {
      fail(debug, index, `needs "${field}" as YYYY-MM`);
    }
    return value;
  }

  function optionalDay(field: string): string | undefined {
    const value = input[field];
    if (value == null || value === '') {
      return undefined;
    }
    if (typeof value !== 'string' || !monthUtils.isValidYearMonthDay(value)) {
      fail(debug, index, `needs "${field}" as YYYY-MM-DD`);
    }
    return value;
  }

  function description(): { description?: string } {
    const value = input.description;
    if (value == null || value === '') {
      return {};
    }
    if (typeof value !== 'string') {
      fail(debug, index, 'needs a text "description"');
    }
    return { description: value };
  }

  function adjustment(): Adjusted {
    const adjustmentType =
      input.adjustmentType == null
        ? undefined
        : oneOf('adjustmentType', ['percent', 'fixed'] as const);
    const value = input.adjustment;
    if (value == null || adjustmentType == null) {
      if (value != null || adjustmentType != null) {
        fail(debug, index, 'needs both "adjustment" and "adjustmentType"');
      }
      return {};
    }
    if (adjustmentType === 'fixed') {
      return {
        adjustment: integerToAmount(
          integer('adjustment'),
          getRecordedAmountPrecision(),
        ),
        adjustmentType,
      };
    }
    if (
      typeof value !== 'number' ||
      !Number.isFinite(value) ||
      value <= -100 ||
      value > 1000
    ) {
      fail(
        debug,
        index,
        'needs a percent "adjustment" above -100 and up to 1000',
      );
    }
    return { adjustment: value, adjustmentType };
  }

  function repeat(): { annual?: boolean; repeat?: number } {
    const annual = optionalBoolean('annual') ?? false;
    const count = optionalInteger('repeat', { min: 1 });
    if (count == null && !annual) {
      return {};
    }
    return { annual, repeat: count ?? 1 };
  }

  return {
    integer,
    optionalInteger,
    optionalBoolean,
    text,
    oneOf,
    month,
    optionalDay,
    description,
    adjustment,
    repeat,
  };
}

function toInternal(debug: string, index: number, value: unknown): Template {
  if (!isRecord(value)) {
    fail(debug, index, 'must be an object');
  }
  const read = createReader(debug, index, value);
  const prioritised = {
    directive: 'template' as const,
    priority:
      read.optionalInteger('priority', { min: 0, max: 2147483647 }) ?? 1,
    ...read.description(),
  };
  const unprioritised = {
    directive: 'template' as const,
    priority: null,
    ...read.description(),
  };

  switch (value.type) {
    case 'periodic': {
      if (!isRecord(value.period)) {
        fail(debug, index, 'needs a "period"');
      }
      const periodReader = createReader(debug, index, value.period);
      const period = {
        period: periodReader.oneOf('period', [
          'day',
          'week',
          'month',
          'year',
        ] as const),
        amount: periodReader.integer('amount', { min: 1 }),
      };
      const isMonthly = period.period === 'month' && period.amount === 1;
      return {
        ...prioritised,
        type: 'periodic',
        amount: integerToAmount(
          read.integer('amount'),
          getRecordedAmountPrecision(),
        ),
        period,
        starting:
          read.optionalDay('starting') ??
          (isMonthly
            ? ''
            : monthUtils.firstDayOfMonth(monthUtils.currentMonth())),
      };
    }
    case 'by': {
      return {
        ...prioritised,
        type: 'by',
        amount: integerToAmount(
          read.integer('amount', { min: 0 }),
          getRecordedAmountPrecision(),
        ),
        month: read.month('month'),
        ...read.repeat(),
      };
    }
    case 'spend': {
      const month = read.month('month');
      const from = read.month('from');
      if (from > month) {
        fail(debug, index, 'needs "from" on or before "month"');
      }
      return {
        ...prioritised,
        type: 'spend',
        amount: integerToAmount(
          read.integer('amount', { min: 0 }),
          getRecordedAmountPrecision(),
        ),
        month,
        from,
        ...read.repeat(),
      };
    }
    case 'schedule': {
      const full = read.optionalBoolean('full');
      return {
        ...prioritised,
        type: 'schedule',
        scheduleId: read.text('scheduleId'),
        ...(full != null && { full }),
        ...read.adjustment(),
      };
    }
    case 'average':
      return {
        ...prioritised,
        type: 'average',
        numMonths: read.integer('numMonths', { min: 1 }),
        ...read.adjustment(),
      };
    case 'weeklyAverage':
      return {
        ...prioritised,
        type: 'weeklyAverage',
        numWeeks: read.integer('numWeeks', { min: 1 }),
        weekday: read.oneOf('weekday', WEEKDAYS),
        ...read.adjustment(),
      };
    case 'copy':
      return {
        ...prioritised,
        type: 'copy',
        lookBack: read.integer('lookBack', { min: 1 }),
      };
    case 'percentage': {
      const percent = value.percent;
      if (
        typeof percent !== 'number' ||
        !Number.isFinite(percent) ||
        percent <= 0 ||
        percent > 100
      ) {
        fail(debug, index, 'needs a "percent" above 0 and up to 100');
      }
      return {
        ...prioritised,
        type: 'percentage',
        percent,
        category: read.text('category'),
        previous: read.optionalBoolean('previous') ?? false,
      };
    }
    case 'refill':
      return { ...prioritised, type: 'refill' };
    case 'remainder':
      return {
        ...unprioritised,
        type: 'remainder',
        weight: read.optionalInteger('weight', { min: 1 }) ?? 1,
      };
    case 'limit': {
      const period = read.oneOf('period', [
        'daily',
        'weekly',
        'monthly',
      ] as const);
      const start = read.optionalDay('start');
      if (period === 'weekly' && start == null) {
        fail(debug, index, 'needs a "start" for a weekly limit');
      }
      return {
        ...unprioritised,
        type: 'limit',
        amount: integerToAmount(
          read.integer('amount', { min: 0 }),
          getRecordedAmountPrecision(),
        ),
        period,
        hold: read.optionalBoolean('hold') ?? false,
        ...(start != null && { start }),
      };
    }
    case 'goal':
      return {
        type: 'goal',
        directive: 'goal',
        amount: integerToAmount(
          read.integer('amount'),
          getRecordedAmountPrecision(),
        ),
        ...read.description(),
      };
    default:
      fail(debug, index, `has an unknown type "${String(value.type)}"`);
  }
}

function countOf(templates: Template[], type: Template['type']): number {
  return templates.filter(template => template.type === type).length;
}

export function automationsToInternal(
  debug: string,
  automations: unknown,
): Template[] {
  if (!Array.isArray(automations)) {
    throw APIError(`${debug}: automations must be an array`);
  }
  const templates = automations.map((automation, index) =>
    toInternal(debug, index, automation),
  );
  if (countOf(templates, 'limit') > 1) {
    throw APIError(`${debug}: only one limit is allowed per category`);
  }
  if (countOf(templates, 'goal') > 1) {
    throw APIError(`${debug}: only one goal is allowed per category`);
  }
  if (countOf(templates, 'spend') > 1) {
    throw APIError(`${debug}: only one spend automation is allowed`);
  }
  if (countOf(templates, 'refill') > 0 && countOf(templates, 'limit') === 0) {
    throw APIError(`${debug}: a refill needs a limit`);
  }
  return templates;
}

export function checkPercentageTotals(
  debug: string,
  templates: Template[],
): void {
  const percentBySource = new Map<string, number>();
  for (const template of templates) {
    if (template.type === 'percentage') {
      const source = template.category.toLocaleLowerCase();
      const key =
        source === 'available funds'
          ? source
          : `${template.previous}|${source}`;
      const total = (percentBySource.get(key) ?? 0) + template.percent;
      if (total > 100 + 1e-9) {
        throw APIError(
          `${debug}: percentage automations take more than 100% of "${template.category}"`,
        );
      }
      percentBySource.set(key, total);
    }
  }
}

function fixedAdjustment(template: Adjusted): Adjusted {
  if (template.adjustment == null || template.adjustmentType == null) {
    return {};
  }
  return {
    adjustment:
      template.adjustmentType === 'fixed'
        ? amountToInteger(template.adjustment, getRecordedAmountPrecision())
        : template.adjustment,
    adjustmentType: template.adjustmentType,
  };
}

type EmbeddedLimit = {
  amount: number;
  hold: boolean | null;
  period: 'daily' | 'weekly' | 'monthly';
  start?: string;
};

function limitToExternal(limit: EmbeddedLimit | undefined): APIAutomation[] {
  if (limit == null) {
    return [];
  }
  return [
    {
      type: 'limit',
      amount: amountToInteger(limit.amount, getRecordedAmountPrecision()),
      period: limit.period,
      hold: limit.hold ?? false,
      ...(limit.start != null && { start: limit.start }),
    },
  ];
}

function toExternal(template: Template): APIAutomation[] {
  const described = template.description
    ? { description: template.description }
    : {};

  switch (template.type) {
    case 'periodic':
      return [
        {
          ...described,
          type: 'periodic',
          priority: template.priority,
          amount: amountToInteger(
            template.amount,
            getRecordedAmountPrecision(),
          ),
          period: template.period,
          ...(template.starting && { starting: template.starting }),
        },
        ...limitToExternal(template.limit),
      ];
    case 'by':
      return [
        {
          ...described,
          type: 'by',
          priority: template.priority,
          amount: amountToInteger(
            template.amount,
            getRecordedAmountPrecision(),
          ),
          month: template.month,
          ...(template.annual != null && { annual: template.annual }),
          ...(template.repeat != null && { repeat: template.repeat }),
        },
      ];
    case 'spend':
      return [
        {
          ...described,
          type: 'spend',
          priority: template.priority,
          amount: amountToInteger(
            template.amount,
            getRecordedAmountPrecision(),
          ),
          month: template.month,
          from: template.from,
          ...(template.annual != null && { annual: template.annual }),
          ...(template.repeat != null && { repeat: template.repeat }),
        },
      ];
    case 'schedule':
      return [
        {
          ...described,
          type: 'schedule',
          priority: template.priority,
          ...(template.scheduleId && { scheduleId: template.scheduleId }),
          ...(template.name && { name: template.name }),
          ...(template.full != null && { full: template.full }),
          ...fixedAdjustment(template),
        },
      ];
    case 'average':
      return [
        {
          ...described,
          type: 'average',
          priority: template.priority,
          numMonths: template.numMonths,
          ...fixedAdjustment(template),
        },
      ];
    case 'weeklyAverage':
      return [
        {
          ...described,
          type: 'weeklyAverage',
          priority: template.priority,
          numWeeks: template.numWeeks,
          weekday: template.weekday,
          ...fixedAdjustment(template),
        },
      ];
    case 'copy':
      return [
        {
          ...described,
          type: 'copy',
          priority: template.priority,
          lookBack: template.lookBack,
        },
      ];
    case 'percentage':
      return [
        {
          ...described,
          type: 'percentage',
          priority: template.priority,
          percent: template.percent,
          category: template.category,
          previous: template.previous,
        },
      ];
    case 'refill':
      return [{ ...described, type: 'refill', priority: template.priority }];
    case 'remainder':
      return [
        { ...described, type: 'remainder', weight: template.weight },
        ...limitToExternal(template.limit),
      ];
    case 'limit':
      return [
        {
          ...described,
          type: 'limit',
          amount: amountToInteger(
            template.amount,
            getRecordedAmountPrecision(),
          ),
          period: template.period,
          hold: template.hold ?? false,
          ...(template.start != null && { start: template.start }),
        },
      ];
    case 'goal':
      return [
        {
          ...described,
          type: 'goal',
          amount: amountToInteger(
            template.amount,
            getRecordedAmountPrecision(),
          ),
        },
      ];
    case 'simple':
    case 'error':
      return [];
    default:
      template satisfies never;
      return [];
  }
}

export function automationsToExternal(templates: Template[]): APIAutomation[] {
  return templates.flatMap(toExternal);
}

export function cleanupToInternal(
  debug: string,
  cleanup: unknown,
  groupIds: ReadonlySet<string>,
): CleanupTemplate[] {
  if (!Array.isArray(cleanup)) {
    throw APIError(`${debug}: cleanup must be an array`);
  }
  const rows = cleanup.map((row, index): CleanupTemplate => {
    function reject(message: string): never {
      throw APIError(`${debug}: cleanup entry ${index + 1} ${message}`);
    }
    if (!isRecord(row)) {
      reject('must be an object');
    }
    const groupId = typeof row.groupId === 'string' ? row.groupId : null;
    if (row.groupId != null && groupId === null) {
      reject('needs a text "groupId"');
    }
    if (groupId !== null && !groupIds.has(groupId)) {
      reject(`names a cleanup group that does not exist: "${groupId}"`);
    }
    switch (row.role) {
      case 'source':
        return { role: 'source', groupId };
      case 'sink': {
        const weight = row.weight ?? 1;
        if (
          typeof weight !== 'number' ||
          !Number.isInteger(weight) ||
          weight < 1
        ) {
          reject('needs a "weight" of at least 1');
        }
        return { role: 'sink', groupId, weight };
      }
      case 'overspend':
        if (groupId === null) {
          reject('needs a "groupId" for the overspend role');
        }
        return { role: 'overspend', groupId };
      default:
        return reject('needs "role" to be one of source, sink, overspend');
    }
  });
  const unique = new Map<string, CleanupTemplate>();
  for (const row of rows) {
    unique.set(`${row.role}|${row.groupId ?? ''}`, row);
  }
  return [...unique.values()];
}
