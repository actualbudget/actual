import type { CSSProperties } from 'react';

import { theme } from '@actual-app/components/theme';

// Screen width without the side safe areas (e.g. the iPhone Duo's status area).
// Use it in place of `100vw`, which includes them.
export const SAFE_AREA_WIDTH =
  '(100vw - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px))';

const SIDE_INSET =
  'max(env(safe-area-inset-left, 0px), env(safe-area-inset-right, 0px))';

// The insets only give the width of the iPhone Duo's status area. This is how
// far below the 50px page header it reaches, measured on the iOS simulator.
const STATUS_AREA_BELOW_HEADER = 110;

// The strip under the page header, beside a status area in a top corner. It
// collapses when there is no side inset.
export const statusAreaStripStyle = {
  minHeight: `min(${STATUS_AREA_BELOW_HEADER}px, calc(${SIDE_INSET} * 999))`,
  flexShrink: 0,
  paddingLeft: 'env(safe-area-inset-left, 0px)',
  paddingRight: 'env(safe-area-inset-right, 0px)',
  // A gradient, so the header color can disappear along with the inset.
  backgroundImage: `linear-gradient(${theme.mobileHeaderBackground}, ${theme.mobileHeaderBackground})`,
  backgroundRepeat: 'no-repeat',
  backgroundSize: `calc(${SIDE_INSET} * 999) 100%`,
} satisfies CSSProperties;
