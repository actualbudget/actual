import React from 'react';
import { MemoryRouter } from 'react-router';

import { send } from '@actual-app/core/platform/client/connection';
import type { CustomReportEntity } from '@actual-app/core/types/models';
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TestProviders } from '#mocks';
import type * as Mutations from '#reports/mutations';

import { CustomReportListCards } from './CustomReportListCards';

vi.mock('@actual-app/core/platform/client/connection', () => ({
  send: vi.fn(),
  listen: vi.fn(() => vi.fn()),
}));

vi.mock('#hooks/useAccounts', () => ({
  useAccounts: () => ({ data: [] }),
}));

vi.mock('#hooks/useCategories', () => ({
  useCategories: () => ({ data: { list: [], grouped: [] } }),
}));

vi.mock('#hooks/usePayees', () => ({
  usePayees: () => ({ data: [] }),
}));

vi.mock('#hooks/useTags', () => ({
  useTags: () => ({ data: [] }),
}));

vi.mock('#hooks/useSyncedPref', () => ({
  useSyncedPref: () => ['0', vi.fn()],
}));

vi.mock('#reports/mutations', async importOriginal => {
  const actual = await importOriginal<typeof Mutations>();
  return {
    ...actual,
    useUpdateReportMutation: () => ({ mutate: vi.fn() }),
  };
});

vi.mock('./GetCardData', () => ({
  GetCardData: () => <div data-testid="card-data" />,
}));

function makeReport(
  overrides: Partial<CustomReportEntity> = {},
): CustomReportEntity {
  return {
    id: 'report-1',
    name: 'Spending by Group',
    startDate: '2026-08',
    endDate: '2026-10',
    isDateStatic: false,
    dateRange: 'Last 3 months',
    mode: 'total',
    groupBy: 'Group',
    interval: 'Monthly',
    balanceType: 'Expense',
    showEmpty: false,
    showOffBudget: false,
    showHiddenCategories: false,
    includeCurrentInterval: false,
    showUncategorized: false,
    trimIntervals: false,
    showTrendLines: false,
    graphType: 'BarGraph',
    conditions: [],
    conditionsOp: 'and',
    ...overrides,
  };
}

describe('CustomReportListCards', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(
          private cb: (entries: Array<{ isIntersecting: boolean }>) => void,
        ) {}
        observe() {
          this.cb([{ isIntersecting: true }]);
        }
        unobserve = vi.fn();
        disconnect = vi.fn();
      },
    );

    vi.mocked(send).mockImplementation(async (name: string) => {
      if (name === 'get-earliest-transaction') {
        return { date: '2025-01-01' };
      }
      if (name === 'get-latest-transaction') {
        return { date: '2026-10-15' };
      }
      return null;
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders a resolved DateRange instead of the preset name for live date ranges and uses native card header padding', async () => {
    render(
      <TestProviders>
        <MemoryRouter>
          <CustomReportListCards widgetId="widget-1" report={makeReport()} />
        </MemoryRouter>
      </TestProviders>,
    );

    await waitFor(() => {
      expect(screen.queryByText('Last 3 months')).not.toBeInTheDocument();
    });

    expect(screen.getByText('Spending by Group')).toBeInTheDocument();
    expect(
      screen.getByText(/[A-Z][a-z]{2} \d{4}\s*-\s*[A-Z][a-z]{2} \d{4}/),
    ).toBeInTheDocument();
    const header =
      screen.getByTestId('card-data').parentElement?.previousElementSibling;
    expect(header).toHaveStyle({ padding: '20px 20px 5px 20px' });
  });
});
