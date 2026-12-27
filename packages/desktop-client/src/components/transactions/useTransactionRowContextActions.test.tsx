import { useRef } from 'react';

import type {
  RecurConfig,
  ScheduleEntity,
  TransactionEntity,
} from '@actual-app/core/types/models';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useTransactionRowContextActions } from '#components/transactions/useTransactionRowContextActions';
import { closeContextMenu } from '#contextmenu/contextMenuSlice';
import { useSchedules } from '#hooks/useSchedules';
import {
  configureTestAppStore,
  createTestQueryClient,
  TestProviders,
} from '#mocks';

vi.mock('#hooks/useSchedules');

function mockNextDate(next_date: string) {
  const date: RecurConfig = { start: '2026-12-01', frequency: 'weekly' };
  const schedule: ScheduleEntity = {
    id: 'schedule-1',
    rule: 'rule-1',
    next_date,
    completed: false,
    posts_transaction: false,
    tombstone: false,
    _payee: 'payee-1',
    _account: 'account-1',
    _amount: -1000,
    _amountOp: 'is',
    _date: date,
    _conditions: [{ field: 'date', op: 'isapprox', value: date }],
    _actions: [],
  };
  vi.mocked(useSchedules).mockImplementation(({ query } = {}) => ({
    isLoading: false,
    schedules: query ? [schedule] : [],
    statuses: new Map(query ? [[schedule.id, 'upcoming']] : []),
    statusLabels: new Map(),
  }));
}

const scheduledTransaction: TransactionEntity = {
  id: 'preview/schedule-1/2026-12-01',
  account: 'account-1',
  amount: -1000,
  date: '2026-12-01',
};

const regularTransaction: TransactionEntity = {
  id: 'transaction-1',
  account: 'account-1',
  amount: -500,
  date: '2026-11-30',
};

function Row({ transaction }: { transaction: TransactionEntity }) {
  const rowRef = useRef<HTMLDivElement>(null);
  useTransactionRowContextActions({
    rowRef,
    transaction,
    getTransaction: id => (id === transaction.id ? transaction : undefined),
    onDuplicate: vi.fn(),
    onDelete: vi.fn(),
    onLinkSchedule: vi.fn(),
    onUnlinkSchedule: vi.fn(),
    onCreateRule: vi.fn(),
    onScheduleAction: vi.fn(),
    onMakeAsNonSplitTransactions: vi.fn(),
  });
  return <div ref={rowRef}>{transaction.id}</div>;
}

describe('useTransactionRowContextActions', () => {
  let store: ReturnType<typeof configureTestAppStore>;

  beforeEach(() => {
    store = configureTestAppStore({ queryClient: createTestQueryClient() });
  });

  function rows() {
    return (
      <TestProviders store={store}>
        <Row transaction={scheduledTransaction} />
        <Row transaction={regularTransaction} />
      </TestProviders>
    );
  }

  function skipLabels() {
    return store
      .getState()
      .contextMenu.items.flatMap(item =>
        typeof item === 'object' && item.name === 'skip' ? [item.text] : [],
      );
  }

  it('closes the open menu only when the schedule moves to another date', () => {
    mockNextDate('2026-12-01');
    const { rerender } = render(rows());

    fireEvent.contextMenu(screen.getByText(scheduledTransaction.id));
    expect(store.getState().contextMenu.items).toContainEqual(
      expect.objectContaining({ text: 'Skip this scheduled date' }),
    );

    mockNextDate('2026-12-01');
    rerender(rows());
    expect(store.getState().contextMenu.isOpen).toBe(true);

    mockNextDate('2026-12-08');
    rerender(rows());
    expect(store.getState().contextMenu.isOpen).toBe(false);
  });

  it('gives a menu opened early its final label once the schedule loads', () => {
    vi.mocked(useSchedules).mockReturnValue({
      isLoading: true,
      schedules: [],
      statuses: new Map(),
      statusLabels: new Map(),
    });
    const { rerender } = render(rows());

    fireEvent.contextMenu(screen.getByText(scheduledTransaction.id));
    expect(skipLabels()).toEqual(['Skip next scheduled date']);

    mockNextDate('2026-12-01');
    rerender(rows());
    expect(store.getState().contextMenu.isOpen).toBe(true);
    expect(skipLabels()).toEqual(['Skip this scheduled date']);

    mockNextDate('2026-12-08');
    rerender(rows());
    expect(store.getState().contextMenu.isOpen).toBe(false);
  });

  it("keeps another row's menu open when the schedule moves", () => {
    mockNextDate('2026-12-01');
    const { rerender } = render(rows());

    // A menu the scheduled row opened earlier must not count as the open one
    fireEvent.contextMenu(screen.getByText(scheduledTransaction.id));
    store.dispatch(closeContextMenu());
    fireEvent.contextMenu(screen.getByText(regularTransaction.id));

    mockNextDate('2026-12-08');
    rerender(rows());
    expect(store.getState().contextMenu.isOpen).toBe(true);
    expect(store.getState().contextMenu.items).toContainEqual(
      expect.objectContaining({ name: 'duplicate' }),
    );
  });
});
