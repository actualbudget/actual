// @ts-strict-ignore
import { useState } from 'react';
import type { FormEvent } from 'react';
import { Form } from 'react-aria-components';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { FormError } from '@actual-app/components/form-error';
import { useResponsive } from '@actual-app/components/hooks/useResponsive';
import { InitialFocus } from '@actual-app/components/initial-focus';
import { InlineField } from '@actual-app/components/inline-field';
import { Input } from '@actual-app/components/input';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import {
  amountToInteger,
  integerToAmount,
  toRelaxedNumber,
} from '@actual-app/core/shared/util';
import { useQueryClient } from '@tanstack/react-query';

import { accountGroupQueries } from '#account-groups';
import { useCreateAccountMutation } from '#accounts';
import {
  AccountGroupAutocomplete,
  NEW_ACCOUNT_GROUP_ID,
} from '#components/autocomplete/AccountGroupAutocomplete';
import { Link } from '#components/common/Link';
import {
  Modal,
  ModalButtons,
  ModalCloseButton,
  ModalHeader,
  ModalTitle,
} from '#components/common/Modal';
import { CurrencySelect } from '#components/currency/CurrencySelect';
import { Checkbox } from '#components/forms';
import { CalculatorAmountInput } from '#components/mobile/transactions/CalculatorAmountInput';
import { CALCULATOR_KEYBOARD_HEIGHT } from '#components/mobile/transactions/CalculatorKeyboard';
import { validateAccountName } from '#components/util/accountValidation';
import { useAccountGroups } from '#hooks/useAccountGroups';
import { useAccounts } from '#hooks/useAccounts';
import { useFeatureFlag } from '#hooks/useFeatureFlag';
import { useMultiCurrency } from '#hooks/useMultiCurrency';
import { useNavigate } from '#hooks/useNavigate';
import { useSyncServerStatus } from '#hooks/useSyncServerStatus';
import { closeModal } from '#modals/modalsSlice';
import type { Modal as ModalType } from '#modals/modalsSlice';
import { useDispatch } from '#redux';

const PENDING_GROUP_ID = 'pending-new-group';

type CreateLocalAccountModalProps = NonNullable<
  Extract<ModalType, { name: 'add-local-account' }>['options']
>;

export function CreateLocalAccountModal({
  accountGroupId: initialAccountGroupId,
  offBudget: initialOffBudget = false,
}: CreateLocalAccountModalProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const isUsingServer = useSyncServerStatus() !== 'no-server';
  const isAccountGroupsEnabled = useFeatureFlag('newSidebarUI');
  const { data: accounts = [] } = useAccounts();
  const { data: groups = [] } = useAccountGroups();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [offbudget, setOffbudget] = useState(initialOffBudget);
  const [balance, setBalance] = useState('0');
  const { isNarrowWidth } = useResponsive();
  const isCalculatorEnabled =
    useFeatureFlag('mobileCalculator') && isNarrowWidth;
  const [accountGroupId, setAccountGroupId] = useState(
    initialAccountGroupId ?? null,
  );
  const [newGroupName, setNewGroupName] = useState<string | null>(null);
  const groupOptions =
    newGroupName == null
      ? groups
      : [...groups, { id: PENDING_GROUP_ID, name: newGroupName }];
  const { isEnabled: isMultiCurrencyEnabled, defaultCurrencyCode } =
    useMultiCurrency();
  const [currency, setCurrency] = useState<string | null>(null);

  const [nameError, setNameError] = useState(null);
  const [balanceError, setBalanceError] = useState(false);

  const validateBalance = balance => !isNaN(parseFloat(balance));

  const validateAndSetName = (name: string) => {
    const nameError = validateAccountName(name, '', accounts);
    if (nameError) {
      setNameError(nameError);
    } else {
      setName(name);
      setNameError(null);
    }
  };

  const createAccount = useCreateAccountMutation();

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const nameError = validateAccountName(name, '', accounts);

    const balanceError = !validateBalance(balance);
    setBalanceError(balanceError);

    if (!nameError && !balanceError) {
      createAccount.mutate(
        {
          name,
          balance: toRelaxedNumber(balance),
          offBudget: offbudget,
          accountGroupId:
            isAccountGroupsEnabled && accountGroupId !== PENDING_GROUP_ID
              ? accountGroupId
              : null,
          newAccountGroupName:
            isAccountGroupsEnabled && accountGroupId === PENDING_GROUP_ID
              ? (newGroupName ?? undefined)
              : undefined,
          currency: isMultiCurrencyEnabled ? currency : null,
        },
        {
          onSuccess: id => {
            if (accountGroupId === PENDING_GROUP_ID) {
              void queryClient.invalidateQueries({
                queryKey: accountGroupQueries.lists(),
              });
            }
            dispatch(closeModal());
            void navigate('/accounts/' + id);
          },
        },
      );
    }
  };
  return (
    <Modal
      name="add-local-account"
      wrapperProps={{
        // Keeps the whole form, down to its buttons, above the open keypad
        style: isCalculatorEnabled
          ? { paddingBottom: CALCULATOR_KEYBOARD_HEIGHT }
          : undefined,
      }}
    >
      {({ state }) => (
        <>
          <ModalHeader
            title={
              <ModalTitle
                title={
                  isUsingServer ? t('Create Local Account') : t('Add account')
                }
                shrinkOnOverflow
              />
            }
            rightContent={<ModalCloseButton onPress={() => state.close()} />}
          />
          <View>
            {!isUsingServer && (
              <Text
                style={{
                  color: theme.pageTextSubdued,
                  lineHeight: 1.5,
                  marginBottom: 15,
                }}
              >
                <Trans>
                  Once the account is created, you can also{' '}
                  <Link
                    variant="external"
                    linkColor="muted"
                    to="https://actualbudget.org/docs/transactions/importing"
                  >
                    import QIF/OFX/QFX files
                  </Link>{' '}
                  into it.
                </Trans>
              </Text>
            )}
            <Form onSubmit={onSubmit}>
              <InlineField label={t('Name')} width="100%">
                <InitialFocus>
                  <Input
                    name="name"
                    value={name}
                    placeholder={t('e.g. Bank, Savings, Credit Card, Cash')}
                    onChangeValue={setName}
                    onUpdate={value => {
                      const name = value.trim();
                      validateAndSetName(name);
                    }}
                    style={{ flex: 1 }}
                  />
                </InitialFocus>
              </InlineField>
              {nameError && (
                <FormError style={{ marginLeft: 75, color: theme.warningText }}>
                  {nameError}
                </FormError>
              )}

              <View
                style={{
                  width: '100%',
                  flexDirection: 'row',
                  justifyContent: 'flex-end',
                }}
              >
                <View style={{ flexDirection: 'column' }}>
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'flex-end',
                    }}
                  >
                    <Checkbox
                      id="offbudget"
                      name="offbudget"
                      checked={offbudget}
                      onChange={() => setOffbudget(!offbudget)}
                    />
                    <label
                      htmlFor="offbudget"
                      style={{
                        userSelect: 'none',
                        verticalAlign: 'center',
                      }}
                    >
                      <Trans>Off budget</Trans>
                    </label>
                  </View>
                  <div
                    style={{
                      textAlign: 'right',
                      fontSize: '0.7em',
                      color: theme.pageTextLight,
                      marginTop: 3,
                    }}
                  >
                    <Text style={{ display: 'block' }}>
                      <Trans>
                        Off-budget accounts (like investments, loans, or your
                        house) are tracked but not part of your spending budget.
                      </Trans>
                    </Text>
                    <Text style={{ display: 'block' }}>
                      <Trans>
                        This cannot be changed later. See{' '}
                        <Link
                          variant="external"
                          linkColor="muted"
                          to="https://actualbudget.org/docs/accounts/#off-budget-accounts"
                        >
                          Accounts Overview
                        </Link>{' '}
                        for more information.
                      </Trans>
                    </Text>
                  </div>
                </View>
              </View>

              {isAccountGroupsEnabled && (
                <InlineField label={t('Group')} width="100%">
                  <View style={{ flex: 1 }}>
                    <AccountGroupAutocomplete
                      groups={groupOptions}
                      value={accountGroupId}
                      inputProps={{
                        'aria-label': t('Account group'),
                        placeholder: t('None'),
                      }}
                      onSelect={(groupId, rawValue) => {
                        if (
                          groupId === NEW_ACCOUNT_GROUP_ID &&
                          rawValue.trim() !== ''
                        ) {
                          setNewGroupName(rawValue.trim());
                          setAccountGroupId(PENDING_GROUP_ID);
                          return;
                        }
                        if (groupId === PENDING_GROUP_ID) {
                          return;
                        }
                        setNewGroupName(null);
                        setAccountGroupId(
                          groupId && groupId !== NEW_ACCOUNT_GROUP_ID
                            ? groupId
                            : null,
                        );
                      }}
                    />
                  </View>
                </InlineField>
              )}

              {isMultiCurrencyEnabled && (
                <InlineField label={t('Currency')} width="100%">
                  <CurrencySelect
                    value={currency}
                    defaultCurrencyCode={defaultCurrencyCode}
                    onChange={setCurrency}
                    style={{ flex: 1 }}
                  />
                </InlineField>
              )}

              <InlineField label={t('Balance')} width="100%">
                {isCalculatorEnabled ? (
                  <CalculatorAmountInput
                    variant="signed"
                    value={toRelaxedNumber(balance)}
                    // Whole cents with two decimals read the same in every
                    // number format
                    onChange={amount =>
                      setBalance(
                        integerToAmount(amountToInteger(amount)).toFixed(2),
                      )
                    }
                    style={{ flex: 1 }}
                  />
                ) : (
                  <Input
                    name="balance"
                    inputMode="decimal"
                    value={balance}
                    onChangeValue={setBalance}
                    onUpdate={value => {
                      const balance = value.trim();
                      setBalance(balance);
                      if (validateBalance(balance) && balanceError) {
                        setBalanceError(false);
                      }
                    }}
                    style={{ flex: 1 }}
                  />
                )}
              </InlineField>
              {balanceError && (
                <FormError style={{ marginLeft: 75 }}>
                  <Trans>Balance must be a number</Trans>
                </FormError>
              )}

              <ModalButtons>
                <Button onPress={() => state.close()}>
                  {isUsingServer ? <Trans>Back</Trans> : <Trans>Cancel</Trans>}
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  style={{ marginLeft: 10 }}
                >
                  <Trans>Create</Trans>
                </Button>
              </ModalButtons>
            </Form>
          </View>
        </>
      )}
    </Modal>
  );
}
