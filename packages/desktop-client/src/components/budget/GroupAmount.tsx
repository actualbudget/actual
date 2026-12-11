import type { CSSProperties } from 'react';

import { View } from '@actual-app/components/view';

import { Amount } from '#components/budget/pocketDisplay';
import type { GroupTotal } from '#components/budget/pocketDisplay';

/** One group total; an unknown one names its reason. */
export function GroupAmount({
  total,
  style,
}: {
  total: GroupTotal;
  style?: CSSProperties;
}) {
  return (
    <View title={total.reason ?? undefined}>
      <Amount value={total.value} style={style} />
    </View>
  );
}
