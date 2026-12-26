import React, { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { Input } from '@actual-app/components/input';
import { Select } from '@actual-app/components/select';
import type { SelectOption } from '@actual-app/components/select';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { spacing } from '@actual-app/components/tokens';
import { View } from '@actual-app/components/view';
import {
  parsePeaSecurities,
  peaAccountIdPref,
  peaQuotesUrlPref,
  peaSecuritiesPref,
} from '@actual-app/core/shared/pea/config';
import type { PeaConfigErrorCode } from '@actual-app/core/shared/pea/config';
import { useQueryClient } from '@tanstack/react-query';

import { useAccounts } from '#hooks/useAccounts';
import { usePayees } from '#hooks/usePayees';
import { useSyncedPref } from '#hooks/useSyncedPref';
import { saveSyncedPrefs } from '#prefs/prefsSlice';
import { useDispatch } from '#redux';

import {
  emptyPeaDraft,
  peaAccountWarning,
  peaDraftFromSecurity,
  peaPrefsFromDraft,
  validatePeaSettingsDraft,
} from './peaSettings';
import type { PeaSettingsDraft } from './peaSettings';
import { SettingsGroup } from './SettingsGroup';
import { SettingsRow } from './SettingsRow';

// PEA settings section (fork): account choice, payee/ticker/ISIN mapping
// and quotes proxy URL, stored in the three synced preferences defined
// by shared/pea/config. Editing is local with an explicit Save, so an
// invalid mapping is never written; other sections save immediately,
// but a multi-row form needs validation as a whole.

function draftFromPrefs(
  accountId: string | undefined,
  securitiesRaw: string | undefined,
  quotesUrl: string | undefined,
): { draft: PeaSettingsDraft; storedErrors: PeaConfigErrorCode[] } {
  const securities = parsePeaSecurities(securitiesRaw);
  return {
    draft: {
      accountId: accountId ?? '',
      securities: securities.ok
        ? securities.securities.map(peaDraftFromSecurity)
        : [],
      quotesUrl: quotesUrl ?? '',
    },
    storedErrors: securities.ok
      ? []
      : securities.errors.map(error => error.code),
  };
}

export function PeaSettings() {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const queryClient = useQueryClient();
  const { data: accounts = [] } = useAccounts();
  const { data: payees = [] } = usePayees();

  const [accountIdPref] = useSyncedPref(peaAccountIdPref);
  const [securitiesPref] = useSyncedPref(peaSecuritiesPref);
  const [quotesUrlPref] = useSyncedPref(peaQuotesUrlPref);

  const [draft, setDraft] = useState<PeaSettingsDraft>(
    () => draftFromPrefs(accountIdPref, securitiesPref, quotesUrlPref).draft,
  );
  const [storedErrors, setStoredErrors] = useState<PeaConfigErrorCode[]>(
    () =>
      draftFromPrefs(accountIdPref, securitiesPref, quotesUrlPref).storedErrors,
  );
  const [forceDirty, setForceDirty] = useState(false);
  const [savedSnapshot, setSavedSnapshot] = useState(() =>
    JSON.stringify(draft),
  );

  // Follow external preference changes (initial load, sync from another
  // device) as long as the form itself is untouched.
  const prefsKey = JSON.stringify([
    accountIdPref,
    securitiesPref,
    quotesUrlPref,
  ]);
  const [seenPrefsKey, setSeenPrefsKey] = useState(prefsKey);
  if (prefsKey !== seenPrefsKey) {
    setSeenPrefsKey(prefsKey);
    if (JSON.stringify(draft) === savedSnapshot) {
      const stored = draftFromPrefs(
        accountIdPref,
        securitiesPref,
        quotesUrlPref,
      );
      setDraft(stored.draft);
      setStoredErrors(stored.storedErrors);
      setSavedSnapshot(JSON.stringify(stored.draft));
    }
  }

  const { errors, rowErrors } = validatePeaSettingsDraft(draft);
  const isDirty = forceDirty || JSON.stringify(draft) !== savedSnapshot;
  const canSave = isDirty && errors.length === 0;

  const selectedAccount = accounts.find(
    account => account.id === draft.accountId,
  );
  const warning = peaAccountWarning(selectedAccount);

  const accountOptions: SelectOption[] = [
    ['', t('Not configured')],
    ...accounts
      .filter(account => !account.tombstone)
      .map((account): SelectOption => [
        account.id,
        account.closed
          ? t('{{name}} (closed)', { name: account.name })
          : account.name,
      ]),
  ];

  const payeeOptions: SelectOption[] = [
    ['', t('Select a payee')],
    ...payees
      .filter(payee => !payee.tombstone && !payee.transfer_acct)
      .map((payee): SelectOption => [payee.id, payee.name]),
  ];

  function updateDraft(partial: Partial<PeaSettingsDraft>) {
    setDraft(current => ({ ...current, ...partial }));
  }

  function updateRow(
    index: number,
    partial: Partial<PeaSettingsDraft['securities'][number]>,
  ) {
    setDraft(current => ({
      ...current,
      securities: current.securities.map((row, rowIndex) =>
        rowIndex === index ? { ...row, ...partial } : row,
      ),
    }));
  }

  async function onSave() {
    if (!canSave) {
      return;
    }
    await dispatch(saveSyncedPrefs({ prefs: peaPrefsFromDraft(draft) }));
    setSavedSnapshot(JSON.stringify(draft));
    setForceDirty(false);
    setStoredErrors([]);
    await queryClient.invalidateQueries({ queryKey: ['pea'] });
  }

  const quotesUrlError = errors.some(
    error => error.code === 'invalid-quotes-url',
  );

  return (
    <SettingsGroup
      title={t('PEA tracking')}
      description={t(
        'Track a French PEA from a dedicated account: the payee represents the security and tags describe each operation.',
      )}
    >
      <SettingsRow
        title={t('PEA account')}
        description={t(
          'Account holding the PEA operations. An off-budget account is recommended.',
        )}
        control={
          <Select
            aria-label={t('PEA account')}
            options={accountOptions}
            value={draft.accountId}
            onChange={value => updateDraft({ accountId: value })}
          />
        }
      >
        {warning === 'on-budget' && (
          <Text style={{ color: theme.warningText, ...styles.smallText }}>
            <Trans>
              This account is on-budget: PEA operations will affect your budget.
              An off-budget account is recommended, but tracking still works.
            </Trans>
          </Text>
        )}
        {warning === 'closed' && (
          <Text style={{ color: theme.warningText, ...styles.smallText }}>
            <Trans>
              This account is closed: the PEA card will report it as missing
              until an open account is selected.
            </Trans>
          </Text>
        )}
        {draft.accountId !== '' && selectedAccount == null && (
          <Text style={{ color: theme.warningText, ...styles.smallText }}>
            <Trans>
              The configured account no longer exists. Select another account or
              clear the configuration.
            </Trans>
          </Text>
        )}
      </SettingsRow>

      <SettingsRow
        title={t('Securities')}
        description={t(
          'Map each payee to its market ticker (and ISIN when known) so quotes can be fetched.',
        )}
      >
        <View style={{ gap: spacing.sm }}>
          {storedErrors.length > 0 && (
            <View style={{ gap: spacing.xs }}>
              <Text role="alert" style={{ color: theme.errorText }}>
                <Trans>
                  The stored securities mapping is invalid and could not be
                  loaded:
                </Trans>
              </Text>
              {storedErrors.map((code, index) => (
                <Text
                  key={`${code}-${index}`}
                  style={{ color: theme.errorText, ...styles.smallText }}
                >
                  {configErrorLabel(code, t)}
                </Text>
              ))}
              <View style={{ flexDirection: 'row' }}>
                <Button
                  onPress={() => {
                    updateDraft({ securities: [] });
                    setStoredErrors([]);
                    setForceDirty(true);
                  }}
                >
                  <Trans>Start from an empty list</Trans>
                </Button>
              </View>
            </View>
          )}

          {draft.securities.map((row, index) => (
            <View key={index} style={{ gap: spacing.xxs }}>
              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  gap: spacing.sm,
                  alignItems: 'center',
                }}
              >
                <Select
                  aria-label={t('Payee')}
                  options={payeeOptions}
                  value={row.payeeId}
                  onChange={value => updateRow(index, { payeeId: value })}
                />
                <Input
                  aria-label={t('Ticker')}
                  placeholder={t('Ticker, e.g. AAA.PA')}
                  value={row.ticker}
                  onChangeValue={value => updateRow(index, { ticker: value })}
                  style={{ width: 130 }}
                />
                <Input
                  aria-label={t('ISIN (optional)')}
                  placeholder={t('ISIN (optional)')}
                  value={row.isin}
                  onChangeValue={value => updateRow(index, { isin: value })}
                  style={{ width: 150 }}
                />
                <Button
                  onPress={() =>
                    updateDraft({
                      securities: draft.securities.filter(
                        (_, rowIndex) => rowIndex !== index,
                      ),
                    })
                  }
                >
                  <Trans>Remove</Trans>
                </Button>
              </View>
              {(rowErrors[index] ?? []).map((error, errorIndex) => (
                <Text
                  key={`${error.code}-${errorIndex}`}
                  role="alert"
                  style={{ color: theme.errorText, ...styles.smallText }}
                >
                  {configErrorLabel(error.code, t)}
                </Text>
              ))}
            </View>
          ))}

          <View style={{ flexDirection: 'row' }}>
            <Button
              onPress={() =>
                updateDraft({
                  securities: [...draft.securities, emptyPeaDraft()],
                })
              }
            >
              <Trans>Add a security</Trans>
            </Button>
          </View>
        </View>
      </SettingsRow>

      <SettingsRow
        title={t('Quotes proxy URL')}
        description={t(
          'Base URL of your quotes proxy. Only tickers are sent to it. Leave empty to disable quote fetching.',
        )}
        control={
          <Input
            aria-label={t('Quotes proxy URL')}
            placeholder="https://example.com/quotes"
            value={draft.quotesUrl}
            onChangeValue={value => updateDraft({ quotesUrl: value })}
            style={{ width: 260 }}
          />
        }
      >
        {quotesUrlError && (
          <Text role="alert" style={{ color: theme.errorText }}>
            {configErrorLabel('invalid-quotes-url', t)}
          </Text>
        )}
      </SettingsRow>

      <SettingsRow title={t('Recording operations')}>
        <Text
          style={{
            ...styles.smallText,
            lineHeight: 1.5,
            color: theme.settingsCardTextSubdued,
          }}
        >
          <Trans>
            Tag each transaction of the PEA account with its operation:
            #versement and #retrait for external cash movements, #dividende for
            dividends, and #achat / #vente with quantity, price and fees, for
            example "#achat #qte:10 #cours:100.00 #frais:1.99". Buys and
            withdrawals are negative amounts; sales, dividends and deposits are
            positive.
          </Trans>
        </Text>
      </SettingsRow>

      <SettingsRow
        title={t('Save PEA settings')}
        control={
          <Button
            variant="primary"
            isDisabled={!canSave}
            onPress={() => void onSave()}
          >
            <Trans>Save</Trans>
          </Button>
        }
      >
        {isDirty && errors.length > 0 && (
          <Text style={{ color: theme.warningText, ...styles.smallText }}>
            <Trans>Fix the errors above before saving.</Trans>
          </Text>
        )}
      </SettingsRow>
    </SettingsGroup>
  );
}

// Same labels as the PEA card, so a configuration problem reads the
// same in settings and on the dashboard.
function configErrorLabel(
  code: PeaConfigErrorCode,
  t: (key: string) => string,
): string {
  switch (code) {
    case 'invalid-json':
      return t('The securities mapping is not valid JSON.');
    case 'invalid-shape':
      return t('The securities mapping has an unexpected shape.');
    case 'unsupported-version':
      return t('The securities mapping version is not supported.');
    case 'missing-payee-id':
      return t('A security is missing its payee.');
    case 'missing-ticker':
      return t('A security is missing its ticker.');
    case 'invalid-ticker':
      return t('A security has an invalid ticker.');
    case 'invalid-isin':
      return t('A security has an invalid ISIN.');
    case 'duplicate-payee':
      return t('A payee is mapped to several securities.');
    case 'duplicate-ticker':
      return t('A ticker is mapped to several payees.');
    case 'invalid-quotes-url':
      return t('The quotes proxy URL is invalid.');
    default:
      return code;
  }
}
