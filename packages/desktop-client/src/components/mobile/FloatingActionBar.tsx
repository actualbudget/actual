import type { CSSProperties, PropsWithChildren } from 'react';

import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';

type FloatingActionBarProps = PropsWithChildren & {
  style: CSSProperties;
};

// Measured from the bottom of the screen. Exported so that whatever has to
// stay clear of the bar (the list's padding, toasts) follows it if it moves.
export const FLOATING_ACTION_BAR_BOTTOM = 10;
export const FLOATING_ACTION_BAR_HEIGHT = 60;

export function FloatingActionBar({ style, children }: FloatingActionBarProps) {
  return (
    <View
      style={{
        backgroundColor: theme.floatingActionBarBackground,
        color: theme.floatingActionBarText,
        position: 'fixed',
        bottom: FLOATING_ACTION_BAR_BOTTOM,
        margin: '0 10px',
        width: '95vw',
        height: FLOATING_ACTION_BAR_HEIGHT,
        zIndex: 100,
        borderRadius: 8,
        border: `1px solid ${theme.floatingActionBarBorder}`,
        ...style,
      }}
    >
      {children}
    </View>
  );
}
