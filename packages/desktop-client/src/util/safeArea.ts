// Screen width without the side safe areas (e.g. the iPhone Duo's status area).
// Use it in place of `100vw`, which includes them.
export const SAFE_AREA_WIDTH =
  '(100vw - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px))';
