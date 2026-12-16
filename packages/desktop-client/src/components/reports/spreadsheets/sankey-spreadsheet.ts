import { theme } from '@actual-app/components/theme';
import { send } from '@actual-app/core/platform/client/connection';
import * as monthUtils from '@actual-app/core/shared/months';
import { q } from '@actual-app/core/shared/query';
import type {
  CategoryGroupEntity,
  RuleConditionEntity,
} from '@actual-app/core/types/models';
import { t } from 'i18next';

import { getColorScale } from '#components/reports/chart-theme';
import type { useSpreadsheet } from '#hooks/useSpreadsheet';
import { aqlQuery } from '#queries/aqlQuery';

type BudgetMonthCategory = {
  id: string;
  name: string;
  spent?: number;
  budgeted?: number;
  balance?: number;
  received?: number;
};

type BudgetMonthGroup = {
  id: string;
  name: string;
  is_income: boolean;
  categories: BudgetMonthCategory[];
};

type BudgetMonthResponse = {
  categoryGroups: BudgetMonthGroup[];
  totalIncome: number;
  fromLastMonth: number;
  forNextMonth: number;
  lastMonthOverspent: number;
  toBudget: number;
};

type AggregatedBudget = {
  toBudget: number;
  fromPreviousMonth: number;
  lastMonthOverspent: number;
  categoryGroupsMap: Map<string, BudgetMonthGroup>;
  forNextMonth: number;
  startMonth: string;
  endMonth: string;
};

export type SankeyNodeDrilldownField =
  | 'account'
  | 'category'
  | 'group'
  | 'payee';
export type SankeyNodeDrilldown = {
  field: SankeyNodeDrilldownField;
  id: string;
  // Set on an aggregated "Other" bucket node, listing every original
  // node's id it absorbed - the bucket itself isn't a real entity, so its
  // drilldown has to match all of them instead of a single id.
  ids?: string[];
  // Which side of the ledger this node's value is drawn from - unset for
  // Account nodes, which can be both (see SankeyNode.inflow/outflow below).
  direction?: 'inflow' | 'outflow';
  categoryIds?: string[];
  payeeCategoryPairs?: SankeyPayeeCategoryPair[];
  transactionScopes?: SankeyTransactionScope[];
};
type SankeyPayeeCategoryPair = { payeeId: string; categoryId: string };
export type SankeyTransactionScope = {
  accountId: string | null;
  categoryId: string;
  payeeId: string | null;
};

type SankeyNode = {
  name: string;
  percentageLabel?: string;
  key: string;
  color?: string;
  drilldown?: SankeyNodeDrilldown;
  incomingLinkDrilldown?: SankeyNodeDrilldown;
  // Account nodes can sit between income and expense layers and carry both
  // directions at once, so their displayed total alone can be misleading;
  // these let the UI show the two sides (and their net) instead.
  inflow?: number;
  outflow?: number;
};

type SankeyLink = {
  source: number;
  target: number;
  value: number;
  tooltipInfo?: Array<{ name: string; value: number }>;
  drilldowns?: SankeyNodeDrilldown[];
  color?: string;
};

type SankeyData = {
  nodes: SankeyNode[];
  links: SankeyLink[];
};

type CategoryEntry = {
  categoryGroup: string;
  categoryGroupId: string;
  category: string;
  categoryId: string;
  value: number;
  isIncome: boolean;
  isNegative: boolean;
  accountName?: string;
  accountId?: string;
  payeeName?: string;
  payeeId?: string;
  // Set when several rows were netted into this entry, so drilldowns still
  // match every transaction the netted value came from.
  transactionScopes?: SankeyTransactionScope[];
};

type TransferEntry = {
  accountId: string;
  accountName: string;
  amount: number;
  id: string;
  transfer_id: string;
};

type TransferPair = {
  fromAccountId: string;
  fromAccountName: string;
  toAccountId: string;
  toAccountName: string;
  amount: number;
};

type WeightedTransferGraph = Map<string, Map<string, number>>;

type DirectedGraphChildren<NodeKey extends string> = (
  nodeKey: NodeKey,
) => Iterable<NodeKey>;

function findDirectedCycle<NodeKey extends string>(
  nodes: Iterable<NodeKey>,
  getChildren: DirectedGraphChildren<NodeKey>,
): Array<[NodeKey, NodeKey]> | undefined {
  const state = new Map<NodeKey, 'unvisited' | 'visiting' | 'visited'>();

  type SearchFrame = {
    nodeKey: NodeKey;
    children: NodeKey[];
    nextChildIndex: number;
  };

  for (const startNodeKey of Array.from(nodes).sort()) {
    if (state.get(startNodeKey)) continue;

    const path: NodeKey[] = [startNodeKey];
    const pathIndex = new Map([[startNodeKey, 0]]);
    const stack: SearchFrame[] = [
      {
        nodeKey: startNodeKey,
        children: Array.from(getChildren(startNodeKey)).sort(),
        nextChildIndex: 0,
      },
    ];
    state.set(startNodeKey, 'visiting');

    while (stack.length > 0) {
      const frame = stack[stack.length - 1];
      const childKey = frame.children[frame.nextChildIndex];

      if (childKey === undefined) {
        state.set(frame.nodeKey, 'visited');
        stack.pop();
        pathIndex.delete(frame.nodeKey);
        path.pop();
        continue;
      }

      frame.nextChildIndex += 1;
      const childState = state.get(childKey);
      if (childState === 'visited') continue;

      if (childState === 'visiting') {
        const cycleStart = pathIndex.get(childKey);
        if (cycleStart === undefined) continue;

        const cycle: Array<[NodeKey, NodeKey]> = [];
        for (let index = cycleStart; index < path.length - 1; index++) {
          cycle.push([path[index], path[index + 1]]);
        }
        cycle.push([frame.nodeKey, childKey]);
        return cycle;
      }

      state.set(childKey, 'visiting');
      pathIndex.set(childKey, path.length);
      path.push(childKey);
      stack.push({
        nodeKey: childKey,
        children: Array.from(getChildren(childKey)).sort(),
        nextChildIndex: 0,
      });
    }
  }

  return undefined;
}

function getStronglyConnectedComponents<NodeKey extends string>(
  nodes: Iterable<NodeKey>,
  getChildren: DirectedGraphChildren<NodeKey>,
): NodeKey[][] {
  const visitedIndex = new Map<NodeKey, number>();
  const lowlink = new Map<NodeKey, number>();
  const stack: NodeKey[] = [];
  const activeStack = new Set<NodeKey>();
  const components: NodeKey[][] = [];
  let index = 0;

  function strongConnect(nodeKey: NodeKey): void {
    visitedIndex.set(nodeKey, index);
    lowlink.set(nodeKey, index);
    index += 1;
    stack.push(nodeKey);
    activeStack.add(nodeKey);

    for (const childKey of getChildren(nodeKey)) {
      if (!visitedIndex.has(childKey)) {
        strongConnect(childKey);
        lowlink.set(
          nodeKey,
          Math.min(lowlink.get(nodeKey) ?? 0, lowlink.get(childKey) ?? 0),
        );
      } else if (activeStack.has(childKey)) {
        lowlink.set(
          nodeKey,
          Math.min(lowlink.get(nodeKey) ?? 0, visitedIndex.get(childKey) ?? 0),
        );
      }
    }

    if (lowlink.get(nodeKey) !== visitedIndex.get(nodeKey)) {
      return;
    }

    const component: NodeKey[] = [];
    let poppedNode: NodeKey | undefined;
    do {
      poppedNode = stack.pop();
      if (!poppedNode) break;
      activeStack.delete(poppedNode);
      component.push(poppedNode);
    } while (poppedNode !== nodeKey);

    components.push(component);
  }

  for (const nodeKey of nodes) {
    if (!visitedIndex.has(nodeKey)) {
      strongConnect(nodeKey);
    }
  }

  return components;
}

type SortMode = 'per-group' | 'global' | 'budget-order';

type NodeKey = string;
export type NodeData = {
  to: Map<NodeKey, number>;
  value?: number;
  type: GraphLayer;
  name?: string;
  labelKey?: string;
  labelParams?: Record<string, string>;
  isNegative?: boolean;
  transactionScopesByTarget?: Map<NodeKey, SankeyTransactionScope[]>;
  // Original node keys folded into this node by groupOtherCategories, when
  // this is an aggregated "Other" bucket - see getNodeDrilldown.
  otherMembers?: NodeKey[];
  otherMembersBySource?: Map<NodeKey, NodeKey[]>;
  otherMembersByTarget?: Map<NodeKey, NodeKey[]>;
  otherPayeeCategoryPairsBySource?: Map<NodeKey, SankeyPayeeCategoryPair[]>;
  tooltipInfo?: Array<{ name: string; value: number }>;
  percentageLabel?: string;
  color?: string;
};
export type Graph = Map<NodeKey, NodeData>;
type VisualLayerIndex = number;

type TooltipInfoMap = Map<
  NodeKey,
  Map<NodeKey, Array<{ name: string; value: number }>>
>;

const SpecialNodeKeys = {
  ToBudget: 'to_budget',
  Budgeted: 'budgeted',
  LastMonthOverspent: 'last_month_overspent',
  ForNextMonth: 'for_next_month',
  FromPrevMonth: 'from_previous_month',
  AvailableIncome: 'available_income',
  AllAccounts: 'all_income',
  OtherSuffix: '__OTHER_BUCKET',
  HiddenSuffix: '__HIDDEN',
  NegativeSuffix: '__NEGATIVE',
  NoPayeeSuffix: '__NO_PAYEE',
} as const;
export const GraphLayers = {
  IncomePayee: 'payee',
  IncomeCategory: 'income_category',
  Account: 'account',
  Budget: 'budget',
  CategoryGroup: 'category_group',
  Category: 'category',
} as const;
export type GraphLayer = (typeof GraphLayers)[keyof typeof GraphLayers];

export const GRAPH_LAYER_ORDER = [
  GraphLayers.IncomePayee,
  GraphLayers.IncomeCategory,
  GraphLayers.Account,
  GraphLayers.Budget,
  GraphLayers.CategoryGroup,
  GraphLayers.Category,
] as const;

export function isGraphLayer(value: unknown): value is GraphLayer {
  return (
    typeof value === 'string' &&
    (Object.values(GraphLayers) as string[]).includes(value)
  );
}

// In the Spent view, refunds and discounts in expense categories are netted
// against spending in the same category once the layers that would tell them
// apart are hidden: payees when the Payee layer is hidden, and accounts as
// well when the Account layer is hidden too.
export type SpentNetting = 'none' | 'payees' | 'payees-and-accounts';

export function getSpentNetting(layerFrom: GraphLayer): SpentNetting {
  const fromIndex = GRAPH_LAYER_ORDER.indexOf(layerFrom);
  if (fromIndex <= GRAPH_LAYER_ORDER.indexOf(GraphLayers.IncomePayee)) {
    return 'none';
  }
  if (fromIndex <= GRAPH_LAYER_ORDER.indexOf(GraphLayers.Account)) {
    return 'payees';
  }
  return 'payees-and-accounts';
}

export function createBaseGraphSpreadsheet(
  start: string,
  end: string,
  categories: CategoryGroupEntity[],
  conditions: RuleConditionEntity[] = [],
  conditionsOp: 'and' | 'or' = 'and',
  mode: 'budgeted' | 'spent' = 'spent',
  groupAccounts: boolean = false,
  showTransfers: boolean = false,
  netting: SpentNetting = 'none',
) {
  return async (
    _spreadsheet: ReturnType<typeof useSpreadsheet>,
    setData: (data: Graph) => void,
  ) => {
    const baseGraph = await createBaseGraph(
      start,
      end,
      categories,
      conditions,
      conditionsOp,
      mode,
      groupAccounts,
      showTransfers,
      netting,
    );

    setData(baseGraph);
  };
}

async function createBaseGraph(
  start: string,
  end: string,
  categories: CategoryGroupEntity[],
  conditions: RuleConditionEntity[] = [],
  conditionsOp: 'and' | 'or' = 'and',
  mode: 'budgeted' | 'spent' = 'spent',
  groupAccounts: boolean = false,
  showTransfers: boolean = false,
  netting: SpentNetting = 'none',
): Promise<Graph> {
  // With the Account layer hidden, net across accounts the same way the
  // "Group accounts" option does.
  const isGroupingAccounts = groupAccounts || netting === 'payees-and-accounts';
  let data: CategoryEntry[] = [];
  let aggregated: AggregatedBudget | undefined;
  let transferData: TransferPair[] | undefined;

  if (mode === 'budgeted') {
    ({ data, aggregated } = await createBudgetSpreadsheet(
      start,
      end,
      conditions,
      conditionsOp,
    )());
  } else if (mode === 'spent') {
    const res = await createTransactionsSpreadsheet(
      start,
      end,
      categories,
      conditions,
      conditionsOp,
      isGroupingAccounts,
      showTransfers,
      netting !== 'none',
    )();
    data = res.data;
    transferData = res.transferData;
  }

  return aggregated
    ? createBudgetGraph(data, aggregated)
    : createTransactionsGraph(data, transferData, isGroupingAccounts);
}

export function buildSankeyData(
  baseGraph: Graph,
  categoryPercentage: number,
  categories: CategoryGroupEntity[],
  categorySort: SortMode,
  layerFrom: GraphLayer,
  layerTo: GraphLayer,
  maxNodesPerLayer?: number,
): SankeyData {
  const graph = cloneGraph(baseGraph);
  const payeeCategoryIds = getPayeeCategoryIds(baseGraph);

  const toolTipInfoMap = groupOtherCategories(
    graph,
    categoryPercentage,
    layerFrom,
    layerTo,
    maxNodesPerLayer,
  );
  const sortedGraph = sortGraph(graph, categorySort, categories);
  cleanUpNodes(sortedGraph);
  addHiddenNodes(sortedGraph);
  moveOtherNodesToBottomOfLayers(sortedGraph);
  addPercentageLabels(sortedGraph);
  addColors(sortedGraph);
  // filterGraphByLayers deletes nodes (and the links stored on them) outside
  // the selected layer range. Account inflow/outflow totals need the full
  // picture regardless of which layers are currently shown, so snapshot the
  // graph before filtering and use it just for those totals.
  const totalsGraph = cloneGraph(sortedGraph);
  filterGraphByLayers(sortedGraph, layerFrom, layerTo);

  return convertToSankeyData(
    sortedGraph,
    toolTipInfoMap,
    totalsGraph,
    payeeCategoryIds,
  );
}

function getPayeeCategoryIds(graph: Graph): Map<NodeKey, string[]> {
  const payeeCategoryIds = new Map<NodeKey, string[]>();
  graph.forEach((data, key) => {
    if (data.type !== GraphLayers.IncomePayee) {
      return;
    }
    payeeCategoryIds.set(
      key,
      Array.from(data.to.keys(), categoryKey =>
        categoryKey.endsWith(SpecialNodeKeys.NegativeSuffix)
          ? categoryKey.slice(0, -SpecialNodeKeys.NegativeSuffix.length)
          : categoryKey,
      ),
    );
  });
  return payeeCategoryIds;
}

export function createBudgetSpreadsheet(
  start: string,
  end: string,
  conditions: RuleConditionEntity[] = [],
  conditionsOp: 'and' | 'or' = 'and',
) {
  return async () => {
    const months =
      end && end !== start ? monthUtils.rangeInclusive(start, end) : [start];

    const monthResponses = await Promise.all(
      months.map(
        m =>
          send('api/budget-month', {
            month: m,
          }) as unknown as Promise<BudgetMonthResponse>,
      ),
    );

    const accumulate_months = monthResponses.reduce(
      (acc, response, index) => {
        if (index === monthResponses.length - 1) {
          acc.toBudget = response.toBudget;
        }
        if (index === 0) {
          acc.fromPreviousMonth = response.fromLastMonth;
        }
        acc.lastMonthOverspent += response.lastMonthOverspent;

        for (const group of response.categoryGroups) {
          const existingGroup = acc.categoryGroupsMap.get(group.id);
          if (!existingGroup) {
            acc.categoryGroupsMap.set(group.id, {
              ...group,
              categories: group.categories.map(cat => ({ ...cat })),
            });
            continue;
          }

          for (const cat of group.categories) {
            const existingCat = existingGroup.categories.find(
              c => c.id === cat.id,
            );
            if (!existingCat) {
              existingGroup.categories.push({ ...cat });
              continue;
            }
            existingCat.budgeted =
              (existingCat.budgeted ?? 0) + (cat.budgeted ?? 0);
            existingCat.spent = (existingCat.spent ?? 0) + (cat.spent ?? 0);
            existingCat.balance =
              (existingCat.balance ?? 0) + (cat.balance ?? 0);
            existingCat.received =
              (existingCat.received ?? 0) + (cat.received ?? 0);
          }
        }

        return acc;
      },
      {
        toBudget: 0,
        fromPreviousMonth: 0,
        lastMonthOverspent: 0,
        categoryGroupsMap: new Map<string, BudgetMonthGroup>(),
      },
    );

    const categoryGroups = Array.from(
      accumulate_months.categoryGroupsMap.values(),
    );

    const filteredCategoryGroups = filterCategoryGroups(
      categoryGroups,
      conditions,
      conditionsOp,
    );

    const categoryData: CategoryEntry[] = filteredCategoryGroups
      .flatMap(group =>
        group.categories.map(cat => {
          const rawValue = group.is_income
            ? (cat.received ?? 0)
            : (cat.budgeted ?? 0);
          return {
            categoryGroup: group.name,
            categoryGroupId: group.id,
            category: cat.name,
            categoryId: cat.id,
            isIncome: group.is_income,
            isNegative: rawValue < 0,
            value: rawValue,
          };
        }),
      )
      .filter(entry => entry.value !== 0);

    const nextMonthResponse = (await send('api/budget-month', {
      month: monthUtils.nextMonth(end),
    })) as unknown as BudgetMonthResponse;

    const aggregated: AggregatedBudget = {
      toBudget: accumulate_months.toBudget,
      forNextMonth:
        (nextMonthResponse.fromLastMonth ?? 0) - accumulate_months.toBudget,
      fromPreviousMonth: accumulate_months.fromPreviousMonth,
      lastMonthOverspent: accumulate_months.lastMonthOverspent,
      categoryGroupsMap: accumulate_months.categoryGroupsMap,
      startMonth: start,
      endMonth: end,
    };

    return { data: categoryData, aggregated };
  };
}

export function createTransactionsSpreadsheet(
  start: string,
  end: string,
  categories: CategoryGroupEntity[],
  conditions: RuleConditionEntity[] = [],
  conditionsOp: 'and' | 'or' = 'and',
  groupAccounts: boolean,
  showTransfers: boolean,
  isNettingPayees: boolean = false,
) {
  return async () => {
    // gather filters user has set
    const { filters } = await send('make-filters-from-conditions', {
      conditions: conditions.filter(cond => !cond.customName),
    });
    const conditionsOpKey = conditionsOp === 'or' ? '$or' : '$and';

    const categoryData = await fetchCategoryData(
      categories,
      conditionsOpKey,
      filters,
      start,
      end,
      groupAccounts,
      isNettingPayees,
    );

    let transferData: TransferPair[] = [];
    if (showTransfers && !groupAccounts) {
      transferData = await fetchTransferData(
        conditionsOpKey,
        filters,
        start,
        end,
      );
    }

    return { data: categoryData, transferData };
  };
}

function cloneGraph(graph: Graph): Graph {
  const clonedGraph: Graph = new Map();

  for (const [key, node] of graph) {
    clonedGraph.set(key, {
      ...node,
      to: new Map(node.to),
      transactionScopesByTarget: node.transactionScopesByTarget
        ? new Map(
            Array.from(node.transactionScopesByTarget, ([target, scopes]) => [
              target,
              [...scopes],
            ]),
          )
        : undefined,
      tooltipInfo: node.tooltipInfo?.map(info => ({ ...info })),
    });
  }

  return clonedGraph;
}

// Filter budget category groups to only those matching the user's conditions.
// Budget data is fetched unconditionally from api/budget-month, so we must
// apply category conditions manually in JS (unlike the transaction path which
// passes conditions directly into the AQL query).
export function filterCategoryGroups(
  categoryGroups: BudgetMonthGroup[],
  conditions: RuleConditionEntity[],
  conditionsOp: 'and' | 'or',
): BudgetMonthGroup[] {
  const categoryConditions = conditions.filter(
    cond => cond.field === GraphLayers.Category,
  );
  const categoryGroupConditions = conditions.filter(
    cond => cond.field === GraphLayers.CategoryGroup,
  );

  if (categoryConditions.length === 0 && categoryGroupConditions.length === 0) {
    return categoryGroups;
  }

  const matchesStringCondition = (
    id: string,
    name: string,
    cond: RuleConditionEntity,
  ): boolean => {
    const value = cond.value;
    if (typeof cond.op !== 'string') {
      throw new Error('Invalid op');
    }
    const op = cond.op;
    if (op === 'is') return id === value;
    if (op === 'isNot') return id !== value;
    if (op === 'oneOf') return Array.isArray(value) && value.includes(id);
    if (op === 'notOneOf') return !Array.isArray(value) || !value.includes(id);
    if (op === 'contains') {
      return (
        typeof value === 'string' &&
        name.toLowerCase().includes(value.toLowerCase())
      );
    }
    if (op === 'doesNotContain') {
      return (
        typeof value === 'string' &&
        !name.toLowerCase().includes(value.toLowerCase())
      );
    }
    if (op === 'matches') {
      if (typeof value !== 'string') return false;
      if (value.length > 256) return false;
      try {
        const regex =
          value.startsWith('/') && value.lastIndexOf('/') > 0
            ? new RegExp(value.slice(1, value.lastIndexOf('/')), 'i')
            : new RegExp(value, 'i');
        return regex.test(name);
      } catch {
        return false;
      }
    }
    return false;
  };

  const categoryMatchesConditions = (
    catId: string,
    catName: string,
    groupId: string,
    groupName: string,
  ): boolean => {
    const matchesCat = (cond: RuleConditionEntity) =>
      matchesStringCondition(catId, catName, cond);
    const matchesGroup = (cond: RuleConditionEntity) =>
      matchesStringCondition(groupId, groupName, cond);

    if (conditionsOp === 'or') {
      return (
        categoryConditions.some(matchesCat) ||
        categoryGroupConditions.some(matchesGroup)
      );
    }
    // 'and': all category conditions AND all category_group conditions must match
    const catMatch =
      categoryConditions.length === 0 || categoryConditions.every(matchesCat);
    const groupMatch =
      categoryGroupConditions.length === 0 ||
      categoryGroupConditions.every(matchesGroup);
    return catMatch && groupMatch;
  };

  return categoryGroups
    .map(group => ({
      ...group,
      categories: group.categories.filter(cat =>
        categoryMatchesConditions(cat.id, cat.name, group.id, group.name),
      ),
    }))
    .filter(group => group.categories.length > 0);
}

// retrieve sum of group expenses
async function fetchCategoryData(
  categoryGroups: CategoryGroupEntity[],
  conditionsOpKey: string = '$and',
  filters: unknown[] = [],
  start: string,
  end: string,
  groupAccounts: boolean,
  isNettingPayees: boolean = false,
): Promise<CategoryEntry[]> {
  const categories = categoryGroups.flatMap(categoryGroup =>
    (categoryGroup.categories ?? []).map(category => ({
      categoryGroup,
      category,
    })),
  );
  if (categories.length === 0) return [];

  const results = await aqlQuery(
    q('transactions')
      .filter({ [conditionsOpKey]: filters })
      .filter({
        $and: [
          { date: { $gte: monthUtils.firstDayOfMonth(start) } },
          { date: { $lte: monthUtils.lastDayOfMonth(end) } },
        ],
      })
      .filter({
        category: { $oneof: categories.map(({ category }) => category.id) },
        'account.offbudget': false,
      })
      .groupBy([{ $id: '$category' }, { $id: '$account' }, { $id: '$payee' }])
      .select([
        { categoryId: { $id: '$category' } },
        { accountId: { $id: '$account.id' } },
        { accountName: { $id: '$account.name' } },
        { amount: { $sum: '$amount' } },
        { payeeId: { $id: '$payee.id' } },
        { payeeName: { $id: '$payee.name' } },
      ]),
  );

  type CategoryRow = {
    categoryId?: string;
    amount?: number;
    accountName?: string;
    accountId?: string;
    payeeName?: string;
    payeeId?: string;
  };
  const rowsByCategory = new Map<string, CategoryRow[]>();
  results.data.forEach((row: CategoryRow) => {
    if (!row.categoryId) return;
    const rows = rowsByCategory.get(row.categoryId) ?? [];
    rows.push(row);
    rowsByCategory.set(row.categoryId, rows);
  });

  // Preserve the original category order even when the database returns its
  // grouped rows in a different order.
  const allCategoryData = categories.flatMap(({ categoryGroup, category }) =>
    (rowsByCategory.get(category.id) ?? []).map(
      row =>
        ({
          categoryGroup: categoryGroup.name,
          categoryGroupId: categoryGroup.id,
          category: category.name,
          categoryId: category.id,
          value: Math.abs(row.amount ?? 0),
          isIncome: categoryGroup.is_income ?? false,
          isNegative: row.amount !== undefined && row.amount < 0,
          accountName: row.accountName ?? '',
          accountId: row.accountId ?? '',
          payeeName: row.payeeName ?? '',
          payeeId: row.payeeId ?? '',
        }) satisfies CategoryEntry,
    ),
  );

  return aggregateCategoryData(allCategoryData, groupAccounts, isNettingPayees);
}

export function aggregateCategoryData(
  categoryData: readonly CategoryEntry[],
  groupAccounts: boolean,
  isNettingPayees: boolean = false,
): CategoryEntry[] {
  if (!groupAccounts && !isNettingPayees) {
    return categoryData.map(entry => ({ ...entry }));
  }

  const groupedCategoryData = new Map<
    string,
    CategoryEntry & { signedValue: number }
  >();

  // Preserve payee paths while netting their account flows together, unless
  // payees are netted too. Income categories always keep their payees.
  categoryData.forEach(entry => {
    const isNettingEntryPayees = isNettingPayees && !entry.isIncome;
    const key = [
      entry.categoryId,
      groupAccounts ? '' : entry.accountId,
      isNettingEntryPayees ? '' : entry.payeeId,
    ].join('|');
    const existingEntry = groupedCategoryData.get(key);
    const signedValue = entry.isNegative ? -entry.value : entry.value;
    const scope: SankeyTransactionScope = {
      accountId: groupAccounts ? null : entry.accountId || null,
      categoryId: entry.categoryId,
      payeeId: entry.payeeId || null,
    };

    if (existingEntry) {
      existingEntry.signedValue += signedValue;
      existingEntry.transactionScopes?.push(scope);
    } else {
      groupedCategoryData.set(key, {
        ...entry,
        payeeId: isNettingEntryPayees ? '' : entry.payeeId,
        payeeName: isNettingEntryPayees ? '' : entry.payeeName,
        ...(isNettingEntryPayees ? { transactionScopes: [scope] } : {}),
        value: Math.abs(signedValue),
        isNegative: signedValue < 0,
        signedValue,
      });
    }
  });

  return Array.from(groupedCategoryData.values())
    .filter(entry => entry.signedValue !== 0)
    .map(({ signedValue, ...entry }) => ({
      ...entry,
      value: Math.abs(signedValue),
      isNegative: signedValue < 0,
      ...(groupAccounts && entry.accountName && entry.accountId
        ? {
            accountName: SpecialNodeKeys.AllAccounts,
            accountId: SpecialNodeKeys.AllAccounts,
          }
        : {}),
    }));
}

// Fetch transactions that are transfers within the provided month range
async function fetchTransferData(
  conditionsOpKey: string = '$and',
  filters: unknown[] = [],
  start: string,
  end: string,
): Promise<TransferPair[]> {
  const results = await aqlQuery(
    q('transactions')
      .filter({ [conditionsOpKey]: filters })
      .filter({
        $and: [
          { date: { $gte: monthUtils.firstDayOfMonth(start) } },
          { date: { $lte: monthUtils.lastDayOfMonth(end) } },
        ],
      })
      .filter({ transfer_id: { $ne: null }, 'account.offbudget': false })
      .select([
        { id: 'id' },
        { amount: 'amount' },
        { accountId: { $id: '$account.id' } },
        { accountName: { $id: '$account.name' } },
        { transfer_id: 'transfer_id' },
      ]),
  );

  const raw_results: TransferEntry[] = results.data.map(
    (row: {
      id?: string;
      amount?: number;
      accountId?: string;
      accountName?: string;
      transfer_id?: string;
    }) =>
      ({
        id: row.id ?? '',
        amount: row.amount ?? 0,
        accountId: row.accountId ?? '',
        accountName: row.accountName ?? '',
        transfer_id: row.transfer_id ?? '',
      }) satisfies TransferEntry,
  );

  return aggregateTransferPairs(raw_results);
}

export function aggregateTransferPairs(
  rawResults: TransferEntry[],
): TransferPair[] {
  const byId = new Map<string, TransferEntry>();
  const byAccountId = new Map<string, string>();
  const transferGraph: WeightedTransferGraph = new Map();

  rawResults.forEach((transfer: TransferEntry) => {
    byId.set(String(transfer.id), transfer);
    byAccountId.set(String(transfer.accountId), transfer.accountName);
  });

  rawResults.forEach((from: TransferEntry) => {
    const to = byId.get(String(from.transfer_id));
    if (!to) return;

    if (from.accountId > to.accountId) return;

    const sourceAccountId = from.amount < 0 ? from.accountId : to.accountId;
    const targetAccountId =
      sourceAccountId === from.accountId ? to.accountId : from.accountId;
    if (sourceAccountId === targetAccountId || from.amount === 0) return;

    const children = transferGraph.get(sourceAccountId) ?? new Map();
    children.set(
      targetAccountId,
      (children.get(targetAccountId) ?? 0) + Math.abs(from.amount),
    );
    transferGraph.set(sourceAccountId, children);
  });

  cancelTransferCycles(transferGraph);

  return Array.from(transferGraph.entries())
    .flatMap(([fromAccountId, children]) =>
      Array.from(children.entries()).map(([toAccountId, amount]) => ({
        fromAccountId,
        fromAccountName: byAccountId.get(fromAccountId) || '',
        toAccountId,
        toAccountName: byAccountId.get(toAccountId) || '',
        amount,
      })),
    )
    .sort(
      (first, second) =>
        first.fromAccountId.localeCompare(second.fromAccountId) ||
        first.toAccountId.localeCompare(second.toAccountId),
    ) satisfies TransferPair[];
}

function cancelTransferCycles(graph: WeightedTransferGraph): void {
  while (true) {
    const cycle = findDirectedCycle(
      graph.keys(),
      accountId => graph.get(accountId)?.keys() ?? [],
    );
    if (!cycle) return;

    const cycleAmount = Math.min(
      ...cycle.map(
        ([fromAccountId, toAccountId]) =>
          graph.get(fromAccountId)?.get(toAccountId) ?? 0,
      ),
    );

    cycle.forEach(([fromAccountId, toAccountId]) => {
      const children = graph.get(fromAccountId);
      if (!children) return;

      const remainingAmount = (children.get(toAccountId) ?? 0) - cycleAmount;
      if (remainingAmount > 0) {
        children.set(toAccountId, remainingAmount);
      } else {
        children.delete(toAccountId);
      }
      if (children.size === 0) {
        graph.delete(fromAccountId);
      }
    });
  }
}

export function createBudgetGraph(
  categoryData: CategoryEntry[],
  aggregated: AggregatedBudget,
): Graph {
  const graph: Graph = new Map();

  // Add initial budget nodes with no links
  addNode(graph, SpecialNodeKeys.Budgeted, GraphLayers.Budget, 'Budgeted');
  addNode(
    graph,
    SpecialNodeKeys.AvailableIncome,
    GraphLayers.Account,
    'Available funds',
  );

  categoryData.forEach(entry => {
    if (entry.isIncome) {
      // Income category > Available income
      addNode(
        graph,
        entry.categoryId,
        GraphLayers.IncomeCategory,
        entry.category,
      );
      addValueToLink(
        graph,
        entry.categoryId,
        SpecialNodeKeys.AvailableIncome,
        entry.value,
      );
    } else {
      if (entry.value >= 0) {
        // Budgeted > Category group > Category
        addNode(
          graph,
          entry.categoryGroupId,
          GraphLayers.CategoryGroup,
          entry.categoryGroup,
        );
        addNode(graph, entry.categoryId, GraphLayers.Category, entry.category);
        addValueToLink(
          graph,
          entry.categoryGroupId,
          entry.categoryId,
          entry.value,
        );
        addValueToLink(
          graph,
          SpecialNodeKeys.Budgeted,
          entry.categoryGroupId,
          entry.value,
        );
        addValueToLink(
          graph,
          SpecialNodeKeys.AvailableIncome,
          SpecialNodeKeys.Budgeted,
          entry.value,
        );
      } else {
        addNodeWithLabel(
          graph,
          entry.categoryId,
          GraphLayers.Account,
          'From {{category}}',
          { category: entry.category },
          true,
        );
        addValueToLink(
          graph,
          entry.categoryId,
          SpecialNodeKeys.Budgeted,
          Math.abs(entry.value),
        );
        addValueToLink(
          graph,
          SpecialNodeKeys.AvailableIncome,
          SpecialNodeKeys.Budgeted,
          entry.value,
        );
      }
    }
  });

  if (aggregated.toBudget > 0) {
    addNodeWithLabel(
      graph,
      SpecialNodeKeys.ToBudget,
      GraphLayers.CategoryGroup,
      'To budget',
      undefined,
      false,
    );
    addValueToLink(
      graph,
      SpecialNodeKeys.AvailableIncome,
      SpecialNodeKeys.ToBudget,
      aggregated.toBudget,
    );
  } else {
    addNodeWithLabel(
      graph,
      SpecialNodeKeys.ToBudget,
      GraphLayers.Account,
      'Overbudgeted',
      undefined,
      true,
    );
    addValueToLink(
      graph,
      SpecialNodeKeys.ToBudget,
      SpecialNodeKeys.Budgeted,
      Math.abs(aggregated.toBudget),
    );
    addValueToLink(
      graph,
      SpecialNodeKeys.AvailableIncome,
      SpecialNodeKeys.Budgeted,
      -Math.abs(aggregated.toBudget),
    );
  }

  addNodeWithLabel(
    graph,
    SpecialNodeKeys.FromPrevMonth,
    GraphLayers.IncomeCategory,
    'From {{month}}',
    { month: monthUtils.prevMonth(aggregated.startMonth) },
  );
  addValueToLink(
    graph,
    SpecialNodeKeys.FromPrevMonth,
    SpecialNodeKeys.AvailableIncome,
    aggregated.fromPreviousMonth,
  );
  addNodeWithLabel(
    graph,
    SpecialNodeKeys.ForNextMonth,
    GraphLayers.Budget,
    'For {{month}}',
    { month: monthUtils.nextMonth(aggregated.endMonth) },
  );
  addValueToLink(
    graph,
    SpecialNodeKeys.AvailableIncome,
    SpecialNodeKeys.ForNextMonth,
    aggregated.forNextMonth,
  );
  addNode(
    graph,
    SpecialNodeKeys.LastMonthOverspent,
    GraphLayers.Budget,
    'Overspent',
  );
  addValueToLink(
    graph,
    SpecialNodeKeys.AvailableIncome,
    SpecialNodeKeys.LastMonthOverspent,
    Math.abs(aggregated.lastMonthOverspent),
  );

  return graph;
}

export function createTransactionsGraph(
  categoryData: CategoryEntry[],
  transferData?: TransferPair[],
  groupAccounts?: boolean,
): Graph {
  function addAccountNode(accountId: string, accountName: string): void {
    if (accountId === SpecialNodeKeys.AllAccounts) {
      addNodeWithLabel(
        graph,
        accountId,
        GraphLayers.Account,
        'Income',
        undefined,
      );
    } else {
      addNode(graph, accountId, GraphLayers.Account, accountName);
    }
  }

  function addTransactionLink(
    from: NodeKey,
    to: NodeKey,
    entry: CategoryEntry,
  ) {
    addValueToLink(graph, from, to, entry.value);
    if (entry.value === 0) return;
    addTransactionScopesToLink(
      graph,
      from,
      to,
      entry.transactionScopes ?? [
        {
          accountId:
            entry.accountId === SpecialNodeKeys.AllAccounts
              ? null
              : (entry.accountId ?? null),
          categoryId: entry.categoryId,
          payeeId: entry.payeeId || null,
        },
      ],
    );
  }

  const graph: Graph = new Map();

  categoryData.forEach(entry => {
    if (entry.accountId && entry.accountName && entry.categoryId) {
      if (entry.isIncome) {
        if (entry.isNegative) {
          // Account > Income category
          addAccountNode(entry.accountId, entry.accountName);
          const negativeIncomeCategoryKey =
            entry.categoryId + SpecialNodeKeys.NegativeSuffix;
          const existingNode = graph.get(negativeIncomeCategoryKey);
          if (
            existingNode &&
            existingNode.labelKey !== (entry.payeeName || entry.category)
          ) {
            existingNode.labelKey = entry.category;
          }
          addNodeWithLabel(
            graph,
            negativeIncomeCategoryKey,
            GraphLayers.CategoryGroup,
            entry.payeeName || entry.category,
            undefined,
            true,
          );
          addTransactionLink(entry.accountId, negativeIncomeCategoryKey, entry);
        } else {
          // Payee > Income category > Account
          addNode(
            graph,
            entry.categoryId,
            GraphLayers.IncomeCategory,
            entry.category,
          );
          addAccountNode(entry.accountId, entry.accountName);
          addTransactionLink(entry.categoryId, entry.accountId, entry);
          if (entry.payeeId) {
            addNode(
              graph,
              entry.payeeId,
              GraphLayers.IncomePayee,
              entry.payeeName,
            );
            addTransactionLink(entry.payeeId, entry.categoryId, entry);
          }
        }
      } else {
        if (entry.isNegative) {
          // Account > Category group > Category
          addAccountNode(entry.accountId, entry.accountName);
          addNode(
            graph,
            entry.categoryGroupId,
            GraphLayers.CategoryGroup,
            entry.categoryGroup,
          );
          addNode(
            graph,
            entry.categoryId,
            GraphLayers.Category,
            entry.category,
          );
          addTransactionLink(entry.accountId, entry.categoryGroupId, entry);
          addTransactionLink(entry.categoryGroupId, entry.categoryId, entry);
        } else {
          // Payee > Category > Account
          const categoryKey = entry.categoryId + SpecialNodeKeys.NegativeSuffix;
          addNode(
            graph,
            categoryKey,
            GraphLayers.IncomeCategory,
            entry.category,
          );
          addAccountNode(entry.accountId, entry.accountName);
          addTransactionLink(categoryKey, entry.accountId, entry);
          if (entry.payeeId) {
            addNode(
              graph,
              entry.payeeId,
              GraphLayers.IncomePayee,
              entry.payeeName,
            );
            addTransactionLink(entry.payeeId, categoryKey, entry);
          } else {
            const noPayeeKey = entry.categoryId + SpecialNodeKeys.NoPayeeSuffix;
            addNode(
              graph,
              noPayeeKey,
              GraphLayers.IncomePayee,
              t('(No payee)'),
            );
            addTransactionLink(noPayeeKey, categoryKey, entry);
          }
        }
      }
    }
  });

  // If transfer data is provided, add links between accounts representing transfers.
  // Pair transactions strictly by transfer_id === id.
  if (transferData && transferData.length > 0 && !groupAccounts) {
    transferData.forEach((pair: TransferPair) => {
      addAccountNode(pair.fromAccountId, pair.fromAccountName);
      addAccountNode(pair.toAccountId, pair.toAccountName);
      addValueToLink(graph, pair.fromAccountId, pair.toAccountId, pair.amount);
    });
  }

  return graph;
}

export function addNode(
  graph: Graph,
  key: NodeKey,
  type: GraphLayer,
  name?: string,
) {
  if (!graph.has(key)) {
    graph.set(key, {
      to: new Map(),
      type,
      name,
    });
  }
}

export function addNodeWithLabel(
  graph: Graph,
  key: NodeKey,
  type: GraphLayer,
  labelKey: string,
  labelParams?: Record<string, string>,
  isNegative?: boolean,
) {
  if (!graph.has(key)) {
    graph.set(key, {
      to: new Map(),
      type,
      labelKey,
      labelParams,
      isNegative,
    });
  }
}

export function addValueToLink(
  graph: Graph,
  from: NodeKey,
  to: NodeKey,
  value: number,
) {
  const fromNode = graph.get(from);
  if (fromNode) {
    fromNode.to.set(to, (fromNode.to.get(to) ?? 0) + value);
  }
}

function addTransactionScopesToLink(
  graph: Graph,
  from: NodeKey,
  to: NodeKey,
  scopes: SankeyTransactionScope[],
) {
  const node = graph.get(from);
  if (!node || scopes.length === 0) return;

  const scopesByTarget = node.transactionScopesByTarget ?? new Map();
  const existing = scopesByTarget.get(to) ?? [];
  existing.push(...scopes);
  scopesByTarget.set(to, existing);
  node.transactionScopesByTarget = scopesByTarget;
}

export function getLayer(
  graph: Graph,
  key: NodeKey,
  layerCache?: Map<NodeKey, VisualLayerIndex>,
): number {
  const resolvedLayerCache = layerCache ?? new Map<NodeKey, VisualLayerIndex>();

  const cachedLayer = resolvedLayerCache.get(key);
  if (cachedLayer !== undefined) {
    return cachedLayer;
  }

  if (!graph.has(key)) {
    resolvedLayerCache.set(key, 0);
    return 0;
  }

  const computedLayers = getLayersByStronglyConnectedComponents(graph);
  computedLayers.forEach((layer, nodeKey) => {
    resolvedLayerCache.set(nodeKey, layer);
  });

  return resolvedLayerCache.get(key) ?? 0;
}

function getLayersByStronglyConnectedComponents(
  graph: Graph,
): Map<NodeKey, VisualLayerIndex> {
  const components = getStronglyConnectedComponents(graph.keys(), nodeKey =>
    Array.from(graph.get(nodeKey)?.to.keys() ?? []).filter(childKey =>
      graph.has(childKey),
    ),
  );
  const componentByNode = new Map<NodeKey, number>();
  components.forEach((component, componentIndex) => {
    component.forEach(nodeKey => {
      componentByNode.set(nodeKey, componentIndex);
    });
  });

  const parentsByComponent = new Map<number, Set<number>>();
  for (
    let componentIndex = 0;
    componentIndex < components.length;
    componentIndex += 1
  ) {
    parentsByComponent.set(componentIndex, new Set());
  }

  for (const [sourceKey, sourceNode] of graph) {
    const sourceComponent = componentByNode.get(sourceKey);
    if (sourceComponent === undefined) {
      continue;
    }

    for (const targetKey of sourceNode.to.keys()) {
      const targetComponent = componentByNode.get(targetKey);
      if (
        targetComponent === undefined ||
        targetComponent === sourceComponent
      ) {
        continue;
      }

      parentsByComponent.get(targetComponent)?.add(sourceComponent);
    }
  }

  const layerByComponent = new Map<number, VisualLayerIndex>();
  function resolveComponentLayer(componentIndex: number): VisualLayerIndex {
    const cachedComponentLayer = layerByComponent.get(componentIndex);
    if (cachedComponentLayer !== undefined) {
      return cachedComponentLayer;
    }

    const parents = parentsByComponent.get(componentIndex);
    if (!parents || parents.size === 0) {
      layerByComponent.set(componentIndex, 0);
      return 0;
    }

    const layer =
      1 + Math.max(...Array.from(parents).map(resolveComponentLayer));
    layerByComponent.set(componentIndex, layer);
    return layer;
  }

  const layerByNode = new Map<NodeKey, VisualLayerIndex>();
  for (const [nodeKey, componentIndex] of componentByNode) {
    layerByNode.set(nodeKey, resolveComponentLayer(componentIndex));
  }

  return layerByNode;
}

function getComputedNodeLayers(graph: Graph): Map<NodeKey, VisualLayerIndex> {
  const layerCache = new Map<NodeKey, VisualLayerIndex>();

  for (const key of graph.keys()) {
    getLayer(graph, key, layerCache);
  }

  return layerCache;
}

function isHiddenNodeKey(key: NodeKey): boolean {
  return key.endsWith(SpecialNodeKeys.HiddenSuffix);
}

// Identical connections let a node be absorbed without changing the layout or
// the values of any remaining ordinary nodes. Zero-sum links are excluded
// because cleanup would remove them and could change the layout.
function canReuseLayoutAfterMerge(
  graph: Graph,
  layers: Map<NodeKey, VisualLayerIndex>,
  key: NodeKey,
  otherKey: NodeKey,
): boolean {
  const node = graph.get(key);
  const other = graph.get(otherKey);
  if (
    !node ||
    !other ||
    layers.get(key) === undefined ||
    layers.get(key) !== layers.get(otherKey) ||
    node.to.has(key) ||
    node.to.has(otherKey) ||
    other.to.has(key) ||
    other.to.has(otherKey)
  ) {
    return false;
  }

  function sameConnections(a: number, b: number) {
    return (a === 0 && b === 0) || (a !== 0 && b !== 0 && a + b !== 0);
  }

  for (const [, source] of graph) {
    if (
      !sameConnections(source.to.get(key) ?? 0, source.to.get(otherKey) ?? 0)
    ) {
      return false;
    }
  }
  for (const target of new Set([...node.to.keys(), ...other.to.keys()])) {
    if (!sameConnections(node.to.get(target) ?? 0, other.to.get(target) ?? 0)) {
      return false;
    }
  }
  return true;
}

function groupOtherCategories(
  graph: Graph,
  categoryPercentage: number,
  layerFrom: GraphLayer,
  layerTo: GraphLayer,
  maxNodesPerLayer?: number,
): TooltipInfoMap {
  const toolTipInfoMap: TooltipInfoMap = new Map();
  const structuralKeys = new Set<string>(Object.values(SpecialNodeKeys));
  function isGroupableNode(key: NodeKey): boolean {
    const node = graph.get(key);
    return Boolean(
      node &&
      !key.endsWith(SpecialNodeKeys.OtherSuffix) &&
      !structuralKeys.has(key) &&
      !node.isNegative,
    );
  }

  if (categoryPercentage < 100) {
    const percentageGraph = cloneGraph(graph);
    cleanUpNodes(percentageGraph);
    addHiddenNodes(percentageGraph);
    const computedLayersByNode = getComputedNodeLayers(percentageGraph);
    const activeNodeKeys = new Set(percentageGraph.keys());
    const layerSums = new Map<string, number>();
    const incomingTotals = new Map<NodeKey, number>();

    graph.forEach((node, sourceKey) => {
      if (isHiddenNodeKey(sourceKey)) {
        return;
      }
      node.to.forEach((value, targetKey) => {
        if (!isHiddenNodeKey(targetKey)) {
          incomingTotals.set(
            targetKey,
            (incomingTotals.get(targetKey) ?? 0) + value,
          );
        }
      });
    });

    const percentageNodeValues = new Map<NodeKey, number>();

    function getPercentageGroup(
      data: NodeData,
      layer: VisualLayerIndex,
    ): string {
      return data.type === GraphLayers.Account
        ? `type:${data.type}`
        : `layer:${layer}`;
    }

    graph.forEach((data, key) => {
      if (isHiddenNodeKey(key)) {
        return;
      }

      const layer = computedLayersByNode.get(key);
      if (layer === undefined) {
        return;
      }

      const percentageGroup = getPercentageGroup(data, layer);
      const nodeValue = getPercentageNodeValue(
        graph,
        key,
        computedLayersByNode,
        incomingTotals,
      );
      percentageNodeValues.set(key, nodeValue);
      layerSums.set(
        percentageGroup,
        (layerSums.get(percentageGroup) ?? 0) + nodeValue,
      );
    });

    Object.values(GraphLayers).forEach(layer => {
      // Keep accounts visible unless their column exceeds the height limit.
      if (layer === GraphLayers.Account) return;

      const ordinaryNodes = nodesInLayer(graph, layer).filter(
        key => activeNodeKeys.has(key) && isGroupableNode(key),
      );
      const candidatesByOther = new Map<NodeKey, NodeKey[]>();

      for (const nodeKey of ordinaryNodes) {
        const node = graph.get(nodeKey);
        const visualLayer = computedLayersByNode.get(nodeKey);
        if (!node || visualLayer === undefined) {
          continue;
        }

        const percentageGroup = getPercentageGroup(node, visualLayer);
        const layerTotal = layerSums.get(percentageGroup) ?? 0;
        const nodeValue = percentageNodeValues.get(nodeKey) ?? 0;
        const percentage = layerTotal ? (nodeValue / layerTotal) * 100 : 0;
        if (nodeValue <= 0 || percentage >= categoryPercentage) {
          continue;
        }

        const otherKey = getOtherKey(node);
        const candidates = candidatesByOther.get(otherKey) ?? [];
        candidates.push(nodeKey);
        candidatesByOther.set(otherKey, candidates);
      }

      for (const candidates of candidatesByOther.values()) {
        if (candidates.length < 2) continue;
        for (const nodeKey of candidates) {
          moveToOther(graph, nodeKey, toolTipInfoMap);
        }
      }
    });
  }

  if (maxNodesPerLayer !== undefined) {
    let layout:
      | {
          layers: Map<NodeKey, VisualLayerIndex>;
          nodesByLayer: Map<VisualLayerIndex, NodeKey[]>;
          values: Map<NodeKey, number>;
          adjacentToHidden: Set<NodeKey>;
        }
      | undefined;
    while (true) {
      if (!layout) {
        // Plan against the same aligned columns as the final rendered graph.
        const layoutGraph = cloneGraph(graph);
        cleanUpNodes(layoutGraph);
        addHiddenNodes(layoutGraph);
        // Only rendered layers should count against the height limit. Keep the
        // full graph intact for totals, scopes, and the actual merge operation.
        filterGraphByLayers(layoutGraph, layerFrom, layerTo);
        const layers = getComputedNodeLayers(layoutGraph);
        const nodesByLayer = new Map<VisualLayerIndex, NodeKey[]>();

        // Removing a node with a hidden parent or child can free slots
        // in other columns, which the original graph cannot tell us about.
        const adjacentToHidden = new Set<NodeKey>();
        for (const [key, node] of layoutGraph) {
          for (const target of node.to.keys()) {
            if (isHiddenNodeKey(key)) adjacentToHidden.add(target);
            if (isHiddenNodeKey(target)) adjacentToHidden.add(key);
          }
          // Recharts reserves padding for hidden nodes too. Only nodes in
          // the original graph are eligible for merging.
          const visualLayer = layers.get(key);
          if (visualLayer === undefined) {
            continue;
          }

          const nodes = nodesByLayer.get(visualLayer) ?? [];
          nodes.push(key);
          nodesByLayer.set(visualLayer, nodes);
        }
        layout = { layers, nodesByLayer, values: new Map(), adjacentToHidden };
      }

      const { layers, nodesByLayer, values } = layout;
      function nodeValue(key: NodeKey): number {
        const cached = values.get(key);
        if (cached !== undefined) return cached;
        const value = getNodeValue(graph, key, layers);
        values.set(key, value);
        return value;
      }

      let nodeToDelete: NodeKey | undefined;
      let selectedNodes: NodeKey[] | undefined;
      for (const nodes of nodesByLayer.values()) {
        if (nodes.length <= maxNodesPerLayer) {
          continue;
        }
        const ordinaryNodes = nodes.filter(key => {
          if (!isGroupableNode(key)) {
            return false;
          }

          const node = graph.get(key);
          // Budgeted income nodes can carry a negative flow without the
          // isNegative flag; only positive inflows can join the positive Other.
          const isBudgetedIncome =
            node?.type === GraphLayers.IncomeCategory &&
            node.to.has(SpecialNodeKeys.AvailableIncome);
          return !isBudgetedIncome || nodeValue(key) > 0;
        });
        if (ordinaryNodes.length === 0) {
          continue;
        }

        const onlyOrdinaryNode = graph.get(ordinaryNodes[0]);
        if (
          ordinaryNodes.length === 1 &&
          onlyOrdinaryNode &&
          !nodes.includes(
            getOtherKey(onlyOrdinaryNode, layers.get(ordinaryNodes[0])),
          )
        ) {
          continue;
        }

        nodeToDelete = ordinaryNodes[0];
        selectedNodes = nodes;
        let smallestValue = nodeValue(nodeToDelete);
        for (const key of ordinaryNodes.slice(1)) {
          const value = nodeValue(key);
          if (value < smallestValue) {
            nodeToDelete = key;
            smallestValue = value;
          }
        }
        break;
      }
      if (nodeToDelete === undefined) {
        break;
      }
      const node = graph.get(nodeToDelete);
      const canReuseLayout =
        node &&
        !layout.adjacentToHidden.has(nodeToDelete) &&
        canReuseLayoutAfterMerge(
          graph,
          layers,
          nodeToDelete,
          getOtherKey(node, layers.get(nodeToDelete)),
        );
      moveToOther(
        graph,
        nodeToDelete,
        toolTipInfoMap,
        layers.get(nodeToDelete),
      );
      if (canReuseLayout && selectedNodes) {
        selectedNodes.splice(selectedNodes.indexOf(nodeToDelete), 1);
        layers.delete(nodeToDelete);
        values.delete(nodeToDelete);
      } else {
        layout = undefined;
      }
    }
  }

  return toolTipInfoMap;
}

export function nodesInLayer(graph: Graph, layer: GraphLayer): NodeKey[] {
  return Array.from(graph)
    .filter(([, data]) => data.type === layer)
    .map(([key]) => key);
}

function moveToOther(
  graph: Graph,
  key: NodeKey,
  toolTipInfoMap: TooltipInfoMap,
  layer?: VisualLayerIndex,
) {
  const nodeData = graph.get(key);
  if (!nodeData) {
    return;
  }

  // Get nodes connected to this node
  const toNodes = Array.from(graph.get(key)?.to.keys() ?? []);
  const fromNodes = Array.from(graph).filter(([, data]) => data.to.has(key));

  const otherKey = getOtherKey(nodeData, layer);
  // Refunds use an income-side graph node with a synthetic suffix, but the
  // transaction filter must use the underlying expense category's real ID.
  const drilldownMembers = key.endsWith(SpecialNodeKeys.NoPayeeSuffix)
    ? []
    : key.endsWith(SpecialNodeKeys.NegativeSuffix)
      ? nodeData.type === GraphLayers.IncomeCategory
        ? [key.slice(0, -SpecialNodeKeys.NegativeSuffix.length)]
        : []
      : (nodeData.otherMembers ?? [key]);

  // Make sure the Other node exists
  addNode(graph, otherKey, nodeData.type, 'Other');
  const otherNodeData = graph.get(otherKey);
  // Some `__NEGATIVE`-suffixed placeholder nodes (the refund-dominant
  // expense case in createTransactionsGraph) don't set `isNegative` and so
  // aren't excluded by isGroupableNode above - but their key isn't a real
  // category id, so it can't go into a drilldown filter. The same goes for
  // the synthetic `__NO_PAYEE` payee nodes.
  if (
    otherNodeData &&
    !key.endsWith(SpecialNodeKeys.NegativeSuffix) &&
    !key.endsWith(SpecialNodeKeys.NoPayeeSuffix)
  ) {
    otherNodeData.otherMembers = [...(otherNodeData.otherMembers ?? []), key];
  }

  fromNodes.forEach(([fromKey, fromData]) => {
    const linkValue = fromData.to.get(key);
    if (linkValue !== undefined) {
      const sourceData = graph.get(fromKey);
      const sourcePayeeIds =
        sourceData?.type === GraphLayers.IncomePayee
          ? fromKey.endsWith(SpecialNodeKeys.OtherSuffix)
            ? (sourceData.otherMembersByTarget?.get(key) ?? [])
            : fromKey.endsWith(SpecialNodeKeys.NoPayeeSuffix)
              ? []
              : [fromKey]
          : [];
      if (
        fromKey.endsWith(SpecialNodeKeys.OtherSuffix) &&
        sourcePayeeIds.length > 0 &&
        sourceData
      ) {
        const payeesByTarget =
          sourceData.otherMembersByTarget ?? new Map<NodeKey, NodeKey[]>();
        payeesByTarget.set(otherKey, [
          ...(payeesByTarget.get(otherKey) ?? []),
          ...sourcePayeeIds,
        ]);
        sourceData.otherMembersByTarget = payeesByTarget;
      }
      if (
        nodeData.type === GraphLayers.IncomeCategory &&
        sourcePayeeIds.length > 0 &&
        drilldownMembers.length > 0 &&
        otherNodeData
      ) {
        const pairs = drilldownMembers.flatMap(categoryId =>
          sourcePayeeIds.map(payeeId => ({ payeeId, categoryId })),
        );
        const pairsBySource =
          otherNodeData.otherPayeeCategoryPairsBySource ??
          new Map<NodeKey, SankeyPayeeCategoryPair[]>();
        pairsBySource.set(fromKey, [
          ...(pairsBySource.get(fromKey) ?? []),
          ...pairs,
        ]);
        otherNodeData.otherPayeeCategoryPairsBySource = pairsBySource;
      }
      if (drilldownMembers.length > 0 && otherNodeData) {
        const membersBySource =
          otherNodeData.otherMembersBySource ?? new Map<NodeKey, NodeKey[]>();
        membersBySource.set(fromKey, [
          ...(membersBySource.get(fromKey) ?? []),
          ...drilldownMembers,
        ]);
        otherNodeData.otherMembersBySource = membersBySource;
      }
      // Avoid creating self-links (otherKey -> otherKey) which can break
      // recursive layer computation.
      if (fromKey !== otherKey) {
        addValueToLink(graph, fromKey, otherKey, linkValue);
        addTransactionScopesToLink(
          graph,
          fromKey,
          otherKey,
          fromData.transactionScopesByTarget?.get(key) ?? [],
        );
        newAddTooltipInfo(
          toolTipInfoMap,
          fromKey,
          otherKey,
          graph.get(key)?.name ?? key,
          linkValue,
        );
      }
    }
  });
  toNodes.forEach(toKey => {
    const fromData = graph.get(key);
    const linkValue = fromData?.to.get(toKey);
    if (linkValue !== undefined) {
      if (drilldownMembers.length > 0 && otherNodeData) {
        const membersByTarget =
          otherNodeData.otherMembersByTarget ?? new Map<NodeKey, NodeKey[]>();
        membersByTarget.set(toKey, [
          ...(membersByTarget.get(toKey) ?? []),
          ...drilldownMembers,
        ]);
        otherNodeData.otherMembersByTarget = membersByTarget;
      }
      // Avoid creating self-links (otherKey -> otherKey)
      if (otherKey !== toKey) {
        addValueToLink(graph, otherKey, toKey, linkValue);
        addTransactionScopesToLink(
          graph,
          otherKey,
          toKey,
          fromData?.transactionScopesByTarget?.get(toKey) ?? [],
        );
        newAddTooltipInfo(
          toolTipInfoMap,
          otherKey,
          toKey,
          graph.get(key)?.name ?? key,
          linkValue,
        );
      }
    }
  });

  toNodes.forEach(toKey => {
    deleteLink(graph, key, toKey);
  });
  fromNodes.forEach(([fromKey]) => {
    deleteLink(graph, fromKey, key);
  });

  graph.delete(key);
}

function getOtherKey(node: NodeData, layer?: VisualLayerIndex): NodeKey {
  // Transfers can span account columns. Sharing a bucket would create cycles.
  if (node.type === GraphLayers.Account && layer !== undefined) {
    return `${node.type}-${layer}${SpecialNodeKeys.OtherSuffix}`;
  }
  return node.type + SpecialNodeKeys.OtherSuffix;
}

function newAddTooltipInfo(
  toolTipInfoMap: TooltipInfoMap,
  from: NodeKey,
  to: NodeKey,
  name: string,
  value: number,
) {
  if (!toolTipInfoMap.has(from)) {
    toolTipInfoMap.set(from, new Map());
  }
  const innerMap = toolTipInfoMap.get(from)!;
  const existingInfo = innerMap.get(to) ?? [];
  const existing = existingInfo.find(info => info.name === name);
  if (existing) {
    existing.value += value;
  } else {
    innerMap.set(to, [...existingInfo, { name, value }]);
  }
}

export function deleteLink(graph: Graph, from: NodeKey, to: NodeKey) {
  const fromNode = graph.get(from);
  if (fromNode) {
    fromNode.to.delete(to);
    fromNode.transactionScopesByTarget?.delete(to);
  }
}

export function sortGraph(
  graph: Graph,
  categorySort: SortMode = 'per-group',
  categories: CategoryGroupEntity[],
): Graph {
  const computedLayersByNode = getComputedNodeLayers(graph);
  const nodeValues = new Map<NodeKey, number>();
  function nodeValue(key: NodeKey): number {
    const cached = nodeValues.get(key);
    if (cached !== undefined) return cached;

    const value = getNodeValue(graph, key, computedLayersByNode);
    nodeValues.set(key, value);
    return value;
  }

  function sortRelatedNodesAroundAnchors(
    entries: Array<[string, NodeData]>,
    anchorLayer: GraphLayer,
    relatedLayer: GraphLayer,
    placement: 'before' | 'after',
  ) {
    const anchorKeys = nodesInLayer(graph, anchorLayer);

    anchorKeys.forEach(anchorKey => {
      const anchor = graph.get(anchorKey);
      if (!anchor) return;

      const relatedKeys =
        placement === 'after'
          ? Array.from(anchor.to.keys()).filter(
              key => graph.get(key)?.type === relatedLayer,
            )
          : Array.from(graph)
              .filter(
                ([, data]) =>
                  data.type === relatedLayer && data.to.has(anchorKey),
              )
              .map(([key]) => key);

      const relatedEntries = relatedKeys
        .map(key => entries.find(([entryKey]) => entryKey === key))
        .filter((entry): entry is [string, NodeData] => entry !== undefined);
      relatedEntries.sort(
        ([keyA], [keyB]) => nodeValue(keyB) - nodeValue(keyA),
      );

      const relatedKeysToMove = new Set(relatedKeys);
      const entriesWithoutRelated = entries.filter(
        ([entryKey]) => !relatedKeysToMove.has(entryKey),
      );
      const anchorIndex = entriesWithoutRelated.findIndex(
        ([entryKey]) => entryKey === anchorKey,
      );
      if (anchorIndex === -1) {
        return;
      }

      const insertionIndex =
        placement === 'before' ? anchorIndex : anchorIndex + 1;
      entriesWithoutRelated.splice(insertionIndex, 0, ...relatedEntries);
      entries.length = 0;
      entries.push(...entriesWithoutRelated);
    });
  }

  let sortedEntries: Array<[string, NodeData]>;
  if (categorySort === 'global') {
    sortedEntries = Array.from(graph.entries()).sort(
      ([keyA], [keyB]) => nodeValue(keyB) - nodeValue(keyA),
    );
    sortedEntries.forEach(([key]) => {
      if (key.endsWith(SpecialNodeKeys.OtherSuffix)) {
        moveNodeToEnd(sortedEntries, key);
      }
    });
  } else if (categorySort === 'per-group') {
    sortedEntries = Array.from(graph.entries()).sort(
      ([keyA], [keyB]) => nodeValue(keyB) - nodeValue(keyA),
    );

    sortRelatedNodesAroundAnchors(
      sortedEntries,
      GraphLayers.CategoryGroup,
      GraphLayers.Category,
      'after',
    );
    sortRelatedNodesAroundAnchors(
      sortedEntries,
      GraphLayers.IncomeCategory,
      GraphLayers.IncomePayee,
      'before',
    );
  } else {
    const used = new Set<NodeKey>();
    sortedEntries = [];

    // 1. Add entries by category group and subcategory order
    categories.forEach(group => {
      const groupNode = graph.get(group.id);
      if (groupNode) {
        sortedEntries.push([group.id, groupNode]);
        used.add(group.id);
      }

      if (group.categories && group.categories.length) {
        group.categories.forEach(cat => {
          const categoryNode = graph.get(cat.id);
          if (categoryNode) {
            sortedEntries.push([cat.id, categoryNode]);
            used.add(cat.id);
          }
        });
      }
    });

    // 2. Add all remaining entries that weren't used (preserving graph order)
    for (const [key, data] of graph) {
      if (!used.has(key)) {
        sortedEntries.push([key, data]);
      }
    }
  }

  // We always want certain nodes to be shown at the start/end of their layers
  sortedEntries
    .filter(([, nodeData]) => nodeData.isNegative)
    .forEach(([key]) => {
      moveNodeToStart(sortedEntries, key);
    });
  const toBudgetNode = graph.get(SpecialNodeKeys.ToBudget);
  if (toBudgetNode) {
    if (toBudgetNode.isNegative) {
      moveNodeToStart(sortedEntries, SpecialNodeKeys.ToBudget);
    } else {
      moveNodeToEnd(sortedEntries, SpecialNodeKeys.ToBudget);
    }
  }
  moveNodeToEnd(sortedEntries, SpecialNodeKeys.LastMonthOverspent);
  moveNodeToEnd(sortedEntries, SpecialNodeKeys.ForNextMonth);
  moveNodeToEnd(sortedEntries, SpecialNodeKeys.FromPrevMonth);
  return new Map(sortedEntries);
}

function moveOtherNodesToBottomOfLayers(graph: Graph) {
  const entries = Array.from(graph.entries());
  const layersByNode = getComputedNodeLayers(graph);
  const positionsByLayer = new Map<VisualLayerIndex, number[]>();

  entries.forEach(([key], index) => {
    const layer = layersByNode.get(key);
    if (layer === undefined) {
      return;
    }

    const positions = positionsByLayer.get(layer) ?? [];
    positions.push(index);
    positionsByLayer.set(layer, positions);
  });

  for (const positions of positionsByLayer.values()) {
    const nodes = positions.map(index => entries[index]);
    const orderedNodes = [
      ...nodes.filter(([key]) => !key.endsWith(SpecialNodeKeys.OtherSuffix)),
      ...nodes.filter(([key]) => key.endsWith(SpecialNodeKeys.OtherSuffix)),
    ];
    positions.forEach((position, index) => {
      entries[position] = orderedNodes[index];
    });
  }

  graph.clear();
  for (const [key, node] of entries) {
    graph.set(key, node);
  }
}

export function moveNodeToEnd(
  entries: Array<[string, NodeData]>,
  key: NodeKey,
) {
  const nodeIndex = entries.findIndex(([nodekey]) => nodekey === key);
  if (nodeIndex !== -1) {
    const [entry] = entries.splice(nodeIndex, 1);
    entries.push(entry);
  }
}

export function moveNodeToStart(
  entries: Array<[string, NodeData]>,
  key: NodeKey,
) {
  const nodeIndex = entries.findIndex(([nodekey]) => nodekey === key);
  if (nodeIndex !== -1) {
    const [entry] = entries.splice(nodeIndex, 1);
    entries.unshift(entry);
  }
}

// Sum of a node's outgoing link values, ignoring links into layout-only
// hidden nodes (which don't represent real money movement).
function getOutgoingValue(graph: Graph, key: NodeKey): number {
  const node = graph.get(key);
  if (!node) {
    return 0;
  }

  let total = 0;
  node.to.forEach((value, targetKey) => {
    if (!isHiddenNodeKey(targetKey)) {
      total += value ?? 0;
    }
  });
  return total;
}

// Sum of a node's incoming link values, ignoring links from layout-only
// hidden nodes. Unlike getNodeValue, this isn't root-position-dependent -
// it's the node's actual incoming total regardless of where it sits.
function getIncomingValue(graph: Graph, key: NodeKey): number {
  let total = 0;
  graph.forEach((data, sourceKey) => {
    if (!isHiddenNodeKey(sourceKey)) {
      total += data.to.get(key) ?? 0;
    }
  });
  return total;
}

export function getNodeValue(
  graph: Graph,
  key: NodeKey,
  computedLayersByNode?: Map<NodeKey, VisualLayerIndex>,
): number {
  const node = graph.get(key);
  if (node?.type === GraphLayers.IncomeCategory) {
    // Incoming links represent only deposits with payees. Use the outgoing
    // category-to-account links so deposits without payees are included too.
    let total = 0;
    node.to.forEach((value, targetKey) => {
      if (graph.get(targetKey)?.type === GraphLayers.Account) {
        total += value;
      }
    });
    return total;
  }

  const resolvedLayersByNode =
    computedLayersByNode ?? getComputedNodeLayers(graph);

  if ((resolvedLayersByNode.get(key) ?? 0) === 0) {
    // Look at outgoing links for root nodes
    return getOutgoingValue(graph, key);
  }

  const incomingValue = getIncomingValue(graph, key);
  // If the node is masked behind hidden nodes, use its visible outgoing flow.
  return incomingValue <= 0 ? getOutgoingValue(graph, key) : incomingValue;
}

function getPercentageNodeValue(
  graph: Graph,
  key: NodeKey,
  computedLayersByNode: Map<NodeKey, VisualLayerIndex>,
  incomingTotals?: Map<NodeKey, number>,
): number {
  const node = graph.get(key);
  if (!node) {
    return 0;
  }

  if (node.type === GraphLayers.IncomeCategory) {
    let total = 0;
    node.to.forEach((value, targetKey) => {
      if (
        !isHiddenNodeKey(targetKey) &&
        graph.get(targetKey)?.type === GraphLayers.Account &&
        value > 0
      ) {
        total += value;
      }
    });
    return total;
  }

  if (!incomingTotals) {
    return getNodeValue(graph, key, computedLayersByNode);
  }

  const incomingValue = incomingTotals.get(key) ?? 0;
  const value =
    (computedLayersByNode.get(key) ?? 0) === 0
      ? getOutgoingValue(graph, key)
      : incomingValue <= 0
        ? getOutgoingValue(graph, key)
        : incomingValue;
  return value;
}

export function addPercentageLabels(graph: Graph): void {
  const layerSums = new Map<string, number>();
  const computedLayersByNode = getComputedNodeLayers(graph);

  function getPercentageGroup(data: NodeData, layer: VisualLayerIndex): string {
    // Accounts can be split across visual columns by hidden alignment nodes,
    // but their percentages should still describe the account distribution.
    return data.type === GraphLayers.Account
      ? `type:${data.type}`
      : `layer:${layer}`;
  }

  // First pass: calculate visual-layer sums
  graph.forEach((_: NodeData, key: NodeKey) => {
    if (isHiddenNodeKey(key)) {
      return;
    }

    const layer = computedLayersByNode.get(key);
    if (layer === undefined) {
      return;
    }

    const nodeValue = getPercentageNodeValue(graph, key, computedLayersByNode);
    const percentageGroup = getPercentageGroup(graph.get(key)!, layer);
    layerSums.set(
      percentageGroup,
      (layerSums.get(percentageGroup) ?? 0) + nodeValue,
    );
  });

  // Second pass: assign percentage label to each node
  graph.forEach((data: NodeData, key: NodeKey) => {
    if (isHiddenNodeKey(key)) {
      data.percentageLabel = undefined;
      return;
    }

    const layer = computedLayersByNode.get(key);
    if (layer === undefined) {
      data.percentageLabel = undefined;
      return;
    }

    const nodeValue = getPercentageNodeValue(graph, key, computedLayersByNode);
    const percentageGroup = getPercentageGroup(data, layer);
    const layerTotal = layerSums.get(percentageGroup) ?? 1;
    const percentage = layerTotal ? (nodeValue / layerTotal) * 100 : 0;
    data.percentageLabel = `${percentage.toFixed(1)}%`;
  });
}

function addColors(graph: Graph) {
  const colors = getColorScale('qualitative');

  for (const key of graph.keys()) {
    const node = graph.get(key);
    if (node) {
      node.color = colors[colorIndexFromKey(key, colors.length)];
    }
  }

  setColor(graph, SpecialNodeKeys.ToBudget, theme.toBudgetPositive);
  graph.forEach((node, key) => {
    if (node.isNegative) {
      setColor(graph, key, theme.toBudgetNegative);
    }
  });
  setColor(graph, SpecialNodeKeys.LastMonthOverspent, theme.toBudgetNegative);
  setColor(graph, SpecialNodeKeys.FromPrevMonth, theme.reportsGray);
  setColor(graph, SpecialNodeKeys.ForNextMonth, theme.reportsGray);
  setColor(graph, SpecialNodeKeys.Budgeted, theme.reportsBlue);
  setColor(graph, SpecialNodeKeys.AvailableIncome, theme.reportsBlue);
  setColor(graph, SpecialNodeKeys.AllAccounts, theme.reportsBlue);
}

function colorIndexFromKey(key: string, colorCount: number): number {
  // Use the first three chars of the key (UUID) as a stable random value
  const hex = key.replace(/[^0-9a-f]/gi, '').slice(0, 3);
  const val = parseInt(hex || '0', 16);
  return val % colorCount;
}

function setColor(graph: Graph, key: NodeKey, color: string) {
  const node = graph.get(key);
  if (node) {
    node.color = color;
  }
}

export function addHiddenNodes(graph: Graph) {
  // Nodes with parents/children different than other nodes in the same layer might end up
  // in the wrong place in the graph. This fixes that, by adding extra, hidden nodes.

  // Group nodes by type
  const nodesByType: Partial<Record<GraphLayer, Array<[NodeKey, NodeData]>>> =
    {};

  for (const [key, node] of graph) {
    if (!nodesByType[node.type]) nodesByType[node.type] = [];
    nodesByType[node.type]!.push([key, node]);
  }

  const { typeHasParent, typeHasChild } = buildTypeConnectivity(
    graph,
    nodesByType,
  );

  const activeLayerOrder = GRAPH_LAYER_ORDER.filter(
    layer => (nodesByType[layer]?.length ?? 0) > 0,
  );
  const layerIndex = new Map<GraphLayer, number>();
  activeLayerOrder.forEach((layer, index) => {
    layerIndex.set(layer, index);
  });

  function addHiddenParentChain(key: NodeKey, type: GraphLayer) {
    const typeIndex = layerIndex.get(type);
    if (typeIndex === undefined || typeIndex <= 0) {
      return;
    }

    let childKey = key;
    for (let i = typeIndex - 1; i >= 0; i--) {
      const parentType = activeLayerOrder[i];
      if (!parentType) {
        continue;
      }
      const parentKey = `${key}_${parentType}${SpecialNodeKeys.HiddenSuffix}`;
      addNode(graph, parentKey, parentType, '');
      addValueToLink(graph, parentKey, childKey, -1);
      childKey = parentKey;
    }
  }

  function addHiddenChildChain(key: NodeKey, type: GraphLayer) {
    const typeIndex = layerIndex.get(type);
    if (
      typeIndex === undefined ||
      typeIndex < 0 ||
      typeIndex >= activeLayerOrder.length - 1
    ) {
      return;
    }

    let parentKey = key;
    for (let i = typeIndex + 1; i < activeLayerOrder.length; i++) {
      const childType = activeLayerOrder[i];
      if (!childType) {
        continue;
      }
      const childKey = `${key}_${childType}${SpecialNodeKeys.HiddenSuffix}`;
      addNode(graph, childKey, childType, '');
      addValueToLink(graph, parentKey, childKey, -1);
      parentKey = childKey;
    }
  }

  // Now: find and fix "problematic" nodes
  for (const typeStr in nodesByType) {
    if (!isGraphLayer(typeStr)) continue;
    const type = typeStr;
    const nodes = nodesByType[type];
    if (!nodes) continue;
    for (const [key, node] of nodes) {
      const nodeHasParent = hasParent(graph, key);
      const nodeHasChild = hasChild(node);
      if (!nodeHasParent && typeHasParent[type]) {
        // This node is at the wrong layer and needs hidden parents.
        addHiddenParentChain(key, type);
      }
      if (!nodeHasChild && typeHasChild[type]) {
        // This node is at the wrong layer and needs hidden children.
        addHiddenChildChain(key, type);
      }
    }
  }

  ensureCategoryGroupsFollowAccountLayers(graph);
}

function ensureCategoryGroupsFollowAccountLayers(graph: Graph) {
  let computedLayersByNode = getComputedNodeLayers(graph);

  let maxVisibleAccountLayer = -1;
  for (const [key, node] of graph) {
    if (node.type !== GraphLayers.Account || isHiddenNodeKey(key)) {
      continue;
    }

    const nodeLayer = computedLayersByNode.get(key);
    if (nodeLayer !== undefined && nodeLayer > maxVisibleAccountLayer) {
      maxVisibleAccountLayer = nodeLayer;
    }
  }

  if (maxVisibleAccountLayer < 0) {
    return;
  }

  const categoryGroupsToPush: NodeKey[] = [];
  for (const [key, node] of graph) {
    if (node.type !== GraphLayers.CategoryGroup) {
      continue;
    }

    const nodeLayer = computedLayersByNode.get(key);
    if (nodeLayer !== undefined && nodeLayer <= maxVisibleAccountLayer) {
      categoryGroupsToPush.push(key);
    }
  }

  for (const key of categoryGroupsToPush) {
    let currentLayer = computedLayersByNode.get(key);
    while (
      currentLayer !== undefined &&
      currentLayer <= maxVisibleAccountLayer
    ) {
      const deepestParent = getDeepestParentKey(
        graph,
        key,
        computedLayersByNode,
      );
      if (!deepestParent) {
        break;
      }

      const hiddenParentKey = `${key}_${GraphLayers.Account}_${currentLayer}${SpecialNodeKeys.HiddenSuffix}`;
      addNode(graph, hiddenParentKey, GraphLayers.Account, '');
      addValueToLink(graph, deepestParent, hiddenParentKey, -1);
      addValueToLink(graph, hiddenParentKey, key, -1);

      computedLayersByNode = getComputedNodeLayers(graph);
      currentLayer = computedLayersByNode.get(key);
    }
  }
}

function getDeepestParentKey(
  graph: Graph,
  nodeKey: NodeKey,
  computedLayersByNode: Map<NodeKey, VisualLayerIndex>,
): NodeKey | undefined {
  let deepestParent: NodeKey | undefined;
  let deepestLayer = -Infinity;

  for (const [parentKey, data] of graph) {
    if (!data.to.has(nodeKey)) {
      continue;
    }

    const parentLayer = computedLayersByNode.get(parentKey);
    if (parentLayer !== undefined && parentLayer > deepestLayer) {
      deepestLayer = parentLayer;
      deepestParent = parentKey;
    }
  }

  return deepestParent;
}

function buildTypeConnectivity(
  graph: Map<NodeKey, NodeData>,
  nodesByType: Partial<Record<GraphLayer, Array<[NodeKey, NodeData]>>>,
) {
  const typeHasParent = {} as Record<GraphLayer, boolean>;
  const typeHasChild = {} as Record<GraphLayer, boolean>;

  for (const typeStr in nodesByType) {
    if (!isGraphLayer(typeStr)) continue;
    const type = typeStr;
    const nodes = nodesByType[type];
    if (!nodes) continue;
    typeHasParent[type] = false;
    typeHasChild[type] = false;
    for (const [key, node] of nodes) {
      if (hasParent(graph, key)) typeHasParent[type] = true;
      if (hasChild(node)) typeHasChild[type] = true;
    }
  }
  return { typeHasParent, typeHasChild };
}

export function hasParent(
  graph: Map<NodeKey, NodeData>,
  key: NodeKey,
): boolean {
  for (const [_, data] of graph) {
    if (data.to.has(key)) return true;
  }
  return false;
}

export function hasChild(node: NodeData): boolean {
  return node.to.size > 0;
}

export function filterGraphByLayers(
  graph: Graph,
  layerFrom: GraphLayer,
  layerTo: GraphLayer,
): void {
  const layerIndices = new Map<string, number>();
  GRAPH_LAYER_ORDER.forEach((layer, index) => {
    layerIndices.set(layer, index);
  });

  const fromIndex = layerIndices.get(layerFrom);
  const toIndex = layerIndices.get(layerTo);

  if (fromIndex !== undefined && toIndex !== undefined) {
    const keysToDelete: NodeKey[] = [];
    graph.forEach((data, key) => {
      const nodeLayerIndex = layerIndices.get(data.type);
      if (nodeLayerIndex !== undefined) {
        if (nodeLayerIndex < fromIndex || nodeLayerIndex > toIndex) {
          keysToDelete.push(key);
        }
      }
    });

    keysToDelete.forEach(key => graph.delete(key));
    for (const [source, node] of graph) {
      for (const target of node.to.keys()) {
        if (!graph.has(target)) deleteLink(graph, source, target);
      }
    }
  }
}

export function cleanUpNodes(graph: Graph) {
  // 1. Remove all `.to` links with value ===0
  for (const [, node] of graph) {
    for (const [target, value] of node.to) {
      if (value === 0) {
        node.to.delete(target);
      }
    }
  }

  // 2. Find all nodes that are targets of remaining links ("has incoming link")
  const hasIncoming = new Set<NodeKey>();
  for (const [, node] of graph) {
    for (const target of node.to.keys()) {
      hasIncoming.add(target);
    }
  }

  // 3. Collect keys to remove (no incoming links and no outgoing links)
  const toDelete: NodeKey[] = [];
  for (const [key, node] of graph) {
    const hasOutgoing = node.to.size > 0;
    const incoming = hasIncoming.has(key);
    if (!hasOutgoing && !incoming) {
      toDelete.push(key);
    }
  }

  // 4. Remove these nodes from the graph
  for (const key of toDelete) {
    graph.delete(key);
  }
}

// Node keys that are synthetic placeholders (budget totals, income summary
// buckets, etc.) rather than real entity ids, so they can't be turned into a
// transaction filter.
const NON_DRILLDOWN_NODE_KEYS: ReadonlySet<string> = new Set([
  SpecialNodeKeys.ToBudget,
  SpecialNodeKeys.Budgeted,
  SpecialNodeKeys.LastMonthOverspent,
  SpecialNodeKeys.ForNextMonth,
  SpecialNodeKeys.FromPrevMonth,
  SpecialNodeKeys.AvailableIncome,
  SpecialNodeKeys.AllAccounts,
]);

// Category/CategoryGroup nodes are always the expense side and
// IncomeCategory/IncomePayee nodes always the income side (see
// createTransactionsGraph - the "isNegative" entries that would blur this
// land on a separate, suffixed node that's excluded below). Account nodes
// have no fixed direction: they can be a target for income links and a
// source for expense links at once.
const DRILLDOWN_BY_LAYER: Partial<
  Record<
    GraphLayer,
    { field: SankeyNodeDrilldownField; direction?: 'inflow' | 'outflow' }
  >
> = {
  [GraphLayers.Account]: { field: 'account' },
  [GraphLayers.Category]: { field: 'category', direction: 'outflow' },
  [GraphLayers.IncomeCategory]: { field: 'category', direction: 'inflow' },
  [GraphLayers.CategoryGroup]: { field: 'group', direction: 'outflow' },
  [GraphLayers.IncomePayee]: { field: 'payee', direction: 'inflow' },
};

function getNodeDrilldown(
  key: NodeKey,
  data: NodeData,
  payeeCategoryIds: Map<NodeKey, string[]>,
  otherMembersOverride?: NodeKey[],
): SankeyNodeDrilldown | undefined {
  const { type, isNegative, otherMembers } = data;
  if (
    NON_DRILLDOWN_NODE_KEYS.has(key) ||
    key.endsWith(SpecialNodeKeys.HiddenSuffix) ||
    key.endsWith(SpecialNodeKeys.NegativeSuffix) ||
    // Synthetic "(No payee)" node - its key isn't a real payee id.
    key.endsWith(SpecialNodeKeys.NoPayeeSuffix) ||
    // `isNegative` nodes are budget-mode accounting placeholders (e.g. the
    // "From {{category}}" overspend node, keyed by the category's own id
    // but typed as an Account) rather than the real entity their key names.
    isNegative
  ) {
    return undefined;
  }

  const mapping = DRILLDOWN_BY_LAYER[type];
  if (!mapping) {
    return undefined;
  }

  if (key.endsWith(SpecialNodeKeys.OtherSuffix)) {
    // The bucket itself isn't a real entity - drill down into everything
    // it absorbed instead.
    const members = otherMembersOverride ?? otherMembers;
    if (!members || members.length === 0) {
      return undefined;
    }
    return {
      field: mapping.field,
      id: members[0],
      ids: members,
      direction: mapping.direction,
      ...getCategoryScope(mapping.field, members, payeeCategoryIds),
    };
  }

  return {
    field: mapping.field,
    id: key,
    direction: mapping.direction,
    ...getCategoryScope(mapping.field, [key], payeeCategoryIds),
  };
}

function getSpecialCategoryDrilldown(
  key: NodeKey,
  data: NodeData,
): SankeyNodeDrilldown | undefined {
  if (!key.endsWith(SpecialNodeKeys.NegativeSuffix)) {
    return undefined;
  }

  const direction =
    data.type === GraphLayers.IncomeCategory
      ? 'inflow'
      : data.type === GraphLayers.CategoryGroup && data.isNegative
        ? 'outflow'
        : undefined;
  if (!direction) return undefined;

  return {
    field: 'category',
    id: key.slice(0, -SpecialNodeKeys.NegativeSuffix.length),
    direction,
  };
}

function getCategoryScope(
  field: SankeyNodeDrilldownField,
  payeeKeys: NodeKey[],
  payeeCategoryIds: Map<NodeKey, string[]>,
): Pick<SankeyNodeDrilldown, 'categoryIds'> {
  if (field !== 'payee') {
    return {};
  }
  const categoryIds = [
    ...new Set(payeeKeys.flatMap(key => payeeCategoryIds.get(key) ?? [])),
  ];
  return categoryIds.length > 0 ? { categoryIds } : {};
}

function uniqueTransactionScopes(scopes: SankeyTransactionScope[]) {
  return [
    ...new Map(
      scopes.map(scope => [
        JSON.stringify([scope.accountId, scope.categoryId, scope.payeeId]),
        scope,
      ]),
    ).values(),
  ];
}

export function convertToSankeyData(
  graph: Graph,
  toolTipInfoMap: TooltipInfoMap,
  totalsGraph: Graph = graph,
  payeeCategoryIds: Map<NodeKey, string[]> = new Map(),
): SankeyData {
  const scopesByNode = new Map<NodeKey, SankeyTransactionScope[]>();
  totalsGraph.forEach((node, sourceKey) => {
    node.transactionScopesByTarget?.forEach((scopes, targetKey) => {
      for (const key of [sourceKey, targetKey]) {
        const existing = scopesByNode.get(key) ?? [];
        existing.push(...scopes);
        scopesByNode.set(key, existing);
      }
    });
  });
  const nodes = Array.from(graph, ([key, data]) => {
    const transactionScopes = uniqueTransactionScopes(
      scopesByNode.get(key) ?? [],
    );
    const canUseScopedCategoryDrilldown =
      (key.endsWith(SpecialNodeKeys.NoPayeeSuffix) &&
        data.type === GraphLayers.IncomePayee) ||
      (key.endsWith(SpecialNodeKeys.NegativeSuffix) &&
        (data.type === GraphLayers.IncomeCategory ||
          data.type === GraphLayers.CategoryGroup)) ||
      (key.endsWith(SpecialNodeKeys.OtherSuffix) &&
        (data.type === GraphLayers.IncomeCategory ||
          data.type === GraphLayers.IncomePayee));
    const nodeDrilldown =
      getNodeDrilldown(key, data, payeeCategoryIds) ??
      (canUseScopedCategoryDrilldown && transactionScopes.length > 0
        ? { field: 'category' as const, id: transactionScopes[0].categoryId }
        : undefined);
    const drilldown =
      nodeDrilldown &&
      nodeDrilldown.field !== 'account' &&
      transactionScopes.length
        ? { ...nodeDrilldown, transactionScopes }
        : nodeDrilldown;
    // Some synthetic placeholder nodes (e.g. AvailableIncome, the
    // budget-mode overspend node) are typed as Account too, but aren't
    // real accounts - getNodeDrilldown already excludes them from
    // click-to-filter, so gate the in/out/net tooltip totals the same way.
    // AllAccounts is the exception: with "Group accounts" on, it stands in
    // for every real account, so it shows in/out/net totals for the grouped
    // flows.
    const showInOutTotals =
      (data.type === GraphLayers.Account && Boolean(drilldown)) ||
      key === SpecialNodeKeys.AllAccounts;

    return {
      key,
      name: data.labelKey
        ? t(data.labelKey, data.labelParams ?? {})
        : (data.name ?? key),
      percentageLabel: data.percentageLabel ?? '',
      color: data.color ?? undefined,
      drilldown,
      incomingLinkDrilldown: getSpecialCategoryDrilldown(key, data),
      inflow: showInOutTotals ? getIncomingValue(totalsGraph, key) : undefined,
      outflow: showInOutTotals ? getOutgoingValue(totalsGraph, key) : undefined,
    };
  });
  const nodeIndices = new Map(nodes.map((node, index) => [node.key, index]));
  const links: SankeyLink[] = [];
  for (const [key, data] of graph) {
    const source = nodeIndices.get(key);
    if (source === undefined) continue;
    for (const [targetKey, value] of data.to) {
      const target = nodeIndices.get(targetKey);
      if (target === undefined) continue;

      const tooltipInfo = toolTipInfoMap.get(key)?.get(targetKey) ?? [];

      tooltipInfo.sort((a, b) => b.value - a.value);

      let color: string | undefined;
      const sourceLayersWithOwnColor: readonly GraphLayer[] = [
        GraphLayers.IncomePayee,
        GraphLayers.IncomeCategory,
        GraphLayers.Account,
        GraphLayers.CategoryGroup,
      ];
      const targetLayersWithTargetColor: readonly GraphLayer[] = [
        GraphLayers.Category,
        GraphLayers.Budget,
      ];

      if (
        isGraphLayer(data.type) &&
        sourceLayersWithOwnColor.includes(data.type)
      ) {
        color = data.color;
      } else if (
        isGraphLayer(data.type) &&
        targetLayersWithTargetColor.includes(data.type)
      ) {
        const targetNode = graph.get(targetKey);
        color = targetNode ? targetNode.color : undefined;
      }

      // Specific color overrides
      if (targetKey === SpecialNodeKeys.LastMonthOverspent) {
        color = graph.get(SpecialNodeKeys.LastMonthOverspent)?.color;
      }
      if (targetKey.endsWith(SpecialNodeKeys.NegativeSuffix)) {
        color = graph.get(targetKey)?.color;
      }
      if (targetKey === SpecialNodeKeys.ToBudget) {
        color = graph.get(SpecialNodeKeys.ToBudget)?.color;
      }
      if (targetKey === SpecialNodeKeys.ForNextMonth) {
        color = graph.get(SpecialNodeKeys.ForNextMonth)?.color;
      }
      if (data.isNegative) {
        color = data.color;
      }

      const targetData = graph.get(targetKey);
      const sourceDrilldown = getNodeDrilldown(
        key,
        data,
        payeeCategoryIds,
        key.endsWith(SpecialNodeKeys.OtherSuffix)
          ? (data.otherMembersByTarget?.get(targetKey) ?? [])
          : undefined,
      );
      const payeeCategoryPairs =
        targetData?.otherPayeeCategoryPairsBySource?.get(key);
      const linkSourceDrilldown =
        sourceDrilldown && payeeCategoryPairs?.length
          ? { ...sourceDrilldown, payeeCategoryPairs }
          : sourceDrilldown;
      const targetDrilldown = targetData
        ? getNodeDrilldown(
            targetKey,
            targetData,
            payeeCategoryIds,
            targetKey.endsWith(SpecialNodeKeys.OtherSuffix)
              ? (targetData.otherMembersBySource?.get(key) ?? [])
              : undefined,
          )
        : undefined;
      const specialCategoryDrilldown =
        targetDrilldown ??
        (sourceDrilldown && targetData
          ? getSpecialCategoryDrilldown(targetKey, targetData)
          : undefined);

      const transactionScopes = uniqueTransactionScopes(
        data.transactionScopesByTarget?.get(targetKey) ?? [],
      );
      const drilldowns = [linkSourceDrilldown, specialCategoryDrilldown].filter(
        (drilldown): drilldown is SankeyNodeDrilldown => Boolean(drilldown),
      );
      if (transactionScopes.length > 0) {
        if (drilldowns.length === 0) {
          drilldowns.push({
            field: 'category',
            id: transactionScopes[0].categoryId,
          });
        }
        drilldowns[0] = { ...drilldowns[0], transactionScopes };
      }

      links.push({
        source,
        target,
        value,
        tooltipInfo,
        drilldowns,
        color: color ?? undefined,
      });
    }
  }

  return {
    nodes,
    links,
  };
}
