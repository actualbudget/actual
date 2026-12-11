import { useEffect, useState } from 'react';
import { Trans } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { Text } from '@actual-app/components/text';
import { View } from '@actual-app/components/view';

import {
  ExchangeEditForm,
  getFamily,
} from '#components/transactions/ExchangeEditForm';
import type {
  ExchangeEditProps,
  Family,
} from '#components/transactions/ExchangeEditForm';
import { fieldGroup } from '#components/transactions/ExchangePanelInner';
import { useAccounts } from '#hooks/useAccounts';

/**
 * Edits a stored exchange transfer as it is stored now: this register's
 * amount next to the other account's side, in the same
 * panel that enters a new exchange.
 */
export function ExchangeEdit({
  id,
  metadataKey,
  onSaved,
  onDone,
}: ExchangeEditProps) {
  const { data: accounts = [] } = useAccounts();
  const [family, setFamily] = useState<Family | 'loading' | 'unavailable'>(
    'loading',
  );
  const [isRefreshing, setIsRefreshing] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setIsRefreshing(true);
    void getFamily(id).then(result => {
      if (!cancelled) {
        setFamily(result.status === 'ok' ? result : 'unavailable');
        setIsRefreshing(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [id, metadataKey]);

  if (family === 'loading') return null;
  const byId = (accountId: string) => accounts.find(a => a.id === accountId);
  const source = family === 'unavailable' ? null : byId(family.sourceAccount);
  const destination =
    family === 'unavailable' ? null : byId(family.destinationAccount);
  if (family === 'unavailable' || !source || !destination) {
    return (
      <View style={{ ...fieldGroup, padding: '6px 20px 0' }}>
        <Text>
          <Trans>This transfer can no longer be edited here.</Trans>
        </Text>
        <View style={{ flex: 1 }} />
        <Button onPress={onDone}>
          <Trans>Close</Trans>
        </Button>
      </View>
    );
  }
  const [register, other] =
    family.selectedSide === 'source'
      ? [source, destination]
      : [destination, source];
  return (
    <ExchangeEditForm
      id={id}
      family={family}
      isRefreshing={isRefreshing}
      register={register}
      other={other}
      onSaved={onSaved}
      onDone={onDone}
    />
  );
}
