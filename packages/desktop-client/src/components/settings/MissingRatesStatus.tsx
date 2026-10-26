import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { View } from '@actual-app/components/view';
import { send } from '@actual-app/core/platform/client/connection';

import { SettingsRow } from './SettingsRow';

/** Get missing rates fills every missing daily rate of account history. */
export function MissingRatesStatus({
  extraCurrencies,
}: {
  extraCurrencies?: string[];
}) {
  const { t } = useTranslation();
  // A budget can select a provider this version does not have.
  const [unavailable, setUnavailable] = useState(false);

  return (
    <SettingsRow
      title={t('Fetched rates')}
      description={t(
        'Daily rates come from the public exchange-api mirrors on jsDelivr and Cloudflare. They receive the currency codes, the dates and your IP address. No sync server is needed.',
      )}
      control={
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Button
            onPress={async () => {
              const result = await send('exchange-rates/missing-start', {
                reason: 'manual',
                ...(extraCurrencies?.length ? { extraCurrencies } : {}),
              });
              setUnavailable('status' in result);
            }}
          >
            <Trans>Get missing rates</Trans>
          </Button>
        </View>
      }
    >
      {unavailable && (
        <Text style={styles.smallText}>
          <Trans>
            The selected rate provider is not available on this device.
          </Trans>
        </Text>
      )}
    </SettingsRow>
  );
}
