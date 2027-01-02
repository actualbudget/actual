import { MemoryRouter } from 'react-router';

import { ForceNarrowLayoutContext } from '@actual-app/components/hooks/useResponsive';
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAccountsSyncing } from '#accounts/accountsSlice';
import { AuthProvider } from '#auth/AuthProvider';
import { useSheetValue } from '#hooks/useSheetValue';
import { createTestAppStore, TestProviders } from '#mocks';

import { BankSyncStatus } from './BankSyncStatus';
import { SidebarProvider } from './sidebar/SidebarProvider';
import { Titlebar } from './Titlebar';
import { TourProvider } from './tour/TourProvider';

vi.mock('#hooks/useSheetValue', () => ({
  useSheetValue: vi.fn(),
}));

describe('BankSyncStatus', () => {
  const originalActual = window.Actual;

  beforeEach(() => {
    window.Actual = {
      ...originalActual,
      ACTUAL_VERSION: '26.12.0',
    };
  });

  afterEach(() => {
    window.Actual = originalActual;
    vi.clearAllMocks();
  });

  it('renders nothing when no accounts are syncing', () => {
    const store = createTestAppStore();

    render(
      <TestProviders store={store}>
        <BankSyncStatus inline />
      </TestProviders>,
    );

    expect(screen.queryByText(/Syncing\.\.\./i)).not.toBeInTheDocument();
  });

  it('renders as a top overlay by default for narrow/mobile layouts', () => {
    const store = createTestAppStore();
    store.dispatch(setAccountsSyncing({ ids: ['acc-1', 'acc-2'] }));

    const { container } = render(
      <TestProviders store={store}>
        <BankSyncStatus />
      </TestProviders>,
    );

    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper).toHaveStyle({
      position: 'absolute',
      'z-index': '1001',
      'pointer-events': 'none',
    });
    expect(
      screen.getByText('Syncing... 2 accounts remaining'),
    ).toBeInTheDocument();
  });

  it('renders inline without absolute positioning when inline is true', () => {
    const store = createTestAppStore();
    store.dispatch(setAccountsSyncing({ ids: ['acc-1'] }));

    const { container } = render(
      <TestProviders store={store}>
        <BankSyncStatus inline />
      </TestProviders>,
    );

    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper).not.toHaveStyle({ position: 'absolute' });
    expect(wrapper).toHaveStyle({ 'max-width': '100%' });

    const label = screen.getByText('Syncing... 1 accounts remaining');
    expect(label).toHaveStyle({
      'white-space': 'nowrap',
      overflow: 'hidden',
      'text-overflow': 'ellipsis',
    });
  });

  it('renders inline inside the desktop Titlebar alongside uncategorized transactions', () => {
    vi.mocked(useSheetValue).mockReturnValue(3);
    const store = createTestAppStore();
    store.dispatch(setAccountsSyncing({ ids: ['acc-1', 'acc-2'] }));

    const { container } = render(
      <TestProviders store={store}>
        <AuthProvider>
          <MemoryRouter initialEntries={['/accounts']}>
            <TourProvider>
              <SidebarProvider>
                <Titlebar />
              </SidebarProvider>
            </TourProvider>
          </MemoryRouter>
        </AuthProvider>
      </TestProviders>,
    );

    const titlebar = container.firstElementChild as HTMLElement;
    const syncText = screen.getByText('Syncing... 2 accounts remaining');
    const uncategorizedButton = screen.getByRole('button', {
      name: /3 uncategorized transactions/i,
    });

    expect(titlebar).toContainElement(syncText);
    expect(titlebar).toContainElement(uncategorizedButton);

    // Ensure no ancestor between syncText and titlebar uses absolute positioning
    let el: HTMLElement | null = syncText;
    while (el && el !== titlebar) {
      expect(getComputedStyle(el).position).not.toBe('absolute');
      el = el.parentElement;
    }
  });

  it('does not render Titlebar (or its inline BankSyncStatus) on narrow layouts', () => {
    vi.mocked(useSheetValue).mockReturnValue(3);
    const store = createTestAppStore();
    store.dispatch(setAccountsSyncing({ ids: ['acc-1'] }));

    const { container } = render(
      <ForceNarrowLayoutContext.Provider value>
        <TestProviders store={store}>
          <AuthProvider>
            <MemoryRouter initialEntries={['/accounts']}>
              <TourProvider>
                <SidebarProvider>
                  <Titlebar />
                </SidebarProvider>
              </TourProvider>
            </MemoryRouter>
          </AuthProvider>
        </TestProviders>
      </ForceNarrowLayoutContext.Provider>,
    );

    expect(container).toBeEmptyDOMElement();
  });
});
