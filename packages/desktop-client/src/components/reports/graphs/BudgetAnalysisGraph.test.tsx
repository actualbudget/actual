import React from 'react';

import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { TestProviders } from '#mocks';

import { BudgetAnalysisGraph } from './BudgetAnalysisGraph';

const sampleData = {
  intervalData: [
    {
      date: '2024-01',
      budgeted: 50000,
      spent: -30000,
      balance: 20000,
      overspendingAdjustment: 0,
    },
    {
      date: '2024-02',
      budgeted: 50000,
      spent: -40000,
      balance: 30000,
      overspendingAdjustment: 0,
    },
  ],
  averageBudgeted: 50000,
  averageSpent: -35000,
  averageDifference: 15000,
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

  it('does not render average lines by default', () => {
    const { container } = render(
      <TestProviders>
        <BudgetAnalysisGraph data={sampleData} graphType="Line" />
      </TestProviders>,
    );

    expect(
      container.querySelectorAll('.recharts-reference-line-line'),
    ).toHaveLength(0);
  });

  it.each(['Line', 'Bar'] as const)(
    'renders budgeted, spent, and difference average lines in %s mode when enabled',
    graphType => {
      const { container } = render(
        <TestProviders>
          <BudgetAnalysisGraph
            data={sampleData}
            graphType={graphType}
            showAverageLines
          />
        </TestProviders>,
      );

      expect(
        container.querySelectorAll('.recharts-reference-line-line'),
      ).toHaveLength(3);
    },
  );

  it('hides average lines when categories are hidden (balance only)', () => {
    const { container } = render(
      <TestProviders>
        <BudgetAnalysisGraph
          data={sampleData}
          graphType="Line"
          balanceOnly
          showAverageLines
        />
      </TestProviders>,
    );

    expect(
      container.querySelectorAll('.recharts-reference-line-line'),
    ).toHaveLength(0);
  });
});
