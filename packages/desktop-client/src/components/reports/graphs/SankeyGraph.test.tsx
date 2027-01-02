import type { ReactNode, SVGProps } from 'react';

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SankeyGraph } from './SankeyGraph';

const responsive = vi.hoisted(() => ({ isNarrowWidth: true }));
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
  }) => children(390, 500),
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

describe('SankeyGraph', () => {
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

  function renderInteractiveChart() {
    const onDrilldownClick = vi.fn();
    const { container } = render(
      <SankeyGraph
        data={data}
        enableMobileInspection
        onDrilldownClick={onDrilldownClick}
      />,
    );
    return { onDrilldownClick, links: container.querySelectorAll('path') };
  }

  it('inspects a node before navigating to its transactions', async () => {
    const { onDrilldownClick } = renderInteractiveChart();
    await userEvent.click(screen.getByText('Long cate..'));
    expect(
      screen.getByText('Long category name', { selector: 'div' }),
    ).toBeInTheDocument();
    expect(screen.getByText('1234')).toBeInTheDocument();
    expect(onDrilldownClick).not.toHaveBeenCalled();

    await userEvent.click(
      screen.getByRole('button', { name: 'View transactions' }),
    );
    expect(onDrilldownClick).toHaveBeenCalledWith([
      { field: 'category', id: 'category' },
    ]);
  });

  it('shows account inflow, outflow and net instead of the graph value', async () => {
    render(<SankeyGraph data={data} enableMobileInspection />);

    await userEvent.click(screen.getByText('Checking'));
    expect(screen.getByText('In')).toBeInTheDocument();
    expect(screen.getByText('Out')).toBeInTheDocument();
    expect(screen.getByText('Net')).toBeInTheDocument();
    expect(screen.getByText('300')).toBeInTheDocument();
    expect(screen.getByText('-120')).toBeInTheDocument();
    expect(screen.getByText('180')).toBeInTheDocument();
    expect(screen.queryByText('999')).not.toBeInTheDocument();
  });

  it('shows zero ledger totals in privacy mode', async () => {
    account.inflow = 0;
    account.outflow = 0;
    account.privacyMode = true;
    render(<SankeyGraph data={data} enableMobileInspection />);

    await userEvent.click(screen.getByText('Checking'));
    expect(screen.getAllByText('0')).toHaveLength(3);
    for (const value of screen.getAllByText('0')) {
      expect(value).toHaveStyle({ fontFamily: 'Redacted Script' });
    }
  });

  it('falls back to the graph value when ledger totals are incomplete', async () => {
    account.outflow = undefined;
    render(<SankeyGraph data={data} enableMobileInspection />);

    await userEvent.click(screen.getByText('Checking'));
    expect(screen.getByText('999')).toBeInTheDocument();
    expect(screen.queryByText('In')).not.toBeInTheDocument();
  });

  it('inspects a link and allows closing the details', async () => {
    const { container } = render(
      <SankeyGraph data={data} enableMobileInspection />,
    );
    const link = container.querySelector('path');
    expect(link).not.toBeNull();
    if (!link) return;

    await userEvent.click(link);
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
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(
      screen.queryByText('Long payee name → Long category name'),
    ).not.toBeInTheDocument();
  });

  it('passes the selected link drilldown to the transactions action', async () => {
    const { onDrilldownClick, links } = renderInteractiveChart();
    await userEvent.click(links[0]);
    expect(onDrilldownClick).not.toHaveBeenCalled();
    await userEvent.click(
      screen.getByRole('button', { name: 'View transactions' }),
    );
    expect(onDrilldownClick).toHaveBeenCalledWith([
      { field: 'payee', id: 'payee' },
    ]);
  });

  it.each([
    {
      reason: 'the chart data changes',
      nextData: { nodes: [], links: [] },
      enabled: true,
    },
    { reason: 'mobile inspection ends', nextData: data, enabled: false },
  ])('clears inspection when $reason', async ({ nextData, enabled }) => {
    const updated = (
      <SankeyGraph data={nextData} enableMobileInspection={enabled} />
    );
    const original = <SankeyGraph data={data} enableMobileInspection />;
    const { rerender } = render(original);
    await userEvent.click(screen.getByText('Long cate..'));
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
    for (const chart of [updated, original]) {
      rerender(chart);
      expect(
        screen.queryByRole('button', { name: 'Close' }),
      ).not.toBeInTheDocument();
    }
  });

  it('keeps direct drilldown clicks on desktop', async () => {
    responsive.isNarrowWidth = false;
    const { onDrilldownClick } = renderInteractiveChart();
    await userEvent.click(screen.getByText('Long category name'));
    expect(onDrilldownClick).toHaveBeenCalledWith([
      { field: 'category', id: 'category' },
    ]);
    expect(
      screen.queryByRole('button', { name: 'Close' }),
    ).not.toBeInTheDocument();
  });

  it('inspects nodes and links without drilldowns on mobile', async () => {
    const { links } = renderInteractiveChart();
    await userEvent.click(screen.getByText('Other'));
    expect(screen.getByText('100')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'View transactions' }),
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    await userEvent.click(links[1]);
    expect(screen.getByText('Other → Total')).toBeInTheDocument();
    expect(screen.getByText('100')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'View transactions' }),
    ).not.toBeInTheDocument();
  });

  it('drills down from desktop links and ignores marks without transactions', async () => {
    responsive.isNarrowWidth = false;
    const {
      onDrilldownClick,
      links: [link, other],
    } = renderInteractiveChart();
    await userEvent.click(link);
    expect(onDrilldownClick).toHaveBeenCalledWith([
      { field: 'payee', id: 'payee' },
    ]);
    await userEvent.click(other);
    await userEvent.click(screen.getByText('Other'));
    expect(onDrilldownClick).toHaveBeenCalledTimes(1);
  });

  it.each([
    { showPercentages: false, label: '1234' },
    { showPercentages: true, label: '37.5%' },
  ])(
    'shows $label on compact cards and hides it during inspection',
    ({ showPercentages, label }) => {
      const { rerender } = render(
        <SankeyGraph data={data} showPercentages={showPercentages} />,
      );
      expect(screen.getByText(label)).toBeVisible();
      rerender(
        <SankeyGraph
          data={data}
          showPercentages={showPercentages}
          enableMobileInspection
        />,
      );
      expect(screen.queryByText(label)).not.toBeInTheDocument();
    },
  );
});
