import { useState } from 'react';
import type { FormEvent } from 'react';
import { Form } from 'react-aria-components';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { FormError } from '@actual-app/components/form-error';
import { InitialFocus } from '@actual-app/components/initial-focus';
import { InlineField } from '@actual-app/components/inline-field';
import { Input } from '@actual-app/components/input';
import { theme } from '@actual-app/components/theme';

import { useCreateAccountGroupMutation } from '#account-groups';
import { useUpdateAccountMutation } from '#accounts';
import {
  Modal,
  ModalButtons,
  ModalCloseButton,
  ModalHeader,
  ModalTitle,
} from '#components/common/Modal';
import { useAccountGroups } from '#hooks/useAccountGroups';
import { collapseModals } from '#modals/modalsSlice';
import type { Modal as ModalType } from '#modals/modalsSlice';
import { useDispatch } from '#redux';

type NewAccountGroupModalProps = NonNullable<
  Extract<ModalType, { name: 'new-account-group' }>['options']
>;

export function NewAccountGroupModal({ accountId }: NewAccountGroupModalProps) {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const { data: groups = [] } = useAccountGroups();
  const createGroup = useCreateAccountGroupMutation();
  const updateAccount = useUpdateAccountMutation();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const validate = (value: string) => {
    const trimmed = value.trim();
    if (trimmed === '') {
      return t('Name is required.');
    }
    if (
      groups.some(group => group.name.toLowerCase() === trimmed.toLowerCase())
    ) {
      return t('A group with this name already exists.');
    }
    return null;
  };

  return (
    <Modal name="new-account-group">
      {({ state }) => {
        const onSubmit = (event: FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          const validationError = validate(name);
          setError(validationError);
          if (validationError != null) {
            return;
          }
          createGroup.mutate(
            { name: name.trim() },
            {
              onSuccess: groupId => {
                if (accountId == null) {
                  state.close();
                  return;
                }
                updateAccount.mutate({
                  account: { id: accountId, account_group_id: groupId },
                });
                dispatch(collapseModals({ rootModalName: 'account-groups' }));
              },
            },
          );
        };

        return (
          <>
            <ModalHeader
              title={<ModalTitle title={t('New account group')} />}
              rightContent={<ModalCloseButton onPress={() => state.close()} />}
            />
            <Form onSubmit={onSubmit}>
              <InlineField label={t('Name')} width="100%">
                <InitialFocus>
                  <Input
                    name="name"
                    value={name}
                    placeholder={t('e.g. Savings, Credit Cards')}
                    onChangeValue={value => {
                      setName(value);
                      if (error != null) {
                        setError(null);
                      }
                    }}
                    style={{ flex: 1 }}
                  />
                </InitialFocus>
              </InlineField>
              {error != null && (
                <FormError style={{ marginLeft: 75, color: theme.warningText }}>
                  {error}
                </FormError>
              )}
              <ModalButtons>
                <Button onPress={() => state.close()}>
                  <Trans>Cancel</Trans>
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  isDisabled={createGroup.isPending}
                  style={{ marginLeft: 10 }}
                >
                  <Trans>Create</Trans>
                </Button>
              </ModalButtons>
            </Form>
          </>
        );
      }}
    </Modal>
  );
}
