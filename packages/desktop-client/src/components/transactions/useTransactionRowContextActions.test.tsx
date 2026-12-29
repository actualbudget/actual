import { useRef } from 'react';

import type {
  RecurConfig,
  ScheduleEntity,
  TransactionEntity,
} from '@actual-app/core/types/models';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { useSchedules } from '#hooks/useSchedules';
import {
  configureTestAppStore,
  createTestQueryClient,
  TestProviders,
} from '#mocks';

import { useTransactionRowContextActions } from './useTransactionRowContextActions';

vi.mock('#hooks/useSchedules');

const recurrence: RecurConfig = { start: '2026-12-01', frequency: 'weekly' };

const schedule: ScheduleEntity = {
  id: 'schedule-1',
  rule: 'rule-1',
  next_date: '2026-12-01',
  completed: false,
  posts_transaction: false,
  tombstone: false,
  _payee: 'payee-1',
  _account: 'account-1',
  _amount: -1000,
  _amountOp: 'is',
  _date: recurrence,
  _conditions: [{ field: 'date', op: 'isapprox', value: recurrence }],
  _actions: [],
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
  it.each([
    ['2026-12-01', 'Skip this scheduled date'],
    ['2026-12-08', 'Skip first missed scheduled date'],
  ])('says which date the row for %s skips', async (date, label) => {
    vi.mocked(useSchedules).mockReturnValue({
      isLoading: false,
      schedules: [schedule],
      statuses: new Map([[schedule.id, 'missed']]),
      statusLabels: new Map(),
    });
    const store = configureTestAppStore({
      queryClient: createTestQueryClient(),
    });
    const id = `preview/${schedule.id}/${date}`;
    render(
      <TestProviders store={store}>
        <Row transaction={{ id, account: 'account-1', amount: -1000, date }} />
      </TestProviders>,
    );

    await userEvent.pointer({
      keys: '[MouseRight]',
      target: screen.getByText(id),
    });

    expect(store.getState().contextMenu.items).toContainEqual(
      expect.objectContaining({ name: 'skip', text: label }),
    );
  });
});
