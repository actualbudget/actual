import type { ComponentProps } from 'react';
import { animated } from 'react-spring';

import { styles } from '@actual-app/components/styles';
import { theme } from '@actual-app/components/theme';

export function MobileBottomDrawer({
  style,
  ...props
}: ComponentProps<typeof animated.div>) {
  // Clip the sliding content at the safe edge. Moving the drawer up alone
  // would expose the next row of buttons behind the home indicator.
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100,
        pointerEvents: 'none',
        overflow: 'clip',
        borderBottom: `env(safe-area-inset-bottom) solid ${theme.mobileNavBackground}`,
      }}
    >
      <animated.div
        {...props}
        style={{
          position: 'absolute',
          bottom: 0,
          width: '100%',
          pointerEvents: 'auto',
          touchAction: 'pan-x',
          backgroundColor: theme.mobileNavBackground,
          borderTop: `1px solid ${theme.menuBorder}`,
          ...styles.shadow,
          ...style,
        }}
      />
    </div>
  );
}
