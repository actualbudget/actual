import React, { useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { AutoSizer } from 'react-virtualized-auto-sizer';

import { View } from '@actual-app/components/view';

import { useResizeObserver } from '#hooks/useResizeObserver';

type ContainerProps = {
  style?: CSSProperties;
  children: (
    width: number,
    height: number,
    host: HTMLDivElement | null,
  ) => ReactNode;
};

type Size = { width: number; height: number };

export function Container({ style, children }: ContainerProps) {
  const portalHost = useRef<HTMLDivElement>(null);

  // AutoSizer only learns its size from a ResizeObserver callback. If the
  // first one is missed, measure on attach so the chart still has a size.
  const [measuredSize, setMeasuredSize] = useState<Size | null>(null);
  const containerRef = useResizeObserver<HTMLDivElement>(
    ({ width, height }) =>
      setMeasuredSize(previousSize =>
        previousSize?.width === width && previousSize.height === height
          ? previousSize
          : { width, height },
      ),
    { measureOnAttach: true },
  );

  return (
    <View
      ref={containerRef}
      style={{ height: 300, position: 'relative', flexShrink: 0, ...style }}
    >
      <div ref={portalHost} />
      <AutoSizer
        renderProp={({ width = 0, height = 0 }) => {
          const resolvedWidth = width || measuredSize?.width || 0;
          const resolvedHeight = height || measuredSize?.height || 0;

          if (resolvedWidth === 0 || resolvedHeight === 0) {
            return null;
          }

          return (
            <div style={{ width: resolvedWidth, height: resolvedHeight }}>
              {children(resolvedWidth, resolvedHeight, portalHost.current)}
            </div>
          );
        }}
      />
    </View>
  );
}
