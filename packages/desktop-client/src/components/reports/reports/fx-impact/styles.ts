import type { CSSProperties } from 'react';

import { theme } from '@actual-app/components/theme';

export const tableStyle: CSSProperties = {
  borderCollapse: 'collapse',
  width: '100%',
  backgroundColor: theme.tableBackground,
};

export const captionStyle: CSSProperties = {
  textAlign: 'left',
  fontWeight: 600,
  fontSize: 15,
  padding: '0 0 8px',
};

export const headerStyle: CSSProperties = {
  textAlign: 'left',
  fontWeight: 500,
  fontSize: 13,
  color: theme.tableHeaderText,
  backgroundColor: theme.tableHeaderBackground,
  borderBottom: `1px solid ${theme.tableBorder}`,
  padding: '6px 8px',
};

export const rowHeaderStyle: CSSProperties = {
  textAlign: 'left',
  fontWeight: 400,
  verticalAlign: 'top',
  borderBottom: `1px solid ${theme.tableBorder}`,
  padding: '6px 8px',
};

export const cellStyle: CSSProperties = {
  verticalAlign: 'top',
  borderBottom: `1px solid ${theme.tableBorder}`,
  padding: '6px 8px',
};
