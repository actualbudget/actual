import type { ReactElement } from 'react';

import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { spacing } from '@actual-app/components/tokens';
import { Tooltip } from '@actual-app/components/tooltip';
import { View } from '@actual-app/components/view';
import type { AccountEntity } from '@actual-app/core/types/models';

import { Notes } from '#components/Notes';
import { useIsTestEnv } from '#hooks/useIsTestEnv';
import { useNotes } from '#hooks/useNotes';
import { isTouchDevice } from '#util/isTouchDevice';

type AccountHoverCardProps = {
  account: AccountEntity;
  isDisabled: boolean;
  children: ReactElement;
};

export function AccountHoverCard({
  account,
  isDisabled,
  children,
}: AccountHoverCardProps) {
  const isTestEnv = useIsTestEnv();
  const accountNote = useNotes(`account-${account.id}`);

  if (isTouchDevice() || isTestEnv) {
    return children;
  }

  return (
    <Tooltip
      content={
        <View
          style={{ padding: spacing.md }}
          onClick={e => e.stopPropagation()}
          onAuxClick={e => e.stopPropagation()}
          onDragStart={e => e.stopPropagation()}
        >
          <Text style={{ fontWeight: 'bold' }}>{account.name}</Text>
          {accountNote && (
            <Notes
              getStyle={() => ({
                borderTop: `1px solid ${theme.tooltipBorder}`,
                padding: 0,
                paddingTop: spacing.sm,
                marginTop: spacing.sm,
              })}
              notes={accountNote}
            />
          )}
        </View>
      }
      style={{ ...styles.tooltip, borderRadius: '0px 5px 5px 0px' }}
      placement="right top"
      triggerProps={{
        delay: 1000,
        closeDelay: 250,
        isDisabled,
      }}
    >
      {children}
    </Tooltip>
  );
}
