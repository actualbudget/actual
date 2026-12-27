import type { ReactNode } from 'react';

import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';

type SettingsCardProps = {
  children: ReactNode;
};

/** The bordered surface that holds a group's rows, a hairline between each. */
export function SettingsCard({ children }: SettingsCardProps) {
  return (
    <View
      style={{
        color: theme.settingsCardText,
        backgroundColor: theme.settingsCardBackground,
        border: `1px solid ${theme.settingsCardBorder}`,
        borderRadius: 6,
        '&& > * + *': {
          borderTop: `1px solid ${theme.settingsCardBorder}`,
        },
      }}
    >
      {children}
    </View>
  );
}
