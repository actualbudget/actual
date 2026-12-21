// @ts-strict-ignore
import React from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { useResponsive } from '@actual-app/components/hooks/useResponsive';
import { InitialFocus } from '@actual-app/components/initial-focus';
import { Input } from '@actual-app/components/input';
import type { Menu } from '@actual-app/components/menu';
import { Select } from '@actual-app/components/select';
import { SpaceBetween } from '@actual-app/components/space-between';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import * as monthUtils from '@actual-app/core/shared/months';
import {
  isScheduleCategoryEditable,
  UPCOMING_LENGTH_PRESET_OPTIONS,
} from '@actual-app/core/shared/schedules';
import type {
  RecurConfig,
  ScheduleEntity,
  TransactionEntity,
} from '@actual-app/core/types/models';

import { Checkbox, FormField, FormLabel } from '#components/forms';
import { OpSelect } from '#components/rules/RuleEditor';
import { CustomUpcomingLength } from '#components/schedules/CustomUpcomingLength';
import { ScheduleCalculatorAmountInput } from '#components/schedules/ScheduleCalculatorAmountInput';
import { DateSelect } from '#components/select/DateSelect';
import { RecurringSchedulePicker } from '#components/select/RecurringSchedulePicker';
import { SelectedItemsButton } from '#components/table';
import { SimpleTransactionsTable } from '#components/transactions/SimpleTransactionsTable';
import { AmountInput, BetweenAmountInput } from '#components/util/AmountInput';
import { GenericInput } from '#components/util/GenericInput';
import { useDateFormat } from '#hooks/useDateFormat';
import { useFeatureFlag } from '#hooks/useFeatureFlag';
import { useLocale } from '#hooks/useLocale';
import { SelectedProvider } from '#hooks/useSelected';
import type { Actions } from '#hooks/useSelected';

export type ScheduleFormFields = {
  payee: null | string;
  account: null | string;
  amount: null | number | { num1: number; num2: number };
  amountOp: null | string;
  date: null | string | RecurConfig;
  // Set on transactions from the schedule; not used to match them
  category: null | string;
  posts_transaction: boolean;
  custom_upcoming_length: null | string;
  name: null | string;
};

export type ScheduleEditFormDispatch =
  | {
      type: 'set-field';
      field: 'name' | 'account' | 'payee';
      value: string;
    }
  | {
      type: 'set-field';
      field: 'category';
      value: string | null;
    }
  | {
      type: 'set-field';
      field: 'amountOp';
      value: 'is' | 'isbetween' | 'isapprox';
    }
  | {
      type: 'set-field';
      field: 'amount';
      value: number | { num1: number; num2: number };
    }
  | {
      type: 'set-field';
      field: 'date';
      value: string | RecurConfig;
    }
  | {
      type: 'set-field';
      field: 'posts_transaction';
      value: boolean;
    }
  | {
      type: 'set-field';
      field: 'custom_upcoming_length';
      value: string | null;
    }
  | {
      type: 'set-repeats';
      repeats: boolean;
    };

type ScheduleEditFormProps = {
  fields: ScheduleFormFields;
  dispatch: (action: ScheduleEditFormDispatch) => void;
  upcomingDates: null | string[];
  repeats: boolean;
  schedule: Partial<ScheduleEntity>;
  adding: boolean;
  isCustom: boolean;
  onEditRule: (ruleId: string) => void;
  transactions: TransactionEntity[];
  transactionsMode: 'matched' | 'linked';
  error: null | string;
  selectedInst: { items: Set<string>; dispatch: (action: Actions) => void };
  onSwitchTransactions: (mode: 'linked' | 'matched') => void;
  onLinkTransactions: (ids: string[], scheduleId?: string) => Promise<void>;
  onUnlinkTransactions: (ids: string[]) => Promise<void>;
};

export function ScheduleEditForm({
  fields,
  dispatch,
  upcomingDates,
  repeats,
  schedule,
  adding,
  isCustom,
  onEditRule,
  transactions,
  transactionsMode,
  error,
  selectedInst,
  onSwitchTransactions,
  onLinkTransactions,
  onUnlinkTransactions,
}: ScheduleEditFormProps) {
  const locale = useLocale();
  const { t } = useTranslation();
  const dateFormat = useDateFormat() || 'MM/dd/yyyy';
  const { isNarrowWidth } = useResponsive();
  const mobileCalculatorEnabled = useFeatureFlag('mobileCalculator');
  // Splits and rules that set the category more than once are edited with
  // "Edit as rule" instead
  const canSetCategory = isScheduleCategoryEditable(schedule._actions);
  // On desktop the autocompletes only read their value when they mount, so
  // remount them when the schedule is reloaded (after "Edit as rule") to show
  // what the rule now sets. Typing in the form does not change this key.
  const reloadKey = JSON.stringify([schedule._conditions, schedule._actions]);

  return (
    <>
      <View
        style={{
          display: 'block',
          overflow: 'auto',
          padding: 10,
          // The dialog sizes to its content; keep the width it had when the
          // upcoming length and auto-add help texts shared a row
          minWidth: isNarrowWidth ? undefined : '53rem',
        }}
      >
        <SpaceBetween style={{ marginTop: 10 }}>
          <FormField style={{ flex: 1 }}>
            <FormLabel title={t('Schedule Name')} htmlFor="name-field" />
            <InitialFocus>
              <Input
                id="name-field"
                value={fields.name}
                placeholder={t('nothing')}
                onChangeValue={e => {
                  dispatch({ type: 'set-field', field: 'name', value: e });
                }}
              />
            </InitialFocus>
          </FormField>
        </SpaceBetween>
        <SpaceBetween
          style={{
            marginTop: 20,
            display: isNarrowWidth ? 'grid' : 'flex',
            gridTemplateColumns: '1fr 1fr',
          }}
        >
          <FormField style={{ flex: 1 }}>
            <FormLabel
              title={t('Payee')}
              id="payee-label"
              htmlFor="payee-field"
            />
            <GenericInput
              key={reloadKey}
              type="id"
              field="payee"
              inputId="payee-field"
              value={fields.payee || ''}
              onChange={id =>
                dispatch({ type: 'set-field', field: 'payee', value: id })
              }
            />
          </FormField>

          <FormField style={{ flex: 1 }}>
            <FormLabel
              title={t('Account')}
              id="account-label"
              htmlFor="account-field"
            />
            <GenericInput
              key={reloadKey}
              type="id"
              field="account"
              inputId="account-field"
              value={fields.account || ''}
              onChange={id =>
                dispatch({ type: 'set-field', field: 'account', value: id })
              }
            />
          </FormField>

          <FormField style={{ flex: 1, gridColumn: '1 / -1' }}>
            <SpaceBetween style={{ marginBottom: 3, alignItems: 'center' }}>
              <FormLabel
                title={t('Amount')}
                htmlFor="amount-field"
                style={{ margin: 0, flex: 1 }}
              />
              <OpSelect
                ops={['isapprox', 'is', 'isbetween']}
                value={fields.amountOp as 'isapprox' | 'is' | 'isbetween'}
                formatOp={op => {
                  switch (op) {
                    case 'is':
                      return t('is exactly');
                    case 'isapprox':
                      return t('is approximately');
                    case 'isbetween':
                      return t('is between');
                    default:
                      throw new Error('Invalid op for select: ' + op);
                  }
                }}
                style={{
                  padding: '0 10px',
                  color: theme.pageTextLight,
                  fontSize: 12,
                }}
                onChange={(_, op) =>
                  dispatch({
                    type: 'set-field',
                    field: 'amountOp',
                    value: op,
                  })
                }
              />
            </SpaceBetween>
            {isNarrowWidth && mobileCalculatorEnabled ? (
              <ScheduleCalculatorAmountInput
                id="amount-field"
                amount={fields.amount}
                onChange={value =>
                  dispatch({ type: 'set-field', field: 'amount', value })
                }
              />
            ) : fields.amountOp === 'isbetween' ? (
              <BetweenAmountInput
                // @ts-expect-error fix me
                defaultValue={fields.amount}
                onChange={value =>
                  dispatch({
                    type: 'set-field',
                    field: 'amount',
                    value,
                  })
                }
              />
            ) : (
              <AmountInput
                id="amount-field"
                // @ts-expect-error fix me
                value={fields.amount}
                onUpdate={value =>
                  dispatch({
                    type: 'set-field',
                    field: 'amount',
                    value,
                  })
                }
              />
            )}
          </FormField>
        </SpaceBetween>

        <SpaceBetween
          style={{
            marginTop: 20,
            alignItems: 'flex-start',
            // Too narrow for two columns on a phone: stack them
            display: isNarrowWidth ? 'grid' : 'flex',
            gridTemplateColumns: '1fr',
          }}
        >
          <View style={{ flex: 1 }}>
            <SpaceBetween
              style={{
                marginBottom: 3,
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <FormLabel title={t('Date')} style={{ margin: 0 }} />
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  userSelect: 'none',
                }}
              >
                <Checkbox
                  id="form_repeats"
                  checked={repeats}
                  onChange={e => {
                    dispatch({
                      type: 'set-repeats',
                      repeats: e.target.checked,
                    });
                  }}
                />
                <label htmlFor="form_repeats" style={{ userSelect: 'none' }}>
                  <Trans>Repeats</Trans>
                </label>
              </View>
            </SpaceBetween>
            {repeats ? (
              <RecurringSchedulePicker
                // @ts-expect-error fix me
                value={fields.date}
                onChange={value =>
                  dispatch({ type: 'set-field', field: 'date', value })
                }
              />
            ) : (
              <DateSelect
                // @ts-expect-error fix me
                value={fields.date}
                onSelect={date =>
                  dispatch({ type: 'set-field', field: 'date', value: date })
                }
                dateFormat={dateFormat}
              />
            )}

            {upcomingDates && (
              <View style={{ fontSize: 13, marginTop: 20 }}>
                <Text style={{ color: theme.pageTextLight, fontWeight: 600 }}>
                  <Trans>Upcoming dates</Trans>
                </Text>
                <SpaceBetween
                  direction="vertical"
                  gap={5}
                  style={{
                    marginTop: 10,
                    color: theme.pageTextLight,
                    alignItems: 'flex-start',
                  }}
                >
                  {upcomingDates.map(date => (
                    <View key={date}>
                      {monthUtils.format(date, `${dateFormat} EEEE`, locale)}
                    </View>
                  ))}
                </SpaceBetween>
              </View>
            )}
          </View>

          <View style={{ flex: 1 }}>
            <FormField>
              <FormLabel
                title={t('Upcoming length')}
                htmlFor="upcoming-length-field"
              />
              {(() => {
                const isPreset =
                  fields.custom_upcoming_length != null &&
                  UPCOMING_LENGTH_PRESET_OPTIONS.some(
                    o => o.value === fields.custom_upcoming_length,
                  );
                const isCustomValue =
                  fields.custom_upcoming_length != null && !isPreset;
                const isValidCustomFormat =
                  fields.custom_upcoming_length != null &&
                  /^[1-9]\d*-(day|week|month|year)$/.test(
                    fields.custom_upcoming_length,
                  );
                const safeCustomValue =
                  isCustomValue && isValidCustomFormat
                    ? fields.custom_upcoming_length
                    : '1-day';

                const options: Array<
                  readonly [string, string] | typeof Menu.line
                > = [
                  ['', t('Use global default')] as [string, string],
                  ...UPCOMING_LENGTH_PRESET_OPTIONS.map(
                    o => [o.value, t(o.labelKey)] as [string, string],
                  ),
                  ['custom', t('Custom length')] as [string, string],
                ];

                return (
                  <>
                    <Select
                      id="upcoming-length-field"
                      options={options}
                      value={
                        fields.custom_upcoming_length == null
                          ? ''
                          : isPreset
                            ? fields.custom_upcoming_length
                            : 'custom'
                      }
                      onChange={value => {
                        dispatch({
                          type: 'set-field',
                          field: 'custom_upcoming_length',
                          value:
                            value === ''
                              ? null
                              : value === 'custom'
                                ? '1-day'
                                : value,
                        });
                      }}
                    />
                    {isCustomValue && (
                      <CustomUpcomingLength
                        tempValue={safeCustomValue}
                        onChange={value => {
                          dispatch({
                            type: 'set-field',
                            field: 'custom_upcoming_length',
                            value,
                          });
                        }}
                      />
                    )}
                  </>
                );
              })()}
              <Text
                size="small"
                style={{ color: theme.pageTextLight, marginTop: 3 }}
              >
                <Trans>
                  How far in advance this schedule appears as upcoming
                </Trans>
              </Text>
            </FormField>
            <FormField style={{ marginTop: 15 }}>
              <FormLabel
                title={t('Set category')}
                id="category-label"
                htmlFor="category-field"
              />
              {canSetCategory ? (
                <GenericInput
                  key={reloadKey}
                  type="id"
                  field="category"
                  inputId="category-field"
                  value={fields.category || ''}
                  onChange={id =>
                    dispatch({
                      type: 'set-field',
                      field: 'category',
                      value: id || null,
                    })
                  }
                />
              ) : !adding && schedule.rule ? (
                // The rule sets the category in ways this field cannot show,
                // so point to the rule editor where it is set
                <Button
                  id="category-field"
                  onPress={() => onEditRule(schedule.rule)}
                  style={{ justifyContent: 'flex-start' }}
                >
                  <Trans>(see rules)</Trans>
                </Button>
              ) : (
                <Input id="category-field" value={t('(see rules)')} disabled />
              )}
            </FormField>
            <FormField style={{ marginTop: 15 }}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  userSelect: 'none',
                  minHeight: 28,
                }}
              >
                <Checkbox
                  id="form_posts_transaction"
                  checked={fields.posts_transaction}
                  onChange={e => {
                    dispatch({
                      type: 'set-field',
                      field: 'posts_transaction',
                      value: e.target.checked,
                    });
                  }}
                />
                <label
                  htmlFor="form_posts_transaction"
                  style={{ userSelect: 'none' }}
                >
                  <Trans>Automatically add transaction</Trans>
                </label>
              </View>
              <Text
                size="small"
                style={{ color: theme.pageTextLight, marginTop: 3 }}
              >
                <Trans>
                  Automatically create transactions in the specified account
                </Trans>
              </Text>
            </FormField>
          </View>
        </SpaceBetween>

        <SpaceBetween
          gap={5}
          direction="vertical"
          align="end"
          style={{ marginTop: 10 }}
        >
          {!adding && schedule.rule && (
            <SpaceBetween style={{ marginTop: 10, alignItems: 'center' }}>
              {isCustom && (
                <Text
                  size="medium"
                  style={{
                    color: theme.pageTextLight,
                    textAlign: 'right',
                    width: 350,
                  }}
                >
                  <Trans>This schedule has custom conditions and actions</Trans>
                </Text>
              )}
              <Button onPress={() => onEditRule(schedule.rule)}>
                <Trans>Edit as rule</Trans>
              </Button>
            </SpaceBetween>
          )}
        </SpaceBetween>
      </View>

      <View
        style={{
          padding: 10,
          minHeight: '30vh',
          borderTop: `1px solid ${theme.tableBorder}`,
        }}
      >
        <SelectedProvider instance={selectedInst}>
          {adding ? (
            <View style={{ flexDirection: 'row', padding: '5px 0' }}>
              <Text style={{ color: theme.pageTextLight }}>
                <Trans>These transactions match this schedule:</Trans>
              </Text>
              <View style={{ flex: 1 }} />
              <Text style={{ color: theme.pageTextLight }}>
                <Trans>Select transactions to link on save</Trans>
              </Text>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Button
                variant="bare"
                style={{
                  color:
                    transactionsMode === 'linked'
                      ? theme.pageTextLink
                      : theme.pageTextSubdued,
                  marginRight: 10,
                  fontSize: 14,
                }}
                onPress={() => onSwitchTransactions('linked')}
              >
                <Trans>Linked transactions</Trans>
              </Button>{' '}
              <Button
                variant="bare"
                style={{
                  color:
                    transactionsMode === 'matched'
                      ? theme.pageTextLink
                      : theme.pageTextSubdued,
                  fontSize: 14,
                }}
                onPress={() => onSwitchTransactions('matched')}
              >
                <Trans>Find matching transactions</Trans>
              </Button>
              <View style={{ flex: 1 }} />
              <SelectedItemsButton
                id="transactions"
                name={count => t('{{count}} transactions', { count })}
                items={
                  transactionsMode === 'linked'
                    ? [{ name: 'unlink', text: t('Unlink from schedule') }]
                    : [{ name: 'link', text: t('Link to schedule') }]
                }
                onSelect={(name, ids) => {
                  switch (name) {
                    case 'link':
                      void onLinkTransactions(ids, schedule.id);
                      break;
                    case 'unlink':
                      void onUnlinkTransactions(ids);
                      break;
                    default:
                  }
                }}
              />
            </View>
          )}

          <SimpleTransactionsTable
            renderEmpty={
              <NoTransactionsMessage
                error={error}
                transactionsMode={transactionsMode}
              />
            }
            transactions={transactions}
            fields={['date', 'payee', 'notes', 'amount']}
            style={{
              ...styles.tableContainer,
              marginTop: 5,
              maxHeight: 200,
            }}
          />
        </SelectedProvider>
      </View>

      {error && (
        <Text style={{ color: theme.errorText, marginTop: 10 }}>{error}</Text>
      )}
    </>
  );
}

type NoTransactionsMessageProps = {
  error: string | null;
  transactionsMode: 'matched' | 'linked';
};

function NoTransactionsMessage(props: NoTransactionsMessageProps) {
  const { t } = useTranslation();

  return (
    <View
      style={{
        padding: 20,
        color: theme.pageTextLight,
        textAlign: 'center',
      }}
    >
      {props.error ? (
        <Text style={{ color: theme.errorText }}>
          <Trans>Could not search: {{ errorReason: props.error }}</Trans>
        </Text>
      ) : props.transactionsMode === 'matched' ? (
        t('No matching transactions')
      ) : (
        t('No linked transactions')
      )}
    </View>
  );
}
