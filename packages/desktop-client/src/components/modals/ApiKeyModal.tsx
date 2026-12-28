import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { Input } from '@actual-app/components/input';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { spacing } from '@actual-app/components/tokens';
import { View } from '@actual-app/components/view';
import { sendCatch } from '@actual-app/core/platform/client/connection';

import { Modal, ModalCloseButton, ModalHeader } from '#components/common/Modal';
import { LabeledCheckbox } from '#components/forms/LabeledCheckbox';
import type { Modal as ModalType } from '#modals/modalsSlice';
import { toError } from '#util/error';

type ApiKeyModalProps = Extract<ModalType, { name: 'api-key' }>['options'];

export function ApiKeyModal({ fileId, apiKey, onChange }: ApiKeyModalProps) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [sharedBankSync, setSharedBankSync] = useState(false);
  const [secret, setSecret] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(close: () => void) {
    setBusy(true);
    setError('');
    try {
      if (apiKey) {
        const result = await sendCatch('api-keys-revoke', { id: apiKey.id });
        if (result.error) throw toError(result.error);
        close();
      } else {
        const result = await sendCatch('api-keys-create', {
          fileIds: [fileId],
          name: name.trim(),
          permissions: sharedBankSync ? ['bank-sync-global'] : [],
        });
        if (result.error) throw toError(result.error);
        setSecret(result.data.key);
      }
      onChange();
    } catch {
      setError(
        apiKey
          ? t('Could not revoke the API key. Please try again.')
          : t('Could not create the API key. Please try again.'),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      name="api-key"
      ariaLabelledBy="api-key-modal-title"
      containerProps={{ style: { width: 600 } }}
    >
      {({ state }) => (
        <>
          <ModalHeader
            title={
              <span id="api-key-modal-title">
                {apiKey ? t('Revoke API key') : t('Add API key')}
              </span>
            }
            rightContent={<ModalCloseButton onPress={() => state.close()} />}
          />
          <form
            onSubmit={event => {
              event.preventDefault();
              if (!busy && !secret && (apiKey || name.trim())) {
                void submit(() => state.close());
              }
            }}
          >
            <View style={{ gap: spacing.md }}>
              {secret ? (
                <>
                  <label htmlFor="new-api-key">
                    <Trans>
                      Make sure to copy this token now. You won't be able to see
                      it again.
                    </Trans>
                  </label>
                  <Input
                    key="secret"
                    id="new-api-key"
                    autoFocus
                    value={secret}
                    readOnly
                    onFocus={event => event.target.select()}
                    style={{ width: '100%' }}
                  />
                </>
              ) : apiKey ? (
                <Text style={{ overflowWrap: 'anywhere' }}>
                  <Trans>
                    Are you sure you want to revoke "{{ name: apiKey.name }}"?
                    Any integrations using it will stop working, but previously
                    downloaded data will not be deleted.
                  </Trans>
                </Text>
              ) : (
                <>
                  <label htmlFor="api-key-name">
                    <Trans>Key name</Trans>
                  </label>
                  <Input
                    id="api-key-name"
                    autoFocus
                    value={name}
                    maxLength={100}
                    required
                    onChange={event => setName(event.target.value)}
                    placeholder={t('e.g. Transaction importer')}
                  />
                  <View style={{ gap: spacing.xs }}>
                    <LabeledCheckbox
                      id="shared-bank-sync"
                      checked={sharedBankSync}
                      onChange={event =>
                        setSharedBankSync(event.target.checked)
                      }
                    >
                      <Trans>Allow bank sync using shared connections</Trans>
                    </LabeledCheckbox>
                    <Text style={{ color: theme.pageTextLight }}>
                      <Trans>
                        Allows access to all accounts available through the
                        server's shared bank connections, including accounts
                        outside this budget.
                      </Trans>
                    </Text>
                  </View>
                </>
              )}
              {error && (
                <Text role="alert" style={{ color: theme.errorText }}>
                  {error}
                </Text>
              )}
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'flex-end',
                  gap: spacing.sm,
                }}
              >
                {secret ? (
                  <Button onPress={() => state.close()}>
                    <Trans>Done</Trans>
                  </Button>
                ) : (
                  <>
                    <Button
                      autoFocus={!!apiKey}
                      isDisabled={busy}
                      onPress={() => state.close()}
                    >
                      <Trans>Cancel</Trans>
                    </Button>
                    <Button
                      variant="primary"
                      style={
                        apiKey
                          ? // oxlint-disable-next-line actual/theme-token-roles
                            { border: 0, backgroundColor: theme.errorText }
                          : undefined
                      }
                      type="submit"
                      isDisabled={busy || (!apiKey && !name.trim())}
                    >
                      {apiKey ? t('Revoke key') : t('Create key')}
                    </Button>
                  </>
                )}
              </View>
            </View>
          </form>
        </>
      )}
    </Modal>
  );
}
