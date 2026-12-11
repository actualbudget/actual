import React from 'react';

import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  MatchedFontSizeProvider,
  MAX_PENDING_WAIT_MS,
  useMatchedFontSize,
} from './MatchedFontSize';

type NumberStubProps = {
  name: string;
  memberId?: string;
  fitFontSize: number | null;
};

// Stands in for a number on a card: shows the font size it would render at
function NumberStub({ name, memberId, fitFontSize }: NumberStubProps) {
  const { isMatched, matchedFontSize } = useMatchedFontSize({
    memberId,
    fitFontSize,
  });

  let renderedSize = 'own size';
  if (isMatched) {
    renderedSize = matchedFontSize === null ? 'waiting' : `${matchedFontSize}`;
  }

  return <div data-testid={name}>{renderedSize}</div>;
}

function renderedSizeOf(name: string) {
  return screen.getByTestId(name).textContent;
}

describe('MatchedFontSize', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('gives every member the smallest of their sizes', () => {
    render(
      <MatchedFontSizeProvider>
        <NumberStub name="short" memberId="short" fitFontSize={90} />
        <NumberStub name="medium" memberId="medium" fitFontSize={70} />
        <NumberStub name="long" memberId="long" fitFontSize={48} />
      </MatchedFontSizeProvider>,
    );

    expect(renderedSizeOf('short')).toBe('48');
    expect(renderedSizeOf('medium')).toBe('48');
    expect(renderedSizeOf('long')).toBe('48');
  });

  it('leaves a number without a member id at its own size', () => {
    render(
      <MatchedFontSizeProvider>
        <NumberStub name="matched" memberId="matched" fitFontSize={48} />
        <NumberStub name="unmatched" fitFontSize={90} />
      </MatchedFontSizeProvider>,
    );

    expect(renderedSizeOf('matched')).toBe('48');
    expect(renderedSizeOf('unmatched')).toBe('own size');
  });

  it('leaves a number outside a provider at its own size', () => {
    render(<NumberStub name="alone" memberId="alone" fitFontSize={90} />);

    expect(renderedSizeOf('alone')).toBe('own size');
  });

  it('follows a member whose size changes', () => {
    const { rerender } = render(
      <MatchedFontSizeProvider>
        <NumberStub name="short" memberId="short" fitFontSize={90} />
        <NumberStub name="long" memberId="long" fitFontSize={48} />
      </MatchedFontSizeProvider>,
    );

    rerender(
      <MatchedFontSizeProvider>
        <NumberStub name="short" memberId="short" fitFontSize={30} />
        <NumberStub name="long" memberId="long" fitFontSize={48} />
      </MatchedFontSizeProvider>,
    );

    expect(renderedSizeOf('short')).toBe('30');
    expect(renderedSizeOf('long')).toBe('30');
  });

  it('grows again when the tightest member leaves', () => {
    const { rerender } = render(
      <MatchedFontSizeProvider>
        <NumberStub name="short" memberId="short" fitFontSize={90} />
        <NumberStub name="long" memberId="long" fitFontSize={48} />
      </MatchedFontSizeProvider>,
    );
    expect(renderedSizeOf('short')).toBe('48');

    rerender(
      <MatchedFontSizeProvider>
        <NumberStub name="short" memberId="short" fitFontSize={90} />
      </MatchedFontSizeProvider>,
    );

    expect(renderedSizeOf('short')).toBe('90');
  });

  it('grows again when the tightest member stops matching', () => {
    const { rerender } = render(
      <MatchedFontSizeProvider>
        <NumberStub name="short" memberId="short" fitFontSize={90} />
        <NumberStub name="long" memberId="long" fitFontSize={48} />
      </MatchedFontSizeProvider>,
    );

    rerender(
      <MatchedFontSizeProvider>
        <NumberStub name="short" memberId="short" fitFontSize={90} />
        <NumberStub name="long" fitFontSize={48} />
      </MatchedFontSizeProvider>,
    );

    expect(renderedSizeOf('short')).toBe('90');
    expect(renderedSizeOf('long')).toBe('own size');
  });

  it('holds the size back until every member has reported', () => {
    const { rerender } = render(
      <MatchedFontSizeProvider>
        <NumberStub name="loaded" memberId="loaded" fitFontSize={90} />
        <NumberStub name="loading" memberId="loading" fitFontSize={null} />
      </MatchedFontSizeProvider>,
    );

    expect(renderedSizeOf('loaded')).toBe('waiting');
    expect(renderedSizeOf('loading')).toBe('waiting');

    rerender(
      <MatchedFontSizeProvider>
        <NumberStub name="loaded" memberId="loaded" fitFontSize={90} />
        <NumberStub name="loading" memberId="loading" fitFontSize={48} />
      </MatchedFontSizeProvider>,
    );

    expect(renderedSizeOf('loaded')).toBe('48');
    expect(renderedSizeOf('loading')).toBe('48');
  });

  it('stops waiting for a member that never reports', () => {
    render(
      <MatchedFontSizeProvider>
        <NumberStub name="loaded" memberId="loaded" fitFontSize={90} />
        <NumberStub name="stuck" memberId="stuck" fitFontSize={null} />
      </MatchedFontSizeProvider>,
    );

    act(() => {
      vi.advanceTimersByTime(MAX_PENDING_WAIT_MS - 1);
    });
    expect(renderedSizeOf('loaded')).toBe('waiting');

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(renderedSizeOf('loaded')).toBe('90');
  });

  it('keeps the last size of a member whose size becomes unknown again', () => {
    const { rerender } = render(
      <MatchedFontSizeProvider>
        <NumberStub name="short" memberId="short" fitFontSize={90} />
        <NumberStub name="long" memberId="long" fitFontSize={48} />
      </MatchedFontSizeProvider>,
    );

    // The long number is reloading its data
    rerender(
      <MatchedFontSizeProvider>
        <NumberStub name="short" memberId="short" fitFontSize={90} />
        <NumberStub name="long" memberId="long" fitFontSize={null} />
      </MatchedFontSizeProvider>,
    );

    expect(renderedSizeOf('short')).toBe('48');
  });
});
