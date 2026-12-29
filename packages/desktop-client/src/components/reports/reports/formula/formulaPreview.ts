import * as months from '@actual-app/core/shared/months';
import { integerToAmount } from '@actual-app/core/shared/util';
import type {
  CategoryGroupEntity,
  FormulaReportGrouping as Grouping,
} from '@actual-app/core/types/models';
import { DetailedCellError } from 'hyperformula';
import type { CellValue } from 'hyperformula';
import type { TFunction } from 'i18next';

import {
  createFormulaEngine,
  createFormulaQueryContext,
} from '#components/formula/formulaEngine';
import {
  buildFilteredTransactionsQuery,
  extractQueryCategories,
  getMonthBudgetData,
  prefetchBudgetQueries,
} from '#components/formula/formulaQueries';
import type { QueryConfig } from '#components/formula/QueryManager';
import { aqlQuery } from '#queries/aqlQuery';

import { calculationError } from './formulaAssignments';
import type { Assignment } from './formulaAssignments';
import type { BalanceHistory } from './formulaBalances';

export type { FormulaReportGrouping as Grouping } from '@actual-app/core/types/models';
type ReportGroup = {
  key: string | null;
  label: string;
  categoryIds?: string[];
};

export function categoryRows(
  grouping: 'category' | 'categoryGroup',
  groups: CategoryGroupEntity[],
  t: TFunction,
): ReportGroup[] {
  const rows: ReportGroup[] = [];
  for (const group of groups) {
    if (group.hidden || group.tombstone) continue;
    const visible = (group.categories ?? []).filter(
      category => !category.hidden && !category.tombstone,
    );
    if (grouping === 'categoryGroup') {
      rows.push({
        key: group.id,
        label: group.name,
        categoryIds: visible.map(category => category.id),
      });
    } else {
      rows.push(
        ...visible.map(category => ({
          key: category.id,
          label: category.name,
        })),
      );
    }
  }
  rows.push({ key: null, label: t('Uncategorized') });
  return rows;
}

export type ReportColumn = { id: string; label: string } & (
  | { source: 'group'; type: 'temporal'; grouping: 'month' }
  | {
      source: 'group';
      type: 'categorical';
      grouping: 'category' | 'categoryGroup';
    }
  | {
      source: 'query';
      type: 'numeric';
      query: string;
      offset: number;
      aggregation: 'sum' | 'count';
    }
  | { source: 'balance'; type: 'numeric'; account: string; offset: number }
  | { source: 'budget'; type: 'numeric'; dimension: 'budgeted' }
  | { source: 'formula'; type: 'numeric'; formula: string }
);

export type FormulaCell =
  | { value: number; error: null }
  | { value: null; error: { code: string; message: string } };

export type ReportDataset = {
  columns: ReportColumn[];
  rows: Array<{
    group: ReportGroup;
    inputs: Record<string, number>;
    result: FormulaCell;
  }>;
};

type Aggregate = { key: string | null; total: number; count: number };
export type PreviewData = Map<string, Map<string | null, Aggregate>>;

// Bind literal period references to private query names so the Formula card's
// one-argument functions stay unchanged. Skip quoted spreadsheet text.
function bindPeriods(formula: string, names?: PreviewData) {
  let prefix = '@month:';
  while (
    formula.includes(prefix) ||
    [...(names?.keys() ?? [])].some(name => name.startsWith(prefix))
  ) {
    prefix = '@' + prefix;
  }
  const references = new Map<string, { name: string; offset: number }>();
  const balances = new Map<string, { name: string; offset: number }>();
  let min = 0;
  let max = 0;
  let invalid = false;
  const expression = formula.replace(
    /"(?:[^"\\]|\\.)*"|\b(QUERY(?:_COUNT)?|BALANCE_OF)\s*\(\s*"((?:[^"\\]|\\.)*)"\s*(?:,\s*([^()]*))?\)/gi,
    (match, fn: string | undefined, quoted: string, argument?: string) => {
      if (!fn) return match;
      const isBalance = fn.toUpperCase() === 'BALANCE_OF';
      if (!isBalance && argument === undefined) return match;
      const offset = Number(argument ?? 0);
      if (
        !/^[+-]?\d+$/.test(argument?.trim() ?? '0') ||
        !Number.isSafeInteger(offset) ||
        Math.abs(offset) > 99999
      ) {
        invalid = true;
        return match;
      }
      const name = quoted;
      const alias = offset ? prefix + offset + ':' + name : name;
      if (isBalance) {
        balances.set(alias, { name, offset });
      } else {
        references.set(alias, { name, offset });
        min = Math.min(min, offset);
        max = Math.max(max, offset);
      }
      return fn + '("' + alias + '")';
    },
  );
  return { expression, references, balances, min, max, invalid };
}

export function balanceRequest(
  formula: string,
  grouping: Grouping,
  end: string,
) {
  const { balances, invalid } = bindPeriods(formula);
  const names = new Set<string>();
  let max = 0;
  if (grouping === 'month' && end && !invalid) {
    for (const { name, offset } of balances.values()) {
      names.add(name);
      max = Math.max(max, offset);
    }
  }
  return {
    names: [...names],
    through: max ? months.lastDayOfMonth(months.addMonths(end, max)) : end,
  };
}

export function previewBounds(
  formula: string,
  grouping: Grouping,
  start: string,
  end: string,
) {
  const { min, max, invalid } = bindPeriods(formula);
  if (grouping !== 'month' || invalid || !start || !end) return { start, end };
  return {
    start: min ? months.firstDayOfMonth(months.addMonths(start, min)) : start,
    end: max ? months.lastDayOfMonth(months.addMonths(end, max)) : end,
  };
}

export async function loadPreviewData(
  queries: Record<string, QueryConfig>,
  grouping: Grouping,
  start: string,
  end: string,
  bounds = { start, end },
): Promise<PreviewData> {
  const key = grouping === 'month' ? { $month: '$date' } : { $id: '$category' };
  const data: PreviewData = new Map();
  // Keep clipped boundary months intact when loading adjacent full months.
  const ranges = [
    { $and: [{ date: { $gte: start } }, { date: { $lte: end } }] },
  ];
  if (bounds.start < start) {
    ranges.push({
      $and: [
        { date: { $gte: bounds.start } },
        { date: { $lte: months.lastDayOfMonth(months.prevMonth(start)) } },
      ],
    });
  }
  if (bounds.end > end) {
    ranges.push({
      $and: [
        { date: { $gte: months.firstDayOfMonth(months.nextMonth(end)) } },
        { date: { $lte: bounds.end } },
      ],
    });
  }
  for (const [name, { conditions, conditionsOp }] of Object.entries(queries)) {
    const transactions = await buildFilteredTransactionsQuery({
      conditions,
      conditionsOp,
    });
    const result = await aqlQuery(
      transactions
        .filter(ranges.length === 1 ? ranges[0] : { $or: ranges })
        .groupBy([key])
        .select([
          { key },
          { total: { $sum: '$amount' } },
          { count: { $count: '*' } },
        ]),
    );
    const rows: Aggregate[] = result.data;
    data.set(name, new Map(rows.map(row => [row.key, row])));
  }
  return data;
}

type BudgetPreview = {
  context: ReturnType<typeof createFormulaQueryContext>;
  categories: Map<string, string[]>;
  start: string;
  end: string;
};

export async function evaluateBudgetPreview(
  assignments: Assignment[],
  data: PreviewData,
  grouping: Grouping,
  groups: ReportGroup[],
  language: string,
  t: TFunction,
  history: BalanceHistory | undefined,
  queries: Record<string, QueryConfig>,
  start: string,
  end: string,
) {
  const context = createFormulaQueryContext();
  const budget: BudgetPreview = {
    context,
    categories: new Map(),
    start: months.getMonth(start),
    end: months.getMonth(end),
  };
  const evaluate = () =>
    evaluatePreview(
      assignments,
      data,
      grouping,
      groups,
      language,
      t,
      history,
      budget,
    );
  const cache = new Map<string, ReturnType<typeof getMonthBudgetData>>();
  function loadMonth(month: string) {
    let pending = cache.get(month);
    if (!pending) {
      pending = getMonthBudgetData(month);
      cache.set(month, pending);
    }
    return pending;
  }
  // A dependent formula can choose a different budget request after its inputs
  // resolve. Re-evaluate only while discovering new inputs. Bound volatile formulas.
  const calls = assignments.reduce(
    (count, item) =>
      count +
      (item.expression.match(
        /\b(?:BUDGET_QUERY|QUERY_EXTRACT_CATEGORIES)\s*\(/gi,
      )?.length ?? 0),
    0,
  );
  for (let pass = 0; pass <= calls; pass++) {
    context.budgetQueryRequests.clear();
    const reports = evaluate();
    const missing = [...context.queryExtractCategoryNames].filter(
      name => !budget.categories.has(name),
    );
    if (missing.length) {
      for (const name of missing) {
        budget.categories.set(
          name,
          await extractQueryCategories(name, queries),
        );
      }
      continue;
    }
    for (const key of context.budgetQueryRequests.keys()) {
      if (
        context.budgetQueryPrefetch.has(key) ||
        context.budgetQueryErrors.has(key)
      ) {
        context.budgetQueryRequests.delete(key);
      }
    }
    if (!context.budgetQueryRequests.size) return reports;
    for (const [key, request] of context.budgetQueryRequests) {
      if (
        !months.isValidYearMonth(request.startMonth) ||
        !months.isValidYearMonth(request.endMonth) ||
        request.startMonth > request.endMonth
      ) {
        context.budgetQueryErrors.set(key, t('Invalid budget month range.'));
        context.budgetQueryRequests.delete(key);
      }
    }
    await prefetchBudgetQueries(context, loadMonth);
  }
  throw new Error(
    t('Budget inputs kept changing. Check the calculation dependencies.'),
  );
}

export function evaluatePreview(
  assignments: Assignment[],
  data: PreviewData,
  grouping: Grouping,
  groups: ReportGroup[],
  language: string,
  t: TFunction,
  history: BalanceHistory = new Map(),
  budget?: BudgetPreview,
): ReportDataset[] {
  const context = budget?.context ?? createFormulaQueryContext();
  const engine = createFormulaEngine(context, language);
  try {
    engine.addSheet('Preview');
    for (const { expression, line } of assignments) {
      if (!engine.validateFormula(expression)) {
        throw calculationError(
          line,
          t('Invalid formula on line {{line}}.', { line }),
        );
      }
    }
    // Bind all declarations together so aliases cannot collide across calculations.
    const { expression, references, balances, invalid } = bindPeriods(
      assignments.map(item => item.expression).join('\n'),
      data,
    );
    const expressions = expression.split('\n');
    if (invalid) throw new Error(t('Use an integer month offset.'));
    if (balances.size && grouping !== 'month') {
      throw new Error(t('BALANCE_OF requires grouping by month.'));
    }
    if (references.size && grouping !== 'month') {
      throw new Error(t('Period offsets require grouping by month.'));
    }
    for (const { name } of references.values()) {
      if (!data.has(name)) {
        throw new Error(t('Unknown query "{{name}}"', { name }));
      }
    }
    const bindings = new Map(
      [...data.keys()].map(name => [name, { name, offset: 0 }]),
    );
    for (const [alias, reference] of references) bindings.set(alias, reference);
    const requests = context.budgetQueryRequests;
    const rows = groups.map(group => {
      context.budgetQueryRequests = new Map();
      const inputs: Record<string, number> = {};
      const members = group.categoryIds ?? [group.key];
      if (budget) {
        const month = grouping === 'month' ? group.key : null;
        for (const name of data.keys()) {
          context.queryExtractTimeframeStartPrefetch.set(
            name,
            month ?? budget.start,
          );
          context.queryExtractTimeframeEndPrefetch.set(
            name,
            month ?? budget.end,
          );
          const ids = budget.categories.get(name) ?? [];
          context.queryExtractCategoriesPrefetch.set(
            name,
            grouping === 'month' ? ids : ids.filter(id => members.includes(id)),
          );
        }
      }
      for (const [name, reference] of bindings) {
        const keys =
          reference.offset && group.key
            ? [months.addMonths(group.key, reference.offset)]
            : members;
        const values = data.get(reference.name);
        let cents = 0;
        let count = 0;
        for (const key of keys) {
          const aggregate = values?.get(key);
          cents += aggregate?.total ?? 0;
          count += aggregate?.count ?? 0;
        }
        const sum = integerToAmount(cents);
        context.querySumPrefetch.set(name, sum);
        context.queryCountPrefetch.set(name, count);
        inputs['sum:' + name] = sum;
        inputs['count:' + name] = count;
      }
      for (const [alias, { name, offset }] of balances) {
        const closing = history.get(name);
        if (!closing || !group.key) {
          throw new Error(t('Unknown account "{{name}}"', { name }));
        }
        const balance = closing(
          offset ? months.addMonths(group.key, offset) : group.key,
        );
        context.balanceOfPrefetch.set(alias, balance);
        inputs['balance:' + alias] = balance;
      }
      const results: FormulaCell[] = [];
      for (const [index, { internalName }] of assignments.entries()) {
        engine.addNamedExpression(internalName, expressions[index]);
        results.push(
          numericCell(engine.getNamedExpressionValue(internalName), t),
        );
      }
      // Query functions read mutable observation context outside the dependency graph.
      for (let i = assignments.length - 1; i >= 0; i--) {
        engine.removeNamedExpression(assignments[i].internalName);
      }
      for (const [key, request] of context.budgetQueryRequests) {
        requests.set(key, request);
        const amount = context.budgetQueryPrefetch.get(key);
        if (
          context.budgetQueryRequests.size === 1 &&
          request.dimension === 'budgeted' &&
          amount !== undefined
        ) {
          inputs['budget:budgeted'] = amount;
        }
      }
      return { group, inputs, results };
    });
    context.budgetQueryRequests = requests;
    for (const name of [...context.queryNames, ...context.queryCountNames]) {
      if (!bindings.has(name)) {
        throw new Error(t('Unknown query "{{name}}"', { name }));
      }
    }
    for (const name of context.balanceOfNames) {
      if (!balances.has(name)) {
        throw new Error(t('Use a quoted account name or ID in BALANCE_OF.'));
      }
    }
    for (const name of [
      ...context.queryExtractCategoryNames,
      ...context.queryExtractTimeframeStartNames,
      ...context.queryExtractTimeframeEndNames,
    ]) {
      if (!data.has(name)) {
        throw new Error(t('Unknown query "{{name}}"', { name }));
      }
    }
    if (
      !budget &&
      (context.budgetQueryRequests.size ||
        context.queryExtractCategoryNames.size ||
        context.queryExtractTimeframeStartNames.size ||
        context.queryExtractTimeframeEndNames.size)
    ) {
      throw new Error(t('Budget formulas require a report date range.'));
    }
    const columns: ReportColumn[] = [
      grouping === 'month'
        ? {
            id: 'group',
            label: t('Month'),
            source: 'group',
            type: 'temporal',
            grouping,
          }
        : {
            id: 'group',
            label:
              grouping === 'categoryGroup'
                ? t('Category group')
                : t('Category'),
            source: 'group',
            type: 'categorical',
            grouping,
          },
    ];
    for (const [name, reference] of bindings) {
      const args = '"' + reference.name + '", ' + reference.offset;
      const shifted = reference.offset !== 0;
      const count = context.queryCountNames.has(name);
      if (context.queryNames.has(name) || !count) {
        columns.push({
          id: 'sum:' + name,
          label: shifted ? `QUERY(${args})` : name,
          source: 'query',
          type: 'numeric',
          query: reference.name,
          offset: reference.offset,
          aggregation: 'sum',
        });
      }
      if (count) {
        columns.push({
          id: 'count:' + name,
          label: shifted ? `QUERY_COUNT(${args})` : `QUERY_COUNT("${name}")`,
          source: 'query',
          type: 'numeric',
          query: reference.name,
          offset: reference.offset,
          aggregation: 'count',
        });
      }
    }
    for (const [alias, { name, offset }] of balances) {
      columns.push({
        id: 'balance:' + alias,
        label:
          t('Balance ({{name}})', { name }) + (offset ? ` [${offset}]` : ''),
        source: 'balance',
        type: 'numeric',
        account: name,
        offset,
      });
    }
    if (
      context.queryNames.size &&
      rows.length &&
      rows.every(row => 'budget:budgeted' in row.inputs)
    ) {
      columns.push({
        id: 'budget:budgeted',
        label: t('Budgeted'),
        source: 'budget',
        type: 'numeric',
        dimension: 'budgeted',
      });
    }
    return assignments.map<ReportDataset>(({ name, formula }, index) => ({
      columns: [
        ...columns,
        {
          id: 'result',
          label: name,
          source: 'formula',
          type: 'numeric',
          formula,
        } satisfies ReportColumn,
      ],
      rows: rows.map(({ group, inputs, results }) => ({
        group,
        inputs,
        result: results[index],
      })),
    }));
  } finally {
    engine.destroy();
  }
}

function numericCell(value: CellValue | undefined, t: TFunction): FormulaCell {
  return typeof value === 'number' && Number.isFinite(value)
    ? { value, error: null }
    : {
        value: null,
        error:
          value instanceof DetailedCellError
            ? { code: value.type, message: value.value }
            : { code: 'NON_NUMERIC', message: t('Expected a number') },
      };
}
