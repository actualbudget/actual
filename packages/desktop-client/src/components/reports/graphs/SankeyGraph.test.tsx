import type { ReactNode, SVGProps } from 'react';

import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SankeyGraph } from './SankeyGraph';

const responsive = vi.hoisted(() => ({ isNarrowWidth: true, chartWidth: 390 }));
const account = vi.hoisted<{
  inflow: number | undefined;
  outflow: number | undefined;
  privacyMode: boolean;
}>(() => ({
  inflow: 300,
  outflow: 120,
  privacyMode: false,
}));

vi.mock('@actual-app/components/hooks/useResponsive', () => ({
  useResponsive: () => responsive,
}));
vi.mock('#hooks/useFormat', () => ({ useFormat: () => String }));
vi.mock('#hooks/usePrivacyMode', () => ({
  usePrivacyMode: () => account.privacyMode,
}));
vi.mock('#hooks/useReducedMotion', () => ({
  useReducedMotion: () => true,
}));
vi.mock('#components/reports/Container', () => ({
  Container: ({
    children,
  }: {
    children: (width: number, height: number) => ReactNode;
  }) => children(responsive.chartWidth, 500),
}));
vi.mock('recharts', () => ({
  Layer: ({ children, ...props }: SVGProps<SVGGElement>) => (
    <g {...props}>{children}</g>
  ),
  Rectangle: () => <rect />,
  ResponsiveContainer: ({ children }: { children: ReactNode }) => (
    <svg>{children}</svg>
  ),
  Sankey: ({
    node,
    link,
    children,
  }: {
    node: (props: object) => ReactNode;
    link: (props: object) => ReactNode;
    children?: ReactNode;
  }) => {
    return (
      <>
        {node({
          x: 0,
          y: 0,
          width: 10,
          height: 20,
          payload: {
            key: 'category',
            name: 'Long category name',
            value: 1234,
            percentageLabel: '37.5%',
            drilldown: { field: 'category', id: 'category' },
          },
        })}
        {node({
          x: 0,
          y: 30,
          width: 10,
          height: 20,
          payload: { key: 'other', name: 'Other', value: 100 },
        })}
        {node({
          x: 0,
          y: 60,
          width: 10,
          height: 20,
          payload: {
            key: 'account',
            name: 'Checking',
            value: 999,
            drilldown: { field: 'account', id: 'account' },
            inflow: account.inflow,
            outflow: account.outflow,
          },
        })}
        {link({
          sourceX: 10,
          sourceY: 20,
          sourceControlX: 50,
          targetX: 100,
          targetY: 20,
          targetControlX: 60,
          linkWidth: 10,
          payload: {
            source: { key: 'payee', name: 'Long payee name' },
            target: { key: 'category', name: 'Long category name' },
            value: 567,
            tooltipInfo: [
              { name: 'Payee A', value: 123 },
              { name: 'Payee B', value: 444 },
            ],
            drilldowns: [{ field: 'payee', id: 'payee' }],
          },
        })}
        {link({
          sourceX: 10,
          sourceY: 50,
          sourceControlX: 50,
          targetX: 100,
          targetY: 50,
          targetControlX: 60,
          linkWidth: 10,
          payload: {
            source: { key: 'other', name: 'Other' },
            target: { key: 'total', name: 'Total' },
            value: 100,
          },
        })}
        {children}
      </>
    );
  },
  Tooltip: () => null,
}));

const data = { nodes: [], links: [] };

describe('SankeyGraph mobile inspection', () => {
  beforeEach(() => {
    responsive.isNarrowWidth = true;
    account.inflow = 300;
    account.outflow = 120;
    account.privacyMode = false;
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe = vi.fn();
        disconnect = vi.fn();
      },
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('inspects a node before navigating to its transactions', () => {
    const onDrilldownClick = vi.fn();
    render(
      <SankeyGraph
        data={data}
        enableMobileInspection
        onDrilldownClick={onDrilldownClick}
      />,
    );

    fireEvent.click(screen.getByText('Long cate..'));
    expect(
      screen.getByText('Long category name', { selector: 'div' }),
    ).toBeInTheDocument();
    expect(screen.getByText('1234')).toBeInTheDocument();
    expect(onDrilldownClick).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'View transactions' }));
    expect(onDrilldownClick).toHaveBeenCalledWith([
      { field: 'category', id: 'category' },
    ]);
  });

  it('shows account inflow, outflow and net instead of the graph value', () => {
    render(<SankeyGraph data={data} enableMobileInspection />);

    fireEvent.click(screen.getByText('Checking'));
    expect(screen.getByText('In')).toBeInTheDocument();
    expect(screen.getByText('Out')).toBeInTheDocument();
    expect(screen.getByText('Net')).toBeInTheDocument();
    expect(screen.getByText('300')).toBeInTheDocument();
    expect(screen.getByText('-120')).toBeInTheDocument();
    expect(screen.getByText('180')).toBeInTheDocument();
    expect(screen.queryByText('999')).not.toBeInTheDocument();
  });

  it('shows zero ledger totals in privacy mode', () => {
    account.inflow = 0;
    account.outflow = 0;
    account.privacyMode = true;
    render(<SankeyGraph data={data} enableMobileInspection />);

    fireEvent.click(screen.getByText('Checking'));
    expect(screen.getAllByText('0')).toHaveLength(3);
    for (const value of screen.getAllByText('0')) {
      expect(value).toHaveStyle({ fontFamily: 'Redacted Script' });
    }
  });

  it('falls back to the graph value when ledger totals are incomplete', () => {
    account.outflow = undefined;
    render(<SankeyGraph data={data} enableMobileInspection />);

    fireEvent.click(screen.getByText('Checking'));
    expect(screen.getByText('999')).toBeInTheDocument();
    expect(screen.queryByText('In')).not.toBeInTheDocument();
  });

  it('inspects a link and allows closing the details', () => {
    const { container } = render(
      <SankeyGraph data={data} enableMobileInspection />,
    );
    const link = container.querySelector('path');
    expect(link).not.toBeNull();
    if (!link) return;

    fireEvent.click(link);
    expect(
      screen.getByText('Long payee name → Long category name'),
    ).toBeInTheDocument();
    expect(screen.getByText('Payee A')).toBeInTheDocument();
    expect(screen.getByText('123')).toBeInTheDocument();
    expect(screen.getByText('Payee B')).toBeInTheDocument();
    expect(screen.getByText('444')).toBeInTheDocument();
    expect(screen.getByText('567')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'View transactions' }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(
      screen.queryByText('Long payee name → Long category name'),
    ).not.toBeInTheDocument();
  });

  it('passes the selected link drilldown to the transactions action', () => {
    const onDrilldownClick = vi.fn();
    const { container } = render(
      <SankeyGraph
        data={data}
        enableMobileInspection
        onDrilldownClick={onDrilldownClick}
      />,
    );
    const link = container.querySelector('path');
    expect(link).not.toBeNull();
    if (!link) return;

    fireEvent.click(link);
    expect(onDrilldownClick).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'View transactions' }));
    expect(onDrilldownClick).toHaveBeenCalledWith([
      { field: 'payee', id: 'payee' },
    ]);
  });

  it('does not retain an inspection after the chart data changes', () => {
    const { rerender } = render(
      <SankeyGraph data={data} enableMobileInspection />,
    );
    fireEvent.click(screen.getByText('Long cate..'));
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();

    const updatedData = { nodes: [], links: [] };
    rerender(<SankeyGraph data={updatedData} enableMobileInspection />);
    expect(
      screen.queryByRole('button', { name: 'Close' }),
    ).not.toBeInTheDocument();

    rerender(<SankeyGraph data={data} enableMobileInspection />);
    expect(
      screen.queryByRole('button', { name: 'Close' }),
    ).not.toBeInTheDocument();
  });

  it('clears inspection when mobile inspection ends', () => {
    const { rerender } = render(
      <SankeyGraph data={data} enableMobileInspection />,
    );
    fireEvent.click(screen.getByText('Checking'));
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
    rerender(<SankeyGraph data={data} />);
    expect(
      screen.queryByRole('button', { name: 'Close' }),
    ).not.toBeInTheDocument();
    rerender(<SankeyGraph data={data} enableMobileInspection />);
    expect(
      screen.queryByRole('button', { name: 'Close' }),
    ).not.toBeInTheDocument();
  });
  it('keeps direct drilldown clicks on desktop', () => {
    responsive.isNarrowWidth = false;
    const onDrilldownClick = vi.fn();
    render(
      <SankeyGraph
        data={data}
        enableMobileInspection
        onDrilldownClick={onDrilldownClick}
      />,
    );

    fireEvent.click(screen.getByText('Long category name'));
    expect(onDrilldownClick).toHaveBeenCalledWith([
      { field: 'category', id: 'category' },
    ]);
    expect(
      screen.queryByRole('button', { name: 'Close' }),
    ).not.toBeInTheDocument();
  });

  it('inspects nodes and links without drilldowns on mobile', () => {
    const { container } = render(
      <SankeyGraph
        data={data}
        enableMobileInspection
        onDrilldownClick={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByText('Other'));
    expect(screen.getByText('100')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'View transactions' }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.click(container.querySelectorAll('path')[1]);
    expect(screen.getByText('Other → Total')).toBeInTheDocument();
    expect(screen.getByText('100')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'View transactions' }),
    ).not.toBeInTheDocument();
  });
  it('drills down from desktop links and ignores marks without transactions', () => {
    responsive.isNarrowWidth = false;
    const onDrilldownClick = vi.fn();
    const { container } = render(
      <SankeyGraph data={data} onDrilldownClick={onDrilldownClick} />,
    );
    const [link, other] = container.querySelectorAll('path');
    fireEvent.click(link);
    expect(onDrilldownClick).toHaveBeenCalledWith([
      { field: 'payee', id: 'payee' },
    ]);
    fireEvent.click(other);
    fireEvent.click(screen.getByText('Other'));
    expect(onDrilldownClick).toHaveBeenCalledTimes(1);
  });
  it('shows amounts on compact cards and hides them during mobile inspection', () => {
    const { rerender } = render(<SankeyGraph data={data} />);
    expect(screen.getByText('1234')).toBeVisible();
    rerender(<SankeyGraph data={data} enableMobileInspection />);
    expect(screen.queryByText('1234')).not.toBeInTheDocument();
  });

  it('shows saved percentage labels on compact cards, but not inspection charts', () => {
    const { rerender } = render(<SankeyGraph data={data} showPercentages />);
    expect(screen.getByText('37.5%')).toBeInTheDocument();

    rerender(
      <SankeyGraph data={data} showPercentages enableMobileInspection />,
    );
    expect(screen.queryByText('37.5%')).not.toBeInTheDocument();
  });
});
