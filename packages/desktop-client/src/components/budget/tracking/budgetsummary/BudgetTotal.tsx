// @ts-strict-ignore
import React from 'react';
import type { ComponentType, CSSProperties, ReactNode } from 'react';
import { Trans } from 'react-i18next';

import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';

import { CellValue } from '#components/spreadsheet/CellValue';
import { useTrackingSpendingOnly } from '#hooks/useTrackingSpendingOnly';
import type { Binding, SheetFields } from '#spreadsheet';

type BudgetTotalProps<
  CurrentField extends SheetFields<'tracking-budget'>,
  TargetField extends SheetFields<'tracking-budget'>,
> = {
  title: ReactNode;
  current: Binding<'tracking-budget', CurrentField>;
  target: Binding<'tracking-budget', TargetField>;
  ProgressComponent: ComponentType<{ current; target }>;
  style?: CSSProperties;
};
export function BudgetTotal<
  CurrentField extends SheetFields<'tracking-budget'>,
  TargetField extends SheetFields<'tracking-budget'>,
>({
  title,
  current,
  target,
  ProgressComponent,
  style,
}: BudgetTotalProps<CurrentField, TargetField>) {
  const spendingOnly = useTrackingSpendingOnly();

  return (
    <View
      style={{
        lineHeight: 1.5,
        flexDirection: 'row',
        alignItems: 'center',
        fontSize: 14,
        ...style,
      }}
    >
      {!spendingOnly && <ProgressComponent current={current} target={target} />}

      <View style={{ marginLeft: spendingOnly ? 0 : 10, ...styles.tnum }}>
        <View>
          <Text style={{ color: theme.pageTextLight }}>{title}</Text>
        </View>

        <Text>
          {spendingOnly ? (
            <CellValue binding={current} type="financial" />
          ) : (
            <Trans
              i18nKey="<allocatedAmount /> <italic>of <totalAmount /></italic>"
              components={{
                allocatedAmount: (
                  <CellValue binding={current} type="financial" />
                ),
                italic: (
                  <Text
                    style={{ color: theme.pageTextLight, fontStyle: 'italic' }}
                  />
                ),
                totalAmount: <CellValue binding={target} type="financial" />,
              }}
            />
          )}
        </Text>
      </View>
    </View>
  );
}
