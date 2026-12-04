import React, { useEffect, useState } from 'react';

import {
  generateAccount,
  generateCategoryGroups,
  generateTransaction,
} from '@actual-app/core/mocks';
import { initServer } from '@actual-app/core/platform/client/connection';
import {
  addSplitTransaction,
  realizeTempTransactions,
  splitTransaction,
  updateTransaction,
} from '@actual-app/core/shared/transactions';
import { integerToCurrency } from '@actual-app/core/shared/util';
import type {
  AccountEntity,
  CategoryEntity,
  CategoryGroupEntity,
  PayeeEntity,
  ScheduleEntity,
  TagEntity,
  TransactionEntity,
} from '@actual-app/core/types/models';
import {
  act,
  createEvent,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { format as formatDate, parse as parseDate } from 'date-fns';
import { v4 as uuidv4 } from 'uuid';

import { AuthProvider } from '#auth/AuthProvider';
import { SchedulesProvider } from '#hooks/useCachedSchedules';
import { SelectedProviderWithItems } from '#hooks/useSelected';
import { SplitsExpandedProvider } from '#hooks/useSplitsExpanded';
import { SpreadsheetProvider } from '#hooks/useSpreadsheet';
import { createTestQueryClient, TestProviders } from '#mocks';
import * as modalsSlice from '#modals/modalsSlice';
import { payeeQueries } from '#payees';
import { tagQueries } from '#tags/queries';

import {
  DEFAULT_AMOUNT_COLUMN_WIDTHS,
  TransactionTable,
  useAmountColumnWidths,
} from './TransactionsTable';

const queryClient = createTestQueryClient();

vi.mock(
  '@actual-app/core/platform/client/connection',
  () => import('#mocks/connection'),
);
vi.mock('../../hooks/useSyncedPref', () => ({
  useSyncedPref: vi.fn().mockReturnValue([undefined, vi.fn()]),
}));
vi.mock('../../hooks/useFeatureFlag', () => ({
  useFeatureFlag: vi.fn(() => false),
}));

const accounts = [generateAccount('Bank of America')];
vi.mock('../../hooks/useAccounts', () => ({
  useAccounts: () => accounts,
}));

const payees: PayeeEntity[] = [
  {
    id: 'bob-id',
    name: 'Bob',
    favorite: true,
  },
  {
    id: 'alice-id',
    name: 'Alice',
    favorite: true,
  },
  {
    id: 'guy',
    favorite: false,
    name: 'This guy on the side of the road',
  },
];
queryClient.setQueryData(payeeQueries.list().queryKey, payees);

const tags: TagEntity[] = [
  { id: 'tag1', tag: 'vacation' },
  { id: 'tag2', tag: 'taxes' },
  { id: 'tag3', tag: 'groceries' },
];
queryClient.setQueryData(tagQueries.list().queryKey, tags);

const categoryGroups = generateCategoryGroups([
  {
    name: 'Investments and Savings',
    categories: [{ name: 'Savings' }],
  },
  {
    name: 'Usual Expenses',
    categories: [{ name: 'Food' }, { name: 'General' }, { name: 'Home' }],
  },
  {
    name: 'Projects',
    categories: [{ name: 'Big Projects' }, { name: 'Shed' }],
  },
]);
vi.mock('../../hooks/useCategories', () => ({
  useCategories: () => ({
    list: categoryGroups.flatMap(g => g.categories),
    grouped: categoryGroups,
  }),
}));

const usualGroup = categoryGroups[1];
let schedules: ScheduleEntity[] = [];
const createScheduleMock = vi.fn(async () => 'new-schedule');

function generateTransactions(
  count: number,
  splitAtIndexes: number[] = [],
  showError: boolean = false,
) {
  const transactions: TransactionEntity[] = [];

  for (let i = 0; i < count; i++) {
    const isSplit = splitAtIndexes.includes(i);

    transactions.push.apply(
      transactions,
      generateTransaction(
        {
          account: accounts[0].id,
          payee: 'alice-id',
          category:
            i === 0
              ? undefined
              : i === 1
                ? usualGroup.categories?.[1].id
                : usualGroup.categories?.[0].id,
          amount: isSplit ? 50 : undefined,
          sort_order: i,
        },
        isSplit ? 30 : undefined,
        showError,
      ),
    );
  }

  return transactions;
}

type LiveTransactionTableProps = {
  transactions: TransactionEntity[];
  payees: PayeeEntity[];
  accounts: AccountEntity[];
  categoryGroups: CategoryGroupEntity[];
  currentAccountId: string | null;
  showAccount: boolean;
  showCategory: boolean;
  showGroup?: boolean;
  showCleared: boolean;
  showBalances?: boolean;
  balances?: Record<TransactionEntity['id'], number>;
  onReorder?: () => void;
  isAdding: boolean;
  onTransactionsChange?: (newTrans: TransactionEntity[]) => void;
  onCloseAddTransaction?: () => void;
  onApplyRules?: (
    transaction: TransactionEntity,
    updatedFieldName?: string | null,
  ) => Promise<TransactionEntity>;
  focusedTransactionId?: TransactionEntity['id'] | null;
  onFocusedTransactionShown?: () => void;
};

function LiveTransactionTable(props: LiveTransactionTableProps) {
  const { transactions: transactionsProp, onTransactionsChange } = props;

  const [transactions, setTransactions] = useState(transactionsProp);

  useEffect(() => {
    if (transactions === transactionsProp) return;
    onTransactionsChange?.(transactions);
  }, [transactions, transactionsProp, onTransactionsChange]);

  const onSplit = (id: string) => {
    const { data, diff } = splitTransaction(transactions, id);
    setTransactions(data);
    return diff.added[0].id;
  };

  const onSave = (transaction: TransactionEntity) => {
    setTransactions(trans => updateTransaction(trans, transaction).data);
  };

  const onAdd = (newTransactions: TransactionEntity[]) => {
    newTransactions = realizeTempTransactions(newTransactions);
    setTransactions(trans => [...newTransactions, ...trans]);
  };

  const onAddSplit = (id: string) => {
    const { data, diff } = addSplitTransaction(transactions, id);
    setTransactions(data);
    return diff.added[0].id;
  };

  const onCreatePayee = async () => 'id';

  // It's important that these functions are they same instances
  // across renders. Doing so tests that the transaction table
  // implementation properly uses the right latest state even if the
  // hook dependencies haven't changed
  return (
    <TestProviders queryClient={queryClient}>
      <AuthProvider>
        <SpreadsheetProvider>
          <SchedulesProvider>
            <SelectedProviderWithItems
              name="transactions"
              items={transactions}
              fetchAllIds={() => Promise.resolve(transactions.map(t => t.id))}
            >
              <SplitsExpandedProvider>
                <TransactionTable
                  {...props}
                  transactions={transactions}
                  loadMoreTransactions={vi.fn()}
                  // @ts-expect-error TODO: fix me
                  commonPayees={[]}
                  payees={payees}
                  addNotification={console.log}
                  onSave={onSave}
                  onSplit={onSplit}
                  onAdd={onAdd}
                  onAddSplit={onAddSplit}
                  onCreatePayee={onCreatePayee}
                  showSelection
                  allowSplitTransaction
                />
              </SplitsExpandedProvider>
            </SelectedProviderWithItems>
          </SchedulesProvider>
        </SpreadsheetProvider>
      </AuthProvider>
    </TestProviders>
  );
}

function initBasicServer() {
  initServer({
    query: async query => {
      switch (query.table) {
        case 'payees':
          return { data: payees, dependencies: [] };
        case 'accounts':
          return { data: accounts, dependencies: [] };
        case 'transactions':
          return {
            data: generateTransactions(5, [6]),
            dependencies: [],
          };
        case 'schedules':
          return { data: schedules, dependencies: [] };
        default:
          throw new Error(`queried unknown table: ${query.table}`);
      }
    },
    'get-cell': async () => ({
      name: 'test-cell',
      value: 129_87,
    }),
    'get-categories': async () => ({
      grouped: categoryGroups,
      list: categories,
    }),
    'tags-get': async () => tags,
    'tags-create': async (tag: Omit<TagEntity, 'id'>) => ({
      id: 'new-tag',
      ...tag,
    }),
    'schedule/create': createScheduleMock,
  });
}

beforeEach(() => {
  schedules = [];
  createScheduleMock.mockClear();
  initBasicServer();
  // The table runs in a focused app window. jsdom instead reports no focus
  // whenever no element is focused, e.g. while a cell blurs to the page.
  vi.spyOn(document, 'hasFocus').mockReturnValue(true);
});

afterEach(() => {
  global.__resetWorld();
  vi.mocked(document.hasFocus).mockRestore();
});

// Not good, see `Autocomplete.js` for details
function waitForAutocomplete() {
  return new Promise(resolve => setTimeout(resolve, 0));
}

const categories = categoryGroups.reduce<CategoryEntity[]>(
  (all, group) => (group.categories ? [...all, ...group.categories] : all),
  [],
);

function prettyDate(date: string) {
  return formatDate(parseDate(date, 'yyyy-MM-dd', new Date()), 'MM/dd/yyyy');
}

function renderTransactions(extraProps?: Partial<LiveTransactionTableProps>) {
  let transactions = generateTransactions(5, [6]);
  // Hardcoding the first value makes it easier for tests to do
  // various this
  transactions[0].amount = -2777;

  const defaultProps: LiveTransactionTableProps = {
    transactions,
    payees,
    accounts,
    categoryGroups,
    currentAccountId: accounts[0].id,
    showAccount: true,
    showCategory: true,
    showCleared: true,
    isAdding: false,
    onTransactionsChange: t => {
      transactions = t;
    },
  };

  const result = render(
    <LiveTransactionTable {...defaultProps} {...extraProps} />,
  );
  return {
    ...result,
    getTransactions: () => transactions,
    updateProps: (props: Partial<LiveTransactionTableProps>) =>
      render(
        <LiveTransactionTable {...defaultProps} {...extraProps} {...props} />,
        { container: result.container },
      ),
  };
}

function queryNewField(
  container: HTMLElement,
  name: string,
  subSelector: string = '',
  idx: number = 0,
): HTMLInputElement {
  const field = container.querySelectorAll(
    `[data-testid="new-transaction"] [data-testid="${name}"]`,
  )[idx];
  if (subSelector !== '') {
    return field.querySelector(subSelector)!;
  }
  return field as HTMLInputElement;
}

function queryField(
  container: HTMLElement,
  name: string,
  subSelector: string = '',
  idx: number,
) {
  const field = container.querySelectorAll(
    `[data-testid="transaction-table"] [data-testid="${name}"]`,
  )[idx];
  if (subSelector !== '') {
    return field.querySelector(subSelector)!;
  }
  return field;
}

async function _editField(field: Element, container: HTMLElement) {
  // We only short-circuit this for inputs
  const input = field.querySelector(`input`);
  if (input) {
    expect(container.ownerDocument.activeElement).toBe(input);
    return input;
  }

  let element: HTMLInputElement;
  const buttonQuery = 'button,div[data-testid=cell-button]';

  if (field.querySelector(buttonQuery)) {
    const btn = field.querySelector(buttonQuery)!;
    await userEvent.click(btn);
    element = field.querySelector(':focus')!;
    expect(element).toBeTruthy();
  } else {
    await userEvent.click(field.querySelector('div')!);
    element = field.querySelector('input')!;
    expect(element).toBeTruthy();
    expect(container.ownerDocument.activeElement).toBe(element);
  }

  return element;
}

function editNewField(container: HTMLElement, name: string, rowIndex?: number) {
  const field = queryNewField(container, name, '', rowIndex);
  return _editField(field, container);
}

function editField(container: HTMLElement, name: string, rowIndex: number) {
  const field = queryField(container, name, '', rowIndex);
  return _editField(field, container);
}

expect.extend({
  payeesToHaveFavoriteStars(
    container: Element[],
    validPayeeListWithFavorite: string[],
  ) {
    const incorrectStarList: string[] = [];
    const foundStarList: string[] = [];
    validPayeeListWithFavorite.forEach(payeeItem => {
      const shouldHaveFavorite = payeeItem != null;
      let found = false;
      if (container[0].querySelectorAll('svg').length === 1) {
        found = true;
        foundStarList.push(payeeItem);
      }
      if (shouldHaveFavorite !== found) {
        incorrectStarList.push(payeeItem);
      }
    });
    if (
      foundStarList.length !== validPayeeListWithFavorite.length ||
      incorrectStarList.length > 0
    ) {
      return {
        message: () =>
          `Expected ${validPayeeListWithFavorite.join(
            ', ',
          )} to have favorite stars.` +
          `Received ${
            foundStarList.length
          } items with favorite stars. Incorrect: ${incorrectStarList.join(
            ', ',
          )}`,
        pass: false,
      };
    } else {
      return {
        message: () =>
          `Expected ${String(
            validPayeeListWithFavorite,
          )} to have favorite stars`,
        pass: true,
      };
    }
  },
});

function expectToBeEditingField(
  container: HTMLElement,
  name: string,
  rowIndex: number,
  isNew?: boolean,
) {
  let field: Element;
  if (isNew) {
    field = queryNewField(container, name, '', rowIndex);
  } else {
    field = queryField(container, name, '', rowIndex);
  }
  const input: HTMLInputElement = field.querySelector(':focus')!;
  expect(input).toBeTruthy();
  expect(container.ownerDocument.activeElement).toBe(input);
  return input;
}

describe('Transactions', () => {
  test('preview transactions show schedule name in notes', async () => {
    const scheduleName = 'Monthly rent';
    schedules = [
      {
        id: 'schedule-1',
        name: scheduleName,
        rule: 'rule-1',
        next_date: '2017-01-01',
        completed: false,
        posts_transaction: false,
        tombstone: false,
        _payee: 'alice-id',
        _account: accounts[0].id,
        _amount: -1000,
        _amountOp: 'is',
        _date: '2017-01-01',
        _conditions: [],
        _actions: [],
      },
    ];

    const previewTransaction: TransactionEntity = {
      id: 'preview/schedule-1/2017-01-01',
      account: accounts[0].id,
      amount: -1000,
      date: '2017-01-01',
      payee: 'alice-id',
      schedule: 'schedule-1',
      cleared: false,
      reconciled: false,
    };

    const { container } = renderTransactions({
      transactions: [previewTransaction],
      isAdding: false,
    });

    await waitFor(() => {
      expect(queryField(container, 'notes', 'div', 0).textContent).toBe(
        scheduleName,
      );
    });
  });

  test('preview split transactions show a payee', async () => {
    schedules = [
      {
        id: 'schedule-1',
        name: 'Monthly rent',
        rule: 'rule-1',
        next_date: '2017-01-01',
        completed: false,
        posts_transaction: false,
        tombstone: false,
        _payee: 'alice-id',
        _account: accounts[0].id,
        _amount: -1000,
        _amountOp: 'is',
        _date: '2017-01-01',
        _conditions: [],
        _actions: [],
      },
    ];

    const previewParentId = 'preview/schedule-1/2017-01-01';
    const previewParent: TransactionEntity = {
      id: previewParentId,
      account: accounts[0].id,
      amount: -1000,
      date: '2017-01-01',
      payee: null,
      is_parent: true,
      schedule: 'schedule-1',
      cleared: false,
      reconciled: false,
    };
    const previewChildren: TransactionEntity[] = [
      {
        id: 'preview/schedule-1-child-1',
        account: accounts[0].id,
        amount: -600,
        date: '2017-01-01',
        payee: 'alice-id',
        is_child: true,
        parent_id: previewParentId,
        schedule: 'schedule-1',
        cleared: false,
        reconciled: false,
      },
      {
        id: 'preview/schedule-1-child-2',
        account: accounts[0].id,
        amount: -400,
        date: '2017-01-01',
        payee: 'alice-id',
        is_child: true,
        parent_id: previewParentId,
        schedule: 'schedule-1',
        cleared: false,
        reconciled: false,
      },
    ];

    const { container } = renderTransactions({
      transactions: [previewParent, ...previewChildren],
      isAdding: false,
    });

    // The preview parent row should show the same computed payee a real,
    // persisted split transaction would show (most common child payee),
    // instead of being blank.
    await waitFor(() => {
      expect(queryField(container, 'payee', '', 0).textContent).toContain(
        'Alice',
      );
    });
  });

  test('points out the focused transaction for a while', () => {
    vi.useFakeTimers();
    try {
      const onFocusedTransactionShown = vi.fn();
      const { container, getTransactions, updateProps } = renderTransactions({
        onFocusedTransactionShown,
      });
      updateProps({ focusedTransactionId: getTransactions()[2].id });

      const pulsing = container.querySelectorAll('[data-pulse]');
      expect(pulsing).toHaveLength(1);
      expect(pulsing[0]).toBe(
        queryField(container, 'payee', 'div', 2).closest('[data-testid="row"]'),
      );
      expect(onFocusedTransactionShown).not.toHaveBeenCalled();

      vi.runOnlyPendingTimers();
      expect(onFocusedTransactionShown).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  test('transactions table shows the correct data', () => {
    const { container, getTransactions } = renderTransactions();

    getTransactions().forEach((transaction, idx) => {
      expect(queryField(container, 'date', 'div', idx).textContent).toBe(
        prettyDate(transaction.date),
      );
      expect(queryField(container, 'account', 'div', idx).textContent).toBe(
        accounts.find(acct => acct.id === transaction.account)?.name,
      );
      expect(queryField(container, 'payee', 'div', idx).textContent).toBe(
        payees.find(p => p.id === transaction.payee)?.name,
      );
      expect(queryField(container, 'notes', 'div', idx).textContent).toBe(
        transaction.notes,
      );
      expect(queryField(container, 'category', 'div', idx).textContent).toBe(
        transaction.category
          ? categories.find(category => category.id === transaction.category)
              ?.name
          : 'Categorize',
      );
      if (transaction.amount < 0) {
        expect(queryField(container, 'debit', 'div', idx).textContent).toBe(
          integerToCurrency(-transaction.amount),
        );
        expect(queryField(container, 'credit', 'div', idx).textContent).toBe(
          '',
        );
      } else {
        expect(queryField(container, 'debit', 'div', idx).textContent).toBe('');
        expect(queryField(container, 'credit', 'div', idx).textContent).toBe(
          integerToCurrency(transaction.amount),
        );
      }
    });
  });

  describe('Group column', () => {
    test('group column is hidden by default', () => {
      const { container } = renderTransactions();
      expect(
        container.querySelector('[data-testid="group"]'),
      ).not.toBeInTheDocument();
    });

    test('group column header renders when showGroup is true', () => {
      const { container } = renderTransactions({ showGroup: true });
      expect(
        container.querySelector(
          '[data-testid="transaction-table"] [data-testid="group"]',
        ),
      ).toBeInTheDocument();
    });

    test('group cell shows the correct group name', () => {
      const { container } = renderTransactions({ showGroup: true });

      // Transaction 0 has no category — group cell should be empty
      expect(queryField(container, 'group', 'div', 0).textContent).toBe('');

      // Transaction 1 has category "General" in group "Usual Expenses"
      expect(queryField(container, 'group', 'div', 1).textContent).toBe(
        'Usual Expenses',
      );

      // Transaction 2 has category "Food" in group "Usual Expenses"
      expect(queryField(container, 'group', 'div', 2).textContent).toBe(
        'Usual Expenses',
      );
    });

    test('group column renders for child transactions as well', () => {
      const transactions = generateTransactions(3, [1]);
      transactions[0].amount = -1000;

      const { container } = renderTransactions({
        showGroup: true,
        transactions,
      });

      const children = container.querySelectorAll(
        '[data-testid="transaction-table"] [data-testid="group"]',
      );
      expect(children.length).toBe(5);
    });
  });

  test('keybindings enter/tab/alt should move around', async () => {
    const { container } = renderTransactions();

    // Enter/tab goes down/right
    let input = await editField(container, 'notes', 2);
    await userEvent.type(input, '[Enter]');
    expectToBeEditingField(container, 'notes', 3);

    input = await editField(container, 'payee', 2);
    await userEvent.type(input, '[Tab]');
    expectToBeEditingField(container, 'notes', 2);

    // Shift+enter/tab goes up/left
    input = await editField(container, 'notes', 2);
    await userEvent.type(input, '{Shift>}[Enter]{/Shift}');
    expectToBeEditingField(container, 'notes', 1);

    input = await editField(container, 'payee', 2);
    await userEvent.type(input, '{Shift>}[Tab]{/Shift}');
    expectToBeEditingField(container, 'account', 2);

    // Moving forward on the last cell moves to the next row
    input = await editField(container, 'cleared', 2);
    await userEvent.type(input, '[Tab]');
    expectToBeEditingField(container, 'select', 3);

    // Moving backward on the first cell moves to the previous row
    await editField(container, 'date', 2);
    input = await editField(container, 'select', 2);
    await userEvent.type(input, '{Shift>}[Tab]{/Shift}');
    expectToBeEditingField(container, 'cleared', 1);

    // Blurring should close the input
    input = await editField(container, 'credit', 1);
    fireEvent.blur(input);
    expect(container.querySelector('input')).toBe(null);

    // When reaching the bottom it shouldn't error
    input = await editField(container, 'notes', 4);
    await userEvent.type(input, '[Enter]');

    // TODO: fix flakiness and re-enable
    // When reaching the top it shouldn't error
    // input = await editField(container, 'notes', 0);
    // await userEvent.type(input, '{Shift>}[Enter]{/Shift}');
  });

  test('tab leaves the table when nothing is being edited', async () => {
    const { container } = renderTransactions();
    const table = container.querySelector<HTMLElement>(
      '[data-testid="table"]',
    )!;
    const after = document.createElement('button');
    document.body.appendChild(after);

    table.focus();
    const tab = createEvent.keyDown(table, { key: 'Tab' });
    fireEvent(table, tab);
    expect(tab.defaultPrevented).toBe(false);

    table.focus();
    await userEvent.tab();
    expect(document.activeElement).toBe(after);
    expect(container.querySelector('input')).toBe(null);

    table.focus();
    const shiftTab = createEvent.keyDown(table, { key: 'Tab', shiftKey: true });
    fireEvent(table, shiftTab);
    expect(shiftTab.defaultPrevented).toBe(false);

    await userEvent.tab({ shift: true });
    expect(table.contains(document.activeElement)).toBe(false);

    after.remove();
  });

  test.each(['[Enter]'])(
    '%s on the focused table starts editing the first row',
    async key => {
      const { container } = renderTransactions();
      const table = container.querySelector<HTMLElement>(
        '[data-testid="table"]',
      )!;

      table.focus();
      await userEvent.keyboard(key);
      expectToBeEditingField(container, 'select', 0);

      await userEvent.keyboard('[Tab]');
      expectToBeEditingField(container, 'date', 0);
    },
  );

  function getTable() {
    return screen.getByTestId('table');
  }

  // The selected cell is highlighted without an open input; the table
  // itself keeps keyboard focus
  function expectToBeSelectedField(
    container: HTMLElement,
    name: string,
    rowIndex: number,
  ) {
    const field = queryField(container, name, '', rowIndex);
    expect(
      field.closest('[data-cursor-field]')?.getAttribute('data-cursor-field'),
    ).toBe(name);
    expect(field.querySelector('input')).toBeNull();
    expect(document.activeElement).toBe(getTable());
  }

  function expectNothingSelected(container: HTMLElement) {
    expect(container.querySelector('[data-cursor-field]')).toBeNull();
  }

  test('escape from a cell reverts it and leaves the cell selected', async () => {
    const { container, getTransactions } = renderTransactions();
    const originalNote = getTransactions()[2].notes;
    const input = await editField(container, 'notes', 2);
    await userEvent.type(input, 'draft[Escape]');

    expectToBeSelectedField(container, 'notes', 2);
    expect(getTransactions()[2].notes).toBe(originalNote);
  });

  test.each([
    ['[ArrowDown]', 3],
    ['j', 3],
    ['[ArrowUp]', 1],
    ['k', 1],
  ])('%s moves the selected cell without editing', async (key, expectedRow) => {
    const { container } = renderTransactions();
    await editField(container, 'notes', 2);
    await userEvent.keyboard('[Escape]');

    await userEvent.keyboard(key);

    expectToBeSelectedField(container, 'notes', expectedRow);
  });

  test('arrow keys keep moving the selection, and enter edits it', async () => {
    const { container } = renderTransactions();
    await editField(container, 'debit', 0);
    await userEvent.keyboard('[Escape]');

    await userEvent.keyboard('[ArrowDown][ArrowDown]');
    expectToBeSelectedField(container, 'debit', 2);

    await userEvent.keyboard('[Enter]');
    expectToBeEditingField(container, 'debit', 2);
  });

  test('tab and the side arrows move the selection across columns', async () => {
    const { container } = renderTransactions();
    await editField(container, 'notes', 2);
    await userEvent.keyboard('[Escape]');

    await userEvent.keyboard('[ArrowRight]');
    expect(
      queryField(container, 'notes', '', 2).closest('[data-cursor-field]'),
    ).not.toHaveAttribute('data-cursor-field', 'notes');
    await userEvent.keyboard('[ArrowLeft]');
    expectToBeSelectedField(container, 'notes', 2);

    await userEvent.keyboard('[Tab]');
    expect(container.querySelector('[data-cursor-field]')).not.toHaveAttribute(
      'data-cursor-field',
      'notes',
    );
    await userEvent.keyboard('{Shift>}[Tab]{/Shift}');
    expectToBeSelectedField(container, 'notes', 2);
  });

  test('space checks and unchecks the selected row', async () => {
    const { container } = renderTransactions();
    await editField(container, 'notes', 2);
    await userEvent.keyboard('[Escape]');

    await userEvent.keyboard('[Space]');
    expect(countSelectedRows(container)).toBe(1);
    expectToBeSelectedField(container, 'notes', 2);

    await userEvent.keyboard('[Space]');
    expect(countSelectedRows(container)).toBe(0);
  });

  test('escape on a selected cell clears checked rows first, then the selection', async () => {
    const { container } = renderTransactions();
    await editField(container, 'notes', 2);
    await userEvent.keyboard('[Escape][Space]');
    expect(countSelectedRows(container)).toBe(1);

    await userEvent.keyboard('[Escape]');
    expect(countSelectedRows(container)).toBe(0);
    expectToBeSelectedField(container, 'notes', 2);

    await userEvent.keyboard('[Escape]');
    expectNothingSelected(container);
    expect(document.activeElement).toBe(getTable());
  });

  test('arrow down on the focused table selects the first row without editing', async () => {
    const { container } = renderTransactions();
    getTable().focus();

    await userEvent.keyboard('[ArrowDown]');

    expectToBeSelectedField(container, 'select', 0);
  });

  test('clicking outside the table clears the selected cell', async () => {
    const { container } = renderTransactions();
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    try {
      await editField(container, 'notes', 2);
      await userEvent.keyboard('[Escape]');
      expectToBeSelectedField(container, 'notes', 2);

      await userEvent.click(outside);

      expectNothingSelected(container);
    } finally {
      outside.remove();
    }
  });

  test('enter after escape goes back into the cell the user left', async () => {
    const { container } = renderTransactions();
    await editField(container, 'notes', 2);
    await userEvent.keyboard('[Escape]');
    expect(document.activeElement).toBe(screen.getByTestId('table'));

    await userEvent.keyboard('[Enter]');

    expectToBeEditingField(container, 'notes', 2);
  });

  test('escape on a cell button stops editing and focuses the table', async () => {
    const { container } = renderTransactions();
    const table = container.querySelector<HTMLElement>(
      '[data-testid="table"]',
    )!;
    const after = document.createElement('button');
    document.body.appendChild(after);

    await editField(container, 'select', 2);
    await userEvent.keyboard('[Escape]');
    expect(document.activeElement).toBe(table);

    // Escape peels one layer per press: the cell (now selected, where Tab
    // moves across columns), the checked row, then the selection. With
    // nothing selected Tab leaves the table.
    await userEvent.keyboard('[Escape][Escape]');
    await userEvent.tab();
    expect(document.activeElement).toBe(after);

    after.remove();
  });

  function countSelectedRows(container: HTMLElement) {
    // The header checkbox shows a mark too while anything is selected
    return Math.max(
      0,
      container.querySelectorAll('[data-testid=select] svg').length - 1,
    );
  }

  test.each(['select', 'cleared'] as const)(
    'escape after clicking the %s cell keeps checked rows, then clears them',
    async field => {
      const { container } = renderTransactions();
      await userEvent.click(
        queryField(container, 'select', '[data-testid=cell-button]', 2),
      );
      expect(countSelectedRows(container)).toBe(1);
      if (field === 'cleared') {
        await userEvent.click(
          queryField(container, 'cleared', '[data-testid=cell-button]', 2),
        );
      }

      // A checkbox has nothing to revert: the first Escape only leaves it
      await userEvent.keyboard('[Escape]');
      expect(countSelectedRows(container)).toBe(1);
      expectToBeSelectedField(container, field, 2);

      await userEvent.keyboard('[Escape]');
      expect(countSelectedRows(container)).toBe(0);
      expectToBeSelectedField(container, field, 2);
    },
  );

  test.each(['[ArrowDown]', '[ArrowUp]', 'j', 'k'])(
    '%s does nothing on a checkbox being edited, like in a text cell',
    async key => {
      const { container } = renderTransactions();
      const checkbox = queryField(
        container,
        'select',
        '[data-testid=cell-button]',
        2,
      );
      await userEvent.click(checkbox);

      await userEvent.keyboard(key);

      expect(document.activeElement).toBe(checkbox);
      expect(container.querySelector('[data-cursor-field]')).toBeNull();
    },
  );

  test('rows can be checked from the keyboard after leaving a checkbox', async () => {
    const { container } = renderTransactions();
    await userEvent.click(
      queryField(container, 'select', '[data-testid=cell-button]', 2),
    );

    await userEvent.keyboard('[Escape][ArrowDown][Space]');

    expectToBeSelectedField(container, 'select', 3);
    expect(countSelectedRows(container)).toBe(2);
  });

  test('escape leaves the cell being edited before clearing the selection', async () => {
    const { container } = renderTransactions();
    await userEvent.click(
      queryField(container, 'select', '[data-testid=cell-button]', 2),
    );
    await editField(container, 'notes', 3);

    await userEvent.keyboard('[Escape]');
    expect(queryField(container, 'notes', 'input', 3)).toBeNull();
    expect(countSelectedRows(container)).toBe(1);

    await userEvent.keyboard('[Escape]');
    expect(countSelectedRows(container)).toBe(0);
  });

  test('keybinding escape resets the value', async () => {
    const { container, getTransactions } = renderTransactions();

    let input = await editField(container, 'notes', 2);
    let oldValue = input.value;
    await userEvent.clear(input);
    await userEvent.type(input, 'yo new value');
    expect(input.value).toEqual('yo new value');
    await userEvent.type(input, '[Escape]');
    expect(queryField(container, 'notes', 'input', 2)).toBeNull();
    expect(queryField(container, 'notes', '', 2)).toHaveTextContent(oldValue);
    expect(getTransactions()[2].notes).toBe(oldValue);

    input = await editField(container, 'category', 2);
    oldValue = input.value;
    await userEvent.clear(input);
    await userEvent.type(input, 'Gener');
    expect(input.value).toEqual('Gener');
    await userEvent.type(input, '[Escape]');
    expect(input.value).toEqual(oldValue);
    await userEvent.keyboard('[Escape]');
    expect(queryField(container, 'category', 'input', 2)).toBeNull();
    expect(getTransactions()[2].category).toBe(
      categories.find(category => category.name === oldValue)?.id,
    );
  });

  test.each(['debit', 'credit'] as const)(
    'invalid arithmetic in %s preserves the amount and allows correction',
    async field => {
      const onTransactionsChange = vi.fn();
      const { container } = renderTransactions({ onTransactionsChange });
      const input = await editField(container, field, 0);
      await userEvent.clear(input);
      await userEvent.type(input, '1/0[Tab]');

      expect(onTransactionsChange).toHaveBeenLastCalledWith(
        expect.arrayContaining([expect.objectContaining({ amount: -2777 })]),
      );
      expect(queryField(container, 'debit', 'div', 0).textContent).toBe(
        '27.77',
      );
      expect(queryField(container, 'credit', '', 0).textContent).toBe('');

      const correctedInput = await editField(container, field, 0);
      await userEvent.clear(correctedInput);
      await userEvent.type(correctedInput, '12/2[Tab]');
      expect(onTransactionsChange).toHaveBeenLastCalledWith(
        expect.arrayContaining([
          expect.objectContaining({ amount: field === 'debit' ? -600 : 600 }),
        ]),
      );
    },
  );

  test.each([
    '[Tab]',
    '[Enter]',
    '{Shift>}[Tab]{/Shift}',
    '{Shift>}[Enter]{/Shift}',
  ])('text fields save when moved away from with %s', async key => {
    const { container, getTransactions } = renderTransactions();

    // All of these keys move to a different field, and the value in
    // the previous input should be saved
    for (let idx = 0; idx < 2; idx++) {
      const input = await editField(container, 'notes', 2);
      const oldValue = input.value;
      await userEvent.clear(input);
      await userEvent.type(input, 'a happy little note' + idx);
      // It's not saved yet
      expect(getTransactions()[2].notes).toBe(oldValue);
      await userEvent.type(input, key);
      // Now it should be saved!
      expect(getTransactions()[2].notes).toBe('a happy little note' + idx);
      expect(queryField(container, 'notes', 'div', 2).textContent).toBe(
        'a happy little note' + idx,
      );
    }

    const input = await editField(container, 'notes', 2);
    const oldValue = input.value;
    await userEvent.clear(input);
    await userEvent.type(input, 'another happy note');
    // It's not saved yet
    expect(getTransactions()[2].notes).toBe(oldValue);
    // Blur the input to make it stop editing
    await userEvent.tab();
    expect(getTransactions()[2].notes).toBe('another happy note');
  });

  test.each(['payee', 'category'] as const)(
    '%s mouse selection saves after revisiting an unchanged or canceled cell',
    async field => {
      const { container, getTransactions } = renderTransactions();
      const initialValue = getTransactions()[2][field];

      // Merely visiting a cell must not prevent its next edit from saving.
      await editField(container, field, 2);
      await editField(container, 'notes', 3);
      await editField(container, field, 2);
      await userEvent.keyboard('[Escape][Escape]');
      expect(queryField(container, field, 'input', 2)).toBeNull();
      expect(getTransactions()[2][field]).toBe(initialValue);

      // Select using the mouse, with no typing to reactivate the session.
      await editField(container, field, 2);
      const target =
        field === 'payee'
          ? screen.getByTestId('Bob-payee-item')
          : within(screen.getByTestId('autocomplete')).getByText('General');
      await userEvent.click(target);
      await editField(container, 'notes', 3);

      const expectedValue =
        field === 'payee'
          ? 'bob-id'
          : categories.find(category => category.name === 'General')?.id;
      expect(getTransactions()[2][field]).toBe(expectedValue);
      expect(queryField(container, field, '', 2)).toHaveTextContent(
        field === 'payee' ? 'Bob' : 'General',
      );
    },
  );

  test('notes can be canceled twice without typing or leaving the account', async () => {
    const { container, getTransactions } = renderTransactions();
    const originalValue = getTransactions()[2].notes;
    for (let session = 0; session < 2; session++) {
      await editField(container, 'notes', 2);
      await userEvent.keyboard('[Escape]');
      expect(queryField(container, 'notes', 'input', 2)).toBeNull();
      expect(getTransactions()[2].notes).toBe(originalValue);
    }
  });

  test.each(['payee', 'category'] as const)(
    'escape exits the %s cell after picking an item with the mouse',
    async field => {
      const { container, getTransactions } = renderTransactions();
      await editField(container, field, 2);
      const target =
        field === 'payee'
          ? screen.getByTestId('Bob-payee-item')
          : within(screen.getByTestId('autocomplete')).getByText('General');
      await userEvent.click(target);
      const expectedValue =
        field === 'payee'
          ? 'bob-id'
          : categories.find(category => category.name === 'General')?.id;
      expect(getTransactions()[2][field]).toBe(expectedValue);
      expect(queryField(container, field, 'input', 2)).not.toBeNull();

      await userEvent.keyboard('[Escape]');

      expect(queryField(container, field, 'input', 2)).toBeNull();
      expect(document.activeElement).toBe(screen.getByTestId('table'));
      expect(getTransactions()[2][field]).toBe(expectedValue);
    },
  );

  test('escape exits the date cell after saving with enter while the picker is open', async () => {
    const { container, getTransactions } = renderTransactions();
    const input = await editField(container, 'date', 2);
    await userEvent.clear(input);
    await userEvent.type(input, '05/04/2016');
    expect(screen.getByTestId('date-select-tooltip')).toBeInTheDocument();
    await userEvent.keyboard('[Enter]');
    expect(getTransactions()[2].date).toBe('2016-05-04');
    expect(queryField(container, 'date', 'input', 2)).not.toBeNull();

    await userEvent.keyboard('[Escape]');

    expect(queryField(container, 'date', 'input', 2)).toBeNull();
    expect(document.activeElement).toBe(screen.getByTestId('table'));
    expect(getTransactions()[2].date).toBe('2016-05-04');
  });

  test('escape with the popup open after a mouse pick keeps the picked value', async () => {
    const { container, getTransactions } = renderTransactions();
    await editField(container, 'category', 2);
    await userEvent.click(
      within(screen.getByTestId('autocomplete')).getByText('General'),
    );
    await waitForAutocomplete();
    const generalId = categories.find(c => c.name === 'General')?.id;
    expect(getTransactions()[2].category).toBe(generalId);

    // Reopen the popup by typing, then close it with Escape and leave
    const input = queryField(container, 'category', 'input', 2);
    await userEvent.type(input, 'Fo');
    await userEvent.keyboard('[Escape]');
    await editField(container, 'notes', 2);

    expect(getTransactions()[2].category).toBe(generalId);
  });

  test('escape on an edited date reverts it and exits the cell', async () => {
    const { container, getTransactions } = renderTransactions();
    const originalDate = getTransactions()[2].date;
    const input = await editField(container, 'date', 2);
    await userEvent.clear(input);
    await userEvent.type(input, '05/04/2016[Escape]');

    expect(queryField(container, 'date', 'input', 2)).toBeNull();
    expect(getTransactions()[2].date).toBe(originalDate);
  });

  test('escape in the new transaction amount exits the cell and keeps the row', async () => {
    const { container, updateProps } = renderTransactions({
      onCloseAddTransaction: () => {
        updateProps({ isAdding: false });
      },
    });
    updateProps({ isAdding: true });
    const input = await editNewField(container, 'debit', 0);
    await userEvent.type(input, '12[Escape]');

    expect(queryNewField(container, 'debit', 'input', 0)).toBeNull();
    expect(
      container.querySelector('[data-testid="new-transaction"]'),
    ).not.toBeNull();
    expect(queryNewField(container, 'debit', '', 0).textContent).not.toBe(
      '12.00',
    );
  });

  test('escape on a focused button cell in the new transaction keeps the row', async () => {
    const { container, updateProps } = renderTransactions({
      onCloseAddTransaction: () => {
        updateProps({ isAdding: false });
      },
    });
    updateProps({ isAdding: true });
    await userEvent.click(
      queryNewField(container, 'cleared', '[data-testid=cell-button]', 0),
    );

    await userEvent.keyboard('[Escape]');
    expect(
      container.querySelector('[data-testid="new-transaction"]'),
    ).not.toBeNull();

    await userEvent.keyboard('[Escape]');
    expect(container.querySelector('[data-testid="new-transaction"]')).toBe(
      null,
    );
  });

  test('a note is not saved when the window loses focus', async () => {
    const { container, getTransactions } = renderTransactions();
    const originalValue = getTransactions()[2].notes;
    const input = await editField(container, 'notes', 2);
    await userEvent.clear(input);
    await userEvent.type(input, 'draft');

    vi.mocked(document.hasFocus).mockReturnValue(false);
    fireEvent.blur(input);
    expect(getTransactions()[2].notes).toBe(originalValue);
    vi.mocked(document.hasFocus).mockReturnValue(true);

    // Returning to the app and then leaving the cell still saves the draft
    await userEvent.type(input, '[Tab]');
    expect(getTransactions()[2].notes).toBe('draft');
  });

  test('a date is not saved when the window loses focus', async () => {
    const { container, getTransactions } = renderTransactions();
    const originalDate = getTransactions()[2].date;
    const input = await editField(container, 'date', 2);
    await userEvent.clear(input);
    await userEvent.type(input, '05/04/2016');

    vi.mocked(document.hasFocus).mockReturnValue(false);
    fireEvent.blur(input);
    expect(getTransactions()[2].date).toBe(originalDate);
    vi.mocked(document.hasFocus).mockReturnValue(true);
  });

  test('a date moved with the arrow keys saves after an unchanged enter', async () => {
    const { container, getTransactions } = renderTransactions();
    const originalDate = getTransactions()[2].date;
    await editField(container, 'date', 2);
    expect(screen.getByTestId('date-select-tooltip')).toBeInTheDocument();
    await userEvent.keyboard('[Enter]');
    expect(queryField(container, 'date', 'input', 2)).not.toBeNull();

    // Reopen the picker, move a week ahead, and save
    await userEvent.keyboard('[ArrowDown][ArrowDown][Enter]');
    const movedDate = getTransactions()[2].date;
    expect(movedDate).not.toBe(originalDate);

    await userEvent.keyboard('[Escape]');
    expect(queryField(container, 'date', 'input', 2)).toBeNull();
    expect(getTransactions()[2].date).toBe(movedDate);
  });

  test('a date picked with the mouse saves after an unchanged enter', async () => {
    const { container, getTransactions } = renderTransactions();
    const originalDate = getTransactions()[2].date;
    await editField(container, 'date', 2);
    await userEvent.keyboard('[Enter]');
    const input = queryField(container, 'date', 'input', 2);
    expect(input).not.toBeNull();

    // Reopen the picker and pick another day
    await userEvent.click(input!);
    const picker = screen.getByTestId('date-select-tooltip');
    const day = originalDate.endsWith('-15') ? '16' : '15';
    await userEvent.click(
      within(picker).getByRole('button', {
        name: new RegExp(` ${day}, \\d{4}`),
      }),
    );
    const pickedDate = getTransactions()[2].date;
    expect(pickedDate).not.toBe(originalDate);
    expect(pickedDate.slice(-2)).toBe(day);

    await userEvent.keyboard('[Escape]');
    expect(getTransactions()[2].date).toBe(pickedDate);
  });

  test('a note with line breaks is not changed by focusing it', async () => {
    const transactions = generateTransactions(5);
    transactions[2].notes = 'To 1. Main\nEndToEndID: FRI\r\nFrom 2. Savings';
    const onTransactionsChange = vi.fn();
    const { container } = renderTransactions({
      transactions,
      onTransactionsChange,
    });

    // The input shows the line breaks as spaces, like the cell does
    let input = await editField(container, 'notes', 2);
    expect(input.value).toBe('To 1. Main EndToEndID: FRI From 2. Savings');

    // Neither blurring the input nor moving to another field saves anything
    await userEvent.tab();
    input = await editField(container, 'notes', 2);
    await userEvent.type(input, '[Tab]');
    input = await editField(container, 'notes', 2);
    await userEvent.type(input, '[Enter]');

    expect(onTransactionsChange).not.toHaveBeenCalled();
  });

  test('a note with leading and trailing whitespace is not changed by focusing it', async () => {
    const transactions = generateTransactions(5);
    transactions[2].notes = '  a note with spaces  ';
    const onTransactionsChange = vi.fn();
    const { container } = renderTransactions({
      transactions,
      onTransactionsChange,
    });

    let input = await editField(container, 'notes', 2);
    expect(input.value).toBe('  a note with spaces  ');

    // Neither blurring the input nor moving to another field saves anything
    await userEvent.tab();
    input = await editField(container, 'notes', 2);
    await userEvent.type(input, '[Tab]');
    input = await editField(container, 'notes', 2);
    await userEvent.type(input, '[Enter]');

    expect(onTransactionsChange).not.toHaveBeenCalled();
  });

  test('editing a note with line breaks saves them as spaces', async () => {
    const transactions = generateTransactions(5);
    transactions[2].notes = 'To 1. Main\nEndToEndID: FRI';
    const onTransactionsChange = vi.fn();
    const { container } = renderTransactions({
      transactions,
      onTransactionsChange,
    });

    const input = await editField(container, 'notes', 2);
    await userEvent.type(input, ' paid');
    await userEvent.tab();

    expect(onTransactionsChange).toHaveBeenLastCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          id: transactions[2].id,
          notes: 'To 1. Main EndToEndID: FRI paid',
        }),
      ]),
    );
  });

  test('dropdown automatically opens and can be filtered', async () => {
    const { container } = renderTransactions();

    const categories = categoryGroups.flatMap(group => group.categories);
    const input = await editField(container, 'category', 2);
    expect(
      [
        ...screen
          .getByTestId('autocomplete')
          .querySelectorAll('[data-testid*="category-item"]'),
      ].length,
    ).toBe(categoryGroups.length + categories.length);

    await userEvent.clear(input);
    await userEvent.type(input, 'Gener');

    // Make sure the list is filtered, the right items exist, and the
    // first item is highlighted
    let items = screen
      .getByTestId('autocomplete')
      .querySelectorAll('[data-testid*="category-item"]');
    expect(items.length).toBe(2);
    expect(items[0].textContent).toBe('Usual Expenses');
    expect(items[1].textContent).toBe('General 129.87');
    // @ts-expect-error fix me
    expect(items[1].dataset['highlighted']).toBeDefined();

    // It should not allow filtering on group names
    await userEvent.clear(input);
    await userEvent.type(input, 'Usual Expenses');

    items = screen
      .getByTestId('autocomplete')
      .querySelectorAll('[data-testid$="category-item"]');
    expect(items.length).toBe(3);
  }, 30000);

  test('dropdown selects an item with keyboard', async () => {
    const { container, getTransactions } = renderTransactions();

    const input = await editField(container, 'category', 2);

    // No item should be highlighted
    let highlighted = screen
      .getByTestId('autocomplete')
      .querySelector('[data-highlighted]');
    expect(highlighted).toBeNull();

    await userEvent.keyboard('[ArrowDown][ArrowDown][ArrowDown][ArrowDown]');

    // The right item should be highlighted
    highlighted = screen
      .getByTestId('autocomplete')
      .querySelector('[data-highlighted]');
    expect(highlighted).not.toBeNull();
    expect(highlighted!.textContent).toBe('General 129.87');

    expect(getTransactions()[2].category).toBe(
      categories.find(category => category.name === 'Food')?.id,
    );

    await userEvent.type(input, '[Enter]');
    await waitForAutocomplete();

    // The transactions data should be updated with the right category
    expect(getTransactions()[2].category).toBe(
      categories.find(category => category.name === 'General')?.id,
    );

    // The category field should still be editing
    expectToBeEditingField(container, 'category', 2);
    // No dropdown should be open
    expect(screen.queryByTestId('autocomplete')).toBe(null);

    // Pressing enter should now move down
    await userEvent.type(input, '[Enter]');
    expectToBeEditingField(container, 'category', 3);
  });

  test('dropdown selects an item when clicking', async () => {
    const { container, getTransactions } = renderTransactions();

    await editField(container, 'category', 2);

    // Make sure none of the items are highlighted
    const items = screen
      .getByTestId('autocomplete')
      .querySelectorAll('[data-testid$="category-item"]');
    let highlighted = screen
      .getByTestId('autocomplete')
      .querySelector('[data-highlighted]');
    expect(highlighted).toBeNull();

    // Hover over an item
    await userEvent.hover(items[2]);

    // Make sure the expected category is highlighted
    highlighted = screen
      .getByTestId('autocomplete')
      .querySelector('[data-highlighted]');
    expect(highlighted).not.toBeNull();
    expect(highlighted!.textContent).toBe('General 129.87');

    // Click the item and check the before/after values
    expect(getTransactions()[2].category).toBe(
      categories.find(c => c.name === 'Food')?.id,
    );
    await userEvent.click(items[2]);
    await waitForAutocomplete();
    expect(getTransactions()[2].category).toBe(
      categories.find(c => c.name === 'General')?.id,
    );

    // It should still be editing the category
    expect(screen.queryByTestId('autocomplete')).toBe(null);
    expectToBeEditingField(container, 'category', 2);
  });

  test("dropdown hovers but doesn't change value", async () => {
    const { container, getTransactions } = renderTransactions();

    const input = await editField(container, 'category', 2);
    const oldCategory = getTransactions()[2].category;

    const items = screen
      .getByTestId('autocomplete')
      .querySelectorAll('[data-testid$="category-item"]');

    // Hover over a few of the items to highlight them
    await userEvent.hover(items[2]);
    await userEvent.hover(items[3]);

    // Make sure one of them is highlighted
    const highlighted = screen
      .getByTestId('autocomplete')
      .querySelectorAll('[data-highlighted]');
    expect(highlighted).toHaveLength(1);

    // Navigate away from the field with the keyboard
    await userEvent.type(input, '[Tab]');

    // Make sure the category didn't update, and that the highlighted
    // field was different than the transactions' category
    const currentCategory = getTransactions()[2].category;
    expect(currentCategory).toBe(oldCategory);
    // @ts-expect-error fix me
    expect(highlighted.textContent).not.toBe(
      categories.find(c => c.id === currentCategory)?.name,
    );
  });

  test('dropdown payee displays on new transaction with account list column', async () => {
    const { container, updateProps, queryByTestId } = renderTransactions({
      currentAccountId: null,
    });
    updateProps({ isAdding: true });
    expect(queryByTestId('new-transaction')).toBeTruthy();

    await editNewField(container, 'payee');

    const renderedPayees = screen
      .getByTestId('autocomplete')
      .querySelectorAll('[data-testid$="payee-item"]');

    expect(
      Array.from(renderedPayees.values()).map(p =>
        p.getAttribute('data-testid'),
      ),
    ).toStrictEqual([
      'Alice-payee-item',
      'Bob-payee-item',
      'This guy on the side of the road-payee-item',
    ]);
    // @ts-expect-error fix me
    expect(renderedPayees).payeesToHaveFavoriteStars([
      'Alice-payee-item',
      'Bob-payee-item',
    ]);
  });

  test('dropdown payee displays on existing non-transfer transaction', async () => {
    const { container } = renderTransactions();

    await editField(container, 'payee', 2);

    const renderedPayees = screen
      .getByTestId('autocomplete')
      .querySelectorAll('[data-testid$="payee-item"]');

    expect(
      Array.from(renderedPayees.values()).map(p =>
        p.getAttribute('data-testid'),
      ),
    ).toStrictEqual([
      'Alice-payee-item',
      'Bob-payee-item',
      'This guy on the side of the road-payee-item',
    ]);
  });

  // TODO: fix this test
  test.skip('dropdown invalid value resets correctly', async () => {
    const { container, getTransactions } = renderTransactions();

    // Invalid values should be rejected and nullified
    let input = await editField(container, 'category', 2);
    await userEvent.clear(input);
    await userEvent.type(input, 'aaabbbccc');

    // For this first test case, make sure the tooltip is gone. We
    // don't need to check this in all the other cases
    const tooltipItems = container.querySelectorAll(
      '[data-testid="category-item-group"]',
    );
    expect(tooltipItems.length).toBe(0);

    expect(getTransactions()[2].category).not.toBe(null);
    await userEvent.tab();
    expect(getTransactions()[2].category).toBe(null);

    // Clear out the category value
    input = await editField(container, 'category', 3);
    await userEvent.clear(input);

    // The category should be null when the value is cleared
    expect(getTransactions()[3].category).not.toBe(null);
    await userEvent.tab();
    expect(getTransactions()[3].category).toBe(null);

    // Clear out the payee value
    input = await editField(container, 'payee', 3);
    await new Promise(resolve => setTimeout(resolve, 10));
    await userEvent.clear(input);

    // The payee should be empty when the value is cleared
    expect(getTransactions()[3].payee).not.toBe('');
    await userEvent.tab();
    expect(getTransactions()[3].payee).toBe(null);
  });

  test('dropdown escape resets the value', async () => {
    const { container } = renderTransactions();

    const input = await editField(container, 'category', 2);
    const oldValue = input.value;
    await userEvent.type(input, 'aaabbbccc[Escape]');
    expect(input.value).toBe(oldValue);

    // The tooltip be closed
    expect(screen.queryByTestId('autocomplete')).toBeNull();
  });

  test('dropdown escape after a keyboard selection keeps the selection', async () => {
    const { container, getTransactions } = renderTransactions();
    const general = categories.find(c => c.name === 'General')?.id;

    const input = await editField(container, 'category', 2);
    await userEvent.keyboard('[ArrowDown][ArrowDown][ArrowDown][ArrowDown]');
    await userEvent.type(input, '[Enter]');
    await waitForAutocomplete();
    expect(getTransactions()[2].category).toBe(general);

    // Escape should not undo a selection that was already saved
    await userEvent.type(input, '[Escape]');
    expect.soft(input.value).toBe('General');

    // Leaving the field must not save the old value back
    await userEvent.click(document.body);
    expect(getTransactions()[2].category).toBe(general);
  });

  test('adding a new transaction works', async () => {
    const { queryByTestId, container, getTransactions, updateProps } =
      renderTransactions();

    expect(getTransactions().length).toBe(5);
    expect(queryByTestId('new-transaction')).toBe(null);
    updateProps({ isAdding: true });
    expect(queryByTestId('new-transaction')).toBeTruthy();

    let input = queryNewField(container, 'date', 'input');

    // The date input should exist and have a default value
    expect(input).toBeTruthy();
    expect(container.ownerDocument.activeElement).toBe(input);
    expect(input.value).not.toBe('');

    input = await editNewField(container, 'notes');
    await userEvent.clear(input);
    await userEvent.type(input, 'a transaction');

    input = await editNewField(container, 'debit');
    expect(input.value).toBe('0.00');
    await userEvent.clear(input);
    await userEvent.type(input, '100[Enter]');

    expect(getTransactions().length).toBe(6);
    expect(getTransactions()[0].amount).toBe(-10000);
    expect(getTransactions()[0].notes).toBe('a transaction');

    // The date field should be re-focused to enter a new transaction
    expect(container.ownerDocument.activeElement).toBe(
      queryNewField(container, 'date', 'input'),
    );
    expect(queryNewField(container, 'debit').textContent).toBe('0.00');
  });

  test('clicking cleared while editing the amount keeps the amount', async () => {
    const { container, updateProps } = renderTransactions({
      // Rules run over the backend, so saving a new transaction only lands in
      // state a tick later. Clicking another cell in the meantime must not
      // read back the pre-save amount.
      onApplyRules: async transaction => transaction,
    });
    updateProps({ isAdding: true });

    const input = await editNewField(container, 'debit');
    await userEvent.clear(input);
    await userEvent.type(input, '100');

    // Click "cleared" directly, without tabbing/entering out of the amount
    // field first
    await userEvent.click(
      within(queryNewField(container, 'cleared')).getByTestId('cell-button'),
    );

    await waitFor(() =>
      expect(queryNewField(container, 'debit').textContent).toBe('100.00'),
    );
  });

  test('adding a new split transaction works', async () => {
    const { container, getTransactions, updateProps } = renderTransactions();
    updateProps({ isAdding: true });

    let input = await editNewField(container, 'debit');
    await userEvent.clear(input);
    await userEvent.type(input, '55.00');

    await editNewField(container, 'category');
    await userEvent.click(screen.getByTestId('split-transaction-button'));
    await waitForAutocomplete();
    await waitForAutocomplete();
    await waitForAutocomplete();

    // Splitting starts with two empty splits
    input = await editNewField(container, 'debit', 1);
    await userEvent.clear(input);
    await userEvent.type(input, '45.00');
    expect(
      container.querySelector('[data-testid="transaction-error"]'),
    ).toBeTruthy();

    input = await editNewField(container, 'debit', 2);
    await userEvent.clear(input);
    await userEvent.type(input, '10.00');
    await userEvent.tab();
    expect(container.querySelector('[data-testid="transaction-error"]')).toBe(
      null,
    );

    const addButton = container.querySelector('[data-testid="add-button"]')!;

    expect(getTransactions().length).toBe(5);
    await userEvent.click(addButton);
    expect(getTransactions().length).toBe(8);
    expect(getTransactions()[0].is_parent).toBe(true);
    expect(getTransactions()[0].amount).toBe(-5500);
    expect(getTransactions()[1].is_child).toBe(true);
    expect(getTransactions()[1].amount).toBe(-4500);
    expect(getTransactions()[2].is_child).toBe(true);
    expect(getTransactions()[2].amount).toBe(-1000);
  });

  test('selecting split with the keyboard keeps focus on the parent payment field', async () => {
    const { container, updateProps } = renderTransactions();
    updateProps({ isAdding: true });

    const input = await editNewField(container, 'category');
    expect(screen.getByTestId('autocomplete')).toBeTruthy();
    expect(screen.getByTestId('split-transaction-button')).toBeTruthy();

    // Nothing is highlighted on open; ArrowDown highlights Split (index 0).
    await userEvent.keyboard('[ArrowDown]');
    await userEvent.type(input, '[Enter]');
    await waitForAutocomplete();
    await waitForAutocomplete();

    await waitFor(() => {
      expect(
        container.querySelectorAll(
          '[data-testid="new-transaction"] [data-testid="debit"]',
        ).length,
      ).toBeGreaterThan(1);
    });

    expectToBeEditingField(container, 'debit', 0, true);
  });

  test('selecting split after visiting payment keeps focus on the parent payment field', async () => {
    const appliedTransactions: TransactionEntity[] = [];
    const { container, updateProps } = renderTransactions({
      onApplyRules: async transaction => {
        appliedTransactions.push(transaction);
        return transaction;
      },
    });
    updateProps({ isAdding: true });

    // Tabbing through payment saves debit 0 as -0 (negated), so amount is no longer null.
    const debitInput = await editNewField(container, 'debit');
    await userEvent.type(debitInput, '[Tab]');
    await waitFor(() => {
      const appliedAmount = appliedTransactions.at(-1)?.amount;
      expect(appliedAmount == null).toBe(false);
      expect(appliedAmount === 0).toBe(true);
    });

    const input = await editNewField(container, 'category');
    await userEvent.keyboard('[ArrowDown]');
    await userEvent.type(input, '[Enter]');
    await waitForAutocomplete();
    await waitForAutocomplete();

    await waitFor(() => {
      expect(
        container.querySelectorAll(
          '[data-testid="new-transaction"] [data-testid="debit"]',
        ).length,
      ).toBeGreaterThan(1);
    });

    expectToBeEditingField(container, 'debit', 0, true);
  });

  test('tab from the parent cleared field focuses the first split child', async () => {
    const { container, updateProps } = renderTransactions();
    updateProps({ isAdding: true });

    const input = await editNewField(container, 'category');
    await userEvent.keyboard('[ArrowDown]');
    await userEvent.type(input, '[Enter]');
    await waitForAutocomplete();
    await waitForAutocomplete();

    await waitFor(() => {
      expect(
        container.querySelectorAll(
          '[data-testid="new-transaction"] [data-testid="debit"]',
        ).length,
      ).toBeGreaterThan(1);
    });

    // Enabling split still leaves the parent payment field focused.
    let field = expectToBeEditingField(container, 'debit', 0, true);
    await userEvent.type(field, '[Tab]');
    field = expectToBeEditingField(container, 'credit', 0, true);
    await userEvent.type(field, '[Tab]');
    field = expectToBeEditingField(container, 'cleared', 0, true);
    await userEvent.type(field, '[Tab]');

    expectToBeEditingField(container, 'payee', 1, true);
    const cancelButton = container.querySelector(
      '[data-testid="new-transaction"] [data-testid="cancel-button"]',
    )!;
    expect(cancelButton.contains(container.ownerDocument.activeElement)).toBe(
      false,
    );

    // Cancel follows the last split line.
    const lastCleared = await editNewField(container, 'cleared', 2);
    await userEvent.type(lastCleared, '[Tab]');
    expect(cancelButton.contains(container.ownerDocument.activeElement)).toBe(
      true,
    );
  });

  test('escape closes the new transaction rows', async () => {
    const { container, updateProps } = renderTransactions({
      onCloseAddTransaction: () => {
        updateProps({ isAdding: false });
      },
    });
    updateProps({ isAdding: true });

    // Escape peels off one layer per press: the autocomplete popup, then
    // edit mode, and only then the new transaction form itself.
    let input = expectToBeEditingField(container, 'date', 0, true);
    await userEvent.type(input, '[Tab]');
    input = expectToBeEditingField(container, 'account', 0, true);

    // Closes the popup, then exits the cell — the form is still open so
    // anything already typed into the other cells survives.
    await userEvent.type(input, '[Escape]');
    await userEvent.type(input, '[Escape]');
    expect(
      container.querySelector('[data-testid="new-transaction"]'),
    ).not.toBeNull();

    await userEvent.keyboard('[Escape]');
    expect(
      container.querySelector('[data-testid="new-transaction"]'),
    ).toBeNull();

    // The cancel button should also close the new transaction form
    updateProps({ isAdding: true });
    const cancelButton = container.querySelectorAll(
      '[data-testid="new-transaction"] [data-testid="cancel-button"]',
    )[0];
    await userEvent.click(cancelButton);
    expect(container.querySelector('[data-testid="new-transaction"]')).toBe(
      null,
    );
  });

  describe('Schedule button for future-dated new transactions', () => {
    const scheduleButtonSelector =
      '[data-testid="new-transaction"] [data-testid="schedule-button"]';

    test('shows the Schedule button for a future-dated new transaction', async () => {
      const { container, updateProps } = renderTransactions();
      updateProps({ isAdding: true });

      const dateInput = queryNewField(container, 'date', 'input');
      await userEvent.clear(dateInput);
      await userEvent.type(dateInput, '02/01/2017[Tab]');

      expect(container.querySelector(scheduleButtonSelector)).toBeTruthy();
    });

    test('hides the Schedule button for a non-future-dated new transaction', () => {
      const { container, updateProps } = renderTransactions();
      updateProps({ isAdding: true });

      expect(container.querySelector(scheduleButtonSelector)).toBeNull();
    });

    test('creates a schedule directly when the date is within the upcoming window', async () => {
      const { container, getTransactions, updateProps } = renderTransactions();
      updateProps({ isAdding: true });

      const dateInput = queryNewField(container, 'date', 'input');
      await userEvent.clear(dateInput);
      await userEvent.type(dateInput, '01/02/2017[Tab]');

      const scheduleButton = container.querySelector(scheduleButtonSelector)!;
      await userEvent.click(scheduleButton);

      await waitFor(() => {
        expect(createScheduleMock).toHaveBeenCalled();
      });
      expect(getTransactions().length).toBe(5);
    });

    test('opens the convert-to-schedule modal when the date is beyond the upcoming window', async () => {
      const pushModalSpy = vi.spyOn(modalsSlice, 'pushModal');
      const { container, getTransactions, updateProps } = renderTransactions();
      updateProps({ isAdding: true });

      const dateInput = queryNewField(container, 'date', 'input');
      await userEvent.clear(dateInput);
      await userEvent.type(dateInput, '02/01/2017[Tab]');

      const scheduleButton = container.querySelector(scheduleButtonSelector)!;
      await userEvent.click(scheduleButton);

      await waitFor(() => {
        expect(pushModalSpy).toHaveBeenCalled();
      });
      expect(createScheduleMock).not.toHaveBeenCalled();
      expect(getTransactions().length).toBe(5);

      const modal = pushModalSpy.mock.calls[0][0].modal as Extract<
        modalsSlice.Modal,
        { name: 'convert-to-schedule' }
      >;
      expect(modal.name).toBe('convert-to-schedule');
      pushModalSpy.mockRestore();
    });

    test('confirming the modal creates a schedule', async () => {
      const pushModalSpy = vi.spyOn(modalsSlice, 'pushModal');
      const { container, getTransactions, updateProps } = renderTransactions();
      updateProps({ isAdding: true });

      const dateInput = queryNewField(container, 'date', 'input');
      await userEvent.clear(dateInput);
      await userEvent.type(dateInput, '02/01/2017[Tab]');

      const scheduleButton = container.querySelector(scheduleButtonSelector)!;
      await userEvent.click(scheduleButton);

      await waitFor(() => {
        expect(pushModalSpy).toHaveBeenCalled();
      });

      const modal = pushModalSpy.mock.calls[0][0].modal as Extract<
        modalsSlice.Modal,
        { name: 'convert-to-schedule' }
      >;
      modal.options.onConfirm();

      await waitFor(() => {
        expect(createScheduleMock).toHaveBeenCalled();
      });
      expect(getTransactions().length).toBe(5);
      pushModalSpy.mockRestore();
    });

    test('cancelling the modal keeps the transaction without creating a schedule', async () => {
      const pushModalSpy = vi.spyOn(modalsSlice, 'pushModal');
      const { container, getTransactions, updateProps } = renderTransactions();
      updateProps({ isAdding: true });

      const dateInput = queryNewField(container, 'date', 'input');
      await userEvent.clear(dateInput);
      await userEvent.type(dateInput, '02/01/2017[Tab]');

      const scheduleButton = container.querySelector(scheduleButtonSelector)!;
      await userEvent.click(scheduleButton);

      await waitFor(() => {
        expect(pushModalSpy).toHaveBeenCalled();
      });

      const modal = pushModalSpy.mock.calls[0][0].modal as Extract<
        modalsSlice.Modal,
        { name: 'convert-to-schedule' }
      >;
      modal.options.onCancel?.();

      expect(createScheduleMock).not.toHaveBeenCalled();
      expect(getTransactions().length).toBe(5);
      pushModalSpy.mockRestore();
    });

    test('ctrl/cmd+shift+enter creates a schedule when the date is within the upcoming window', async () => {
      const { container, getTransactions, updateProps } = renderTransactions();
      updateProps({ isAdding: true });

      const dateInput = queryNewField(container, 'date', 'input');
      await userEvent.clear(dateInput);
      await userEvent.type(dateInput, '01/02/2017[Tab]');

      await userEvent.keyboard('{Control>}{Shift>}{Enter}{/Shift}{/Control}');

      await waitFor(() => {
        expect(createScheduleMock).toHaveBeenCalled();
      });
      expect(getTransactions().length).toBe(5);
    });

    test('ctrl/cmd+shift+enter opens the convert-to-schedule modal when the date is beyond the upcoming window', async () => {
      const pushModalSpy = vi.spyOn(modalsSlice, 'pushModal');
      const { container, getTransactions, updateProps } = renderTransactions();
      updateProps({ isAdding: true });

      const dateInput = queryNewField(container, 'date', 'input');
      await userEvent.clear(dateInput);
      await userEvent.type(dateInput, '02/01/2017[Tab]');

      await userEvent.keyboard('{Control>}{Shift>}{Enter}{/Shift}{/Control}');

      await waitFor(() => {
        expect(pushModalSpy).toHaveBeenCalled();
      });
      expect(createScheduleMock).not.toHaveBeenCalled();
      expect(getTransactions().length).toBe(5);
      pushModalSpy.mockRestore();
    });

    test('ctrl/cmd+shift+enter does nothing for a non-future-dated transaction', async () => {
      const { container, getTransactions, updateProps } = renderTransactions();
      updateProps({ isAdding: true });

      const input = await editNewField(container, 'notes');
      await userEvent.clear(input);
      await userEvent.type(input, 'test');

      await userEvent.keyboard('{Control>}{Shift>}{Enter}{/Shift}{/Control}');

      expect(createScheduleMock).not.toHaveBeenCalled();
      expect(getTransactions().length).toBe(5);
    });
  });

  test('ctrl/cmd+enter adds transaction and closes form', async () => {
    const { container, getTransactions, updateProps } = renderTransactions({
      onCloseAddTransaction: () => {
        updateProps({ isAdding: false });
      },
    });

    expect(getTransactions().length).toBe(5);
    updateProps({ isAdding: true });
    expect(
      container.querySelector('[data-testid="new-transaction"]'),
    ).toBeTruthy();

    let input = await editNewField(container, 'notes');
    await userEvent.clear(input);
    await userEvent.type(input, 'test transaction');

    input = await editNewField(container, 'debit');
    await userEvent.clear(input);
    await userEvent.type(input, '50.00');

    await userEvent.keyboard('{Control>}{Enter}{/Control}');

    expect(getTransactions().length).toBe(6);
    expect(getTransactions()[0].amount).toBe(-5000);
    expect(getTransactions()[0].notes).toBe('test transaction');

    expect(container.querySelector('[data-testid="new-transaction"]')).toBe(
      null,
    );
  });

  test('ctrl/cmd+enter saves amount value when pressed immediately after typing', async () => {
    // Regression test for issue #6901: Ctrl+Enter should wait for the amount
    // field value to be committed before adding the transaction
    const { container, getTransactions, updateProps } = renderTransactions({
      onCloseAddTransaction: () => {
        updateProps({ isAdding: false });
      },
    });

    expect(getTransactions().length).toBe(5);
    updateProps({ isAdding: true });

    // Type in notes field
    let input = await editNewField(container, 'notes');
    await userEvent.clear(input);
    await userEvent.type(input, 'quick entry test');

    // Type amount and immediately press Ctrl+Enter without tabbing away
    input = await editNewField(container, 'debit');
    await userEvent.clear(input);
    await userEvent.type(input, '150.75');

    // Press Ctrl+Enter immediately while still in the debit field
    await userEvent.keyboard('{Control>}{Enter}{/Control}');

    // The transaction should be added with the correct amount, not zero
    expect(getTransactions().length).toBe(6);
    expect(getTransactions()[0].amount).toBe(-15075); // 150.75 in cents
    expect(getTransactions()[0].notes).toBe('quick entry test');

    // Form should be closed
    expect(container.querySelector('[data-testid="new-transaction"]')).toBe(
      null,
    );
  });

  test('ctrl/cmd+enter saves credit amount when pressed immediately after typing', async () => {
    // Test the same fix for credit field (issue #6901)
    const { container, getTransactions, updateProps } = renderTransactions({
      onCloseAddTransaction: () => {
        updateProps({ isAdding: false });
      },
    });

    expect(getTransactions().length).toBe(5);
    updateProps({ isAdding: true });

    // Type amount in credit field and immediately press Ctrl+Enter
    const input = await editNewField(container, 'credit');
    await userEvent.clear(input);
    await userEvent.type(input, '99.99');

    await userEvent.keyboard('{Control>}{Enter}{/Control}');

    // The transaction should be added with the correct positive amount
    expect(getTransactions().length).toBe(6);
    expect(getTransactions()[0].amount).toBe(9999); // 99.99 in cents

    expect(container.querySelector('[data-testid="new-transaction"]')).toBe(
      null,
    );
  });

  test('ctrl/cmd+click on add button adds transaction and closes form', async () => {
    const { container, getTransactions, updateProps } = renderTransactions({
      onCloseAddTransaction: () => {
        updateProps({ isAdding: false });
      },
    });

    expect(getTransactions().length).toBe(5);
    updateProps({ isAdding: true });
    expect(
      container.querySelector('[data-testid="new-transaction"]'),
    ).toBeTruthy();

    let input = await editNewField(container, 'notes');
    await userEvent.clear(input);
    await userEvent.type(input, 'test transaction');

    input = await editNewField(container, 'debit');
    await userEvent.clear(input);
    await userEvent.type(input, '50.00');
    await userEvent.tab();

    const addButton = container.querySelector('[data-testid="add-button"]')!;
    fireEvent.click(addButton, { ctrlKey: true });

    expect(getTransactions().length).toBe(6);
    expect(getTransactions()[0].amount).toBe(-5000);
    expect(getTransactions()[0].notes).toBe('test transaction');

    expect(container.querySelector('[data-testid="new-transaction"]')).toBe(
      null,
    );
  });

  test('transaction can be selected', async () => {
    const { container } = renderTransactions();

    await editField(container, 'date', 2);
    const selectCell = queryField(
      container,
      'select',
      '[data-testid=cell-button]',
      2,
    );

    await userEvent.click(selectCell);
    // The header is is selected as well as the single transaction
    expect(container.querySelectorAll('[data-testid=select] svg').length).toBe(
      2,
    );
  });

  test('pressing the mouse on the running balance pauses row drag so the text can be selected', () => {
    // Two transactions on the same date, so the rows can be reordered
    const transactions = generateTransactions(2).map(t => ({
      ...t,
      date: '2017-01-01',
    }));
    const { container } = renderTransactions({
      transactions,
      showBalances: true,
      balances: Object.fromEntries(transactions.map(t => [t.id, 1000])),
      onReorder: vi.fn(),
    });

    const balance = queryField(container, 'balance', '', 0);
    const row = balance.closest('[data-testid=row]');
    expect(row).toHaveAttribute('draggable', 'true');

    fireEvent.mouseDown(balance, { button: 2 });
    expect(row).toHaveAttribute('draggable', 'true');

    fireEvent.mouseDown(balance);
    expect(row).toHaveAttribute('draggable', 'false');

    fireEvent.mouseUp(window);
    expect(row).toHaveAttribute('draggable', 'true');

    fireEvent.mouseDown(balance);
    fireEvent.blur(window);
    expect(row).toHaveAttribute('draggable', 'true');
  });

  test('transaction can be split, updated, and deleted', async () => {
    const { container, getTransactions, updateProps } = renderTransactions();

    const transactions = [...getTransactions()];
    // Change the id to simulate a new transaction being added, and
    // work with that one. This makes sure that the transaction table
    // properly references new data.
    transactions[0] = { ...transactions[0], id: uuidv4() };
    updateProps({ transactions });

    function expectErrorToNotExist(transactions: TransactionEntity[]) {
      transactions.forEach(transaction => {
        expect(transaction.error).toBeFalsy();
      });
    }

    function expectErrorToExist(transactions: TransactionEntity[]) {
      transactions.forEach((transaction, idx) => {
        if (idx === 0) {
          expect(transaction.error).toBeTruthy();
        } else {
          expect(transaction.error).toBeFalsy();
        }
      });
    }

    await editField(container, 'category', 0);

    // Make it clear that we are expected a negative transaction
    expect(getTransactions()[0].amount).toBe(-2777);
    expectErrorToNotExist([getTransactions()[0]]);

    // Make sure splitting a transaction works
    expect(getTransactions().length).toBe(5);
    await userEvent.click(screen.getByTestId('split-transaction-button'));
    await waitForAutocomplete();

    expect(getTransactions().length).toBe(6);
    expect(getTransactions()[0].is_parent).toBe(true);
    expect(getTransactions()[1].is_child).toBe(true);
    expect(getTransactions()[1].amount).toBe(0);
    expectErrorToExist(getTransactions().slice(0, 2));

    const toolbars = screen.queryAllByTestId('transaction-error');
    // Make sure the toolbar has appeared
    expect(toolbars.length).toBe(1);
    const toolbar = toolbars[0];

    // Enter an amount for the new split transaction and make sure the
    // toolbar updates
    let input = await editField(container, 'debit', 1);
    await userEvent.clear(input);
    await userEvent.type(input, '10.00[tab]');
    expect(toolbar.innerHTML.includes('17.77')).toBeTruthy();

    // Add another split transaction and make sure everything is
    // updated properly
    await userEvent.click(
      toolbar.querySelector('[data-testid="add-split-button"]')!,
    );
    expect(getTransactions().length).toBe(7);
    expect(getTransactions()[2].amount).toBe(0);
    expectErrorToExist(getTransactions().slice(0, 3));

    // Change the amount to resolve the whole transaction. The toolbar
    // should disappear and no error should exist
    input = await editField(container, 'debit', 2);
    await userEvent.clear(input);
    await userEvent.type(input, '17.77[tab]');
    await userEvent.tab();
    expect(screen.queryAllByTestId('transaction-error')).toHaveLength(0);
    expectErrorToNotExist(getTransactions().slice(0, 3));

    // This snapshot makes sure the data is as we expect. It also
    // shows the sort order and makes sure that is correct
    const parentId = getTransactions()[0].id;
    expect(getTransactions().slice(0, 3)).toEqual([
      {
        account: accounts[0].id,
        amount: -2777,
        category: undefined,
        cleared: false,
        date: '2017-01-01',
        error: null,
        id: expect.any(String),
        is_parent: true,
        notes: 'Notes',
        payee: null,
        reconciled: false,
        sort_order: 0,
      },
      {
        account: accounts[0].id,
        amount: -1000,
        category: undefined,
        cleared: false,
        date: '2017-01-01',
        error: null,
        id: expect.any(String),
        is_child: true,
        parent_id: parentId,
        payee: 'alice-id',
        reconciled: false,
        sort_order: -1,
        starting_balance_flag: null,
      },
      {
        account: accounts[0].id,
        amount: -1777,
        category: undefined,
        cleared: false,
        date: '2017-01-01',
        error: null,
        id: expect.any(String),
        is_child: true,
        parent_id: parentId,
        payee: 'alice-id',
        reconciled: false,
        sort_order: -2,
        starting_balance_flag: null,
      },
    ]);

    // Make sure deleting a split transaction updates the state again,
    // and deleting all split transactions turns it into a normal
    // transaction
    //
    // Deleting is disabled, unfortunately we can't delete in tests
    // yet because it doesn't do any batch editing
    //
    // const deleteCell = queryField(container, 'delete', '', 2);
    // await userEvent.click(deleteCell);
    // expect(getTransactions().length).toBe(6);
    // toolbar = container.querySelector('[data-testid="transaction-error"]');
    // expect(toolbar).toBeTruthy();
    // expect(toolbar.innerHTML.includes('17.77')).toBeTruthy();

    // await userEvent.click(queryField(container, 'delete', '', 1));
    // expect(getTransactions()[0].isParent).toBe(false);
  });

  test('distributing a new split fills every empty child', async () => {
    const { container, updateProps } = renderTransactions();
    updateProps({ isAdding: true });

    const input = await editNewField(container, 'debit');
    await userEvent.clear(input);
    await userEvent.type(input, '10.00');

    await editNewField(container, 'category');
    await userEvent.click(screen.getByTestId('split-transaction-button'));
    await waitForAutocomplete();
    await waitForAutocomplete();
    await waitForAutocomplete();
    await userEvent.click(screen.getByTestId('add-split-button'));

    await userEvent.click(screen.getByRole('button', { name: 'Distribute' }));

    const debits = [
      ...container.querySelectorAll(
        '[data-testid="new-transaction"] [data-testid="debit"]',
      ),
    ].map(cell => cell.textContent);
    expect(debits).toEqual(['10.00', '3.33', '3.33', '3.34']);
    expect(screen.queryAllByTestId('transaction-error')).toHaveLength(0);
  });

  test('distributing a new split ignores rule results that arrive after cancel', async () => {
    let resolveRule: (() => void) | null = null;
    let deferRules = false;
    const { container, updateProps } = renderTransactions({
      onApplyRules: transaction =>
        deferRules
          ? new Promise(resolve => {
              deferRules = false;
              resolveRule = () => resolve(transaction);
            })
          : Promise.resolve(transaction),
      onCloseAddTransaction: () => updateProps({ isAdding: false }),
    });
    updateProps({ isAdding: true });

    let input = await editNewField(container, 'debit');
    await userEvent.clear(input);
    await userEvent.type(input, '10.00');

    await editNewField(container, 'category');
    await userEvent.click(screen.getByTestId('split-transaction-button'));
    await waitForAutocomplete();
    await waitForAutocomplete();
    await waitForAutocomplete();

    deferRules = true;
    await userEvent.click(screen.getByRole('button', { name: 'Distribute' }));
    await userEvent.click(screen.getByTestId('cancel-button'));
    updateProps({ isAdding: true });
    await act(async () => resolveRule!());

    input = await editNewField(container, 'debit');
    await userEvent.clear(input);
    await userEvent.type(input, '5.00');
    expect(input.value).toBe('5.00');
  });

  test('distributing a split whose children cancel out distributes evenly', async () => {
    const { container, getTransactions } = renderTransactions();

    await editField(container, 'category', 0);
    expect(getTransactions()[0].amount).toBe(-2777);

    await userEvent.click(screen.getByTestId('split-transaction-button'));
    await waitForAutocomplete();
    await userEvent.click(screen.getByTestId('add-split-button'));

    let input = await editField(container, 'debit', 1);
    await userEvent.clear(input);
    await userEvent.type(input, '10.00[tab]');
    input = await editField(container, 'credit', 2);
    await userEvent.clear(input);
    await userEvent.type(input, '10.00[tab]');

    await userEvent.click(screen.getByRole('button', { name: 'Distribute' }));

    const [, ...children] = getTransactions().slice(0, 3);
    expect(children.map(t => t.amount)).toEqual([-2388, -389]);
    expect(screen.queryAllByTestId('transaction-error')).toHaveLength(0);
  });

  test('transaction with splits shows 0 in correct column', async () => {
    const { container, getTransactions } = renderTransactions();

    await editField(container, 'category', 0);

    // The first transaction should always be a negative amount
    expect(getTransactions()[0].amount).toBe(-2777);

    // Add two new split transactions
    expect(getTransactions().length).toBe(5);
    await userEvent.click(screen.getByTestId('split-transaction-button'));
    await waitForAutocomplete();
    await userEvent.click(screen.getByTestId('add-split-button'));
    expect(getTransactions().length).toBe(7);

    // The debit field should show the zeros
    expect(queryField(container, 'debit', '', 1).textContent).toBe('0.00');
    expect(queryField(container, 'credit', '', 1).textContent).toBe('');
    expect(queryField(container, 'debit', '', 2).textContent).toBe('0.00');
    expect(queryField(container, 'credit', '', 2).textContent).toBe('');

    // Change it to a credit transaction
    const input = await editField(container, 'credit', 0);
    await userEvent.type(input, '55.00{Tab}');

    // The zeros should now display in the credit column
    expect(queryField(container, 'debit', '', 1).textContent).toBe('');
    expect(queryField(container, 'credit', '', 1).textContent).toBe('0.00');
    expect(queryField(container, 'debit', '', 2).textContent).toBe('');
    expect(queryField(container, 'credit', '', 2).textContent).toBe('0.00');
  });

  describe('Tag Autocomplete', () => {
    test('adding a tag at the end of the note', async () => {
      const { container, getTransactions } = renderTransactions();
      const input = await editField(container, 'notes', 2);
      await userEvent.clear(input);
      await userEvent.type(input, 'going on #vac');
      await screen.findByText('#vacation');
      await userEvent.keyboard('[Enter]');
      fireEvent.blur(input);

      expect(getTransactions()[2].notes).toBe('going on #vacation');
    });

    test('adding a tag at the start of the note', async () => {
      const { container, getTransactions } = renderTransactions();
      const input = await editField(container, 'notes', 2);
      await userEvent.clear(input);
      await userEvent.type(input, ' is fun');
      await userEvent.type(input, '#vac', {
        initialSelectionStart: 0,
        initialSelectionEnd: 0,
      });
      await screen.findByText('#vacation');
      await userEvent.keyboard('[Enter]');
      fireEvent.blur(input);

      expect(getTransactions()[2].notes).toBe('#vacation is fun');
    });

    test('adding a tag in the middle of the note', async () => {
      const { container, getTransactions } = renderTransactions();
      const input = await editField(container, 'notes', 2);
      await userEvent.clear(input);
      await userEvent.type(input, 'going on  is fun');
      await userEvent.type(input, '#vac', {
        initialSelectionStart: 9,
        initialSelectionEnd: 9,
      });
      await screen.findByText('#vacation');
      await userEvent.keyboard('[Enter]');
      fireEvent.blur(input);

      expect(getTransactions()[2].notes).toBe('going on #vacation is fun');
    });

    test('select a tag with both Tab and Enter', async () => {
      const { container, getTransactions } = renderTransactions();

      // Test Tab
      let input = await editField(container, 'notes', 2);
      await userEvent.clear(input);
      await userEvent.type(input, '#vac');
      await screen.findByText('#vacation');
      await userEvent.keyboard('[Tab]');
      fireEvent.blur(input);

      expect(getTransactions()[2].notes).toBe('#vacation');

      // Test Enter
      input = await editField(container, 'notes', 3);
      await userEvent.clear(input);
      await userEvent.type(input, '#tax');
      await screen.findByText('#taxes');
      await userEvent.keyboard('[Enter]');
      fireEvent.blur(input);

      expect(getTransactions()[3].notes).toBe('#taxes');
    });

    test('creating a new tag via the autocomplete', async () => {
      const { container, getTransactions } = renderTransactions();
      const input = await editField(container, 'notes', 2);
      await userEvent.clear(input);
      await userEvent.type(input, 'spending on #coffee');

      // The "Create tag #coffee" option should appear
      const createOption = await screen.findByText('Create tag');
      expect(createOption).toBeTruthy();

      await userEvent.click(createOption);
      await waitForAutocomplete();
      fireEvent.blur(input);

      // Verify the tag was added to the note correctly
      expect(getTransactions()[2].notes).toBe('spending on #coffee');
    });
  });

  describe('Notes tooltip', () => {
    // jsdom doesn't lay out elements, so scrollWidth/clientWidth are always
    // 0. Stub them so the truncation check has something meaningful to read.
    let isOverflowing = false;
    const originalScrollWidth = Object.getOwnPropertyDescriptor(
      Element.prototype,
      'scrollWidth',
    )!;
    const originalClientWidth = Object.getOwnPropertyDescriptor(
      Element.prototype,
      'clientWidth',
    )!;

    beforeAll(() => {
      Object.defineProperty(Element.prototype, 'scrollWidth', {
        configurable: true,
        get() {
          return isOverflowing ? 200 : 100;
        },
      });
      Object.defineProperty(Element.prototype, 'clientWidth', {
        configurable: true,
        get() {
          return 100;
        },
      });
    });

    afterAll(() => {
      Object.defineProperty(
        Element.prototype,
        'scrollWidth',
        originalScrollWidth,
      );
      Object.defineProperty(
        Element.prototype,
        'clientWidth',
        originalClientWidth,
      );
    });

    test('shows the full note and renders tags when the note is truncated', async () => {
      isOverflowing = true;
      const transactions = generateTransactions(1);
      transactions[0].notes =
        'a very long note about weekend spending #groceries that overflows the column';

      const { container } = renderTransactions({ transactions });
      const notesText = queryField(container, 'notes', 'span', 0);

      await userEvent.hover(notesText);

      const tooltip = await screen.findByRole('tooltip', {}, { timeout: 1000 });
      expect(tooltip.textContent).toContain(
        'a very long note about weekend spending',
      );
      expect(
        within(tooltip).getByRole('button', { name: '#groceries' }),
      ).toBeInTheDocument();
    });

    test('does not show a tooltip when the note fits without truncation', async () => {
      isOverflowing = false;
      const transactions = generateTransactions(1);
      transactions[0].notes = 'short note';

      const { container } = renderTransactions({ transactions });
      const notesText = queryField(container, 'notes', 'span', 0);

      await userEvent.hover(notesText);

      // Wait past the tooltip's hover delay to make sure it never opens
      await act(async () => {
        await new Promise(resolve => setTimeout(resolve, 700));
      });
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    });
  });
});

describe('useAmountColumnWidths', () => {
  function transaction(amount: number) {
    return generateTransaction({ account: accounts[0].id, amount })[0];
  }

  it('does not narrow below the default minimum for short-value accounts', () => {
    const { result } = renderHook(() =>
      useAmountColumnWidths([transaction(150), transaction(-200)], null),
    );

    expect(result.current).toEqual(DEFAULT_AMOUNT_COLUMN_WIDTHS);
  });

  it('widens the balance column for a long formatted balance value', () => {
    const { result } = renderHook(() =>
      useAmountColumnWidths([transaction(150)], { 'tx-1': 123456789012345 }),
    );

    expect(result.current.balance).toBeGreaterThan(
      DEFAULT_AMOUNT_COLUMN_WIDTHS.balance,
    );
  });

  it('widens the amount column for a long formatted amount', () => {
    const { result } = renderHook(() =>
      useAmountColumnWidths([transaction(123456789012)], null),
    );

    expect(result.current.amount).toBeGreaterThan(
      DEFAULT_AMOUNT_COLUMN_WIDTHS.amount,
    );
  });
});
