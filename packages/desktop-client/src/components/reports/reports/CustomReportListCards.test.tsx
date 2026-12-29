import type { ReactNode } from 'react';

import type { CustomReportEntity } from '@actual-app/core/types/models';
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TestProviders } from '#mocks';

import { CustomReportListCards } from './CustomReportListCards';

const mocks = vi.hoisted(() => ({
  send: vi.fn(),
}));

vi.mock('@actual-app/core/platform/client/connection', () => ({
  send: mocks.send,
}));

// The card's frame and chart are covered elsewhere; this file is about the
// header, so render the frame as a plain wrapper and stub the chart.
vi.mock('#components/reports/ReportCard', () => ({
  ReportCard: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

vi.mock('./GetCardData', () => ({
  GetCardData: () => <div data-testid="card-data" />,
}));

vi.mock('#hooks/useAccountGroups', () => ({
  useAccountGroups: () => ({ data: [] }),
}));

vi.mock('#hooks/useAccounts', () => ({
  useAccounts: () => ({ data: [] }),
}));

vi.mock('#hooks/usePayees', () => ({
  usePayees: () => ({ data: [] }),
}));

vi.mock('#hooks/useTags', () => ({
  useTags: () => ({ data: [] }),
}));

vi.mock('#hooks/useCategories', () => ({
  useCategories: () => ({ data: { list: [], grouped: [] } }),
}));

vi.mock('#reports/mutations', () => ({
  useUpdateReportMutation: () => ({ mutate: vi.fn() }),
}));

function makeReport(
  overrides: Partial<CustomReportEntity> = {},
): CustomReportEntity {
  return {
    id: 'report-1',
    name: 'Spending by group',
    startDate: '2026-01-01',
    endDate: '2026-03-31',
    isDateStatic: false,
    dateRange: 'Last 3 months',
    includeCurrentInterval: true,
    mode: 'total',
    groupBy: 'Group',
    interval: 'Monthly',
    balanceType: 'Payment',
    sortBy: 'desc',
    showEmpty: false,
    showOffBudget: false,
    showHiddenCategories: false,
    showUncategorized: false,
    trimIntervals: false,
    graphType: 'StackedBarGraph',
    conditions: [],
    conditionsOp: 'and',
    ...overrides,
  } as CustomReportEntity;
}

function renderCard(report: CustomReportEntity) {
  return render(
    <TestProviders>
      <CustomReportListCards widgetId="widget-1" report={report} />
    </TestProviders>,
  );
}

describe('CustomReportListCards header', () => {
  // In tests, monthUtils.currentDay() is always 2017-01-01.
  beforeEach(() => {
    mocks.send.mockImplementation(async (name: string) => {
      if (name === 'get-earliest-transaction') {
        return { date: '2016-01-04' };
      }
      if (name === 'get-latest-transaction') {
        return { date: '2016-12-30' };
      }
      return null;
    });
  });

  afterEach(() => {
    mocks.send.mockReset();
  });

  it('shows the resolved dates of a live month range, not its name', async () => {
    renderCard(makeReport());

    expect(await screen.findByText('Oct 2016 - Jan 2017')).toBeInTheDocument();
    expect(screen.queryByText('Last 3 months')).not.toBeInTheDocument();
  });

  it('shows the saved dates of a static range', async () => {
    renderCard(makeReport({ isDateStatic: true }));

    expect(await screen.findByText('Jan 2026 - Mar 2026')).toBeInTheDocument();
  });

  it('shows a valid range for a budget with no transactions', async () => {
    mocks.send.mockResolvedValue(null);

    renderCard(makeReport({ dateRange: 'All time' }));

    expect(await screen.findByText('January 2017')).toBeInTheDocument();
    expect(
      screen.queryByText('There was a problem loading your date range'),
    ).not.toBeInTheDocument();
  });

  it.each(['This week', 'Last week'])(
    'keeps the name of the "%s" range, which months cannot express',
    async dateRange => {
      renderCard(makeReport({ dateRange }));

      expect(await screen.findByText(dateRange)).toBeInTheDocument();
    },
  );
});
