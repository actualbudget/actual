import type { ReactNode } from 'react';

import { theme } from '@actual-app/components/theme';
import type { NetWorthGraphMode } from '@actual-app/core/types/models';
import { render, screen } from '@testing-library/react';

import { TestProviders } from '#mocks';

import { NetWorthGraph } from './NetWorthGraph';

// recharts cannot measure a chart in jsdom, so stub the parts that matter here
vi.mock('recharts', () => ({
  Area: () => <div data-testid="area" />,
  AreaChart: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Bar: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  BarChart: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  CartesianGrid: () => null,
  Cell: ({ fill }: { fill: string }) => (
    <div data-testid="bar" data-fill={fill} />
  ),
  ReferenceLine: () => <div data-testid="zero-line" />,
  Tooltip: () => null,
  XAxis: () => null,
  YAxis: () => null,
}));

vi.mock('#components/reports/Container', () => ({
  Container: ({
    children,
  }: {
    children: (width: number, height: number) => ReactNode;
  }) => <div>{children(600, 300)}</div>,
}));

vi.mock('#components/reports/chart-theme', () => ({
  getColorScale: () => ['red'],
  useRechartsAnimation: () => ({}),
}));

function renderGraph(mode: NetWorthGraphMode | undefined, values: number[]) {
  render(
    <TestProviders>
      <NetWorthGraph
        mode={mode}
        accounts={[
          { id: 'checking', name: 'Checking' },
          { id: 'savings', name: 'Savings' },
        ]}
        graphData={{
          data: values.map((y, index) => ({
            x: `Month ${index}`,
            y,
            assets: '',
            debt: '',
            change: '',
            networth: '',
            date: '',
          })),
          hasNegative: values.some(value => value < 0),
          start: '2024-01',
          end: '2024-03',
        }}
      />
    </TestProviders>,
  );
}

describe('NetWorthGraph', () => {
  it('shows a bar for each period, with negative ones in their own color', () => {
    renderGraph('bars', [-500, 0, 700]);

    expect(screen.getAllByTestId('bar').map(bar => bar.dataset.fill)).toEqual([
      theme.reportsNumberNegative,
      theme.reportsChartFill,
      theme.reportsChartFill,
    ]);
    expect(screen.getByTestId('zero-line')).toBeInTheDocument();
    expect(screen.queryByTestId('area')).not.toBeInTheDocument();
  });

  it('only marks zero when net worth goes below it', () => {
    renderGraph('bars', [500, 700]);

    expect(screen.queryByTestId('zero-line')).not.toBeInTheDocument();
  });

  it('shows a single area by default', () => {
    renderGraph(undefined, [500, 700]);
    expect(screen.getAllByTestId('area')).toHaveLength(1);
    expect(screen.queryByTestId('bar')).not.toBeInTheDocument();
  });

  it('shows an area for each account when stacked', () => {
    renderGraph('stacked', [500, 700]);

    expect(screen.getAllByTestId('area')).toHaveLength(2);
    expect(screen.queryByTestId('bar')).not.toBeInTheDocument();
  });
});
