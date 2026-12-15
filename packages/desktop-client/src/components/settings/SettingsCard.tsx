import type { ReactNode } from 'react';

import type { CSSProperties } from '@actual-app/components/styles';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';

type SettingsCardProps = {
  id?: string;
  style?: CSSProperties;
  children: ReactNode;
};

/** The bordered surface that holds a group's rows, a hairline between each. */
export function SettingsCard({ id, style, children }: SettingsCardProps) {
  return (
    <View
      id={id}
      style={{
        color: theme.settingsCardText,
        backgroundColor: theme.settingsCardBackground,
        border: `1px solid ${theme.settingsCardBorder}`,
        borderRadius: 6,
        '&& > * + *': {
          borderTop: `1px solid ${theme.settingsCardBorder}`,
        },
        ...style,
      }}
    >
      {children}
    </View>
  );
}
