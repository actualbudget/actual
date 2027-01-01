import { useEffect, useRef } from 'react';

import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';

import { HEADER_HEIGHT } from '#components/Page';
import type { SideInset } from '#hooks/useSideInset';
import { useStatusBarContrast } from '#hooks/useStatusBarContrast';
import { setNotificationInset } from '#notifications/notificationsSlice';
import { useDispatch } from '#redux';
import { STATUS_AREA_BELOW_HEADER } from '#util/safeArea';

import { NavTab, useNavTabs } from './MobileNavTabs';

const NOTIFICATION_GAP = 13;
const MAX_TAB_HEIGHT = 90;

/**
 * The mobile navigation for devices with their status area in a top corner
 * (the iPhone Duo). It fills that side of the screen, with the clock on top.
 */
export function MobileSideNav({ side, width }: SideInset) {
  const dispatch = useDispatch();
  const navTabs = useNavTabs();
  const ref = useRef<HTMLDivElement>(null);

  useStatusBarContrast(ref);

  useEffect(() => {
    dispatch(
      setNotificationInset({ inset: { [side]: width + NOTIFICATION_GAP } }),
    );

    return () => {
      dispatch(setNotificationInset(null));
    };
  }, [dispatch, side, width]);

  return (
    <View
      ref={ref}
      role="navigation"
      data-navbar-state="side"
      style={{
        position: 'fixed',
        top: 0,
        bottom: 0,
        [side]: 0,
        width,
        zIndex: 100,
        paddingTop: `calc(${HEADER_HEIGHT + STATUS_AREA_BELOW_HEADER}px + env(safe-area-inset-top))`,
        backgroundColor: theme.mobileNavBackground,
        [side === 'left' ? 'borderRight' : 'borderLeft']:
          `1px solid ${theme.menuBorder}`,
      }}
    >
      <View
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          paddingBottom: 'env(safe-area-inset-bottom)',
        }}
      >
        {navTabs.map(tab => (
          <NavTab
            key={tab.path}
            style={{
              flex: '1 0 auto',
              justifyContent: 'center',
              minHeight: 50,
              maxHeight: MAX_TAB_HEIGHT,
              fontSize: 12,
            }}
            {...tab}
          />
        ))}
      </View>
    </View>
  );
}
