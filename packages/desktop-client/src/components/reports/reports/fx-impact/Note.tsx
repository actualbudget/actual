import type { ReactNode } from 'react';

import { theme } from '@actual-app/components/theme';

export function Note({ children }: { children: ReactNode }) {
  return (
    <div style={{ fontSize: 12, color: theme.pageTextSubdued }}>{children}</div>
  );
}
