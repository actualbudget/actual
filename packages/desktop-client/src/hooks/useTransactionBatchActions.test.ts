import type { ReactNode } from 'react';

import { generateTransaction } from '@actual-app/core/mocks';
import { act, renderHook } from '@testing-library/react';
import { vi } from 'vitest';

import { createTestAppStore, TestProviders } from '#mocks';
import { aqlQuery } from '#queries/aqlQuery';

import { useTransactionBatchActions } from './useTransactionBatchActions';

vi.mock('#queries/aqlQuery', () => ({
  aqlQuery: vi.fn(),
}));

describe('useTransactionBatchActions', () => {
  it('bulk-editing the category opens the category picker with hidden categories', async () => {
    const transaction = generateTransaction({
      account: 'account-1',
      date: '2026-12-01',
    })[0];
    vi.mocked(aqlQuery).mockResolvedValue({ data: [transaction] });

    const store = createTestAppStore();
    const { result } = renderHook(() => useTransactionBatchActions(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <TestProviders store={store}>{children}</TestProviders>
      ),
    });

    await act(async () => {
      await result.current.onBatchEdit({
        name: 'category',
        ids: [transaction.id],
      });
    });

    const modalStack = store.getState().modals.modalStack;
    expect(modalStack).toHaveLength(1);
    expect(modalStack[0]).toMatchObject({
      name: 'category-autocomplete',
      options: expect.objectContaining({ showHiddenCategories: true }),
    });
  });
});
