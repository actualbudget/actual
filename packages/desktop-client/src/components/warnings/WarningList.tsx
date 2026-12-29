import { Button } from '@actual-app/components/button';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';

import { Link } from '#components/common/Link';

import type { TitlebarWarning } from './types';

type WarningListProps = {
  warnings: TitlebarWarning[];
  /**
   * Called when an action is taken. The actions are only shown when this is
   * given: leave it out where they could not be used, like in a tooltip.
   */
  onAction?: () => void;
};

export function WarningList({ warnings, onAction }: WarningListProps) {
  return (
    <View style={{ width: 300, gap: 12, lineHeight: 1.5 }}>
      {warnings.map(({ id, title, description, action }) => (
        <View key={id} style={{ gap: 2 }}>
          <Text style={{ fontWeight: 600, color: theme.warningText }}>
            {title}
          </Text>
          <Text>{description}</Text>
          {onAction && (
            <View style={{ alignItems: 'flex-start', marginTop: 4 }}>
              {'href' in action ? (
                <Link variant="external" to={action.href} onClick={onAction}>
                  {action.label}
                </Link>
              ) : (
                <Button
                  onPress={() => {
                    onAction();
                    action.onPress();
                  }}
                >
                  {action.label}
                </Button>
              )}
            </View>
          )}
        </View>
      ))}
    </View>
  );
}
