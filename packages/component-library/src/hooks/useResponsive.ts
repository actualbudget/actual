import { createContext, useContext } from 'react';

import { useWindowSize } from 'usehooks-ts';

import { breakpoints } from '#tokens';

// Native apps can request mobile navigation without changing the measured width.
export const ForceNarrowLayoutContext = createContext(false);

export function useResponsive() {
  const forceNarrowLayout = useContext(ForceNarrowLayoutContext);
  const { height, width } = useWindowSize({
    debounceDelay: 250,
  });

  const isNarrowWidth = forceNarrowLayout || width < breakpoints.small;
  const atLeastMediumWidth = !isNarrowWidth && width >= breakpoints.medium;

  // Possible view modes: narrow, small, medium, wide
  // To check if we're at least small width, check !isNarrowWidth
  return {
    // atLeastMediumWidth is provided to avoid checking (isMediumWidth || isWideWidth)
    atLeastMediumWidth,
    isNarrowWidth,
    isSmallWidth: !isNarrowWidth && width < breakpoints.medium,
    isMediumWidth: atLeastMediumWidth && width < breakpoints.wide,
    isWideWidth: atLeastMediumWidth && width >= breakpoints.wide,
    height,
    width,
  };
}
