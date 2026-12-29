import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useReducedMotion } from '#hooks/useReducedMotion';

import type { ChartView } from './FormulaChartPicker';
import type { ReportDataset } from './formulaPreview';
import { useFormulaChartEntrance } from './useFormulaChartEntrance';

vi.mock('#hooks/useReducedMotion', () => ({ useReducedMotion: vi.fn() }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function setup(reduced = false) {
  vi.useFakeTimers();
  vi.mocked(useReducedMotion).mockReturnValue(reduced);
  let intersect: (visible: boolean) => void;
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        intersect = visible => callback([{ isIntersecting: visible }]);
      }
      observe = vi.fn();
      disconnect = vi.fn();
    },
  );
  const initialProps: {
    widgetId: string;
    view: ChartView;
    data: ReportDataset[];
  } = { widgetId: 'a', view: 'combined', data: [] };
  const hook = renderHook(
    ({ widgetId, view, data }) => useFormulaChartEntrance(widgetId, view, data),
    { initialProps },
  );
  act(() => hook.result.current.observe(document.createElement('div')));
  return { ...hook, initialProps, enter: () => act(() => intersect(true)) };
}

describe('Formula chart entrance', () => {
  it('waits for visibility and plays once across edits and chart switches', () => {
    const { result, rerender, initialProps, enter } = setup();
    expect(result.current.ready).toBe(false);
    enter();
    expect(result.current.animation.isAnimationActive).toBe(true);
    act(() => vi.advanceTimersByTime(600));
    expect(result.current.animation.isAnimationActive).toBe(false);
    rerender({ ...initialProps, data: [] });
    expect(result.current.animation.isAnimationActive).toBe(false);
    rerender({ ...initialProps, view: 'scatter' });
    expect(result.current.ready).toBe(true);
    expect(result.current.animation.isAnimationActive).toBe(false);
    rerender({ ...initialProps, widgetId: 'b', view: 'treemap' });
    expect(result.current.ready).toBe(false);
    enter();
    expect(result.current.animation.isAnimationActive).toBe(true);
  });
  it('stops an active entrance when results change', () => {
    const { result, rerender, initialProps, enter } = setup();
    enter();
    rerender({ ...initialProps, data: [] });
    expect(result.current.animation.isAnimationActive).toBe(false);
  });
  it('shows the chart without motion when requested', () => {
    const { result, enter } = setup(true);
    enter();
    expect(result.current.ready).toBe(true);
    expect(result.current.animation.isAnimationActive).toBe(false);
  });
});
