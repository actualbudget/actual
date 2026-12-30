import type { TransactionEntity } from '@actual-app/core/types/models';
import { fireEvent, render, screen } from '@testing-library/react';
import { vi } from 'vitest';

import { TestProviders } from '#mocks';

import { ConfirmTransferLinkModal } from './ConfirmTransferLinkModal';

vi.mock('#hooks/useAccount', () => ({
  useAccount: (id: string) => ({
    id,
    name: id,
    offbudget: false,
  }),
}));

vi.mock('#hooks/usePayee', () => ({
  usePayee: () => ({ data: undefined }),
}));

const match = {
  id: 'match',
  account: 'savings',
  amount: 50000,
  date: '2026-11-10',
} satisfies TransactionEntity;

describe('ConfirmTransferLinkModal', () => {
  it('cancels when unmounted without a choice', () => {
    const onLink = vi.fn();
    const onCreateNew = vi.fn();
    const onCancel = vi.fn();
    const { unmount } = render(
      <TestProviders>
        <ConfirmTransferLinkModal
          fromAccount="checking"
          match={match}
          onLink={onLink}
          onCreateNew={onCreateNew}
          onCancel={onCancel}
        />
      </TestProviders>,
    );

    unmount();
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onLink).not.toHaveBeenCalled();
    expect(onCreateNew).not.toHaveBeenCalled();
  });

  it.each([
    ['Link', 'link'],
    ['Create new', 'create'],
  ] as const)(
    'settles with %s and does not cancel on unmount',
    (label, outcome) => {
      const onLink = vi.fn();
      const onCreateNew = vi.fn();
      const onCancel = vi.fn();
      const { unmount } = render(
        <TestProviders>
          <ConfirmTransferLinkModal
            fromAccount="checking"
            match={match}
            onLink={onLink}
            onCreateNew={onCreateNew}
            onCancel={onCancel}
          />
        </TestProviders>,
      );

      fireEvent.click(screen.getByRole('button', { name: label }));
      unmount();
      expect(onLink).toHaveBeenCalledTimes(outcome === 'link' ? 1 : 0);
      expect(onCreateNew).toHaveBeenCalledTimes(outcome === 'create' ? 1 : 0);
      expect(onCancel).not.toHaveBeenCalled();
    },
  );
});
