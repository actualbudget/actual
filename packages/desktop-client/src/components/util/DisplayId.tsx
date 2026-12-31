import React from 'react';
import { useTranslation } from 'react-i18next';

import { Text } from '@actual-app/components/text';
import { TextOneLine } from '@actual-app/components/text-one-line';
import { theme } from '@actual-app/components/theme';

import { useAccount } from '#hooks/useAccount';
import { usePayee } from '#hooks/usePayee';

type DisplayIdProps = {
  type: 'accounts' | 'payees';
  id: string;
  noneColor?: string;
};

export function DisplayId({
  type,
  id,
  noneColor = theme.pageTextSubdued,
}: DisplayIdProps) {
  return type === 'accounts' ? (
    <AccountDisplayId id={id} noneColor={noneColor} />
  ) : (
    <PayeeDisplayId id={id} noneColor={noneColor} />
  );
}

type EntityDisplayIdProps = Pick<DisplayIdProps, 'id' | 'noneColor'>;

function AccountDisplayId({ id, noneColor }: EntityDisplayIdProps) {
  const { t } = useTranslation();
  const account = useAccount(id);
  return (
    <Text
      style={account == null ? { color: noneColor } : undefined}
      title={account ? account.name : t('None')}
    >
      {account ? account.name : t('None')}
    </Text>
  );
}

function PayeeDisplayId({ id, noneColor }: EntityDisplayIdProps) {
  const { t } = useTranslation();
  const { data: payee } = usePayee(id);
  return (
    <TextOneLine
      style={payee == null ? { color: noneColor } : undefined}
      title={payee ? payee.name : t('None')}
    >
      {payee ? payee.name : t('None')}
    </TextOneLine>
  );
}
