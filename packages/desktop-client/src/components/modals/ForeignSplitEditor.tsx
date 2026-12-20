import { useEffect, useState } from 'react';
import { Trans } from 'react-i18next';

import { Text } from '@actual-app/components/text';
import { q } from '@actual-app/core/shared/query';
import type { TransactionEntity } from '@actual-app/core/types/models';

import { SplitForm } from '#components/modals/SplitForm';
import { useAccounts } from '#hooks/useAccounts';
import type { Modal as ModalType } from '#modals/modalsSlice';
import { aqlQuery } from '#queries/aqlQuery';

export type ForeignSplitModalProps = Extract<
  ModalType,
  { name: 'foreign-split' }
>['options'];

/** Loads the stored family for either its modal or mobile page editor. */
export function ForeignSplitEditor({
  id,
  onSaved,
  onClose,
}: ForeignSplitModalProps & { onClose: () => void }) {
  const { data: accounts = [] } = useAccounts();
  const [rows, setRows] = useState<TransactionEntity[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    void aqlQuery(
      q('transactions')
        .filter({ $or: [{ id }, { parent_id: id }] })
        .select('*')
        .options({ splits: 'all' }),
    ).then(({ data }) => {
      if (!cancelled) setRows(data as TransactionEntity[]);
    });
    return () => {
      cancelled = true;
    };
  }, [id]);
  const parent = rows?.find(row => row.id === id);
  const account = accounts.find(a => a.id === parent?.account);
  if (!rows) return null;
  return parent && account?.currency ? (
    <SplitForm
      parent={parent}
      storedChildren={rows.filter(row => row.parent_id === id)}
      account={account}
      onClose={onClose}
      onSaved={onSaved}
    />
  ) : (
    <Text>
      <Trans>This transaction can no longer be split here.</Trans>
    </Text>
  );
}
