import { useRef, useState } from 'react';
import { Trans } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { SvgAlertTriangle } from '@actual-app/components/icons/v2';
import { Popover } from '@actual-app/components/popover';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { Tooltip } from '@actual-app/components/tooltip';
import { View } from '@actual-app/components/view';

import { Link } from '#components/common/Link';

import type { TitlebarWarning } from './types';
import { useEncryptionKeyWarning } from './useEncryptionKeyWarning';
import { useSharedArrayBufferWarning } from './useSharedArrayBufferWarning';

// To add a warning, write a hook that returns a `TitlebarWarning` (or `null`)
// and list it here.
function useTitlebarWarnings(): TitlebarWarning[] {
  return [useSharedArrayBufferWarning(), useEncryptionKeyWarning()].filter(
    warning => warning !== null,
  );
}

export function TitlebarWarnings() {
  const warnings = useTitlebarWarnings();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);

  if (warnings.length === 0) {
    return null;
  }

  const count = warnings.length;

  return (
    <>
      {/* Hovering previews the warnings; pressing opens the same list with
          the actions, which a tooltip cannot hold. */}
      <Tooltip
        placement="bottom end"
        content={<WarningList warnings={warnings} />}
        triggerProps={{ isDisabled: isOpen }}
        style={{ ...styles.tooltip, padding: '10px 12px' }}
      >
        <Button
          ref={triggerRef}
          variant="bare"
          style={{ color: theme.warningText }}
          onPress={() => setIsOpen(true)}
        >
          {count === 1 ? (
            <Trans>Warning</Trans>
          ) : (
            <Trans>Warnings ({{ count }})</Trans>
          )}
          <SvgAlertTriangle width={13} style={{ marginLeft: 6 }} />
        </Button>
      </Tooltip>

      <Popover
        triggerRef={triggerRef}
        placement="bottom end"
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        style={{ padding: '10px 12px' }}
      >
        <WarningList
          warnings={warnings}
          showActions
          onAction={() => setIsOpen(false)}
        />
      </Popover>
    </>
  );
}

type WarningListProps = {
  warnings: TitlebarWarning[];
  showActions?: boolean;
  onAction?: () => void;
};

function WarningList({
  warnings,
  showActions = false,
  onAction,
}: WarningListProps) {
  return (
    <View style={{ width: 300, gap: 12, lineHeight: 1.5 }}>
      {warnings.map(({ id, title, description, action }) => (
        <View key={id} style={{ gap: 2 }}>
          <Text style={{ fontWeight: 600, color: theme.warningText }}>
            {title}
          </Text>
          <Text>{description}</Text>
          {showActions && (
            <View style={{ alignItems: 'flex-start', marginTop: 2 }}>
              {'href' in action ? (
                <Link variant="external" to={action.href} onClick={onAction}>
                  {action.label}
                </Link>
              ) : (
                <Link
                  variant="text"
                  style={{ color: theme.pageTextLink }}
                  onClick={() => {
                    onAction?.();
                    action.onPress();
                  }}
                >
                  {action.label}
                </Link>
              )}
            </View>
          )}
        </View>
      ))}
    </View>
  );
}
