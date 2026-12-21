import { renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';

import { ForceNarrowLayoutContext, useResponsive } from './useResponsive';

it('keeps mobile navigation on a wide native screen without changing its measured size', () => {
  const browser = renderHook(useResponsive);
  const native = renderHook(useResponsive, {
    wrapper: ({ children }) => (
      <ForceNarrowLayoutContext value>{children}</ForceNarrowLayoutContext>
    ),
  });

  expect(browser.result.current.isNarrowWidth).toBe(false);
  expect(native.result.current).toEqual({
    width: window.innerWidth,
    height: window.innerHeight,
    isNarrowWidth: true,
    isSmallWidth: false,
    isMediumWidth: false,
    isWideWidth: false,
    atLeastMediumWidth: false,
  });
});
