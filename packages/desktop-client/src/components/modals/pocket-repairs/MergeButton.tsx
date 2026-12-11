import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { Text } from '@actual-app/components/text';
import { View } from '@actual-app/components/view';
import { send } from '@actual-app/core/platform/client/connection';

/** Merge: retires a duplicate or orphan lane into its effective slot. */
export function MergeButton({
  laneId,
  onDone,
}: {
  laneId: string;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  return (
    <View style={{ gap: 4 }}>
      <Button
        onPress={async () => {
          try {
            await send('budget/pocket-merge', { laneId });
            onDone();
          } catch {
            setError(
              t('This lane has no category to merge into. Choose an owner.'),
            );
          }
        }}
      >
        <Trans>Merge into this slot</Trans>
      </Button>
      {error && <Text role="alert">{error}</Text>}
    </View>
  );
}
