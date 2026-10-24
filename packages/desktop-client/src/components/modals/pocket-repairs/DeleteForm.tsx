import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';

import { ActionForm } from '#components/modals/pocket-actions/ActionForm';
import { SelectField } from '#components/modals/pocket-actions/SelectField';

import { useDestinations } from './useDestinations';

export function DeleteForm({
  name,
  exclude,
  currency,
  onDelete,
  onDone,
}: {
  name: 'slot' | 'base';
  exclude: string;
  currency: string;
  onDelete: (transferId: string) => Promise<unknown>;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const destinations = useDestinations(exclude);
  const [to, setTo] = useState('');
  const [error, setError] = useState<string | null>(null);
  return (
    <ActionForm
      name={
        name === 'slot'
          ? t('Delete {{currency}}', { currency })
          : t('Delete base budget')
      }
      error={error}
      onSubmit={async () => {
        try {
          await onDelete(to);
          onDone();
        } catch {
          setError(
            t('Choose a category to receive this history, then delete again.'),
          );
        }
      }}
    >
      <SelectField label={t('Move its history to')} value={to} onChange={setTo}>
        <option value="">
          <Trans>No category</Trans>
        </option>
        {destinations.map(c => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </SelectField>
      <Button type="submit">
        {name === 'slot' ? (
          <Trans>Delete currency</Trans>
        ) : (
          <Trans>Delete base budget</Trans>
        )}
      </Button>
    </ActionForm>
  );
}
