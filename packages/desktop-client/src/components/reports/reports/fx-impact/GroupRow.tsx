import type { ReactNode } from 'react';

import { theme } from '@actual-app/components/theme';

import { rowHeaderStyle } from './styles';

export function GroupRow({ children }: { children: ReactNode }) {
  return (
    <tr>
      <th
        scope="rowgroup"
        colSpan={9}
        style={{
          ...rowHeaderStyle,
          fontWeight: 600,
          backgroundColor: theme.tableRowHeaderBackground,
        }}
      >
        {children}
      </th>
    </tr>
  );
}
