import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { FormError } from '@actual-app/components/form-error';
import { Input } from '@actual-app/components/input';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { spacing } from '@actual-app/components/tokens';
import { View } from '@actual-app/components/view';

import { Link } from '#components/common/Link';
import { Checkbox, FormLabel } from '#components/forms';
import { LabeledCheckbox } from '#components/forms/LabeledCheckbox';
import { SettingsRow } from '#components/settings/SettingsRow';

type EncryptionOptionProps = {
  isEnabled: boolean;
  password: string;
  passwordError: string | null;
  // Why the server cannot take an encrypted budget right now, once a budget
  // was asked for and refused on that account
  serverError: string | null;
  // What the page last heard of the server
  isServerOffline: boolean;
  onIsEnabledChange: (isEnabled: boolean) => void;
  onPasswordChange: (password: string) => void;
};

/** Whether the new budget is encrypted end-to-end, and with which password. */
export function EncryptionOption({
  isEnabled,
  password,
  passwordError,
  serverError,
  isServerOffline,
  onIsEnabledChange,
  onPasswordChange,
}: EncryptionOptionProps) {
  const { t } = useTranslation();
  const [isPasswordShown, setIsPasswordShown] = useState(false);

  // Missing over an unencrypted connection to a remote server
  const hasCryptoApi = Boolean(window.crypto && crypto.subtle);

  const noteStyle = {
    ...styles.smallText,
    lineHeight: 1.5,
    color: theme.settingsCardTextSubdued,
  };

  return (
    <SettingsRow
      htmlFor="new-budget-encryption"
      title={t('End-to-end encryption')}
      description={
        <>
          <Trans>
            Encrypt the budget with a password that only you have. The new
            budget is uploaded empty first, and everything after that is
            encrypted before it is sent to the server.
          </Trans>{' '}
          <Link
            variant="external"
            to="https://actualbudget.org/docs/getting-started/sync/#end-to-end-encryption"
            linkColor="purple"
          >
            <Trans>Learn more</Trans>
          </Link>
        </>
      }
      control={
        <Checkbox
          id="new-budget-encryption"
          checked={isEnabled && hasCryptoApi}
          disabled={!hasCryptoApi}
          aria-describedby={
            serverError ? 'new-budget-encryption-server-error' : undefined
          }
          onChange={event => onIsEnabledChange(event.currentTarget.checked)}
          style={{ marginRight: 0 }}
        />
      }
    >
      {!hasCryptoApi && (
        <Text style={noteStyle}>
          <Trans>
            Encryption needs a secure connection. Enable HTTPS on your server to
            use it.
          </Trans>{' '}
          <Link
            variant="external"
            to="https://actualbudget.org/docs/config/https"
            linkColor="purple"
          >
            <Trans>Learn more</Trans>
          </Link>
        </Text>
      )}
      {serverError && (
        <View id="new-budget-encryption-server-error" role="alert">
          <FormError style={{ color: theme.errorText }}>
            {serverError}
          </FormError>
        </View>
      )}
      {!serverError && isEnabled && isServerOffline && (
        // Said ahead of the refusal, to whoever reads before pressing
        <Text style={{ ...noteStyle, color: theme.warningText }}>
          <Trans>
            The server cannot be reached right now. An encrypted budget cannot
            be created until it is back.
          </Trans>
        </Text>
      )}
      {isEnabled && hasCryptoApi && (
        <View style={{ gap: spacing.sm }}>
          <View>
            <FormLabel
              title={t('Encryption password')}
              htmlFor="new-budget-encryption-password"
            />
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: `${spacing.xs}px ${spacing.md}px`,
              }}
            >
              <Input
                id="new-budget-encryption-password"
                type={isPasswordShown ? 'text' : 'password'}
                autoComplete="new-password"
                value={password}
                aria-required="true"
                aria-invalid={passwordError ? 'true' : undefined}
                aria-describedby={
                  passwordError
                    ? 'new-budget-encryption-error new-budget-encryption-note'
                    : 'new-budget-encryption-note'
                }
                onChangeValue={onPasswordChange}
                style={{ flex: '1 1 200px' }}
              />
              <LabeledCheckbox
                id="new-budget-encryption-show-password"
                checked={isPasswordShown}
                onChange={event =>
                  setIsPasswordShown(event.currentTarget.checked)
                }
                style={{ flex: '0 0 auto' }}
              >
                <Trans>Show password</Trans>
              </LabeledCheckbox>
            </View>
          </View>
          {passwordError && (
            <View id="new-budget-encryption-error" role="alert">
              <FormError style={{ color: theme.errorText }}>
                {passwordError}
              </FormError>
            </View>
          )}
          <Text id="new-budget-encryption-note" style={noteStyle}>
            <Trans>
              If you forget this password and have no local copy of the budget,
              it cannot be recovered. Use a different password from the one you
              log in to the server with.
            </Trans>
          </Text>
        </View>
      )}
    </SettingsRow>
  );
}
