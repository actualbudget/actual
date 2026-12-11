import type { ReactNode } from 'react';

import { View } from '@actual-app/components/view';

export function BaseSlotDetailRow({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        gap: 8,
      }}
    >
      <dt>{label}</dt>
      <dd style={{ margin: 0 }}>{children}</dd>
    </View>
  );
}
