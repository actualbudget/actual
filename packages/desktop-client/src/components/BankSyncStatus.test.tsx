import { useResponsive } from '@actual-app/components/hooks/useResponsive';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { setAccountsSyncing } from '#accounts/accountsSlice';
import { createTestAppStore, TestProviders } from '#mocks';

import { BankSyncStatus } from './BankSyncStatus';
import { TITLEBAR_HEIGHT } from './Titlebar';

vi.mock('@actual-app/components/hooks/useResponsive', () => ({
  useResponsive: vi.fn(),
}));

function renderSyncing() {
  const store = createTestAppStore();
  store.dispatch(setAccountsSyncing({ ids: ['account-1'] }));

  const { container } = render(
    <TestProviders store={store}>
      <BankSyncStatus />
    </TestProviders>,
  );

  expect(screen.getByText(/Syncing/)).toBeInTheDocument();
  return container.firstElementChild as HTMLElement;
}

describe('BankSyncStatus', () => {
  beforeEach(() => {
    vi.mocked(useResponsive).mockReset();
  });

  it('sits below the titlebar on wide screens', () => {
    vi.mocked(useResponsive).mockReturnValue({
      isNarrowWidth: false,
    } as ReturnType<typeof useResponsive>);

    expect(renderSyncing()).toHaveStyle({ top: `${TITLEBAR_HEIGHT}px` });
  });

  it('stays at the top on narrow screens, which have no titlebar', () => {
    vi.mocked(useResponsive).mockReturnValue({
      isNarrowWidth: true,
    } as ReturnType<typeof useResponsive>);

    expect(renderSyncing()).not.toHaveStyle({ top: `${TITLEBAR_HEIGHT}px` });
  });
});
