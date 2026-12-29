import type { ReactNode } from 'react';

import { Button } from '@actual-app/components/button';
import { SvgDotsHorizontalTriple } from '@actual-app/components/icons/v1';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { spacing } from '@actual-app/components/tokens';
import { View } from '@actual-app/components/view';

import { SelectedIndicator } from './SelectedIndicator';

type AccountGroupPickerRowProps = {
  label: string;
  isSelected?: boolean;
  leading?: ReactNode;
  onPress: () => void;
  menuLabel?: string;
  onOpenMenu?: () => void;
};

export function AccountGroupPickerRow({
  label,
  isSelected = false,
  leading,
  onPress,
  menuLabel,
  onOpenMenu,
}: AccountGroupPickerRowProps) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'stretch',
        borderTop: `1px solid ${theme.tooltipBorder}`,
      }}
    >
      <Button
        variant="bare"
        aria-pressed={leading == null ? isSelected : undefined}
        onPress={onPress}
        style={{
          ...styles.mediumText,
          flex: 1,
          minWidth: 0,
          minHeight: styles.mobileMinHeight,
          justifyContent: 'flex-start',
          gap: spacing.sm,
          padding: `${spacing.sm}px ${spacing.lg}px`,
          borderRadius: 0,
          fontWeight: isSelected ? 600 : 400,
          color: theme.pageText,
        }}
      >
        {leading ?? <SelectedIndicator selected={isSelected} />}
        <Text style={{ ...styles.ellipsisText, textAlign: 'left' }}>
          {label}
        </Text>
      </Button>
      {onOpenMenu && (
        <Button
          variant="bare"
          aria-label={menuLabel}
          aria-haspopup="dialog"
          onPress={onOpenMenu}
          style={{
            flexShrink: 0,
            width: styles.mobileMinHeight,
            minHeight: styles.mobileMinHeight,
            borderRadius: 0,
            color: theme.pageTextLight,
          }}
        >
          <SvgDotsHorizontalTriple width={16} height={16} />
        </Button>
      )}
    </View>
  );
}
