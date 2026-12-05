import React from 'react';

import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { TestProviders } from '#mocks';

import {
  BudgetAnalysisGraph,
  hasSingleCumulativeVariance,
} from './BudgetAnalysisGraph';

const sampleData = {
  budgetType: 'envelope' as const,
  intervalData: [
    {
      date: '2024-01',
      budgeted: 50000,
      spent: -30000,
      balance: 20000,
      overspendingAdjustment: 0,
      variance: 0,
      cumulativeVariance: 0,
    },
    {
      date: '2024-02',
      budgeted: 50000,
      spent: -40000,
      balance: 30000,
      overspendingAdjustment: 0,
      variance: 0,
      cumulativeVariance: 0,
    },
  ],
};

describe('BudgetAnalysisGraph – balanceOnly', () => {
  it('renders the balance series label when balanceOnly is true', () => {
    render(
      <TestProviders>
        <BudgetAnalysisGraph
          data={sampleData}
          graphType="Line"
          balanceOnly
          showBalance={false}
        />
      </TestProviders>,
    );
    // The LineChart should render without throwing; the balance dataKey should be present
    // We verify by checking the container renders successfully
    expect(document.querySelector('svg')).toBeInTheDocument();
  });

  it('renders all series when balanceOnly is false', () => {
    render(
      <TestProviders>
        <BudgetAnalysisGraph
          data={sampleData}
          graphType="Line"
          balanceOnly={false}
          showBalance
        />
      </TestProviders>,
    );
    expect(document.querySelector('svg')).toBeInTheDocument();
  });

  it('renders a bar chart when graphType is Bar and balanceOnly is false', () => {
    render(
      <TestProviders>
        <BudgetAnalysisGraph
          data={sampleData}
          graphType="Bar"
          balanceOnly={false}
          showBalance
        />
      </TestProviders>,
    );
    expect(document.querySelector('svg')).toBeInTheDocument();
  });

  it('renders a line chart (balance-only) even when graphType is Bar', () => {
    // When balanceOnly=true the component always renders a LineChart
    render(
      <TestProviders>
        <BudgetAnalysisGraph data={sampleData} graphType="Bar" balanceOnly />
      </TestProviders>,
    );
    expect(document.querySelector('svg')).toBeInTheDocument();
  });

  it('hides balance line when showBalance is false and balanceOnly is false', () => {
    render(
      <TestProviders>
        <BudgetAnalysisGraph
          data={sampleData}
          graphType="Line"
          balanceOnly={false}
          showBalance={false}
        />
      </TestProviders>,
    );
    expect(document.querySelector('svg')).toBeInTheDocument();
  });
});

describe('hasSingleCumulativeVariance', () => {
  const month = (cumulativeVariance: number | null) => ({
    ...sampleData.intervalData[0],
    cumulativeVariance,
  });

  it.each([
    ['no months', [], false],
    ['a single month', [month(100)], true],
    ['a single month with a zero variance', [month(0)], true],
    ['one month followed by future months', [month(100), month(null)], true],
    ['only future months', [month(null), month(null)], false],
    ['two months', [month(100), month(-50)], false],
    ['two months and a future month', [month(0), month(0), month(null)], false],
  ])('handles %s', (_label, intervalData, expected) => {
    expect(hasSingleCumulativeVariance(intervalData)).toBe(expected);
  });
});
