import { useState } from 'react';

/**
 * Adjusts state while rendering when a dependency changed since the previous
 * render. Unlike an effect, nothing is painted with the outdated state.
 *
 * `adjust` may only set state of the calling component. It also runs on the
 * first render, as an effect would.
 */
export function useAdjustStateOnChange(
  adjust: () => void,
  deps: readonly unknown[],
) {
  const [prevDeps, setPrevDeps] = useState<readonly unknown[] | null>(null);

  if (
    prevDeps === null ||
    deps.some((dep, index) => !isSameDep(dep, prevDeps[index]))
  ) {
    setPrevDeps(deps);
    adjust();
  }
}

// A default such as `data: accounts = []` is a new array on every render, which
// would keep adjusting the state forever
function isSameDep(a: unknown, b: unknown) {
  if (Array.isArray(a) && Array.isArray(b)) {
    return (
      a.length === b.length &&
      a.every((item, index) => Object.is(item, b[index]))
    );
  }
  return Object.is(a, b);
}
