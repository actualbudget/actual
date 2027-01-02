import type { CSSProperties } from 'react';

import { theme } from '@actual-app/components/theme';

import type { SideInset } from '#hooks/useSideInset';

// Screen width without the side safe areas (e.g. the iPhone Duo's status area).
// Use it in place of `100vw`, which includes them.
export const SAFE_AREA_WIDTH =
  '(100vw - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px))';

// The side insets as seen by a page. They are zero next to the side
// navigation, which takes up the inset itself.
const PAGE_INSET_LEFT =
  'var(--page-inset-left, env(safe-area-inset-left, 0px))';
const PAGE_INSET_RIGHT =
  'var(--page-inset-right, env(safe-area-inset-right, 0px))';
export const PAGE_SIDE_INSET = `max(${PAGE_INSET_LEFT}, ${PAGE_INSET_RIGHT})`;

// Like `1vw`, but of the width that the page has next to the side navigation.
export const PAGE_VW = 'var(--page-vw, 1vw)';

export function pageBesideNavStyle({ side, width }: SideInset) {
  return {
    [side === 'left' ? 'paddingLeft' : 'paddingRight']: width,
    '--page-inset-left': '0px',
    '--page-inset-right': '0px',
    '--page-vw': `calc((100vw - ${width}px) / 100)`,
  } as CSSProperties;
}

// The insets only give the width of the iPhone Duo's status area. This is how
// far below the 50px page header it reaches, measured on the iOS simulator.
export const STATUS_AREA_BELOW_HEADER = 110;

// How far the middle of the clock is from the side of the screen, also
// measured on the simulator. It is not in the middle of the inset.
export const STATUS_AREA_CENTER = 48;

// The strip under the page header, beside a status area in a top corner. It
// collapses when there is no side inset.
export const statusAreaStripStyle = {
  minHeight: `min(${STATUS_AREA_BELOW_HEADER}px, calc(${PAGE_SIDE_INSET} * 999))`,
  flexShrink: 0,
  paddingLeft: PAGE_INSET_LEFT,
  paddingRight: PAGE_INSET_RIGHT,
  // A gradient, so the header color can disappear along with the inset.
  backgroundImage: `linear-gradient(${theme.mobileHeaderBackground}, ${theme.mobileHeaderBackground})`,
  backgroundRepeat: 'no-repeat',
  backgroundSize: `calc(${PAGE_SIDE_INSET} * 999) 100%`,
} satisfies CSSProperties;
