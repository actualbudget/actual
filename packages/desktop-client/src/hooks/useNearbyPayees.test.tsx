import type { ReactNode } from 'react';

import type { QueryClient } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createTestQueryClient, TestProviders } from '#mocks';

import { useNearbyPayees } from './useNearbyPayees';

const { listNearby, queryFn } = vi.hoisted(() => {
  const queryFn = vi.fn(async () => []);
  return {
    queryFn,
    listNearby: vi.fn(() => ({
      queryKey: ['payees', 'nearby'],
      queryFn,
      placeholderData: [],
      staleTime: 60_000,
    })),
  };
});

vi.mock('#payees', () => ({
  payeeQueries: { listNearby },
}));

function setVisibilityState(value: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', {
    value,
    configurable: true,
    writable: true,
  });
}

function dispatchVisibilityChange() {
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('useNearbyPayees', () => {
  let queryClient: QueryClient;

  function wrapper({ children }: { children: ReactNode }) {
    return <TestProviders queryClient={queryClient}>{children}</TestProviders>;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = createTestQueryClient();
    setVisibilityState('visible');
  });

  it('fetches the nearby payees when enabled', async () => {
    const { result } = renderHook(() => useNearbyPayees({ enabled: true }), {
      wrapper,
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(queryFn).toHaveBeenCalledTimes(1);
  });

  it('does not fetch when disabled', () => {
    renderHook(() => useNearbyPayees({ enabled: false }), { wrapper });

    expect(queryFn).not.toHaveBeenCalled();
  });

  it('refreshes the nearby payees when the app becomes visible', async () => {
    renderHook(() => useNearbyPayees({ enabled: true }), { wrapper });
    await waitFor(() => expect(queryFn).toHaveBeenCalledTimes(1));

    dispatchVisibilityChange();

    await waitFor(() => expect(queryFn).toHaveBeenCalledTimes(2));
  });

  it('does not listen for visibility changes when disabled', () => {
    renderHook(() => useNearbyPayees({ enabled: false }), { wrapper });

    dispatchVisibilityChange();

    expect(queryFn).not.toHaveBeenCalled();
  });

  it('stops refreshing after unmount', async () => {
    const { unmount } = renderHook(() => useNearbyPayees({ enabled: true }), {
      wrapper,
    });
    await waitFor(() => expect(queryFn).toHaveBeenCalledTimes(1));

    unmount();
    dispatchVisibilityChange();

    expect(queryFn).toHaveBeenCalledTimes(1);
  });
});
