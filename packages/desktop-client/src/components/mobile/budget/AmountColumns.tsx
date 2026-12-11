import type { ReactNode } from 'react';

import { View } from '@actual-app/components/view';

import { getColumnWidth } from './BudgetTable';

export type Columns = { show3Columns: boolean; showBudgetedColumn: boolean };

/** Three amounts in the budget table's columns, as the category cells lay them out. */
export function AmountColumns({
  show3Columns,
  showBudgetedColumn,
  amounts,
}: Columns & { amounts: [ReactNode, ReactNode, ReactNode] }) {
  const width = getColumnWidth({ show3Columns });
  const shown = [
    show3Columns || showBudgetedColumn,
    show3Columns || !showBudgetedColumn,
    true,
  ];
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
      {amounts.map((amount, index) => (
        <View
          key={index}
          style={{
            ...(!shown[index] && { display: 'none' }),
            width,
            alignItems: 'flex-end',
            justifyContent: 'center',
            paddingRight: 5,
          }}
        >
          {amount}
        </View>
      ))}
    </View>
  );
}
