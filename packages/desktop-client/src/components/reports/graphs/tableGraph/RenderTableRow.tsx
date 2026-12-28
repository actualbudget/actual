import React from 'react';
import type { CSSProperties, ReactNode } from 'react';

import { View } from '@actual-app/components/view';
import type { GroupedEntity } from '@actual-app/core/types/models';

import type { renderRowProps } from './ReportTable';

type RenderTableRowProps = {
  index: number;
  parent_index?: number;
  renderRow: (arg: renderRowProps) => ReactNode;
  mode: string;
  metadata: GroupedEntity[];
  style?: CSSProperties;
};

export function RenderTableRow({
  index,
  parent_index,
  renderRow,
  mode,
  metadata,
  style,
}: RenderTableRowProps) {
  const child = metadata[index];
  const parent =
    parent_index !== undefined ? metadata[parent_index] : undefined;

  const item =
    parent_index === undefined
      ? child
      : (parent?.categories?.[index] ??
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- keeps a blank row in place
        ({} as GroupedEntity));

  return (
    <View>
      {renderRow({
        item,
        mode,
        style,
      })}
    </View>
  );
}
