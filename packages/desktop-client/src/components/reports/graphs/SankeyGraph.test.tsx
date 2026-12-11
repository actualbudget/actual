import type { ReactNode } from 'react';

import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SankeyGraph } from './SankeyGraph';

const responsive = vi.hoisted(() => ({ isNarrowWidth: true }));

vi.mock('@actual-app/components/hooks/useResponsive', () => ({
  useResponsive: () => responsive,
}));
vi.mock('#hooks/useFormat', () => ({ useFormat: () => String }));
vi.mock('#hooks/usePrivacyMode', () => ({ usePrivacyMode: () => false }));
vi.mock('#hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));
vi.mock('#components/reports/Container', () => ({
  Container: ({
    children,
  }: {
    children: (width: number, height: number) => ReactNode;
  }) => children(390, 500),
}));
vi.mock('recharts', () => ({
  Layer: ({
    children,
    onClick,
  }: {
    children: ReactNode;
    onClick?: () => void;
  }) => <g onClick={onClick}>{children}</g>,
  Rectangle: () => <rect />,
  ResponsiveContainer: ({ children }: { children: ReactNode }) => (
    <svg>{children}</svg>
  ),
  Sankey: ({
    node,
    link,
  }: {
    node: (props: object) => ReactNode;
    link: (props: object) => ReactNode;
  }) => (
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
          drilldown: { field: 'category', id: 'category' },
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
          drilldowns: [{ field: 'payee', id: 'payee' }],
        },
      })}
    </>
  ),
  Tooltip: () => null,
}));

const data = { nodes: [], links: [] };

describe('SankeyGraph mobile inspection', () => {
  beforeEach(() => {
    responsive.isNarrowWidth = true;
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

    rerender(
      <SankeyGraph data={{ nodes: [], links: [] }} enableMobileInspection />,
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
});
