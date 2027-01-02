import React from 'react';
import { Trans } from 'react-i18next';
import { animated, useTransition } from 'react-spring';

import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';

import { useSelector } from '#redux';

import { AnimatedRefresh } from './AnimatedRefresh';

type BankSyncStatusProps = {
  inline?: boolean;
};

export function BankSyncStatus({ inline = false }: BankSyncStatusProps) {
  const accountsSyncing = useSelector(state => state.account.accountsSyncing);
  const accountsSyncingCount = accountsSyncing.length;
  const count = accountsSyncingCount;

  const transitions = useTransition(
    accountsSyncingCount > 0 ? 'syncing' : null,
    {
      from: { opacity: 0, transform: 'translateY(-100px)' },
      enter: { opacity: 1, transform: 'translateY(0)' },
      leave: { opacity: 0, transform: 'translateY(-100px)' },
    },
  );

  return (
    <View
      style={
        inline
          ? {
              alignItems: 'center',
              maxWidth: '100%',
              pointerEvents: 'none',
            }
          : {
              position: 'absolute',
              // Keep the pill below the status bar / notch (non-zero only in the
              // native mobile app, where the web view covers the whole screen).
              top: 'env(safe-area-inset-top)',
              left: 0,
              right: 0,
              marginTop: 5,
              alignItems: 'center',
              zIndex: 1001,
              pointerEvents: 'none',
            }
      }
    >
      {transitions(
        (style, item) =>
          item && (
            <animated.div
              key={item}
              style={
                inline
                  ? {
                      ...style,
                      maxWidth: '100%',
                      padding: '0 10px',
                      boxSizing: 'border-box',
                    }
                  : style
              }
            >
              <View
                style={{
                  borderRadius: 4,
                  backgroundColor: theme.infoBackground,
                  color: theme.infoText,
                  padding: '5px 13px',
                  flexDirection: 'row',
                  alignItems: 'center',
                  maxWidth: '100%',
                  ...styles.shadow,
                }}
              >
                <View style={{ flexShrink: 0 }}>
                  <AnimatedRefresh
                    animating
                    iconStyle={{ color: theme.infoText }}
                  />
                </View>
                <Text
                  style={{
                    marginLeft: 5,
                    minWidth: 0,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  <Trans count={accountsSyncingCount}>
                    Syncing... {{ count }} accounts remaining
                  </Trans>
                </Text>
              </View>
            </animated.div>
          ),
      )}
    </View>
  );
}
