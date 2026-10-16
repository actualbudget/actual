import type { ReactNode } from 'react';

import { View } from '@actual-app/components/view';

/** Keeps wide tables usable on narrow screens. */
export function Scroll({ children }: { children: ReactNode }) {
  return <View style={{ overflowX: 'auto' }}>{children}</View>;
}
