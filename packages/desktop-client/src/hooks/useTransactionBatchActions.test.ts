import { send } from '@actual-app/core/platform/client/connection';
import { groupTransaction } from '@actual-app/core/shared/transactions';
import type { TransactionEntity } from '@actual-app/core/types/models';
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { aqlQuery } from '#queries/aqlQuery';

import { useTransactionBatchActions } from './useTransactionBatchActions';

vi.mock('@actual-app/core/platform/client/connection', () => ({
  send: vi.fn(),
}));
vi.mock('#queries/aqlQuery', () => ({ aqlQuery: vi.fn() }));
vi.mock('#redux', () => ({ useDispatch: () => vi.fn() }));

const importedTransaction: TransactionEntity = {
  id: 'original',
  account: 'checking',
  date: '2026-12-01',
  amount: -5000,
  payee: 'gym',
  category: 'fitness',
  notes: 'Membership',
  imported_id: 'BANK-1',
  schedule: 'gym-schedule',
  cleared: true,
  reconciled: true,
};

async function duplicate(transaction: TransactionEntity) {
  vi.mocked(aqlQuery).mockResolvedValue({
    data: [transaction],
    dependencies: [],
  });

  const { result } = renderHook(() => useTransactionBatchActions());
  await result.current.onBatchDuplicate({ ids: [transaction.id] });

  expect(send).toHaveBeenCalledTimes(1);
  const [name, changes] = vi.mocked(send).mock.calls[0];
  expect(name).toBe('transactions-batch-update');
  expect(changes).toMatchObject({ linkSchedules: false });
  return (changes as { added: TransactionEntity[] }).added;
}

describe('onBatchDuplicate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('keeps the details but not the bank import and schedule links', async () => {
    const added = await duplicate(importedTransaction);

    expect(added).toHaveLength(1);
    expect(added[0]).toMatchObject({
      account: 'checking',
      date: '2026-12-01',
      amount: -5000,
      payee: 'gym',
      category: 'fitness',
      notes: 'Membership',
      cleared: false,
      reconciled: false,
    });
    expect(added[0].id).not.toBe('original');
    expect(added[0].imported_id).toBeUndefined();
    expect(added[0].schedule).toBeUndefined();
  });

  it('drops the links from every line of a split', async () => {
    const makeChild = (id: string, amount: number): TransactionEntity => ({
      ...importedTransaction,
      id,
      amount,
      is_child: true,
      parent_id: 'original',
    });

    const added = await duplicate(
      groupTransaction([
        { ...importedTransaction, is_parent: true },
        makeChild('child-1', -2000),
        makeChild('child-2', -3000),
      ]),
    );

    expect(added.map(t => t.amount)).toEqual([-5000, -2000, -3000]);
    expect(added.map(t => t.imported_id)).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
    expect(added.map(t => t.schedule)).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
    expect(added.slice(1).map(t => t.parent_id)).toEqual([
      added[0].id,
      added[0].id,
    ]);
  });
});
