import React from 'react';
import type { ReactNode } from 'react';
import { Radio } from 'react-aria-components';

import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { spacing } from '@actual-app/components/tokens';
import { View } from '@actual-app/components/view';
import type { BudgetType } from '@actual-app/core/server/prefs';
import { css } from '@emotion/css';

type BudgetTypeOptionProps = {
  value: BudgetType;
  title: string;
  // A short remark beside the title
  note?: string;
  description: ReactNode;
};

/** One budget type to choose, as a row of the budget type card. */
export function BudgetTypeOption({
  value,
  title,
  note,
  description,
}: BudgetTypeOptionProps) {
  return (
    <Radio
      value={value}
      className={css({
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: spacing.md,
        padding: `${spacing.md}px ${spacing.lg}px`,
        cursor: 'pointer',
        '&[data-focus-visible] [data-radio-mark]': {
          outline: `2px solid ${theme.checkboxBorderSelected}`,
          outlineOffset: 2,
        },
      })}
    >
      {({ isSelected }) => (
        <>
          <View
            data-radio-mark
            style={{
              flexShrink: 0,
              alignItems: 'center',
              justifyContent: 'center',
              // Level with the first line of the title
              marginTop: 1,
              width: 15,
              height: 15,
              borderRadius: '50%',
              border: `1px solid ${
                isSelected
                  ? theme.checkboxBorderSelected
                  : theme.formInputBorder
              }`,
              backgroundColor: theme.tableBackground,
            }}
          >
            {isSelected && (
              <View
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  backgroundColor: theme.checkboxBackgroundSelected,
                }}
              />
            )}
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: spacing.xxs }}>
            <Text style={{ ...styles.smallText, fontWeight: 500 }}>
              {title}
              {note && (
                <Text
                  style={{
                    fontWeight: 400,
                    marginLeft: spacing.sm,
                    color: theme.settingsCardTextSubdued,
                  }}
                >
                  {note}
                </Text>
              )}
            </Text>
            <Text
              style={{
                ...styles.smallText,
                lineHeight: 1.5,
                color: theme.settingsCardTextSubdued,
              }}
            >
              {description}
            </Text>
          </View>
        </>
      )}
    </Radio>
  );
}
