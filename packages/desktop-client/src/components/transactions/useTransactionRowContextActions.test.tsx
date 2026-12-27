import { useRef } from 'react';

import type {
  RecurConfig,
  ScheduleEntity,
} from '@actual-app/core/types/models';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useSchedules } from '#hooks/useSchedules';
import {
  configureTestAppStore,
  createTestQueryClient,
  TestProviders,
} from '#mocks';

import { useTransactionRowContextActions } from './useTransactionRowContextActions';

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
  vi.mocked(useSchedules).mockReturnValue({
    isLoading: false,
    schedules: [schedule],
    statuses: new Map([[schedule.id, 'upcoming']]),
    statusLabels: new Map(),
  });
}

function Row() {
  const rowRef = useRef<HTMLDivElement>(null);
  useTransactionRowContextActions({
    rowRef,
    transaction: {
      id: 'preview/schedule-1/2026-12-01',
      account: 'account-1',
      amount: -1000,
      date: '2026-12-01',
    },
    getTransaction: () => undefined,
    onDuplicate: vi.fn(),
    onDelete: vi.fn(),
    onLinkSchedule: vi.fn(),
    onUnlinkSchedule: vi.fn(),
    onCreateRule: vi.fn(),
    onScheduleAction: vi.fn(),
    onMakeAsNonSplitTransactions: vi.fn(),
  });
  return <div ref={rowRef}>Row</div>;
}

describe('useTransactionRowContextActions', () => {
  let store: ReturnType<typeof configureTestAppStore>;

  beforeEach(() => {
    store = configureTestAppStore({ queryClient: createTestQueryClient() });
  });

  it('closes the open menu only when the schedule moves to another date', () => {
    const row = () => (
      <TestProviders store={store}>
        <Row />
      </TestProviders>
    );
    mockNextDate('2026-12-01');
    const { rerender } = render(row());

    fireEvent.contextMenu(screen.getByText('Row'));
    expect(store.getState().contextMenu.items).toContainEqual(
      expect.objectContaining({ text: 'Skip this scheduled date' }),
    );

    mockNextDate('2026-12-01');
    rerender(row());
    expect(store.getState().contextMenu.isOpen).toBe(true);

    mockNextDate('2026-12-08');
    rerender(row());
    expect(store.getState().contextMenu.isOpen).toBe(false);
  });
});
