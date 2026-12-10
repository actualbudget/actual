import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import type { TransactionEntity } from '@actual-app/core/types/models';

import { useTransactionBatchActions } from './useTransactionBatchActions';

const { send, aqlQuery } = vi.hoisted(() => ({
  send: vi.fn(),
  aqlQuery: vi.fn(),
}));

vi.mock('@actual-app/core/platform/client/connection', () => ({ send }));
vi.mock('#queries/aqlQuery', () => ({ aqlQuery }));
vi.mock('#redux', () => ({ useDispatch: () => vi.fn() }));
vi.mock('#modals/modalsSlice', () => ({ pushModal: vi.fn() }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: vi.fn() }),
}));

function makeTransaction(
  overrides: Partial<TransactionEntity> = {},
): TransactionEntity {
  return {
    id: 'original',
    account: 'checking',
    date: '2026-10-01',
    amount: -3000,
    category: 'groceries',
    imported_id: 'bank-transaction',
    schedule: 'shopping-schedule',
    ...overrides,
  };
}

it('duplicates splits without copying bank or schedule links', async () => {
  const original = makeTransaction({
    is_parent: true,
    subtransactions: [
      makeTransaction({
        id: 'child-1',
        parent_id: 'original',
        is_child: true,
        amount: -1000,
      }),
      makeTransaction({
        id: 'child-2',
        parent_id: 'original',
        is_child: true,
        amount: -2000,
      }),
    ],
  });
  const snapshot = structuredClone(original);
  aqlQuery.mockResolvedValue({ data: [original] });
  const onSuccess = vi.fn();

  const { result } = renderHook(() => useTransactionBatchActions());
  await result.current.onBatchDuplicate({ ids: [original.id], onSuccess });

  const { added } = send.mock.calls[0][1];
  expect(added).toHaveLength(3);
  expect(added).toEqual([
    expect.objectContaining({ is_parent: true }),
    expect.objectContaining({ is_child: true }),
    expect.objectContaining({ is_child: true }),
  ]);
  for (const transaction of added) {
    expect(transaction).toMatchObject({
      imported_id: undefined,
      schedule: undefined,
      cleared: false,
      reconciled: false,
    });
    expect(transaction.id).not.toBe(original.id);
  }
  expect(added[1].parent_id).toBe(added[0].id);
  expect(added[2].parent_id).toBe(added[0].id);
  expect(original).toEqual(snapshot);
  expect(onSuccess).toHaveBeenCalledExactlyOnceWith(['original']);
});
