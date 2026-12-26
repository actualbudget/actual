import type { ReactNode } from 'react';

import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Container } from './Container';

// What the AutoSizer would report. An empty object stands for "nothing
// reported yet", which is what happens when its first ResizeObserver
// callback is missed.
const autoSizerSize = vi.hoisted(() => ({
  value: {} as { width?: number; height?: number },
}));

vi.mock('react-virtualized-auto-sizer', () => ({
  AutoSizer: ({
    renderProp,
  }: {
    renderProp?: (size: { width?: number; height?: number }) => ReactNode;
  }) => (renderProp ? renderProp(autoSizerSize.value) : null),
}));

function renderContainer() {
  return render(
    <Container>
      {(width, height) => (
        <div data-testid="chart">
          {width}x{height}
        </div>
      )}
    </Container>,
  );
}

function mockContainerSize(width: number, height: number) {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0,
    y: 0,
    width,
    height,
    top: 0,
    left: 0,
    right: width,
    bottom: height,
    toJSON: () => ({}),
  } as DOMRect);
}

describe('Container', () => {
  beforeEach(() => {
    autoSizerSize.value = {};
    mockContainerSize(400, 200);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders at the measured size when AutoSizer has not reported one', () => {
    renderContainer();

    expect(screen.getByTestId('chart')).toHaveTextContent('400x200');
  });

  it('prefers the size reported by AutoSizer', () => {
    autoSizerSize.value = { width: 600, height: 300 };

    renderContainer();

    expect(screen.getByTestId('chart')).toHaveTextContent('600x300');
  });

  it('fills a missing AutoSizer dimension from the measured size', () => {
    autoSizerSize.value = { width: 600 };

    renderContainer();

    expect(screen.getByTestId('chart')).toHaveTextContent('600x200');
  });

  it('renders nothing when neither source knows a size', () => {
    mockContainerSize(0, 0);

    renderContainer();

    expect(screen.queryByTestId('chart')).not.toBeInTheDocument();
  });
});
