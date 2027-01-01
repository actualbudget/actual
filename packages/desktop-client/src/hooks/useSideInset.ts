import { useEffect, useState } from 'react';

export type SideInset = { side: 'left' | 'right'; width: number };

/**
 * The side safe area of a device that keeps its status area in a top corner
 * (the iPhone Duo), or null when there is none or there is one on both sides.
 */
export function useSideInset() {
  const [sideInset, setSideInset] = useState<SideInset | null>(null);

  useEffect(() => {
    // `env()` can only be read through an element that uses it.
    const probes = (['left', 'right'] as const).map(side => {
      const element = document.createElement('div');
      element.setAttribute('aria-hidden', 'true');
      element.dataset.sideInset = side;
      element.style.cssText =
        'position:fixed;top:0;height:1px;visibility:hidden;' +
        `pointer-events:none;width:env(safe-area-inset-${side}, 0px)`;
      document.body.appendChild(element);
      return { side, element };
    });

    function measure() {
      const insets = probes
        .map(({ side, element }) => ({ side, width: element.offsetWidth }))
        .filter(({ width }) => width > 0);
      const next = insets.length === 1 ? insets[0] : null;
      setSideInset(current =>
        current?.side === next?.side && current?.width === next?.width
          ? current
          : next,
      );
    }

    measure();
    const observer = new ResizeObserver(measure);
    probes.forEach(({ element }) => observer.observe(element));

    return () => {
      observer.disconnect();
      probes.forEach(({ element }) => element.remove());
    };
  }, []);

  return sideInset;
}
