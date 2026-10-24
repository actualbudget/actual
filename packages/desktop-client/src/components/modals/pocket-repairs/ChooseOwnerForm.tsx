import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { send } from '@actual-app/core/platform/client/connection';

import { ActionForm } from '#components/modals/pocket-actions/ActionForm';
import { SelectField } from '#components/modals/pocket-actions/SelectField';

import { useDestinations } from './useDestinations';

/** Choose owner: gives an unresolved lane a category's slot. */
export function ChooseOwnerForm({
  laneId,
  category,
  onDone,
}: {
  laneId: string;
  category: string;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const destinations = useDestinations();
  const [owner, setOwner] = useState('');
  return (
    <ActionForm
      name={t('Choose owner for {{category}} lane', { category })}
      error={null}
      onSubmit={async () => {
        if (!owner) return;
        await send('budget/pocket-choose-owner', {
          laneId,
          categoryId: owner,
        });
        onDone();
      }}
    >
      <SelectField label={t('Owner')} value={owner} onChange={setOwner}>
        <option value="">
          <Trans>Choose a category</Trans>
        </option>
        {destinations.map(c => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </SelectField>
      <Button type="submit" isDisabled={!owner}>
        <Trans>Choose owner</Trans>
      </Button>
    </ActionForm>
  );
}
