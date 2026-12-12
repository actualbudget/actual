import {
  clearServer,
  initServer,
} from '@actual-app/core/platform/client/connection';
import type { QueryState } from '@actual-app/core/shared/query';
import type { RuleConditionEntity } from '@actual-app/core/types/models';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  addHiddenNodes,
  addNode,
  addPercentageLabels,
  addValueToLink,
  aggregateCategoryData,
  aggregateTransferPairs,
  buildSankeyData,
  cleanUpNodes,
  convertToSankeyData,
  createBudgetGraph,
  createTransactionsGraph,
  createTransactionsSpreadsheet,
  deleteLink,
  filterCategoryGroups,
  filterGraphByLayers,
  getLayer,
  getNodeValue,
  GraphLayers,
  hasChild,
  hasParent,
  isGraphLayer,
  moveNodeToEnd,
  moveNodeToStart,
  nodesInLayer,
  sortGraph,
} from './sankey-spreadsheet';
import type { Graph, NodeData } from './sankey-spreadsheet';

vi.mock(
  '@actual-app/core/platform/client/connection',
  () => import('#mocks/connection'),
);

// Mock i18n
vi.mock('i18next', () => ({
  t: (key: string, params?: Record<string, string>) => {
    if (params && params.month) {
      return `translated: ${key} (${params.month})`;
    }
    if (params && params.category) {
      return `translated: ${key} (${params.category})`;
    }
    return `translated: ${key}`;
  },
}));

describe('sankey-spreadsheet', () => {
  describe('transaction spreadsheet', () => {
    afterEach(async () => {
      await clearServer();
    });

    it('fetches category aggregates once and preserves their order and account netting', async () => {
      const queries: QueryState[] = [];
      const filters = [{ payee: { $eq: 'p_shop' } }, { amount: { $gt: 0 } }];
      initServer({
        'make-filters-from-conditions': async () => ({ filters }),
        query: async query => {
          queries.push(query);
          return {
            data: [
              {
                categoryId: 'food',
                accountId: 'checking',
                accountName: 'Checking',
                payeeId: 'p_shop',
                payeeName: 'Shop',
                amount: -100,
              },
              {
                categoryId: 'food',
                accountId: 'savings',
                accountName: 'Savings',
                payeeId: 'p_shop',
                payeeName: 'Shop',
                amount: 20,
              },
              {
                categoryId: 'salary',
                accountId: 'checking',
                accountName: 'Checking',
                payeeId: null,
                payeeName: null,
                amount: 500,
              },
            ],
            dependencies: [],
          };
        },
      });
      const categories = [
        {
          id: 'income',
          name: 'Income',
          is_income: true,
          categories: [{ id: 'salary', name: 'Salary', group: 'income' }],
        },
        {
          id: 'expenses',
          name: 'Expenses',
          is_income: false,
          categories: [{ id: 'food', name: 'Food', group: 'expenses' }],
        },
      ];

      const ungrouped = await createTransactionsSpreadsheet(
        '2024-01',
        '2024-02',
        categories,
        [],
        'or',
        false,
        false,
      )();
      expect(queries).toHaveLength(1);
      expect(queries[0].filterExpressions).toContainEqual({ $or: filters });
      expect(queries[0].filterExpressions).toContainEqual({
        $and: [
          { date: { $gte: '2024-01-01' } },
          { date: { $lte: '2024-02-29' } },
        ],
      });
      expect(queries[0].filterExpressions).toContainEqual({
        category: { $oneof: ['salary', 'food'] },
        'account.offbudget': false,
      });
      expect(queries[0].groupExpressions).toEqual([
        { $id: '$category' },
        { $id: '$account' },
        { $id: '$payee' },
      ]);
      expect(queries[0].selectExpressions).toContainEqual({
        categoryId: { $id: '$category' },
      });
      expect(ungrouped.data).toEqual([
        expect.objectContaining({
          categoryId: 'salary',
          categoryGroupId: 'income',
          isIncome: true,
          value: 500,
          payeeId: '',
        }),
        expect.objectContaining({
          categoryId: 'food',
          accountId: 'checking',
          isNegative: true,
          value: 100,
        }),
        expect.objectContaining({
          categoryId: 'food',
          accountId: 'savings',
          isNegative: false,
          value: 20,
        }),
      ]);

      const grouped = await createTransactionsSpreadsheet(
        '2024-01',
        '2024-02',
        categories,
        [],
        'or',
        true,
        false,
      )();
      expect(queries).toHaveLength(2);
      expect(grouped.data).toEqual([
        expect.objectContaining({
          categoryId: 'salary',
          value: 500,
          isNegative: false,
        }),
        expect.objectContaining({
          categoryId: 'food',
          value: 80,
          isNegative: true,
          accountId: 'all_income',
        }),
      ]);
    });

    it('does not query transactions when there are no categories', async () => {
      const query = vi.fn(async () => ({ data: [], dependencies: [] }));
      initServer({
        'make-filters-from-conditions': async () => ({ filters: [] }),
        query,
      });

      const result = await createTransactionsSpreadsheet(
        '2024-01',
        '2024-01',
        [],
        [],
        'and',
        false,
        false,
      )();
      expect(result.data).toEqual([]);
      expect(query).not.toHaveBeenCalled();
    });

    it('still fetches transfers when there are no categories', async () => {
      const query = vi.fn(async () => ({
        data: [
          {
            id: 'outgoing',
            transfer_id: 'incoming',
            accountId: 'a',
            accountName: 'A',
            amount: -50,
          },
          {
            id: 'incoming',
            transfer_id: 'outgoing',
            accountId: 'b',
            accountName: 'B',
            amount: 50,
          },
        ],
        dependencies: [],
      }));
      initServer({
        'make-filters-from-conditions': async () => ({ filters: [] }),
        query,
      });

      const result = await createTransactionsSpreadsheet(
        '2024-01',
        '2024-01',
        [],
        [],
        'and',
        false,
        true,
      )();
      expect(result.data).toEqual([]);
      expect(result.transferData).toEqual([
        {
          fromAccountId: 'a',
          fromAccountName: 'A',
          toAccountId: 'b',
          toAccountName: 'B',
          amount: 50,
        },
      ]);
      expect(query).toHaveBeenCalledOnce();
    });
  });

  describe('isGraphLayer', () => {
    it('returns true for valid graph layers', () => {
      expect(isGraphLayer('payee')).toBe(true);
      expect(isGraphLayer('income_category')).toBe(true);
      expect(isGraphLayer('account')).toBe(true);
      expect(isGraphLayer('budget')).toBe(true);
      expect(isGraphLayer('category_group')).toBe(true);
      expect(isGraphLayer('category')).toBe(true);
    });

    it('returns false for invalid values', () => {
      expect(isGraphLayer('invalid')).toBe(false);
      expect(isGraphLayer('')).toBe(false);
      expect(isGraphLayer(123)).toBe(false);
      expect(isGraphLayer(null)).toBe(false);
      expect(isGraphLayer(undefined)).toBe(false);
    });
  });

  describe('addNode', () => {
    it('adds a new node to the graph', () => {
      const graph: Graph = new Map();
      addNode(graph, 'node1', GraphLayers.Category, 'Category 1');

      expect(graph.has('node1')).toBe(true);
      const node = graph.get('node1');
      expect(node?.type).toBe(GraphLayers.Category);
      expect(node?.name).toBe('Category 1');
      expect(node?.to.size).toBe(0);
    });

    it('does not overwrite existing node', () => {
      const graph: Graph = new Map();
      addNode(graph, 'node1', GraphLayers.Category, 'Category 1');
      addNode(graph, 'node1', GraphLayers.Account, 'Account 1');

      const node = graph.get('node1');
      expect(node?.type).toBe(GraphLayers.Category);
      expect(node?.name).toBe('Category 1');
    });
  });

  describe('addValueToLink', () => {
    it('adds a link between nodes', () => {
      const graph: Graph = new Map();
      addNode(graph, 'source', GraphLayers.Category, 'Source');
      addNode(graph, 'target', GraphLayers.Category, 'Target');
      addValueToLink(graph, 'source', 'target', 100);

      const sourceNode = graph.get('source');
      expect(sourceNode?.to.get('target')).toBe(100);
    });

    it('accumulates values for same link', () => {
      const graph: Graph = new Map();
      addNode(graph, 'source', GraphLayers.Category, 'Source');
      addNode(graph, 'target', GraphLayers.Category, 'Target');
      addValueToLink(graph, 'source', 'target', 100);
      addValueToLink(graph, 'source', 'target', 50);

      const sourceNode = graph.get('source');
      expect(sourceNode?.to.get('target')).toBe(150);
    });

    it('does nothing if source node does not exist', () => {
      const graph: Graph = new Map();
      addValueToLink(graph, 'nonexistent', 'target', 100);

      expect(graph.size).toBe(0);
    });
  });

  describe('getLayer', () => {
    it('returns 0 for root nodes (no parents)', () => {
      const graph: Graph = new Map();
      addNode(graph, 'root', GraphLayers.Account, 'Root');

      expect(getLayer(graph, 'root')).toBe(0);
    });

    it('returns correct layer for nodes with parents', () => {
      const graph: Graph = new Map();
      addNode(graph, 'root', GraphLayers.Account, 'Root');
      addNode(graph, 'child', GraphLayers.Category, 'Child');
      addNode(graph, 'grandchild', GraphLayers.Category, 'Grandchild');
      addValueToLink(graph, 'root', 'child', 100);
      addValueToLink(graph, 'child', 'grandchild', 50);

      expect(getLayer(graph, 'root')).toBe(0);
      expect(getLayer(graph, 'child')).toBe(1);
      expect(getLayer(graph, 'grandchild')).toBe(2);
    });

    it('does not recurse infinitely when links form a cycle', () => {
      const graph: Graph = new Map();
      addNode(graph, 'account-a', GraphLayers.Account, 'Account A');
      addNode(graph, 'account-b', GraphLayers.Account, 'Account B');
      addValueToLink(graph, 'account-a', 'account-b', 100);
      addValueToLink(graph, 'account-b', 'account-a', 80);

      expect(() => getLayer(graph, 'account-a')).not.toThrow();
      expect(() => getLayer(graph, 'account-b')).not.toThrow();
      expect(Number.isFinite(getLayer(graph, 'account-a'))).toBe(true);
      expect(Number.isFinite(getLayer(graph, 'account-b'))).toBe(true);
    });

    it('uses a shared cache consistently across query orders for cyclic nodes', () => {
      const graph: Graph = new Map();
      addNode(graph, 'account-a', GraphLayers.Account, 'Account A');
      addNode(graph, 'account-b', GraphLayers.Account, 'Account B');
      addValueToLink(graph, 'account-a', 'account-b', 100);
      addValueToLink(graph, 'account-b', 'account-a', 80);

      const cacheFromAB = new Map<string, number>();
      getLayer(graph, 'account-a', cacheFromAB);
      getLayer(graph, 'account-b', cacheFromAB);

      const cacheFromBA = new Map<string, number>();
      getLayer(graph, 'account-b', cacheFromBA);
      getLayer(graph, 'account-a', cacheFromBA);

      expect(cacheFromAB.get('account-a')).toBe(cacheFromBA.get('account-a'));
      expect(cacheFromAB.get('account-b')).toBe(cacheFromBA.get('account-b'));
      expect(cacheFromAB.get('account-a')).toBe(cacheFromAB.get('account-b'));
    });
  });

  describe('nodesInLayer', () => {
    it('returns nodes in the specified layer', () => {
      const graph: Graph = new Map();
      addNode(graph, 'node1', GraphLayers.Category, 'Category 1');
      addNode(graph, 'node2', GraphLayers.Category, 'Category 2');
      addNode(graph, 'node3', GraphLayers.Account, 'Account 1');

      const categoryNodes = nodesInLayer(graph, GraphLayers.Category);
      expect(categoryNodes).toHaveLength(2);
      expect(categoryNodes).toContain('node1');
      expect(categoryNodes).toContain('node2');

      const accountNodes = nodesInLayer(graph, GraphLayers.Account);
      expect(accountNodes).toHaveLength(1);
      expect(accountNodes).toContain('node3');
    });

    it('returns empty array if no nodes in layer', () => {
      const graph: Graph = new Map();
      const result = nodesInLayer(graph, GraphLayers.Category);
      expect(result).toHaveLength(0);
    });
  });

  describe('hasParent', () => {
    it('returns true if node has a parent', () => {
      const graph: Graph = new Map();
      addNode(graph, 'parent', GraphLayers.Account, 'Parent');
      addNode(graph, 'child', GraphLayers.Category, 'Child');
      addValueToLink(graph, 'parent', 'child', 100);

      expect(hasParent(graph, 'child')).toBe(true);
    });

    it('returns false if node has no parent', () => {
      const graph: Graph = new Map();
      addNode(graph, 'orphan', GraphLayers.Category, 'Orphan');

      expect(hasParent(graph, 'orphan')).toBe(false);
    });
  });

  describe('hasChild', () => {
    it('returns true if node has children', () => {
      const node: NodeData = {
        to: new Map([['child1', 100]]),
        type: GraphLayers.Category,
      };

      expect(hasChild(node)).toBe(true);
    });

    it('returns false if node has no children', () => {
      const node: NodeData = {
        to: new Map(),
        type: GraphLayers.Category,
      };

      expect(hasChild(node)).toBe(false);
    });
  });

  describe('getNodeValue', () => {
    it('returns sum of outgoing links for root nodes', () => {
      const graph: Graph = new Map();
      addNode(graph, 'root', GraphLayers.Account, 'Root');
      addValueToLink(graph, 'root', 'child1', 100);
      addValueToLink(graph, 'root', 'child2', 200);

      expect(getNodeValue(graph, 'root')).toBe(300);
    });

    it('returns sum of incoming links for non-root nodes', () => {
      const graph: Graph = new Map();
      addNode(graph, 'root', GraphLayers.Account, 'Root');
      addNode(graph, 'child', GraphLayers.Category, 'Child');
      addValueToLink(graph, 'root', 'child', 150);

      expect(getNodeValue(graph, 'child')).toBe(150);
    });
  });

  describe('deleteLink', () => {
    it('deletes a link between nodes', () => {
      const graph: Graph = new Map();
      addNode(graph, 'source', GraphLayers.Category, 'Source');
      addNode(graph, 'target', GraphLayers.Category, 'Target');
      addValueToLink(graph, 'source', 'target', 100);

      deleteLink(graph, 'source', 'target');

      const sourceNode = graph.get('source');
      expect(sourceNode?.to.has('target')).toBe(false);
    });

    it('does nothing if source node does not exist', () => {
      const graph: Graph = new Map();
      deleteLink(graph, 'nonexistent', 'target');

      expect(graph.size).toBe(0);
    });
  });

  describe('moveNodeToEnd', () => {
    it('moves a node entry to the end of the array', () => {
      const entries: Array<[string, NodeData]> = [
        ['node1', { to: new Map(), type: GraphLayers.Category }],
        ['node2', { to: new Map(), type: GraphLayers.Category }],
        ['node3', { to: new Map(), type: GraphLayers.Category }],
      ];

      moveNodeToEnd(entries, 'node1');

      expect(entries[0][0]).toBe('node2');
      expect(entries[1][0]).toBe('node3');
      expect(entries[2][0]).toBe('node1');
    });

    it('does nothing if node not found', () => {
      const entries: Array<[string, NodeData]> = [
        ['node1', { to: new Map(), type: GraphLayers.Category }],
        ['node2', { to: new Map(), type: GraphLayers.Category }],
      ];

      moveNodeToEnd(entries, 'nonexistent');

      expect(entries[0][0]).toBe('node1');
      expect(entries[1][0]).toBe('node2');
    });
  });

  describe('moveNodeToStart', () => {
    it('moves a node entry to the start of the array', () => {
      const entries: Array<[string, NodeData]> = [
        ['node1', { to: new Map(), type: GraphLayers.Category }],
        ['node2', { to: new Map(), type: GraphLayers.Category }],
        ['node3', { to: new Map(), type: GraphLayers.Category }],
      ];

      moveNodeToStart(entries, 'node3');

      expect(entries[0][0]).toBe('node3');
      expect(entries[1][0]).toBe('node1');
      expect(entries[2][0]).toBe('node2');
    });

    it('does nothing if node not found', () => {
      const entries: Array<[string, NodeData]> = [
        ['node1', { to: new Map(), type: GraphLayers.Category }],
        ['node2', { to: new Map(), type: GraphLayers.Category }],
      ];

      moveNodeToStart(entries, 'nonexistent');

      expect(entries[0][0]).toBe('node1');
      expect(entries[1][0]).toBe('node2');
    });
  });

  describe('filterCategoryGroups', () => {
    const createCategoryGroup = (
      id: string,
      name: string,
      isIncome: boolean,
      categories: Array<{ id: string; name: string }>,
    ) => ({
      id,
      name,
      is_income: isIncome,
      categories: categories.map(c => ({
        ...c,
        spent: 0,
        budgeted: 0,
        balance: 0,
        received: 0,
      })),
    });

    it('returns all groups if no conditions', () => {
      const groups = [
        createCategoryGroup('g1', 'Group 1', false, [
          { id: 'c1', name: 'Cat 1' },
        ]),
        createCategoryGroup('g2', 'Group 2', false, [
          { id: 'c2', name: 'Cat 2' },
        ]),
      ];

      const result = filterCategoryGroups(groups, [], 'and');
      expect(result).toHaveLength(2);
    });

    it('filters by category id with "is" operator', () => {
      const groups = [
        createCategoryGroup('g1', 'Group 1', false, [
          { id: 'c1', name: 'Cat 1' },
          { id: 'c2', name: 'Cat 2' },
        ]),
      ];

      const conditions: RuleConditionEntity[] = [
        { field: 'category', op: 'is', value: 'c1', customName: '' },
      ];

      const result = filterCategoryGroups(groups, conditions, 'and');
      expect(result).toHaveLength(1);
      expect(result[0].categories).toHaveLength(1);
      expect(result[0].categories[0].id).toBe('c1');
    });

    it('filters by category id with "isNot" operator', () => {
      const groups = [
        createCategoryGroup('g1', 'Group 1', false, [
          { id: 'c1', name: 'Cat 1' },
          { id: 'c2', name: 'Cat 2' },
        ]),
      ];

      const conditions: RuleConditionEntity[] = [
        { field: 'category', op: 'isNot', value: 'c1', customName: '' },
      ];

      const result = filterCategoryGroups(groups, conditions, 'and');
      expect(result).toHaveLength(1);
      expect(result[0].categories).toHaveLength(1);
      expect(result[0].categories[0].id).toBe('c2');
    });

    it('filters by category name with "contains" operator', () => {
      const groups = [
        createCategoryGroup('g1', 'Group 1', false, [
          { id: 'c1', name: 'Groceries' },
          { id: 'c2', name: 'Entertainment' },
        ]),
      ];

      const conditions: RuleConditionEntity[] = [
        {
          field: 'category',
          op: 'contains',
          value: 'groceries',
          customName: '',
        },
      ];

      const result = filterCategoryGroups(groups, conditions, 'and');
      expect(result).toHaveLength(1);
      expect(result[0].categories).toHaveLength(1);
      expect(result[0].categories[0].name).toBe('Groceries');
    });

    it('filters by category group with "is" operator', () => {
      const groups = [
        createCategoryGroup('g1', 'Group 1', false, [
          { id: 'c1', name: 'Cat 1' },
        ]),
        createCategoryGroup('g2', 'Group 2', false, [
          { id: 'c2', name: 'Cat 2' },
        ]),
      ];

      const conditions: RuleConditionEntity[] = [
        { field: 'category_group', op: 'is', value: 'g2', customName: '' },
      ];

      const result = filterCategoryGroups(groups, conditions, 'and');
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('g2');
    });

    it('returns empty if no categories match', () => {
      const groups = [
        createCategoryGroup('g1', 'Group 1', false, [
          { id: 'c1', name: 'Cat 1' },
        ]),
      ];

      const conditions: RuleConditionEntity[] = [
        { field: 'category', op: 'is', value: 'nonexistent', customName: '' },
      ];

      const result = filterCategoryGroups(groups, conditions, 'and');
      expect(result).toHaveLength(0);
    });

    it('handles "oneOf" operator for category', () => {
      const groups = [
        createCategoryGroup('g1', 'Group 1', false, [
          { id: 'c1', name: 'Cat 1' },
          { id: 'c2', name: 'Cat 2' },
          { id: 'c3', name: 'Cat 3' },
        ]),
      ];

      const conditions: RuleConditionEntity[] = [
        { field: 'category', op: 'oneOf', value: ['c1', 'c3'], customName: '' },
      ];

      const result = filterCategoryGroups(groups, conditions, 'and');
      expect(result).toHaveLength(1);
      expect(result[0].categories).toHaveLength(2);
      expect(result[0].categories.map(c => c.id)).toContain('c1');
      expect(result[0].categories.map(c => c.id)).toContain('c3');
    });
  });

  describe('createBudgetGraph', () => {
    it('creates a graph with income and expense categories', () => {
      const categoryData = [
        {
          categoryGroup: 'Income',
          categoryGroupId: 'g_income',
          category: 'Salary',
          categoryId: 'c_salary',
          value: 5000,
          isIncome: true,
          isNegative: false,
        },
        {
          categoryGroup: 'Food',
          categoryGroupId: 'g_food',
          category: 'Groceries',
          categoryId: 'c_groceries',
          value: 500,
          isIncome: false,
          isNegative: false,
        },
      ];

      const aggregated = {
        toBudget: 1000,
        fromPreviousMonth: 200,
        lastMonthOverspent: 0,
        categoryGroupsMap: new Map(),
        forNextMonth: 300,
        startMonth: '2024-01',
        endMonth: '2024-01',
      };

      const graph = createBudgetGraph(categoryData, aggregated);

      expect(graph.has('c_salary')).toBe(true);
      expect(graph.has('c_groceries')).toBe(true);
      expect(graph.has('budgeted')).toBe(true);
      expect(graph.has('available_income')).toBe(true);
      expect(graph.has('to_budget')).toBe(true);
    });

    it('marks to_budget as overbudgeted when negative', () => {
      const categoryData: Array<{
        categoryGroup: string;
        categoryGroupId: string;
        category: string;
        categoryId: string;
        value: number;
        isIncome: boolean;
        isNegative: false;
      }> = [];

      const aggregated = {
        toBudget: -500,
        fromPreviousMonth: 0,
        lastMonthOverspent: 0,
        categoryGroupsMap: new Map(),
        forNextMonth: 0,
        startMonth: '2024-01',
        endMonth: '2024-01',
      };

      const graph = createBudgetGraph(categoryData, aggregated);
      const toBudgetNode = graph.get('to_budget');

      expect(toBudgetNode?.isNegative).toBe(true);
      expect(toBudgetNode?.labelKey).toBe('Overbudgeted');
    });
  });

  describe('createTransactionsGraph', () => {
    it('creates a graph with account and category nodes', () => {
      const categoryData = [
        {
          categoryGroup: 'Food',
          categoryGroupId: 'g_food',
          category: 'Groceries',
          categoryId: 'c_groceries',
          value: 100,
          isIncome: false,
          isNegative: true,
          accountName: 'Checking',
          accountId: 'a_checking',
        },
        {
          categoryGroup: 'Income',
          categoryGroupId: 'g_income',
          category: 'Salary',
          categoryId: 'c_salary',
          value: 5000,
          isIncome: true,
          isNegative: false,
          accountName: 'Checking',
          accountId: 'a_checking',
          payeeName: 'Employer',
          payeeId: 'p_employer',
        },
        {
          categoryGroup: 'Food',
          categoryGroupId: 'g_food',
          category: 'Refund',
          categoryId: 'c_refund',
          value: 25,
          isIncome: false,
          isNegative: false,
          accountName: 'Checking',
          accountId: 'a_checking',
          payeeName: 'Store',
          payeeId: 'p_store',
        },
      ];

      const graph = createTransactionsGraph(categoryData);

      expect(graph.has('a_checking')).toBe(true);
      expect(graph.has('c_groceries')).toBe(true);
      expect(graph.has('c_salary')).toBe(true);
      expect(graph.has('p_employer')).toBe(true);
      expect(graph.has('p_store')).toBe(true);
      expect(graph.get('p_store')?.to.get('c_refund__NEGATIVE')).toBe(25);
      expect(graph.get('c_refund__NEGATIVE')?.to.get('a_checking')).toBe(25);
    });

    it('includes refunds without a payee in the category value', () => {
      const graph = createTransactionsGraph([
        {
          categoryGroup: 'Food',
          categoryGroupId: 'g_food',
          category: 'Refund',
          categoryId: 'c_refund',
          value: 50,
          isIncome: false,
          isNegative: false,
          accountName: 'Checking',
          accountId: 'a_checking',
          payeeName: 'Store',
          payeeId: 'p_store',
        },
        {
          categoryGroup: 'Food',
          categoryGroupId: 'g_food',
          category: 'Refund',
          categoryId: 'c_refund',
          value: 50,
          isIncome: false,
          isNegative: false,
          accountName: 'Checking',
          accountId: 'a_checking',
        },
      ]);

      expect(graph.get('p_store')?.to.get('c_refund__NEGATIVE')).toBe(50);
      expect(
        graph.get('c_refund__NO_PAYEE')?.to.get('c_refund__NEGATIVE'),
      ).toBe(50);
      expect(getNodeValue(graph, 'c_refund__NEGATIVE')).toBe(100);
    });
  });

  describe('aggregateCategoryData', () => {
    const makeEntry = (overrides: Record<string, unknown>) => ({
      categoryGroup: 'Category Group',
      categoryGroupId: 'group',
      category: 'Category',
      categoryId: 'category',
      value: 100,
      isIncome: false,
      isNegative: false,
      accountName: 'Account',
      accountId: 'account',
      payeeName: 'Payee',
      payeeId: 'payee',
      ...overrides,
    });

    const cases = [
      {
        name: 'normal category payment',
        entries: [makeEntry({ value: 100, isNegative: true })],
        expected: [{ value: 100, isNegative: true, payeeId: 'payee' }],
      },
      {
        name: 'normal category deposit',
        entries: [makeEntry({ value: 100 })],
        expected: [{ value: 100, isNegative: false, payeeId: 'payee' }],
      },
      {
        name: 'normal category net payment',
        entries: [
          makeEntry({ accountId: 'one', value: 100, isNegative: true }),
          makeEntry({ accountId: 'two', value: 25 }),
        ],
        expected: [{ value: 75, isNegative: true, payeeId: 'payee' }],
      },
      {
        name: 'normal category net deposit',
        entries: [
          makeEntry({ accountId: 'one', value: 25, isNegative: true }),
          makeEntry({ accountId: 'two', value: 100 }),
        ],
        expected: [{ value: 75, isNegative: false, payeeId: 'payee' }],
      },
      {
        name: 'normal category zero net',
        entries: [
          makeEntry({ accountId: 'one', value: 100, isNegative: true }),
          makeEntry({ accountId: 'two', value: 100 }),
        ],
        expected: [],
      },
      {
        name: 'normal category keeps separate payees',
        entries: [
          makeEntry({ payeeId: 'one', payeeName: 'One' }),
          makeEntry({ payeeId: 'two', payeeName: 'Two' }),
        ],
        expected: [
          { value: 100, isNegative: false, payeeId: 'one' },
          { value: 100, isNegative: false, payeeId: 'two' },
        ],
      },
      {
        name: 'income category deposit',
        entries: [makeEntry({ isIncome: true })],
        expected: [{ value: 100, isNegative: false, payeeId: 'payee' }],
      },
      {
        name: 'income category payment',
        entries: [makeEntry({ isIncome: true, isNegative: true })],
        expected: [{ value: 100, isNegative: true, payeeId: 'payee' }],
      },
      {
        name: 'income category mixed flows with separate payees',
        entries: [
          makeEntry({
            isIncome: true,
            accountId: 'one',
            value: 100,
            payeeId: 'one',
            payeeName: 'One',
          }),
          makeEntry({
            isIncome: true,
            accountId: 'two',
            value: 25,
            isNegative: true,
            payeeId: 'one',
            payeeName: 'One',
          }),
          makeEntry({
            isIncome: true,
            accountId: 'two',
            value: 50,
            payeeId: 'two',
            payeeName: 'Two',
          }),
        ],
        expected: [
          { value: 75, isNegative: false, payeeId: 'one' },
          { value: 50, isNegative: false, payeeId: 'two' },
        ],
      },
    ] as const;

    it('keeps account-level flows when accounts are not grouped', () => {
      const entries = [makeEntry({ value: 100, isNegative: true })];

      expect(aggregateCategoryData(entries, false)).toEqual(entries);
    });

    it.each(cases)('$name', testCase => {
      const input = structuredClone(testCase.entries);
      const result = aggregateCategoryData(input, true);

      expect(result).toEqual(
        testCase.expected.map(expected =>
          expect.objectContaining({
            ...expected,
            accountId: 'all_income',
            accountName: 'all_income',
          }),
        ),
      );
      expect(input).toEqual(testCase.entries);
    });

    it('nets circular transfers between three accounts', () => {
      const transferData = aggregateTransferPairs([
        {
          id: 'a-to-b',
          transfer_id: 'b-to-a',
          accountId: 'account-a',
          accountName: 'Account A',
          amount: -100,
        },
        {
          id: 'b-to-a',
          transfer_id: 'a-to-b',
          accountId: 'account-b',
          accountName: 'Account B',
          amount: 100,
        },
        {
          id: 'b-to-c',
          transfer_id: 'c-to-b',
          accountId: 'account-b',
          accountName: 'Account B',
          amount: -100,
        },
        {
          id: 'c-to-b',
          transfer_id: 'b-to-c',
          accountId: 'account-c',
          accountName: 'Account C',
          amount: 100,
        },
        {
          id: 'c-to-a',
          transfer_id: 'a-to-c',
          accountId: 'account-c',
          accountName: 'Account C',
          amount: -100,
        },
        {
          id: 'a-to-c',
          transfer_id: 'c-to-a',
          accountId: 'account-a',
          accountName: 'Account A',
          amount: 100,
        },
      ]);
      const graph = createTransactionsGraph([], transferData);

      expect(graph).toEqual(new Map());
    });
  });

  describe('aggregateTransferPairs', () => {
    it('keeps transfer direction when source account id sorts after destination', () => {
      const transferPairs = aggregateTransferPairs([
        {
          id: 'tx-1',
          transfer_id: 'tx-2',
          accountId: 'z-account',
          accountName: 'Z Account',
          amount: -125,
        },
        {
          id: 'tx-2',
          transfer_id: 'tx-1',
          accountId: 'a-account',
          accountName: 'A Account',
          amount: 125,
        },
      ]);

      expect(transferPairs).toEqual([
        {
          fromAccountId: 'z-account',
          fromAccountName: 'Z Account',
          toAccountId: 'a-account',
          toAccountName: 'A Account',
          amount: 125,
        },
      ]);
    });

    it('nets reciprocal transfers and omits zero-value pairs', () => {
      const transferPairs = aggregateTransferPairs([
        {
          id: 'tx-1',
          transfer_id: 'tx-2',
          accountId: 'a-account',
          accountName: 'A Account',
          amount: -100,
        },
        {
          id: 'tx-2',
          transfer_id: 'tx-1',
          accountId: 'z-account',
          accountName: 'Z Account',
          amount: 100,
        },
        {
          id: 'tx-3',
          transfer_id: 'tx-4',
          accountId: 'z-account',
          accountName: 'Z Account',
          amount: -100,
        },
        {
          id: 'tx-4',
          transfer_id: 'tx-3',
          accountId: 'a-account',
          accountName: 'A Account',
          amount: 100,
        },
      ]);

      expect(transferPairs).toEqual([]);
    });

    it('cancels an unequal three-account cycle', () => {
      const transferPairs = aggregateTransferPairs([
        {
          id: 'a-to-b',
          transfer_id: 'b-to-a',
          accountId: 'a-account',
          accountName: 'A Account',
          amount: -100,
        },
        {
          id: 'b-to-a',
          transfer_id: 'a-to-b',
          accountId: 'b-account',
          accountName: 'B Account',
          amount: 100,
        },
        {
          id: 'b-to-c',
          transfer_id: 'c-to-b',
          accountId: 'b-account',
          accountName: 'B Account',
          amount: -100,
        },
        {
          id: 'c-to-b',
          transfer_id: 'b-to-c',
          accountId: 'c-account',
          accountName: 'C Account',
          amount: 100,
        },
        {
          id: 'c-to-a',
          transfer_id: 'a-to-c',
          accountId: 'c-account',
          accountName: 'C Account',
          amount: -40,
        },
        {
          id: 'a-to-c',
          transfer_id: 'c-to-a',
          accountId: 'a-account',
          accountName: 'A Account',
          amount: 40,
        },
      ]);

      expect(transferPairs).toEqual([
        {
          fromAccountId: 'a-account',
          fromAccountName: 'A Account',
          toAccountId: 'b-account',
          toAccountName: 'B Account',
          amount: 60,
        },
        {
          fromAccountId: 'b-account',
          fromAccountName: 'B Account',
          toAccountId: 'c-account',
          toAccountName: 'C Account',
          amount: 60,
        },
      ]);
    });

    it('uses lexicographical traversal for overlapping cycles', () => {
      const transferPairs = aggregateTransferPairs([
        {
          id: 'a-to-b',
          transfer_id: 'b-to-a',
          accountId: 'a-account',
          accountName: 'A Account',
          amount: -100,
        },
        {
          id: 'b-to-a',
          transfer_id: 'a-to-b',
          accountId: 'b-account',
          accountName: 'B Account',
          amount: 100,
        },
        {
          id: 'b-to-c',
          transfer_id: 'c-to-b',
          accountId: 'b-account',
          accountName: 'B Account',
          amount: -100,
        },
        {
          id: 'c-to-b',
          transfer_id: 'b-to-c',
          accountId: 'c-account',
          accountName: 'C Account',
          amount: 100,
        },
        {
          id: 'c-to-a',
          transfer_id: 'a-to-c',
          accountId: 'c-account',
          accountName: 'C Account',
          amount: -100,
        },
        {
          id: 'a-to-c',
          transfer_id: 'c-to-a',
          accountId: 'a-account',
          accountName: 'A Account',
          amount: 100,
        },
        {
          id: 'b-to-d',
          transfer_id: 'd-to-b',
          accountId: 'b-account',
          accountName: 'B Account',
          amount: -50,
        },
        {
          id: 'd-to-b',
          transfer_id: 'b-to-d',
          accountId: 'd-account',
          accountName: 'D Account',
          amount: 50,
        },
        {
          id: 'd-to-a',
          transfer_id: 'a-to-d',
          accountId: 'd-account',
          accountName: 'D Account',
          amount: -50,
        },
        {
          id: 'a-to-d',
          transfer_id: 'd-to-a',
          accountId: 'a-account',
          accountName: 'A Account',
          amount: 50,
        },
      ]);

      expect(transferPairs).toEqual([
        {
          fromAccountId: 'b-account',
          fromAccountName: 'B Account',
          toAccountId: 'd-account',
          toAccountName: 'D Account',
          amount: 50,
        },
        {
          fromAccountId: 'd-account',
          fromAccountName: 'D Account',
          toAccountId: 'a-account',
          toAccountName: 'A Account',
          amount: 50,
        },
      ]);
    });
  });

  describe('sortGraph', () => {
    it('sorts by global value when mode is global', () => {
      const graph: Graph = new Map();
      addNode(graph, 'node1', GraphLayers.Category, 'Node 1');
      addNode(graph, 'node2', GraphLayers.Category, 'Node 2');
      addNode(graph, 'node3', GraphLayers.Category, 'Node 3');
      addValueToLink(graph, 'node1', 'target', 100);
      addValueToLink(graph, 'node2', 'target', 300);
      addValueToLink(graph, 'node3', 'target', 200);

      const sorted = sortGraph(graph, 'global', []);

      const keys = Array.from(sorted.keys());
      expect(keys[0]).toBe('node2'); // 300
      expect(keys[1]).toBe('node3'); // 200
      expect(keys[2]).toBe('node1'); // 100
    });

    it('sorts by budget order when mode is budget-order', () => {
      const graph: Graph = new Map();
      addNode(graph, 'g1', GraphLayers.CategoryGroup, 'Group 1');
      addNode(graph, 'g2', GraphLayers.CategoryGroup, 'Group 2');
      addNode(graph, 'c1', GraphLayers.Category, 'Cat 1');
      addNode(graph, 'c2', GraphLayers.Category, 'Cat 2');
      addValueToLink(graph, 'g1', 'c1', 100);
      addValueToLink(graph, 'g2', 'c2', 200);

      const sorted = sortGraph(graph, 'budget-order', []);
      const keys = Array.from(sorted.keys());

      // Should follow the order in categories array
      expect(keys.indexOf('g1')).toBeLessThan(keys.indexOf('c1'));
      expect(keys.indexOf('g2')).toBeLessThan(keys.indexOf('c2'));
    });

    it('sorts payees according to income categories in per-group mode', () => {
      const graph: Graph = new Map();
      addNode(graph, 'payee1', GraphLayers.IncomePayee, 'Payee 1');
      addNode(graph, 'payee2', GraphLayers.IncomePayee, 'Payee 2');
      addNode(graph, 'payee3', GraphLayers.IncomePayee, 'Payee 3');
      addNode(graph, 'income1', GraphLayers.IncomeCategory, 'Income 1');
      addNode(graph, 'income2', GraphLayers.IncomeCategory, 'Income 2');
      addNode(graph, 'account1', GraphLayers.Account, 'Account 1');

      addValueToLink(graph, 'payee1', 'income1', 300);
      addValueToLink(graph, 'payee2', 'income2', 200);
      addValueToLink(graph, 'payee3', 'income2', 200);
      addValueToLink(graph, 'income1', 'account1', 300);
      addValueToLink(graph, 'income2', 'account1', 400);

      const sorted = sortGraph(graph, 'per-group', []);
      const keys = Array.from(sorted.keys());

      const payee1Index = keys.indexOf('payee1');
      const payee2Index = keys.indexOf('payee2');
      const payee3Index = keys.indexOf('payee3');

      expect(payee2Index).toBeLessThan(payee1Index);
      expect(payee3Index).toBeLessThan(payee1Index);
    });

    it('preserves value ordering in a large graph', () => {
      const graph: Graph = new Map();
      addNode(graph, 'account', GraphLayers.Account, 'Account');
      const groups = Array.from({ length: 6 }, (_, index) => `group-${index}`);
      const totals = new Map(groups.map(group => [group, 0]));
      groups.forEach(group =>
        addNode(graph, group, GraphLayers.CategoryGroup, group),
      );
      for (let index = 0; index < 240; index += 1) {
        const key = `category-${index}`;
        const group = groups[index % groups.length];
        const value = ((index * 31) % 97) + 1;
        addNode(graph, key, GraphLayers.Category, key);
        addValueToLink(graph, group, key, value);
        totals.set(group, (totals.get(group) ?? 0) + value);
      }
      groups.forEach(group =>
        addValueToLink(graph, 'account', group, totals.get(group) ?? 0),
      );

      const sorted = sortGraph(graph, 'per-group', []);
      const keys = Array.from(sorted.keys());
      for (const group of groups) {
        const values = keys
          .filter(key => graph.get(group)?.to.has(key))
          .map(key => graph.get(group)?.to.get(key) ?? 0);
        expect(values).toHaveLength(40);
        expect(values).toEqual([...values].sort((a, b) => b - a));
      }
    });
  });

  describe('addPercentageLabels', () => {
    it('adds percentage labels to all nodes', () => {
      const graph: Graph = new Map();
      addNode(graph, 'node1', GraphLayers.Category, 'Node 1');
      addNode(graph, 'node2', GraphLayers.Category, 'Node 2');
      addValueToLink(graph, 'node1', 'target', 250);
      addValueToLink(graph, 'node2', 'target', 750);

      addPercentageLabels(graph);

      const node1 = graph.get('node1');
      const node2 = graph.get('node2');

      // Total layer value = 1000, node1 = 25%, node2 = 75%
      expect(node1?.percentageLabel).toBe('25.0%');
      expect(node2?.percentageLabel).toBe('75.0%');
    });

    it('normalizes percentages per computed graph layer', () => {
      const graph: Graph = new Map();

      addNode(graph, 'account-root', GraphLayers.Account, 'Account A');
      addNode(graph, 'account-transfer', GraphLayers.Account, 'Account B');
      addNode(graph, 'group', GraphLayers.CategoryGroup, 'Group');
      addNode(graph, 'category', GraphLayers.Category, 'Category');

      addValueToLink(graph, 'account-root', 'account-transfer', 300);
      addValueToLink(graph, 'account-root', 'group', 100);
      addValueToLink(graph, 'group', 'category', 100);

      addHiddenNodes(graph);

      addPercentageLabels(graph);

      const percentagesByLayer = new Map<string, number>();

      for (const [key, node] of graph) {
        if (key.endsWith('__HIDDEN') || !node.percentageLabel) {
          continue;
        }

        const layer =
          node.type === GraphLayers.Account
            ? `type:${node.type}`
            : `layer:${getLayer(graph, key)}`;
        const percentage = Number.parseFloat(node.percentageLabel);
        percentagesByLayer.set(
          layer,
          (percentagesByLayer.get(layer) ?? 0) + percentage,
        );
      }

      expect(percentagesByLayer.size).toBeGreaterThan(0);

      for (const total of percentagesByLayer.values()) {
        expect(total).toBeCloseTo(100, 1);
      }
    });

    it('uses full category-to-account flows for income percentage labels', () => {
      const graph: Graph = new Map();
      addNode(graph, 'payee-a', GraphLayers.IncomePayee, 'Payee A');
      addNode(graph, 'payee-b', GraphLayers.IncomePayee, 'Payee B');
      addNode(graph, 'income-a', GraphLayers.IncomeCategory, 'Income A');
      addNode(graph, 'income-b', GraphLayers.IncomeCategory, 'Income B');
      addNode(graph, 'account-a', GraphLayers.Account, 'Account A');
      addNode(graph, 'account-b', GraphLayers.Account, 'Account B');
      addValueToLink(graph, 'payee-a', 'income-a', 90);
      addValueToLink(graph, 'income-a', 'account-a', 100);
      addValueToLink(graph, 'payee-b', 'income-b', 10);
      addValueToLink(graph, 'income-b', 'account-b', 100);

      addPercentageLabels(graph);

      expect(graph.get('income-a')?.percentageLabel).toBe('50.0%');
      expect(graph.get('income-b')?.percentageLabel).toBe('50.0%');
    });

    it('uses positive income flows when a category has cancelling amounts', () => {
      const graph: Graph = new Map();
      addNode(graph, 'income-a', GraphLayers.IncomeCategory, 'Income A');
      addNode(graph, 'income-b', GraphLayers.IncomeCategory, 'Income B');
      addNode(graph, 'account-a', GraphLayers.Account, 'Account A');
      addNode(graph, 'account-b', GraphLayers.Account, 'Account B');
      addNode(graph, 'account-c', GraphLayers.Account, 'Account C');
      addValueToLink(graph, 'income-a', 'account-a', 5);
      addValueToLink(graph, 'income-a', 'account-b', -5);
      addValueToLink(graph, 'income-b', 'account-c', 5);

      addPercentageLabels(graph);

      expect(graph.get('income-a')?.percentageLabel).toBe('50.0%');
      expect(graph.get('income-b')?.percentageLabel).toBe('50.0%');
    });

    it('includes accounts masked by hidden alignment nodes', () => {
      const graph: Graph = new Map();
      addNode(graph, 'account-a', GraphLayers.Account, 'Account A');
      addNode(graph, 'account-b', GraphLayers.Account, 'Account B');
      addNode(graph, 'account-b__HIDDEN', GraphLayers.IncomeCategory, '');
      addNode(graph, 'target', GraphLayers.Category, 'Target');
      addValueToLink(graph, 'account-a', 'target', 75);
      addValueToLink(graph, 'account-b__HIDDEN', 'account-b', -1);
      addValueToLink(graph, 'account-b', 'target', 25);

      addPercentageLabels(graph);

      expect(graph.get('account-a')?.percentageLabel).toBe('75.0%');
      expect(graph.get('account-b')?.percentageLabel).toBe('25.0%');
    });
  });

  describe('filterGraphByLayers', () => {
    it('keeps only nodes within the specified layer range', () => {
      const graph: Graph = new Map();
      addNode(graph, 'payee1', GraphLayers.IncomePayee, 'Payee 1');
      addNode(graph, 'cat1', GraphLayers.IncomeCategory, 'Income Cat 1');
      addNode(graph, 'acc1', GraphLayers.Account, 'Account 1');
      addNode(graph, 'budget', GraphLayers.Budget, 'Budgeted');
      addNode(graph, 'group1', GraphLayers.CategoryGroup, 'Group 1');
      addNode(graph, 'cat2', GraphLayers.Category, 'Category 2');

      filterGraphByLayers(
        graph,
        GraphLayers.Account,
        GraphLayers.CategoryGroup,
      );

      expect(graph.has('payee1')).toBe(false);
      expect(graph.has('cat1')).toBe(false);
      expect(graph.has('acc1')).toBe(true);
      expect(graph.has('budget')).toBe(true);
      expect(graph.has('group1')).toBe(true);
      expect(graph.has('cat2')).toBe(false);
    });

    it('filters correctly when the from layer is the first layer', () => {
      const graph: Graph = new Map();
      addNode(graph, 'payee1', GraphLayers.IncomePayee, 'Payee 1');
      addNode(graph, 'cat1', GraphLayers.IncomeCategory, 'Income Cat 1');
      addNode(graph, 'acc1', GraphLayers.Account, 'Account 1');
      addNode(graph, 'group1', GraphLayers.CategoryGroup, 'Group 1');
      addNode(graph, 'cat2', GraphLayers.Category, 'Category 2');

      filterGraphByLayers(
        graph,
        GraphLayers.IncomePayee,
        GraphLayers.CategoryGroup,
      );

      expect(graph.has('payee1')).toBe(true);
      expect(graph.has('cat1')).toBe(true);
      expect(graph.has('acc1')).toBe(true);
      expect(graph.has('group1')).toBe(true);
      expect(graph.has('cat2')).toBe(false);
    });
  });

  describe('cleanUpNodes', () => {
    it('removes nodes with no incoming or outgoing links', () => {
      const graph: Graph = new Map();
      addNode(graph, 'used1', GraphLayers.Category, 'Used 1');
      addNode(graph, 'used2', GraphLayers.Category, 'Used 2');
      addNode(graph, 'orphan', GraphLayers.Category, 'Orphan');
      addValueToLink(graph, 'used1', 'used2', 100);

      cleanUpNodes(graph);

      expect(graph.has('used1')).toBe(true);
      expect(graph.has('used2')).toBe(true);
      expect(graph.has('orphan')).toBe(false);
    });

    it('removes zero-value links before cleaning', () => {
      const graph: Graph = new Map();
      addNode(graph, 'node1', GraphLayers.Category, 'Node 1');
      addNode(graph, 'node2', GraphLayers.Category, 'Node 2');
      addValueToLink(graph, 'node1', 'node2', 0);

      cleanUpNodes(graph);

      expect(graph.has('node1')).toBe(false);
      expect(graph.has('node2')).toBe(false);
    });
  });

  describe('addHiddenNodes via buildSankeyData', () => {
    it('adds one hidden child layer for category groups without children', () => {
      const graph: Graph = new Map();

      addNode(graph, 'account', GraphLayers.Account, 'Account');
      addNode(graph, 'group-with-child', GraphLayers.CategoryGroup, 'Group A');
      addNode(graph, 'category', GraphLayers.Category, 'Category A');
      addValueToLink(graph, 'account', 'group-with-child', 100);
      addValueToLink(graph, 'group-with-child', 'category', 100);

      addNode(graph, 'group-no-child', GraphLayers.CategoryGroup, 'Group B');
      addValueToLink(graph, 'account', 'group-no-child', 50);

      const sankeyData = buildSankeyData(
        graph,
        100,
        [],
        'global',
        GraphLayers.Account,
        GraphLayers.Category,
      );

      const nodeKeys = sankeyData.nodes.map(node => node.key);
      expect(nodeKeys).toContain('group-no-child_category__HIDDEN');
      expect(nodeKeys).not.toContain('group-no-child_category_group__HIDDEN');
    });

    it('keeps category groups after all account sublayers when transfers exist', () => {
      const graph: Graph = new Map();

      addNode(graph, 'account-root', GraphLayers.Account, 'Account A');
      addNode(graph, 'account-transfer', GraphLayers.Account, 'Account B');
      addNode(graph, 'group', GraphLayers.CategoryGroup, 'Group');
      addNode(graph, 'category', GraphLayers.Category, 'Category');

      addValueToLink(graph, 'account-root', 'account-transfer', 300);
      addValueToLink(graph, 'account-root', 'group', 100);
      addValueToLink(graph, 'group', 'category', 100);

      const sankeyData = buildSankeyData(
        graph,
        100,
        [],
        'global',
        GraphLayers.Account,
        GraphLayers.Category,
      );

      const nodeKeys = sankeyData.nodes.map(node => node.key);
      expect(nodeKeys).toContain('group_account_1__HIDDEN');
    });
  });

  describe('percentage filtering via buildSankeyData', () => {
    it.each(['per-group', 'budget-order', 'global'] as const)(
      'uses one global Other bucket below all categories in %s mode',
      categorySort => {
        const graph: Graph = new Map();
        addNode(graph, 'account', GraphLayers.Account, 'Account');
        addNode(graph, 'group-a', GraphLayers.CategoryGroup, 'Group A');
        addNode(graph, 'group-b', GraphLayers.CategoryGroup, 'Group B');
        addNode(graph, 'large-a', GraphLayers.Category, 'Large A');
        addNode(graph, 'small-a', GraphLayers.Category, 'Small A');
        addNode(graph, 'large-b', GraphLayers.Category, 'Large B');
        addNode(graph, 'small-b', GraphLayers.Category, 'Small B');

        addValueToLink(graph, 'account', 'group-a', 50);
        addValueToLink(graph, 'account', 'group-b', 50);
        addValueToLink(graph, 'group-a', 'large-a', 46);
        addValueToLink(graph, 'group-a', 'small-a', 4);
        addValueToLink(graph, 'group-b', 'large-b', 46);
        addValueToLink(graph, 'group-b', 'small-b', 4);

        const categories = [
          {
            id: 'group-b',
            name: 'Group B',
            categories: [
              { id: 'large-b', name: 'Large B', group: 'group-b' },
              { id: 'small-b', name: 'Small B', group: 'group-b' },
            ],
          },
          {
            id: 'group-a',
            name: 'Group A',
            categories: [
              { id: 'large-a', name: 'Large A', group: 'group-a' },
              { id: 'small-a', name: 'Small A', group: 'group-a' },
            ],
          },
        ];

        const sankeyData = buildSankeyData(
          graph,
          5,
          categories,
          categorySort,
          GraphLayers.Account,
          GraphLayers.Category,
        );

        const nodeKeys = sankeyData.nodes.map(node => node.key);
        const otherKey = 'category__OTHER_BUCKET';
        const otherIndex = nodeKeys.indexOf(otherKey);
        const categoryIndices = ['large-a', 'large-b'].map(key =>
          nodeKeys.indexOf(key),
        );

        expect(nodeKeys.filter(key => key.endsWith('__OTHER_BUCKET'))).toEqual([
          otherKey,
        ]);
        expect(nodeKeys).not.toContain('small-a');
        expect(nodeKeys).not.toContain('small-b');
        expect(otherIndex).toBeGreaterThan(Math.max(...categoryIndices));
        if (categorySort === 'budget-order') {
          expect(nodeKeys.indexOf('large-b')).toBeLessThan(
            nodeKeys.indexOf('large-a'),
          );
        }

        expect(
          sankeyData.links.some(
            link =>
              nodeKeys[link.source] === 'group-a' &&
              nodeKeys[link.target] === otherKey,
          ),
        ).toBe(true);
        expect(
          sankeyData.links.some(
            link =>
              nodeKeys[link.source] === 'group-b' &&
              nodeKeys[link.target] === otherKey,
          ),
        ).toBe(true);
      },
    );

    it('groups nodes below the percentage threshold and keeps the threshold value', () => {
      const graph: Graph = new Map();
      addNode(graph, 'account', GraphLayers.Account, 'Account');
      addNode(graph, 'large-category', GraphLayers.Category, 'Large category');
      addNode(graph, 'threshold-category', GraphLayers.Category, 'Threshold');
      addNode(graph, 'small-category', GraphLayers.Category, 'Small category');
      addNode(
        graph,
        'small-category-2',
        GraphLayers.Category,
        'Small category 2',
      );
      addValueToLink(graph, 'account', 'large-category', 985);
      addValueToLink(graph, 'account', 'threshold-category', 10);
      addValueToLink(graph, 'account', 'small-category', 3);
      addValueToLink(graph, 'account', 'small-category-2', 2);

      const sankeyData = buildSankeyData(
        graph,
        1,
        [],
        'global',
        GraphLayers.Account,
        GraphLayers.Category,
      );

      const nodeKeys = sankeyData.nodes.map(node => node.key);
      expect(nodeKeys).toContain('large-category');
      expect(nodeKeys).toContain('threshold-category');
      expect(nodeKeys).toContain('category__OTHER_BUCKET');
      expect(nodeKeys).not.toContain('small-category');
      expect(nodeKeys).not.toContain('small-category-2');
    });

    it('groups Spent income categories by their full account flows', () => {
      const graph: Graph = new Map();
      for (const [key, label] of [
        ['payee-a', 'Payee A'],
        ['payee-b', 'Payee B'],
        ['payee-c', 'Payee C'],
      ]) {
        addNode(graph, key, GraphLayers.IncomePayee, label);
      }
      for (const [key, label] of [
        ['income-a', 'Income A'],
        ['income-b', 'Income B'],
        ['income-c', 'Income C'],
      ]) {
        addNode(graph, key, GraphLayers.IncomeCategory, label);
      }
      for (const [key, label] of [
        ['account-a', 'Account A'],
        ['account-b', 'Account B'],
        ['account-c', 'Account C'],
      ]) {
        addNode(graph, key, GraphLayers.Account, label);
      }
      addValueToLink(graph, 'payee-a', 'income-a', 90);
      addValueToLink(graph, 'income-a', 'account-a', 100);
      addValueToLink(graph, 'payee-b', 'income-b', 10);
      addValueToLink(graph, 'income-b', 'account-b', 100);
      addValueToLink(graph, 'payee-c', 'income-c', 200);
      addValueToLink(graph, 'income-c', 'account-c', 200);

      const sankeyData = buildSankeyData(
        graph,
        30,
        [],
        'global',
        GraphLayers.IncomePayee,
        GraphLayers.Account,
      );
      const nodeKeys = sankeyData.nodes.map(node => node.key);

      expect(nodeKeys).not.toContain('income-a');
      expect(nodeKeys).not.toContain('income-b');
      expect(nodeKeys).toContain('income_category__OTHER_BUCKET');
      const otherIndex = nodeKeys.indexOf('income_category__OTHER_BUCKET');
      expect(
        sankeyData.links
          .filter(link => link.source === otherIndex)
          .reduce((total, link) => total + link.value, 0),
      ).toBe(200);
    });

    it('evaluates category groups together after account-layer alignment', () => {
      const graph: Graph = new Map();
      addNode(graph, 'account-root', GraphLayers.Account, 'Root account');
      addNode(
        graph,
        'account-transfer',
        GraphLayers.Account,
        'Transfer account',
      );
      addNode(graph, 'group-large', GraphLayers.CategoryGroup, 'Large group');
      addNode(graph, 'group-small', GraphLayers.CategoryGroup, 'Small group');
      addNode(graph, 'category-large', GraphLayers.Category, 'Large category');
      addNode(graph, 'category-small', GraphLayers.Category, 'Small category');
      addValueToLink(graph, 'account-root', 'account-transfer', 1);
      addValueToLink(graph, 'account-root', 'group-large', 98.5);
      addValueToLink(graph, 'account-root', 'group-small', 1.5);
      addValueToLink(graph, 'group-large', 'category-large', 98.5);
      addValueToLink(graph, 'group-small', 'category-small', 1.5);

      for (let index = 0; index < 100; index += 1) {
        const groupKey = `transfer-group-${index}`;
        const categoryKey = `transfer-category-${index}`;
        addNode(graph, groupKey, GraphLayers.CategoryGroup, groupKey);
        addNode(graph, categoryKey, GraphLayers.Category, categoryKey);
        addValueToLink(graph, 'account-transfer', groupKey, 1);
        addValueToLink(graph, groupKey, categoryKey, 1);
      }

      const data = buildSankeyData(
        graph,
        1,
        [],
        'global',
        GraphLayers.Account,
        GraphLayers.Category,
      );
      const keys = data.nodes.map(node => node.key);
      expect(keys).not.toContain('group-small');
      expect(keys).toContain('category_group__OTHER_BUCKET');
    });

    it('keeps a single below-threshold node visible instead of grouping it', () => {
      const graph: Graph = new Map();
      addNode(graph, 'account', GraphLayers.Account, 'Account');
      addNode(graph, 'large-category', GraphLayers.Category, 'Large category');
      addNode(graph, 'small-category', GraphLayers.Category, 'Small category');
      addValueToLink(graph, 'account', 'large-category', 999);
      addValueToLink(graph, 'account', 'small-category', 1);

      const sankeyData = buildSankeyData(
        graph,
        1,
        [],
        'global',
        GraphLayers.Account,
        GraphLayers.Category,
      );

      const nodeKeys = sankeyData.nodes.map(node => node.key);
      expect(nodeKeys).toContain('small-category');
      expect(nodeKeys).not.toContain('category__OTHER_BUCKET');
    });

    it('does not count zero-flow categories toward the singleton exception', () => {
      const graph: Graph = new Map();
      addNode(graph, 'account-large', GraphLayers.Account, 'Large account');
      addNode(graph, 'account-small', GraphLayers.Account, 'Small account');
      addNode(graph, 'account-zero-in', GraphLayers.Account, 'Zero inflow');
      addNode(graph, 'account-zero-out', GraphLayers.Account, 'Zero outflow');
      addNode(graph, 'large-category', GraphLayers.Category, 'Large category');
      addNode(graph, 'small-category', GraphLayers.Category, 'Small category');
      addNode(graph, 'zero-category', GraphLayers.Category, 'Zero category');
      addValueToLink(graph, 'account-large', 'large-category', 99);
      addValueToLink(graph, 'account-small', 'small-category', 1);
      addValueToLink(graph, 'account-zero-in', 'zero-category', 10);
      addValueToLink(graph, 'account-zero-out', 'zero-category', -10);

      const sankeyData = buildSankeyData(
        graph,
        2,
        [],
        'global',
        GraphLayers.Account,
        GraphLayers.Category,
      );
      const nodeKeys = sankeyData.nodes.map(node => node.key);

      expect(nodeKeys).toContain('small-category');
      expect(nodeKeys).not.toContain('category__OTHER_BUCKET');
    });

    it('applies percentage grouping before the render safety limit', () => {
      const graph: Graph = new Map();
      addNode(graph, 'account', GraphLayers.Account, 'Account');
      addNode(graph, 'large-category', GraphLayers.Category, 'Large category');
      addNode(
        graph,
        'medium-category',
        GraphLayers.Category,
        'Medium category',
      );
      addNode(graph, 'small-category', GraphLayers.Category, 'Small category');
      addNode(graph, 'smallest-category', GraphLayers.Category, 'Smallest');
      addValueToLink(graph, 'account', 'large-category', 94);
      addValueToLink(graph, 'account', 'medium-category', 3);
      addValueToLink(graph, 'account', 'small-category', 2);
      addValueToLink(graph, 'account', 'smallest-category', 1);

      const sankeyData = buildSankeyData(
        graph,
        5,
        [],
        'global',
        GraphLayers.Account,
        GraphLayers.Category,
        3,
      );

      expect(sankeyData.nodes.map(node => node.key)).toEqual([
        'account',
        'large-category',
        'category__OTHER_BUCKET',
      ]);
    });

    it('groups positive income flows without netting away a positive inflow', () => {
      const graph: Graph = new Map();
      for (const [key, name] of [
        ['income-large', 'Large income'],
        ['income-mixed', 'Mixed income'],
        ['income-small-a', 'Small income A'],
        ['income-small-b', 'Small income B'],
      ]) {
        addNode(graph, key, GraphLayers.IncomeCategory, name);
      }
      for (const key of [
        'account-large',
        'account-positive',
        'account-negative',
        'account-small-a',
        'account-small-b',
      ]) {
        addNode(graph, key, GraphLayers.Account, key);
      }
      addValueToLink(graph, 'income-large', 'account-large', 90);
      addValueToLink(graph, 'income-mixed', 'account-positive', 5);
      addValueToLink(graph, 'income-mixed', 'account-negative', -5);
      addValueToLink(graph, 'income-small-a', 'account-small-a', 2);
      addValueToLink(graph, 'income-small-b', 'account-small-b', 1);

      const sankeyData = buildSankeyData(
        graph,
        10,
        [],
        'global',
        GraphLayers.IncomeCategory,
        GraphLayers.Account,
      );
      const nodeKeys = sankeyData.nodes.map(node => node.key);
      const otherIndex = nodeKeys.indexOf('income_category__OTHER_BUCKET');
      const positiveInflow = sankeyData.links.find(
        link =>
          link.source === otherIndex &&
          nodeKeys[link.target] === 'account-positive',
      );

      expect(nodeKeys).toContain('income_category__OTHER_BUCKET');
      expect(nodeKeys).not.toContain('income-mixed');
      expect(nodeKeys).not.toContain('income-small-a');
      expect(nodeKeys).not.toContain('income-small-b');
      expect(positiveInflow?.value).toBe(5);
    });

    it('limits category groups that align after account transfers', () => {
      const graph: Graph = new Map();
      addNode(graph, 'account-root', GraphLayers.Account, 'Root account');
      addNode(
        graph,
        'account-transfer',
        GraphLayers.Account,
        'Transfer account',
      );
      addNode(graph, 'category', GraphLayers.Category, 'Category');
      addValueToLink(graph, 'account-root', 'account-transfer', 7);

      for (const [index, value] of [1, 2, 3, 4].entries()) {
        const key = `group-${index}`;
        addNode(graph, key, GraphLayers.CategoryGroup, key);
        addValueToLink(
          graph,
          index === 0 || index === 3 ? 'account-root' : 'account-transfer',
          key,
          value,
        );
        addValueToLink(graph, key, 'category', value);
      }

      const data = buildSankeyData(
        graph,
        100,
        [],
        'global',
        GraphLayers.Account,
        GraphLayers.Category,
        3,
      );
      const keys = data.nodes.map(node => node.key);
      expect(keys).toEqual(
        expect.arrayContaining([
          'account-root',
          'account-transfer',
          'group-2',
          'group-3',
          'category_group__OTHER_BUCKET',
          'category',
        ]),
      );
      expect(keys).not.toContain('group-0');
      expect(keys).not.toContain('group-1');
      const layout: Graph = new Map();
      for (const key of keys) {
        addNode(layout, key, GraphLayers.Account);
      }
      for (const link of data.links) {
        addValueToLink(
          layout,
          keys[link.source],
          keys[link.target],
          link.value,
        );
      }
      expect(
        ['group-2', 'group-3', 'category_group__OTHER_BUCKET'].map(key =>
          getLayer(layout, key),
        ),
      ).toEqual([2, 2, 2]);
      const otherIndex = keys.indexOf('category_group__OTHER_BUCKET');
      const categoryIndex = keys.indexOf('category');
      expect(
        data.links
          .filter(link => link.target === otherIndex)
          .map(link => [keys[link.source], link.value]),
      ).toEqual(
        expect.arrayContaining([
          ['account-root', 1],
          ['account-transfer', 2],
        ]),
      );
      expect(
        data.links.find(
          link => link.source === otherIndex && link.target === categoryIndex,
        )?.value,
      ).toBe(3);
    });

    it('keeps a lone groupable node visible when height grouping cannot free a slot', () => {
      const graph: Graph = new Map();
      addNode(graph, 'account', GraphLayers.Account, 'Account');
      addNode(
        graph,
        'single-category',
        GraphLayers.Category,
        'Single category',
      );
      addNode(graph, 'to_budget', GraphLayers.Category, 'Protected category');
      addValueToLink(graph, 'account', 'single-category', 1);
      addValueToLink(graph, 'account', 'to_budget', 99);

      const sankeyData = buildSankeyData(
        graph,
        100,
        [],
        'global',
        GraphLayers.Account,
        GraphLayers.Category,
        1,
      );
      const nodeKeys = sankeyData.nodes.map(node => node.key);

      expect(nodeKeys).toContain('single-category');
      expect(nodeKeys).not.toContain('category__OTHER_BUCKET');
    });

    it('merges a lone overflowing node into an existing Other bucket', () => {
      const graph: Graph = new Map();
      addNode(graph, 'account', GraphLayers.Account, 'Account');
      addNode(
        graph,
        'single-category',
        GraphLayers.Category,
        'Single category',
      );
      addNode(graph, 'category__OTHER_BUCKET', GraphLayers.Category, 'Other');
      addValueToLink(graph, 'account', 'single-category', 1);
      addValueToLink(graph, 'account', 'category__OTHER_BUCKET', 99);

      const sankeyData = buildSankeyData(
        graph,
        100,
        [],
        'global',
        GraphLayers.Account,
        GraphLayers.Category,
        1,
      );
      const nodeKeys = sankeyData.nodes.map(node => node.key);

      expect(nodeKeys).toContain('category__OTHER_BUCKET');
      expect(nodeKeys).not.toContain('single-category');
    });

    it('does not group negative Budgeted income to meet the height limit', () => {
      const graph: Graph = new Map();
      addNode(graph, 'income-negative', GraphLayers.IncomeCategory, 'Negative');
      addNode(graph, 'income-large', GraphLayers.IncomeCategory, 'Large');
      addNode(graph, 'income-small-a', GraphLayers.IncomeCategory, 'Small A');
      addNode(graph, 'income-small-b', GraphLayers.IncomeCategory, 'Small B');
      addNode(
        graph,
        'available_income',
        GraphLayers.Account,
        'Available funds',
      );
      addValueToLink(graph, 'income-negative', 'available_income', -10);
      addValueToLink(graph, 'income-large', 'available_income', 90);
      addValueToLink(graph, 'income-small-a', 'available_income', 1);
      addValueToLink(graph, 'income-small-b', 'available_income', 2);

      expect(graph.get('income-negative')?.isNegative).toBeUndefined();
      const sankeyData = buildSankeyData(
        graph,
        100,
        [],
        'global',
        GraphLayers.IncomeCategory,
        GraphLayers.Account,
        3,
      );
      const nodeKeys = sankeyData.nodes.map(node => node.key);
      const otherIndex = nodeKeys.indexOf('income_category__OTHER_BUCKET');
      const otherLink = sankeyData.links.find(
        link =>
          link.source === otherIndex &&
          nodeKeys[link.target] === 'available_income',
      );

      expect(nodeKeys).toContain('income-negative');
      expect(nodeKeys).toContain('income-large');
      expect(nodeKeys).not.toContain('income-small-a');
      expect(nodeKeys).not.toContain('income-small-b');
      expect(otherLink?.value).toBe(3);
    });

    it('plans height grouping within the selected layer range and keeps scopes', () => {
      const graph = createTransactionsGraph([
        {
          accountName: 'Checking',
          accountId: 'account',
          categoryGroup: 'Income',
          categoryGroupId: 'income-group',
          category: 'Salary with payee',
          categoryId: 'income-with-payee',
          value: 40,
          isIncome: true,
          isNegative: false,
          payeeName: 'Employer',
          payeeId: 'employer',
        },
        {
          accountName: 'Checking',
          accountId: 'account',
          categoryGroup: 'Income',
          categoryGroupId: 'income-group',
          category: 'Salary without payee',
          categoryId: 'income-without-payee',
          value: 60,
          isIncome: true,
          isNegative: false,
          payeeName: '',
          payeeId: '',
        },
      ]);

      const sankeyData = buildSankeyData(
        graph,
        100,
        [],
        'global',
        GraphLayers.IncomeCategory,
        GraphLayers.Account,
        1,
      );
      const nodeKeys = sankeyData.nodes.map(node => node.key);
      const otherIndex = nodeKeys.indexOf('income_category__OTHER_BUCKET');
      const accountIndex = nodeKeys.indexOf('account');
      const otherLink = sankeyData.links.find(
        link => link.source === otherIndex && link.target === accountIndex,
      );

      expect(nodeKeys).toContain('income_category__OTHER_BUCKET');
      expect(nodeKeys).not.toContain('income-with-payee');
      expect(nodeKeys).not.toContain('income-without-payee');
      expect(otherLink?.value).toBe(100);
      expect(otherLink?.drilldowns?.[0].transactionScopes).toEqual(
        expect.arrayContaining([
          {
            accountId: 'account',
            categoryId: 'income-with-payee',
            payeeId: 'employer',
          },
          {
            accountId: 'account',
            categoryId: 'income-without-payee',
            payeeId: null,
          },
        ]),
      );
    });

    it('sums same-named categories on the same Other link', () => {
      const graph: Graph = new Map();
      for (const [index, value] of [2, 3, 995].entries()) {
        const group = `group-${index}`;
        addNode(graph, group, GraphLayers.CategoryGroup, group);
        const key = String(index);
        addNode(
          graph,
          key,
          GraphLayers.Category,
          index < 2 ? 'Fuel' : 'Other costs',
        );
        addValueToLink(graph, group, key, value);
      }
      const result = buildSankeyData(
        graph,
        1,
        [],
        'global',
        GraphLayers.CategoryGroup,
        GraphLayers.Category,
      );
      expect(result.links.find(link => link.value === 5)?.tooltipInfo).toEqual([
        { name: 'Fuel', value: 5 },
      ]);
    });

    it.each([true, false])(
      'counts hidden category slots with To budget present: %s',
      hasBalance => {
        const graph: Graph = new Map();
        addNode(graph, 'budget', GraphLayers.Budget, 'Budget');
        addNode(graph, 'group', GraphLayers.CategoryGroup, 'Expenses');
        addValueToLink(graph, 'budget', 'group', 110);
        if (hasBalance) {
          addNode(graph, 'to_budget', GraphLayers.CategoryGroup, 'To budget');
          addValueToLink(graph, 'budget', 'to_budget', 10);
        }
        for (let i = 0; i < 11; i++) {
          const key = String(i);
          addNode(graph, key, GraphLayers.Category, key);
          addValueToLink(graph, 'group', key, 10);
        }
        const result = buildSankeyData(
          graph,
          100,
          [],
          'global',
          GraphLayers.CategoryGroup,
          GraphLayers.Category,
          11,
        );
        expect(
          result.nodes.some(node => node.key === 'category__OTHER_BUCKET'),
        ).toBe(hasBalance);
      },
    );

    it('keeps named payees when merging income categories removes a hidden payee slot', () => {
      const graph: Graph = new Map();
      addNode(graph, 'account', GraphLayers.Account, 'Account');
      for (const [i, amount] of [100, 90, 4, 3, 2, 1].entries()) {
        const category = `income-${i}`;
        addNode(graph, category, GraphLayers.IncomeCategory, category);
        addValueToLink(graph, category, 'account', amount);
        if (i < 2) {
          const payee = `payee-${i}`;
          addNode(graph, payee, GraphLayers.IncomePayee, payee);
          addValueToLink(graph, payee, category, amount);
        }
      }
      const result = buildSankeyData(
        graph,
        100,
        [],
        'global',
        GraphLayers.IncomePayee,
        GraphLayers.Account,
        5,
      );
      const keys = result.nodes.map(node => node.key);
      expect(keys).toEqual(
        expect.arrayContaining([
          'payee-0',
          'payee-1',
          'income_category__OTHER_BUCKET',
        ]),
      );
      expect(keys).not.toContain('payee__OTHER_BUCKET');
    });

    it('counts height columns after excluding parent layers from the plan', () => {
      const graph: Graph = new Map();
      addNode(graph, 'account-root', GraphLayers.Account, 'Root account');
      addNode(
        graph,
        'account-transfer',
        GraphLayers.Account,
        'Transfer account',
      );
      addNode(graph, 'budget-a', GraphLayers.Budget, 'Budget A');
      addNode(graph, 'budget-b', GraphLayers.Budget, 'Budget B');
      addValueToLink(graph, 'account-root', 'account-transfer', 1);
      addValueToLink(graph, 'account-root', 'budget-a', 10);
      addValueToLink(graph, 'account-transfer', 'budget-b', 20);

      const sankeyData = buildSankeyData(
        graph,
        100,
        [],
        'global',
        GraphLayers.Budget,
        GraphLayers.Budget,
        1,
      );
      const nodeKeys = sankeyData.nodes.map(node => node.key);

      expect(nodeKeys).toEqual(['budget__OTHER_BUCKET']);
    });

    it('places Other last after account-layer alignment', () => {
      const graph: Graph = new Map();
      addNode(graph, 'account-root', GraphLayers.Account, 'Root account');
      addNode(
        graph,
        'account-transfer',
        GraphLayers.Account,
        'Transfer account',
      );
      addNode(graph, 'group-small-a', GraphLayers.CategoryGroup, 'Small A');
      addNode(graph, 'group-small-b', GraphLayers.CategoryGroup, 'Small B');
      addNode(
        graph,
        'available_income',
        GraphLayers.CategoryGroup,
        'Protected group',
      );
      addNode(graph, 'category-small-a', GraphLayers.Category, 'Category A');
      addNode(graph, 'category-small-b', GraphLayers.Category, 'Category B');
      addNode(
        graph,
        'category-normal',
        GraphLayers.Category,
        'Normal category',
      );
      addValueToLink(graph, 'account-root', 'account-transfer', 100);
      addValueToLink(graph, 'account-root', 'group-small-a', 1);
      addValueToLink(graph, 'account-root', 'group-small-b', 1);
      addValueToLink(graph, 'account-transfer', 'available_income', 0.5);
      addValueToLink(graph, 'group-small-a', 'category-small-a', 1);
      addValueToLink(graph, 'group-small-b', 'category-small-b', 1);
      addValueToLink(graph, 'available_income', 'category-normal', 0.5);

      const data = buildSankeyData(
        graph,
        50,
        [],
        'global',
        GraphLayers.Account,
        GraphLayers.Category,
      );
      const keys = data.nodes.map(node => node.key);
      const finalGraph: Graph = new Map();
      for (const key of keys) {
        addNode(finalGraph, key, GraphLayers.Account);
      }
      for (const link of data.links) {
        addValueToLink(
          finalGraph,
          keys[link.source],
          keys[link.target],
          link.value,
        );
      }

      const otherKey = 'category_group__OTHER_BUCKET';
      expect(keys).toContain(otherKey);
      const otherLayer = getLayer(finalGraph, otherKey);
      const nodesInOtherLayer = keys.filter(
        key => getLayer(finalGraph, key) === otherLayer,
      );
      expect(nodesInOtherLayer.at(-1)).toBe(otherKey);
    });

    it('preserves values and drilldown scopes while grouping repeatedly for the render limit', () => {
      const entries = Array.from({ length: 8 }, (_, index) => ({
        categoryGroup: 'Expenses',
        categoryGroupId: 'group',
        category: `Category ${index + 1}`,
        categoryId: `category-${index + 1}`,
        value: index + 1,
        isIncome: false,
        isNegative: true,
        accountName: 'Checking',
        accountId: 'account',
        payeeName: `Payee ${index + 1}`,
        payeeId: `payee-${index + 1}`,
      }));
      const data = buildSankeyData(
        createTransactionsGraph(entries),
        100,
        [],
        'global',
        GraphLayers.Account,
        GraphLayers.Category,
        4,
      );
      const keys = data.nodes.map(node => node.key);
      const source = keys.indexOf('group');
      const target = keys.indexOf('category__OTHER_BUCKET');
      const otherLink = data.links.find(
        link => link.source === source && link.target === target,
      );

      expect(keys).toEqual(
        expect.arrayContaining(['category-8', 'category-7', 'category-6']),
      );
      expect(otherLink?.value).toBe(15);
      expect(otherLink?.drilldowns?.[0].transactionScopes).toEqual(
        expect.arrayContaining(
          entries.slice(0, 5).map(entry => ({
            accountId: entry.accountId,
            categoryId: entry.categoryId,
            payeeId: entry.payeeId,
          })),
        ),
      );
      expect(otherLink?.drilldowns?.[0].transactionScopes).toHaveLength(5);
    });

    it('preserves the largest categories and total when limiting a large column', () => {
      const graph: Graph = new Map();
      addNode(graph, 'account', GraphLayers.Account, 'Account');
      for (let value = 1; value <= 1000; value++) {
        const key = `category-${value}`;
        addNode(graph, key, GraphLayers.Category, key);
        addValueToLink(graph, 'account', key, value);
      }

      const data = buildSankeyData(
        graph,
        100,
        [],
        'global',
        GraphLayers.Account,
        GraphLayers.Category,
        4,
      );
      const keys = data.nodes.map(node => node.key);
      expect(keys).toEqual(
        expect.arrayContaining([
          'account',
          'category-1000',
          'category-999',
          'category-998',
          'category__OTHER_BUCKET',
        ]),
      );
      expect(keys.filter(key => key.startsWith('category-'))).toHaveLength(3);
      expect(data.links.reduce((sum, link) => sum + link.value, 0)).toBe(
        500500,
      );
    });

    it('recalculates the limit when merged flows cancel out', () => {
      const graph: Graph = new Map();
      addNode(graph, 'account', GraphLayers.Account, 'Account');
      for (const value of [-1, 1, 10, 20]) {
        const key = `category-${value}`;
        addNode(graph, key, GraphLayers.Category, key);
        addValueToLink(graph, 'account', key, value);
      }

      const data = buildSankeyData(
        graph,
        100,
        [],
        'global',
        GraphLayers.Account,
        GraphLayers.Category,
        2,
      );
      expect(data.nodes.map(node => node.key)).toEqual(
        expect.arrayContaining(['category-10', 'category-20']),
      );
      expect(data.nodes.map(node => node.key)).not.toContain(
        'category__OTHER_BUCKET',
      );
      expect(data.nodes).toHaveLength(3);
    });

    it('never groups account nodes into Other', () => {
      const graph: Graph = new Map();
      addNode(graph, 'large-account', GraphLayers.Account, 'Large account');
      addNode(graph, 'small-account', GraphLayers.Account, 'Small account');
      addNode(graph, 'category', GraphLayers.Category, 'Category');
      addValueToLink(graph, 'large-account', 'category', 99);
      addValueToLink(graph, 'small-account', 'category', 1);

      const sankeyData = buildSankeyData(
        graph,
        10,
        [],
        'global',
        GraphLayers.Account,
        GraphLayers.Category,
        1,
      );

      const accountNodes = sankeyData.nodes.filter(
        node => node.key === 'large-account' || node.key === 'small-account',
      );
      expect(accountNodes).toHaveLength(2);
      expect(
        sankeyData.nodes.some(node => node.key === 'account__OTHER_BUCKET'),
      ).toBe(false);
    });

    it('uses the tooltip category for a payee to income-category Other link', () => {
      const graph: Graph = new Map();
      addNode(graph, 'jyske-bank', GraphLayers.IncomePayee, 'Jyske Bank');
      addNode(graph, 'other-payee', GraphLayers.IncomePayee, 'Other payee');
      addNode(
        graph,
        'mine-oplevelse',
        GraphLayers.IncomeCategory,
        'Mine oplevelse',
      );
      addNode(graph, 'udlaeg', GraphLayers.IncomeCategory, 'Udlæg');
      addNode(graph, 'loen', GraphLayers.IncomeCategory, 'Løn');
      addNode(graph, 'small-category', GraphLayers.IncomeCategory, 'Small');
      addNode(graph, 'large-category', GraphLayers.IncomeCategory, 'Large');
      addNode(graph, 'account', GraphLayers.Account, 'Account');
      addValueToLink(graph, 'jyske-bank', 'mine-oplevelse', 5);
      addValueToLink(graph, 'jyske-bank', 'udlaeg', 20);
      addValueToLink(graph, 'jyske-bank', 'loen', 20);
      addValueToLink(graph, 'other-payee', 'small-category', 5);
      addValueToLink(graph, 'other-payee', 'large-category', 50);
      addValueToLink(graph, 'mine-oplevelse', 'account', 5);
      addValueToLink(graph, 'udlaeg', 'account', 20);
      addValueToLink(graph, 'loen', 'account', 20);
      addValueToLink(graph, 'small-category', 'account', 5);
      addValueToLink(graph, 'large-category', 'account', 50);

      const sankeyData = buildSankeyData(
        graph,
        10,
        [],
        'global',
        GraphLayers.IncomePayee,
        GraphLayers.IncomeCategory,
      );
      const sourceIndex = sankeyData.nodes.findIndex(
        node => node.key === 'jyske-bank',
      );
      const otherIndex = sankeyData.nodes.findIndex(node =>
        node.key.endsWith('__OTHER_BUCKET'),
      );
      const link = sankeyData.links.find(
        candidate =>
          candidate.source === sourceIndex && candidate.target === otherIndex,
      );
      expect(link?.drilldowns).toEqual([
        expect.objectContaining({ field: 'payee', id: 'jyske-bank' }),
        expect.objectContaining({
          field: 'category',
          ids: ['mine-oplevelse'],
        }),
      ]);
    });

    it('preserves payee/category pairs for an Other-to-Other link', () => {
      const graph: Graph = new Map();
      addNode(graph, 'small-payee-a', GraphLayers.IncomePayee, 'Payee A');
      addNode(graph, 'small-payee-b', GraphLayers.IncomePayee, 'Payee B');
      addNode(graph, 'large-payee', GraphLayers.IncomePayee, 'Large payee');
      addNode(
        graph,
        'small-category-a',
        GraphLayers.IncomeCategory,
        'Category A',
      );
      addNode(
        graph,
        'small-category-b',
        GraphLayers.IncomeCategory,
        'Category B',
      );
      addNode(
        graph,
        'large-category',
        GraphLayers.IncomeCategory,
        'Large category',
      );
      addNode(graph, 'account', GraphLayers.Account, 'Account');
      addValueToLink(graph, 'small-payee-a', 'small-category-a', 1);
      addValueToLink(graph, 'small-payee-b', 'small-category-b', 1);
      addValueToLink(graph, 'large-payee', 'large-category', 98);
      addValueToLink(graph, 'small-category-a', 'account', 1);
      addValueToLink(graph, 'small-category-b', 'account', 1);
      addValueToLink(graph, 'large-category', 'account', 98);

      const sankeyData = buildSankeyData(
        graph,
        5,
        [],
        'global',
        GraphLayers.IncomePayee,
        GraphLayers.IncomeCategory,
      );
      const sourceIndex = sankeyData.nodes.findIndex(
        node => node.key === 'payee__OTHER_BUCKET',
      );
      const targetIndex = sankeyData.nodes.findIndex(
        node => node.key === 'income_category__OTHER_BUCKET',
      );
      const link = sankeyData.links.find(
        candidate =>
          candidate.source === sourceIndex && candidate.target === targetIndex,
      );

      expect(link?.drilldowns?.[0].payeeCategoryPairs).toEqual([
        { payeeId: 'small-payee-a', categoryId: 'small-category-a' },
        { payeeId: 'small-payee-b', categoryId: 'small-category-b' },
      ]);
    });

    it("scopes an account to Other link to that account's categories", () => {
      const graph: Graph = new Map();
      addNode(graph, 'account-a', GraphLayers.Account, 'Account A');
      addNode(graph, 'account-b', GraphLayers.Account, 'Account B');
      addNode(graph, 'category-a', GraphLayers.Category, 'Category A');
      addNode(graph, 'category-b', GraphLayers.Category, 'Category B');
      addNode(graph, 'category-large', GraphLayers.Category, 'Large category');
      addValueToLink(graph, 'account-a', 'category-a', 1);
      addValueToLink(graph, 'account-b', 'category-b', 1);
      addValueToLink(graph, 'account-b', 'category-large', 98);

      const sankeyData = buildSankeyData(
        graph,
        10,
        [],
        'global',
        GraphLayers.Account,
        GraphLayers.Category,
      );
      const sourceIndex = sankeyData.nodes.findIndex(
        node => node.key === 'account-a',
      );
      const otherIndex = sankeyData.nodes.findIndex(node =>
        node.key.endsWith('__OTHER_BUCKET'),
      );
      const link = sankeyData.links.find(
        candidate =>
          candidate.source === sourceIndex && candidate.target === otherIndex,
      );

      expect(link?.drilldowns).toEqual([
        expect.objectContaining({ field: 'account', id: 'account-a' }),
        expect.objectContaining({
          field: 'category',
          id: 'category-a',
          ids: ['category-a'],
        }),
      ]);
    });
  });

  describe('payee drilldowns via buildSankeyData', () => {
    const base = {
      accountName: 'Checking',
      accountId: 'a_checking',
    };
    const entries = [
      {
        ...base,
        categoryGroup: 'Income',
        categoryGroupId: 'g_income',
        category: 'Salary',
        categoryId: 'c_salary',
        value: 5000,
        isIncome: true,
        isNegative: false,
        payeeName: 'Deposit',
        payeeId: 'p_deposit',
      },
      {
        ...base,
        categoryGroup: 'Food',
        categoryGroupId: 'g_food',
        category: 'Groceries',
        categoryId: 'c_groceries',
        value: 50,
        isIncome: false,
        isNegative: true,
        payeeName: 'Deposit',
        payeeId: 'p_deposit',
      },
      {
        ...base,
        categoryGroup: 'Bills',
        categoryGroupId: 'g_bills',
        category: 'Power',
        categoryId: 'c_power',
        value: 30,
        isIncome: false,
        isNegative: false,
        payeeName: 'Refund Shop',
        payeeId: 'p_refund_shop',
      },
    ];

    it('uses real category IDs for a payee link to grouped refunds', () => {
      const graph = createTransactionsGraph([
        {
          ...base,
          categoryGroup: 'Expenses',
          categoryGroupId: 'g_expense',
          category: 'Mine oplevelser',
          categoryId: 'mine',
          value: 200,
          isIncome: false,
          isNegative: false,
          payeeName: 'Jyske Bank',
          payeeId: 'jyske',
        },
        {
          ...base,
          categoryGroup: 'Expenses',
          categoryGroupId: 'g_expense',
          category: 'Other refund',
          categoryId: 'refund',
          value: 200,
          isIncome: false,
          isNegative: false,
          payeeName: 'Other payee',
          payeeId: 'other',
        },
        {
          ...base,
          categoryGroup: 'Income',
          categoryGroupId: 'g_income',
          category: 'Udlæg',
          categoryId: 'udlaeg',
          value: 2000,
          isIncome: true,
          isNegative: false,
          payeeName: 'Jyske Bank',
          payeeId: 'jyske',
        },
        {
          ...base,
          categoryGroup: 'Income',
          categoryGroupId: 'g_income',
          category: 'Løn',
          categoryId: 'loen',
          value: 2000,
          isIncome: true,
          isNegative: false,
          payeeName: 'Jyske Bank',
          payeeId: 'jyske',
        },
      ]);
      const data = buildSankeyData(
        graph,
        10,
        [],
        'global',
        GraphLayers.IncomePayee,
        GraphLayers.Category,
      );
      const source = data.nodes.findIndex(node => node.key === 'jyske');
      const target = data.nodes.findIndex(
        node => node.key === 'income_category__OTHER_BUCKET',
      );
      const link = data.links.find(
        item => item.source === source && item.target === target,
      );
      expect(link?.tooltipInfo).toEqual([
        expect.objectContaining({ name: 'Mine oplevelser', value: 200 }),
      ]);
      expect(link?.drilldowns).toEqual([
        expect.objectContaining({ field: 'payee', id: 'jyske' }),
        expect.objectContaining({
          field: 'category',
          id: 'mine',
          ids: ['mine'],
        }),
      ]);
    });

    function payeeDrilldown(topN: number, key: string) {
      const sankeyData = buildSankeyData(
        createTransactionsGraph(entries),
        topN,
        [],
        'global',
        GraphLayers.IncomePayee,
        GraphLayers.Category,
      );
      return sankeyData.nodes.find(node => node.key === key)?.drilldown;
    }

    it('gives an ungrouped no-payee mark a transaction-scoped category drilldown', () => {
      const graph = createTransactionsGraph([
        {
          ...base,
          categoryGroup: 'Expenses',
          categoryGroupId: 'g_expenses',
          category: 'Refund',
          categoryId: 'c_refund',
          value: 50,
          isIncome: false,
          isNegative: false,
        },
      ]);
      const sankeyData = buildSankeyData(
        graph,
        100,
        [],
        'global',
        GraphLayers.IncomePayee,
        GraphLayers.Category,
      );

      const noPayeeNode = sankeyData.nodes.find(
        node => node.key === 'c_refund__NO_PAYEE',
      );
      expect(noPayeeNode?.drilldown).toMatchObject({
        field: 'category',
        id: 'c_refund',
        transactionScopes: [
          {
            accountId: 'a_checking',
            categoryId: 'c_refund',
            payeeId: null,
          },
        ],
      });
      expect(noPayeeNode?.drilldown?.field).not.toBe('payee');
    });

    it('scopes a payee to the categories it feeds, leaving out its spending', () => {
      expect(payeeDrilldown(100, 'p_deposit')).toMatchObject({
        field: 'payee',
        id: 'p_deposit',
        categoryIds: ['c_salary'],
      });
    });

    it('scopes a refund-only payee to the refunded category', () => {
      expect(payeeDrilldown(100, 'p_refund_shop')).toMatchObject({
        field: 'payee',
        id: 'p_refund_shop',
        categoryIds: ['c_power'],
      });
    });

    it('gives a refund category a drilldown for its incoming links only', () => {
      const sankeyData = buildSankeyData(
        createTransactionsGraph(entries),
        100,
        [],
        'global',
        GraphLayers.IncomePayee,
        GraphLayers.Category,
      );
      const refundCategory = sankeyData.nodes.find(
        node => node.key === 'c_power__NEGATIVE',
      );
      const incomeCategory = sankeyData.nodes.find(
        node => node.key === 'c_salary',
      );

      expect(refundCategory?.drilldown).toMatchObject({
        field: 'category',
        id: 'c_power',
        transactionScopes: [
          {
            accountId: 'a_checking',
            categoryId: 'c_power',
            payeeId: 'p_refund_shop',
          },
        ],
      });
      expect(refundCategory?.incomingLinkDrilldown).toMatchObject({
        field: 'category',
        id: 'c_power',
      });
      expect(incomeCategory?.incomingLinkDrilldown).toBeUndefined();
    });

    it('filters payments from income categories by the real category ID', () => {
      const graph = createTransactionsGraph([
        {
          ...base,
          categoryGroup: 'Income',
          categoryGroupId: 'g_income',
          category: 'Salary',
          categoryId: 'c_salary',
          value: 40,
          isIncome: true,
          isNegative: true,
          payeeName: 'Jyske Bank',
          payeeId: 'p_jyske',
        },
      ]);
      const sankeyData = convertToSankeyData(graph, new Map());
      const accountIndex = sankeyData.nodes.findIndex(
        node => node.key === 'a_checking',
      );
      const negativeIncomeCategoryIndex = sankeyData.nodes.findIndex(
        node => node.key === 'c_salary__NEGATIVE',
      );
      const link = sankeyData.links.find(
        candidate =>
          candidate.source === accountIndex &&
          candidate.target === negativeIncomeCategoryIndex,
      );

      expect(link?.drilldowns).toEqual([
        expect.objectContaining({
          field: 'account',
          id: 'a_checking',
          transactionScopes: [
            {
              accountId: 'a_checking',
              categoryId: 'c_salary',
              payeeId: 'p_jyske',
            },
          ],
        }),
        expect.objectContaining({
          field: 'category',
          id: 'c_salary',
          direction: 'outflow',
        }),
      ]);

      expect(
        sankeyData.nodes.find(node => node.key === 'c_salary__NEGATIVE')
          ?.drilldown,
      ).toMatchObject({
        field: 'category',
        id: 'c_salary',
        transactionScopes: [
          {
            accountId: 'a_checking',
            categoryId: 'c_salary',
            payeeId: 'p_jyske',
          },
        ],
      });
    });

    it('does not make negative-suffixed marks actionable without scopes', () => {
      const graph: Graph = new Map();
      addNode(
        graph,
        'budget-category__NEGATIVE',
        GraphLayers.CategoryGroup,
        'Budget category',
      );

      const sankeyData = convertToSankeyData(graph, new Map());

      expect(
        sankeyData.nodes.find(node => node.key === 'budget-category__NEGATIVE')
          ?.drilldown,
      ).toBeUndefined();
    });

    it('keeps synthetic Budgeted marks without transaction scopes non-actionable', () => {
      const graph = createBudgetGraph(
        [
          {
            categoryGroup: 'Expenses',
            categoryGroupId: 'g_expenses',
            category: 'Overbudget',
            categoryId: 'c_overbudget',
            value: -50,
            isIncome: false,
            isNegative: false,
          },
        ],
        {
          toBudget: 0,
          fromPreviousMonth: 0,
          lastMonthOverspent: 0,
          categoryGroupsMap: new Map(),
          forNextMonth: 0,
          startMonth: '2024-01',
          endMonth: '2024-01',
        },
      );

      const sankeyData = convertToSankeyData(graph, new Map());

      expect(
        sankeyData.nodes.find(node => node.key === 'c_overbudget')?.drilldown,
      ).toBeUndefined();
    });

    it('scopes an expense category to its net expense aggregates', () => {
      const graph = createTransactionsGraph([
        {
          ...entries[1],
          value: 80,
          payeeId: 'p_shop',
          payeeName: 'Shop',
        },
        {
          ...entries[1],
          value: 20,
          isNegative: false,
          payeeId: 'p_refund',
          payeeName: 'Refund',
        },
      ]);
      const data = buildSankeyData(
        graph,
        100,
        [],
        'global',
        GraphLayers.IncomePayee,
        GraphLayers.Category,
      );
      const category = data.nodes.find(node => node.key === 'c_groceries');

      expect(category?.drilldown).toMatchObject({
        transactionScopes: [
          {
            accountId: 'a_checking',
            categoryId: 'c_groceries',
            payeeId: 'p_shop',
          },
        ],
      });
    });

    it('includes all accounts in a grouped net aggregate', () => {
      const grouped = aggregateCategoryData(
        [
          { ...entries[1], value: 100, payeeId: 'p_shop' },
          {
            ...entries[1],
            accountId: 'a_savings',
            accountName: 'Savings',
            value: 20,
            isNegative: false,
            payeeId: 'p_shop',
          },
        ],
        true,
      );
      const data = buildSankeyData(
        createTransactionsGraph(grouped, [], true),
        100,
        [],
        'global',
        GraphLayers.IncomePayee,
        GraphLayers.Category,
      );

      expect(
        data.nodes.find(node => node.key === 'c_groceries')?.drilldown,
      ).toMatchObject({
        transactionScopes: [
          { accountId: null, categoryId: 'c_groceries', payeeId: 'p_shop' },
        ],
      });
    });

    it('keeps account-specific scopes on links to Other categories', () => {
      const graph = createTransactionsGraph([
        { ...entries[1], categoryId: 'small-a', value: 1, payeeId: 'p_a' },
        {
          ...entries[1],
          accountId: 'a_savings',
          accountName: 'Savings',
          categoryId: 'small-b',
          value: 1,
          payeeId: 'p_b',
        },
        { ...entries[1], categoryId: 'large', value: 98, payeeId: 'p_large' },
      ]);
      const data = buildSankeyData(
        graph,
        5,
        [],
        'global',
        GraphLayers.Account,
        GraphLayers.Category,
      );
      const source = data.nodes.findIndex(node => node.key === 'g_food');
      const target = data.nodes.findIndex(
        node => node.key === 'category__OTHER_BUCKET',
      );
      const link = data.links.find(
        item => item.source === source && item.target === target,
      );

      expect(link?.drilldowns?.[0]).toMatchObject({
        transactionScopes: expect.arrayContaining([
          { accountId: 'a_checking', categoryId: 'small-a', payeeId: 'p_a' },
          { accountId: 'a_savings', categoryId: 'small-b', payeeId: 'p_b' },
        ]),
      });
      expect(link?.drilldowns?.[0].transactionScopes).toHaveLength(2);

      const ungrouped = buildSankeyData(
        graph,
        100,
        [],
        'global',
        GraphLayers.Account,
        GraphLayers.Category,
      );
      expect(
        ungrouped.nodes.find(node => node.key === 'small-a')?.drilldown,
      ).toMatchObject({
        transactionScopes: [
          { accountId: 'a_checking', categoryId: 'small-a', payeeId: 'p_a' },
        ],
      });
    });

    it('retains the original payee/category pairs when both ends are grouped', () => {
      const graph = createTransactionsGraph([
        { ...entries[0], categoryId: 'small-a', payeeId: 'p_a', value: 1 },
        { ...entries[0], categoryId: 'small-b', payeeId: 'p_b', value: 1 },
        { ...entries[0], categoryId: 'large', payeeId: 'p_large', value: 98 },
      ]);
      const data = buildSankeyData(
        graph,
        5,
        [],
        'global',
        GraphLayers.IncomePayee,
        GraphLayers.Category,
      );
      const source = data.nodes.findIndex(
        node => node.key === 'payee__OTHER_BUCKET',
      );
      const target = data.nodes.findIndex(
        node => node.key === 'income_category__OTHER_BUCKET',
      );
      const link = data.links.find(
        item => item.source === source && item.target === target,
      );

      expect(link?.drilldowns?.[0].transactionScopes).toEqual(
        expect.arrayContaining([
          { accountId: 'a_checking', categoryId: 'small-a', payeeId: 'p_a' },
          { accountId: 'a_checking', categoryId: 'small-b', payeeId: 'p_b' },
        ]),
      );
      expect(link?.drilldowns?.[0].transactionScopes).toHaveLength(2);
    });

    it('makes an Other bucket of refunds without payees drill down to those refunds', () => {
      const graph = createTransactionsGraph([
        { ...entries[2], categoryId: 'refund-a', payeeId: '', value: 1 },
        { ...entries[2], categoryId: 'refund-b', payeeId: '', value: 1 },
        { ...entries[0], categoryId: 'large', payeeId: 'p_large', value: 98 },
      ]);
      const data = buildSankeyData(
        graph,
        5,
        [],
        'global',
        GraphLayers.IncomePayee,
        GraphLayers.Category,
      );
      const otherPayees = data.nodes.find(
        node => node.key === 'payee__OTHER_BUCKET',
      );

      expect(otherPayees?.drilldown?.transactionScopes).toEqual(
        expect.arrayContaining([
          { accountId: 'a_checking', categoryId: 'refund-a', payeeId: null },
          { accountId: 'a_checking', categoryId: 'refund-b', payeeId: null },
        ]),
      );
      expect(otherPayees?.drilldown?.transactionScopes).toHaveLength(2);
    });

    it('scopes income payments to every payee represented by each account link', () => {
      const payment = {
        ...entries[0],
        value: 40,
        isNegative: true,
      };
      const graph = createTransactionsGraph([
        { ...payment, payeeId: 'p_first', payeeName: 'First' },
        { ...payment, payeeId: 'p_second', payeeName: 'Second' },
        { ...payment, payeeId: '', payeeName: '' },
        {
          ...payment,
          accountId: 'a_savings',
          accountName: 'Savings',
          payeeId: 'p_other',
          payeeName: 'Other',
        },
      ]);
      const data = buildSankeyData(
        graph,
        100,
        [],
        'global',
        GraphLayers.IncomePayee,
        GraphLayers.Category,
      );
      const source = data.nodes.findIndex(node => node.key === 'a_checking');
      const target = data.nodes.findIndex(
        node => node.key === 'c_salary__NEGATIVE',
      );
      expect(data.nodes[target].name).toBe('translated: Salary');
      const link = data.links.find(
        item => item.source === source && item.target === target,
      );

      expect(link?.value).toBe(120);
      expect(link?.drilldowns).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            transactionScopes: expect.arrayContaining([
              {
                accountId: 'a_checking',
                categoryId: 'c_salary',
                payeeId: 'p_first',
              },
              {
                accountId: 'a_checking',
                categoryId: 'c_salary',
                payeeId: 'p_second',
              },
              {
                accountId: 'a_checking',
                categoryId: 'c_salary',
                payeeId: null,
              },
            ]),
          }),
        ]),
      );
      const scopes = link?.drilldowns?.flatMap(
        item => item.transactionScopes ?? [],
      );
      expect(scopes).toHaveLength(3);
    });

    it('scopes a payee Other bucket to the categories of its members', () => {
      const graph = createTransactionsGraph([
        ...entries,
        {
          ...entries[0],
          value: 1_000_000,
          payeeName: 'Large deposit',
          payeeId: 'p_large_deposit',
        },
      ]);
      const sankeyData = buildSankeyData(
        graph,
        1,
        [],
        'global',
        GraphLayers.IncomePayee,
        GraphLayers.Category,
      );
      const drilldown = sankeyData.nodes.find(
        node => node.key === 'payee__OTHER_BUCKET',
      )?.drilldown;

      expect(drilldown?.ids).toHaveLength(2);
      expect(drilldown?.ids).toEqual(
        expect.arrayContaining(['p_deposit', 'p_refund_shop']),
      );
      expect(drilldown?.categoryIds).toHaveLength(2);
      expect(drilldown?.categoryIds).toEqual(
        expect.arrayContaining(['c_power', 'c_salary']),
      );
    });
  });

  describe('convertToSankeyData', () => {
    it('converts graph to sankey data format', () => {
      const graph: Graph = new Map();
      addNode(graph, 'node1', GraphLayers.Category, 'Node 1');
      addNode(graph, 'node2', GraphLayers.Category, 'Node 2');
      addValueToLink(graph, 'node1', 'node2', 100);

      const result = convertToSankeyData(graph, new Map());

      expect(result.nodes).toHaveLength(2);
      expect(result.links).toHaveLength(1);
      expect(result.links[0].source).toBe(0);
      expect(result.links[0].target).toBe(1);
      expect(result.links[0].value).toBe(100);
    });

    it('includes percentage labels in nodes', () => {
      const graph: Graph = new Map();
      addNode(graph, 'node1', GraphLayers.Category, 'Node 1');
      addNode(graph, 'node2', GraphLayers.Category, 'Node 2');
      addValueToLink(graph, 'node1', 'node2', 100);

      const node1 = graph.get('node1');
      if (node1) node1.percentageLabel = '100.0%';

      const result = convertToSankeyData(graph, new Map());

      expect(result.nodes[0].percentageLabel).toBe('100.0%');
    });

    it('translates labelKey nodes', () => {
      const graph: Graph = new Map();
      addNode(graph, 'node1', GraphLayers.Budget, 'Node 1');
      graph.get('node1')!.labelKey = 'Budgeted';

      const result = convertToSankeyData(graph, new Map());

      expect(result.nodes[0].name).toBe('translated: Budgeted');
    });
  });
});
