import type { ComponentProps, ComponentType, SVGProps } from 'react';

import { Button } from '@actual-app/components/button';
import { styles } from '@actual-app/components/styles';
import { theme } from '@actual-app/components/theme';
import { radius, spacing } from '@actual-app/components/tokens';
import { Tooltip } from '@actual-app/components/tooltip';
import { css } from '@emotion/css';

import { isTouchDevice } from '#util/isTouchDevice';

type SidebarIconButtonProps = {
  Icon:
    | ComponentType<SVGProps<SVGElement>>
    | ComponentType<SVGProps<SVGSVGElement>>;
  label: string;
  isToggledOn?: boolean;
  isMenuOpen?: boolean;
  isDisabled?: boolean;
  onPress: ComponentProps<typeof Button>['onPress'];
};

export function SidebarIconButton({
  Icon,
  label,
  isToggledOn,
  isMenuOpen,
  isDisabled,
  onPress,
}: SidebarIconButtonProps) {
  const opensMenu = isMenuOpen != null;
  const isActive = isToggledOn === true || isMenuOpen === true;

  return (
    <Tooltip
      content={label}
      placement="bottom"
      style={styles.tooltip}
      triggerProps={{ delay: 500, isDisabled: isTouchDevice() }}
    >
      <Button
        variant="bare"
        aria-label={label}
        aria-pressed={opensMenu ? undefined : isToggledOn}
        aria-haspopup={opensMenu ? 'menu' : undefined}
        aria-expanded={opensMenu ? isMenuOpen : undefined}
        isDisabled={isDisabled}
        onPress={onPress}
        className={css({
          color: isActive
            ? theme.sidebarItemTextSelected
            : theme.sidebarTextSubdued,
          backgroundColor: isActive
            ? theme.sidebarControlBackground
            : 'transparent',
          '&[data-hovered], &[data-focus-visible]': {
            backgroundColor: theme.sidebarControlBackground,
            color: theme.sidebarItemTextSelected,
          },
        })}
        style={{
          width: 24,
          height: 24,
          marginBlock: -spacing.xxs,
          padding: 0,
          borderRadius: radius.sm,
        }}
      >
        <Icon width={12} height={12} style={{ flexShrink: 0 }} />
      </Button>
    </Tooltip>
  );
}
