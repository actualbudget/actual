import { Fragment } from 'react';
import type { ReactNode, SVGProps } from 'react';

import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type * as Recharts from 'recharts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SankeyGraph } from './SankeyGraph';

const responsive = vi.hoisted(() => ({ isNarrowWidth: true, chartWidth: 390 }));
const reducedMotion = vi.hoisted(() => ({ enabled: true }));
const account = vi.hoisted<{
  inflow: number | undefined;
  outflow: number | undefined;
  privacyMode: boolean;
  accountVisible: boolean;
}>(() => ({
  inflow: 300,
  outflow: 120,
  privacyMode: false,
  accountVisible: true,
}));

vi.mock('@actual-app/components/hooks/useResponsive', () => ({
  useResponsive: () => responsive,
}));
vi.mock('#hooks/useFormat', () => ({ useFormat: () => String }));
vi.mock('#hooks/usePrivacyMode', () => ({
  usePrivacyMode: () => account.privacyMode,
}));
vi.mock('#hooks/useReducedMotion', () => ({
  useReducedMotion: () => reducedMotion.enabled,
}));
vi.mock('#components/reports/Container', () => ({
  Container: ({
    children,
  }: {
    children: (width: number, height: number) => ReactNode;
  }) => children(responsive.chartWidth, 500),
}));
const chart = vi.hoisted(() => ({ useReal: false }));
vi.mock('recharts', async importOriginal => {
  const actual = await importOriginal<typeof Recharts>();
  const mocks = {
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
      data,
      width,
      children,
    }: {
      node: (props: object) => ReactNode;
      link: (props: object) => ReactNode;
      data: { revision?: number; empty?: boolean; linksOnly?: boolean };
      width: number;
      children?: ReactNode;
    }) => {
      if (data.empty) {
        return null;
      }

      return (
        <>
          {!data.linksOnly && (
            <Fragment key={width}>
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
            </Fragment>
          )}
          {!data.linksOnly &&
            node({
              x: 0,
              y: 30,
              width: 10,
              height: 20,
              payload: { key: 'other', name: 'Other', value: 100 },
            })}
          {!data.linksOnly && account.accountVisible && (
            <Fragment key={data.revision ?? 0}>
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
            </Fragment>
          )}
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
    Tooltip: ({
      active,
      content,
    }: {
      active?: boolean;
      content: (props: { active: boolean; payload: unknown[] }) => ReactNode;
    }) => (active ? content({ active, payload: [] }) : null),
  };
  return {
    get Layer() {
      return chart.useReal ? actual.Layer : mocks.Layer;
    },
    get Rectangle() {
      return chart.useReal ? actual.Rectangle : mocks.Rectangle;
    },
    get ResponsiveContainer() {
      return chart.useReal
        ? actual.ResponsiveContainer
        : mocks.ResponsiveContainer;
    },
    get Sankey() {
      return chart.useReal ? actual.Sankey : mocks.Sankey;
    },
    get Tooltip() {
      return chart.useReal ? actual.Tooltip : mocks.Tooltip;
    },
  };
});

const data = { nodes: [], links: [] };

describe('SankeyGraph mobile inspection', () => {
  beforeEach(() => {
    responsive.isNarrowWidth = true;
    responsive.chartWidth = 390;
    reducedMotion.enabled = true;
    account.inflow = 300;
    account.outflow = 120;
    account.privacyMode = false;
    account.accountVisible = true;
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe = vi.fn();
        disconnect = vi.fn();
      },
    );
  });

  afterEach(() => {
    chart.useReal = false;
    vi.restoreAllMocks();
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

    fireEvent.click(screen.getByRole('button', { name: 'Checking' }));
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

    fireEvent.click(screen.getByRole('button', { name: 'Checking' }));
    expect(screen.getAllByText('0')).toHaveLength(3);
    for (const value of screen.getAllByText('0')) {
      expect(value).toHaveStyle({ fontFamily: 'Redacted Script' });
    }
  });

  it('falls back to the graph value when ledger totals are incomplete', () => {
    account.outflow = undefined;
    render(<SankeyGraph data={data} enableMobileInspection />);

    fireEvent.click(screen.getByRole('button', { name: 'Checking' }));
    expect(screen.getByText('999')).toBeInTheDocument();
    expect(screen.queryByText('In')).not.toBeInTheDocument();
  });

  it('moves keyboard focus into the inspection panel and restores it on close', async () => {
    const user = userEvent.setup();
    render(
      <SankeyGraph
        data={data}
        enableMobileInspection
        onDrilldownClick={vi.fn()}
      />,
    );

    const trigger = screen.getByRole('button', { name: 'Checking' });
    act(() => trigger.focus());
    await user.keyboard('{Enter}');
    const viewTransactions = screen.getByRole('button', {
      name: 'View transactions',
    });
    expect(viewTransactions).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(trigger).toHaveFocus();
  });

  it('keeps focus on the first available inspection action as actions change', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <SankeyGraph data={data} enableMobileInspection />,
    );
    const trigger = screen.getByRole('button', { name: 'Checking' });
    act(() => trigger.focus());
    await user.keyboard('{Enter}');
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();

    rerender(
      <SankeyGraph
        data={data}
        enableMobileInspection
        onDrilldownClick={vi.fn()}
      />,
    );
    expect(
      screen.getByRole('button', { name: 'View transactions' }),
    ).toHaveFocus();

    rerender(<SankeyGraph data={data} enableMobileInspection />);
    const close = screen.getByRole('button', { name: 'Close' });
    expect(close).toHaveFocus();
    await user.click(close);
    expect(trigger).toHaveFocus();
  });

  it('does not restore focus to an unmounted triggering mark', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <SankeyGraph data={data} enableMobileInspection />,
    );
    const trigger = screen.getByRole('button', { name: 'Checking' });
    act(() => trigger.focus());
    await user.keyboard('{Enter}');

    account.accountVisible = false;
    rerender(
      <SankeyGraph data={{ nodes: [], links: [] }} enableMobileInspection />,
    );
    expect(trigger).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Long category name' }),
    ).toHaveFocus();
  });

  it('does not steal focus when the user leaves a stale inspection panel', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <>
        <button>Outside chart</button>
        <SankeyGraph data={data} enableMobileInspection />
      </>,
    );
    const trigger = screen.getByRole('button', { name: 'Checking' });
    act(() => trigger.focus());
    await user.keyboard('{Enter}');
    const outsideButton = screen.getByRole('button', { name: 'Outside chart' });
    await user.click(outsideButton);

    rerender(
      <>
        <button>Outside chart</button>
        <SankeyGraph data={{ nodes: [], links: [] }} enableMobileInspection />
      </>,
    );

    expect(outsideButton).toHaveFocus();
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

  it('restores stale inspection focus to the current mark with the same key', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <SankeyGraph data={data} enableMobileInspection />,
    );
    const trigger = screen.getByRole('button', { name: 'Checking' });
    act(() => trigger.focus());
    await user.keyboard('{Enter}');
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();

    const remountedData = { nodes: [], links: [], revision: 1 };
    rerender(<SankeyGraph data={remountedData} enableMobileInspection />);

    const replacementTrigger = screen.getByRole('button', { name: 'Checking' });
    expect(replacementTrigger).not.toBe(trigger);
    expect(replacementTrigger).toHaveFocus();
    expect(
      screen.getByRole('button', { name: 'Long category name' }),
    ).not.toHaveFocus();
    expect(
      screen.queryByRole('button', { name: 'Close' }),
    ).not.toBeInTheDocument();
  });

  it('restores category focus when responsive layout remounts the mark', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <SankeyGraph data={data} enableMobileInspection />,
    );
    await user.tab();
    const focusedMark = screen.getByRole('button', {
      name: 'Long category name',
    });
    expect(focusedMark).toHaveFocus();

    responsive.chartWidth = 410;
    rerender(<SankeyGraph data={data} enableMobileInspection />);

    const replacementMark = screen.getByRole('button', {
      name: 'Long category name',
    });
    expect(replacementMark).not.toBe(focusedMark);
    expect(replacementMark).toHaveFocus();
  });

  it('clears inspection and restores focus when mobile inspection ends', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <SankeyGraph
        data={data}
        enableMobileInspection
        onDrilldownClick={vi.fn()}
      />,
    );
    const trigger = screen.getByRole('button', { name: 'Checking' });
    act(() => trigger.focus());
    await user.keyboard('{Enter}');
    expect(
      screen.getByRole('button', { name: 'View transactions' }),
    ).toHaveFocus();

    rerender(<SankeyGraph data={data} onDrilldownClick={vi.fn()} />);
    expect(trigger).toHaveFocus();
    expect(
      screen.queryByRole('button', { name: 'Close' }),
    ).not.toBeInTheDocument();

    rerender(
      <SankeyGraph
        data={data}
        enableMobileInspection
        onDrilldownClick={vi.fn()}
      />,
    );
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

  it('activates desktop drilldowns by keyboard and skips noninteractive marks', async () => {
    responsive.isNarrowWidth = false;
    const user = userEvent.setup();
    const onDrilldownClick = vi.fn();
    const { container } = render(
      <SankeyGraph data={data} onDrilldownClick={onDrilldownClick} />,
    );
    const node = screen.getByRole('button', { name: 'Long category name' });
    const link = screen.getByRole('button', {
      name: 'Long payee name → Long category name',
    });

    await user.tab();
    expect(node).toHaveFocus();
    await user.keyboard('x');
    expect(onDrilldownClick).not.toHaveBeenCalled();
    await user.keyboard('{Enter}');
    expect(onDrilldownClick).toHaveBeenLastCalledWith([
      { field: 'category', id: 'category' },
    ]);
    await user.tab();
    expect(screen.getByRole('button', { name: 'Checking' })).toHaveFocus();
    await user.tab();
    expect(link).toHaveFocus();
    await user.keyboard('x');
    expect(onDrilldownClick).toHaveBeenCalledTimes(1);
    await user.keyboard(' ');
    expect(onDrilldownClick).toHaveBeenLastCalledWith([
      { field: 'payee', id: 'payee' },
    ]);
    expect(onDrilldownClick).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Other').closest('g')).not.toHaveAttribute(
      'tabindex',
    );
    expect(container.querySelectorAll('path')[1]).not.toHaveAttribute(
      'tabindex',
    );
  });

  it('shows the focused link amount without a Recharts pointer payload', async () => {
    const user = userEvent.setup();
    responsive.isNarrowWidth = false;
    chart.useReal = true;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 800, 400),
    );
    const data = {
      nodes: [
        { key: 'a', name: 'A' },
        { key: 'b', name: 'B' },
      ],
      links: [
        {
          source: 0,
          target: 1,
          value: 567,
          drilldowns: [{ field: 'payee', id: 'a' }],
        },
      ],
    };
    render(<SankeyGraph data={data} onDrilldownClick={vi.fn()} />);
    const link = await screen.findByRole('button', { name: 'A → B' });
    await user.tab();
    expect(screen.getByRole('application')).toHaveFocus();
    await user.tab();
    expect(link).toHaveFocus();
    expect(within(screen.getByRole('status')).getByText('567')).toBeVisible();
  });

  it('shows a focused link amount with privacy formatting and keeps activation keys', async () => {
    responsive.isNarrowWidth = false;
    account.privacyMode = true;
    const user = userEvent.setup();
    const onDrilldownClick = vi.fn();
    const linksOnlyData = { nodes: [], links: [], linksOnly: true };
    render(
      <SankeyGraph data={linksOnlyData} onDrilldownClick={onDrilldownClick} />,
    );
    const link = screen.getByRole('button', {
      name: 'Long payee name → Long category name',
    });

    await user.tab();
    expect(link).toHaveFocus();
    expect(screen.getByText('567')).toHaveStyle({
      fontFamily: 'Redacted Script',
    });

    await user.keyboard('{Enter}');
    expect(onDrilldownClick).toHaveBeenCalledWith([
      { field: 'payee', id: 'payee' },
    ]);
  });

  it('keeps narrow-mode inspection unchanged when a link receives focus', async () => {
    const user = userEvent.setup();
    const linksOnlyData = { nodes: [], links: [], linksOnly: true };
    render(<SankeyGraph data={linksOnlyData} enableMobileInspection />);

    await user.tab();
    expect(screen.queryByText('567')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Close' }),
    ).not.toBeInTheDocument();

    await user.keyboard('{Enter}');
    expect(screen.getByText('567')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
  });

  it('keeps all marks out of the tab order without an action', () => {
    responsive.isNarrowWidth = false;
    const { container } = render(<SankeyGraph data={data} />);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(container.querySelectorAll('[tabindex="0"]')).toHaveLength(0);
  });

  it('allows keyboard inspection of marks without drilldowns', async () => {
    const user = userEvent.setup();
    render(<SankeyGraph data={data} enableMobileInspection />);

    const node = screen.getByRole('button', { name: 'Other' });
    act(() => node.focus());
    await user.keyboard(' ');
    expect(screen.getByText('100')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'View transactions' }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close' }));

    const link = screen.getByRole('button', { name: 'Other → Total' });
    act(() => link.focus());
    await user.keyboard('{Enter}');
    expect(
      screen.getByText('Other → Total', { selector: 'div' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'View transactions' }),
    ).not.toBeInTheDocument();
    expect(screen.getByText('100')).toBeInTheDocument();
  });

  it('reveals a keyboard-focused mark before its entrance animation', async () => {
    reducedMotion.enabled = false;
    const user = userEvent.setup();
    render(<SankeyGraph data={data} enableMobileInspection />);
    const firstMark = screen.getByRole('button', {
      name: 'Long category name',
    });

    expect(firstMark).toHaveAttribute('class');
    await user.tab();

    expect(firstMark).toHaveFocus();
    expect(firstMark).not.toHaveAttribute('class');
  });

  it('reveals a keyboard-focused link before its entrance animation', async () => {
    reducedMotion.enabled = false;
    const user = userEvent.setup();
    const linksOnlyData = { nodes: [], links: [], linksOnly: true };
    const { container } = render(
      <SankeyGraph data={linksOnlyData} enableMobileInspection />,
    );
    const link = screen.getByRole('button', {
      name: 'Long payee name → Long category name',
    });

    expect(link).toHaveAttribute('class');
    await user.tab();

    expect(link).toHaveFocus();
    expect(link).not.toHaveAttribute('class');
    expect(container.querySelector('path')).toBe(link);
  });

  it('focuses the chart container when stale data removes every actionable mark', async () => {
    const user = userEvent.setup();
    const { container, rerender } = render(
      <SankeyGraph data={data} enableMobileInspection />,
    );
    const trigger = screen.getByRole('button', { name: 'Checking' });
    act(() => trigger.focus());
    await user.keyboard('{Enter}');
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();

    const emptyData = { nodes: [], links: [], revision: 1, empty: true };
    rerender(<SankeyGraph data={emptyData} enableMobileInspection />);

    expect(container.querySelector('[tabindex="-1"]')).toHaveFocus();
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
