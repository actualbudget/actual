import { useState } from 'react';
import { Dialog, DialogTrigger } from 'react-aria-components';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { SvgAlertTriangle } from '@actual-app/components/icons/v2';
import { Popover } from '@actual-app/components/popover';
import { styles } from '@actual-app/components/styles';
import { theme } from '@actual-app/components/theme';
import { Tooltip } from '@actual-app/components/tooltip';

import type { TitlebarWarning } from './types';
import { useEncryptionKeyWarning } from './useEncryptionKeyWarning';
import { usePasswordHashWarning } from './usePasswordHashWarning';
import { useStorageWarning } from './useStorageWarning';
import { useSyncHistoryWarning } from './useSyncHistoryWarning';
import { WarningList } from './WarningList';

// To add a warning, write a hook that returns a `TitlebarWarning` (or `null`)
// and list it here.
function useTitlebarWarnings(): TitlebarWarning[] {
  return [
    useStorageWarning(),
    useEncryptionKeyWarning(),
    usePasswordHashWarning(),
    useSyncHistoryWarning(),
  ].filter(warning => warning !== null);
}

export function TitlebarWarnings() {
  const warnings = useTitlebarWarnings();
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);

  if (warnings.length === 0) {
    return null;
  }

  const count = warnings.length;

  return (
    // The trigger wires the button to the popover, so neither needs a ref
    <DialogTrigger isOpen={isOpen} onOpenChange={setIsOpen}>
      {/* Hovering previews the warnings; pressing opens the same list with
          the actions, which a tooltip cannot hold. */}
      <Tooltip
        placement="bottom end"
        content={<WarningList warnings={warnings} />}
        triggerProps={{ isDisabled: isOpen }}
        style={{ ...styles.tooltip, padding: '10px 12px' }}
      >
        <Button variant="bare" style={{ color: theme.warningText }}>
          {count === 1 ? (
            <Trans>Warning</Trans>
          ) : (
            <Trans>Warnings ({{ count }})</Trans>
          )}
          <SvgAlertTriangle width={13} style={{ marginLeft: 6 }} />
        </Button>
      </Tooltip>

      <Popover placement="bottom end" style={{ padding: '10px 12px' }}>
        <Dialog aria-label={t('Warnings')} style={{ outline: 'none' }}>
          <WarningList warnings={warnings} onAction={() => setIsOpen(false)} />
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}
