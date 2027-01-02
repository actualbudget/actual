import { useId, useRef, useState } from 'react';
import { Radio, RadioGroup } from 'react-aria-components';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { useResponsive } from '@actual-app/components/hooks/useResponsive';
import { Input } from '@actual-app/components/input';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { radius, spacing } from '@actual-app/components/tokens';
import { View } from '@actual-app/components/view';
import { send } from '@actual-app/core/platform/client/connection';
import {
  calculateInstallments,
  MAX_INSTALLMENTS,
} from '@actual-app/core/shared/installments';
import type { InstallmentOptions } from '@actual-app/core/shared/installments';
import * as monthUtils from '@actual-app/core/shared/months';
import { integerToCurrencyWithDecimal } from '@actual-app/core/shared/util';
import { css } from '@emotion/css';
import { v4 as uuidv4 } from 'uuid';

import { FinancialText } from '#components/FinancialText';
import { MobileSheet } from '#components/mobile/MobileSheet';
import { usePayeesById } from '#hooks/usePayees';
import type { Modal as ModalType } from '#modals/modalsSlice';
import { addNotification } from '#notifications/notificationsSlice';
import { useDispatch } from '#redux';

type InstallmentsModalProps = Extract<
  ModalType,
  { name: 'installments' }
>['options'];

const row = {
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: spacing.sm,
};

const monthChoice = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  flex: 1,
  minWidth: 0,
  textAlign: 'center',
  overflowWrap: 'anywhere',
  gap: spacing.xxs,
  padding: spacing.sm,
  borderRadius: radius.sm,
  border: '1px solid ' + theme.buttonNormalBorder,
  backgroundColor: theme.buttonNormalBackground,
  color: theme.buttonNormalText,
  cursor: 'pointer',
  '&[data-hovered]': { backgroundColor: theme.buttonNormalBackgroundHover },
  '&[data-selected]': {
    borderColor: theme.buttonPrimaryBorder,
    backgroundColor: theme.buttonPrimaryBackground,
    color: theme.buttonPrimaryText,
  },
  '&[data-focus-visible]': {
    outline: '2px solid ' + theme.formInputBorderSelected,
    outlineOffset: 2,
  },
});

export function InstallmentsModal({
  transaction,
  onSuccess,
}: InstallmentsModalProps) {
  const { t, i18n } = useTranslation();
  const dispatch = useDispatch();
  const monthFormat = new Intl.DateTimeFormat(i18n.language, {
    month: 'long',
    year: 'numeric',
  });
  const dateFormat = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: 'medium',
  });
  const { isNarrowWidth, height } = useResponsive();
  const compact = isNarrowWidth && height < 720;
  const { data: payees } = usePayeesById();
  const payee = transaction.payee && payees?.[transaction.payee]?.name;
  const { amount, date } = transaction;
  const maxCount = Math.min(MAX_INSTALLMENTS, -amount);
  const [countText, setCountText] = useState(String(Math.min(3, maxCount)));
  const [dayText, setDayText] = useState(String(monthUtils.getDay(date)));
  const [firstMonth, setFirstMonth] =
    useState<InstallmentOptions['firstMonth']>('current');
  const [id] = useState(() => uuidv4());
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const submitting = useRef(false);
  const countId = useId();
  const dayId = useId();
  const firstId = useId();

  const count = Number(countText);
  const day = Number(dayText);
  const validCount = /^\d+$/.test(countText) && count >= 2 && count <= maxCount;
  const validDay = /^\d+$/.test(dayText) && day >= 1 && day <= 31;
  const options = { count, firstMonth, day };
  const payments =
    validCount && validDay ? calculateInstallments(amount, date, options) : [];
  const controlHeight = isNarrowWidth ? styles.mobileMinHeight : 32;
  const inputStyle = {
    width: 68,
    height: controlHeight,
    fontSize: isNarrowWidth ? 16 : 14,
    textAlign: 'center',
    ...styles.tnum,
  };

  async function create(close: () => void) {
    if (!payments.length || submitting.current) {
      return;
    }
    submitting.current = true;
    setSaving(true);
    setSaveError(false);
    try {
      await send('schedule/create-installments', {
        transaction: { ...transaction, id },
        options,
      });
    } catch {
      submitting.current = false;
      setSaving(false);
      setSaveError(true);
      return;
    }
    dispatch(
      addNotification({
        notification: { type: 'message', message: t('Installments created') },
      }),
    );
    close();
    onSuccess();
  }

  return (
    <MobileSheet
      name="installments"
      title={t('Pay in installments')}
      isLoading={saving}
      isDismissable={!saving}
    >
      {({ close }) => (
        <View
          style={{
            flexShrink: 0,
            padding: isNarrowWidth ? spacing.lg : spacing.sm,
            gap: compact ? spacing.sm : spacing.lg,
            ...(compact && { paddingBlock: spacing.sm }),
          }}
        >
          <View
            style={{
              ...row,
              paddingBottom: compact ? spacing.xs : spacing.md,
              borderBottom: '1px solid ' + theme.tableBorder,
            }}
          >
            <View style={{ gap: spacing.xs }}>
              <Text style={{ ...styles.mediumText, ...styles.lineClamp(1) }}>
                {payee || t('Purchase total')}
              </Text>
              <Text style={{ ...styles.smallText, color: theme.pageTextLight }}>
                <Trans>Interest-free</Trans>
              </Text>
            </View>
            <FinancialText style={styles.largeText}>
              {integerToCurrencyWithDecimal(-amount)}
            </FinancialText>
          </View>
          <View style={{ gap: spacing.sm }}>
            <View style={row}>
              <label htmlFor={countId}>
                <Trans>Number of installments</Trans>
              </label>
              <Input
                id={countId}
                inputMode="numeric"
                aria-invalid={!validCount}
                value={countText}
                onChangeValue={setCountText}
                onFocus={event => event.target.select()}
                style={inputStyle}
              />
            </View>
            <View style={{ flexDirection: 'row', gap: spacing.xs }}>
              {[3, 6, 9, 12, 18, 24].map(value => (
                <Button
                  key={value}
                  variant={count === value ? 'primary' : 'normal'}
                  aria-pressed={count === value}
                  isDisabled={value > maxCount}
                  onPress={() => setCountText(String(value))}
                  style={{
                    flex: 1,
                    minHeight: controlHeight,
                    padding: spacing.xs,
                  }}
                >
                  {value}
                </Button>
              ))}
            </View>
            {!validCount && (
              <Text role="alert" style={{ color: theme.errorText }}>
                {t('Enter a whole number between 2 and {{maxCount}}.', {
                  maxCount,
                })}
              </Text>
            )}
          </View>
          <View style={{ gap: spacing.sm }}>
            <Text id={firstId}>
              <Trans>First installment</Trans>
            </Text>
            <RadioGroup
              aria-labelledby={firstId}
              orientation="horizontal"
              value={firstMonth}
              onChange={value =>
                setFirstMonth(value === 'next' ? 'next' : 'current')
              }
              style={{ display: 'flex', gap: spacing.sm }}
            >
              <Radio className={monthChoice} value="current">
                <Text>
                  {monthUtils.monthFromDate(date) === monthUtils.currentMonth()
                    ? t('This month')
                    : t('Purchase month')}
                </Text>
                <Text style={styles.smallText}>
                  {monthFormat.format(monthUtils._parse(date))}
                </Text>
              </Radio>
              <Radio className={monthChoice} value="next">
                <Text>
                  <Trans>Next month</Trans>
                </Text>
                <Text style={styles.smallText}>
                  {monthFormat.format(
                    monthUtils._parse(monthUtils.addMonths(date, 1)),
                  )}
                </Text>
              </Radio>
            </RadioGroup>
          </View>
          <View style={{ gap: spacing.xs }}>
            <View style={row}>
              <label htmlFor={dayId}>
                <Trans>Day of month</Trans>
              </label>
              <Input
                id={dayId}
                inputMode="numeric"
                aria-invalid={!validDay}
                value={dayText}
                onChangeValue={setDayText}
                onFocus={event => event.target.select()}
                style={inputStyle}
              />
            </View>
            {!validDay ? (
              <Text role="alert" style={{ color: theme.errorText }}>
                <Trans>Enter a day from 1 to 31.</Trans>
              </Text>
            ) : firstMonth === 'current' && day < monthUtils.getDay(date) ? (
              <Text style={styles.smallText}>
                <Trans>The first installment falls on the purchase date.</Trans>
              </Text>
            ) : day > 28 ? (
              <Text style={styles.smallText}>
                <Trans>Shorter months use the last day of the month.</Trans>
              </Text>
            ) : null}
          </View>
          {payments.length > 0 && (
            <View style={{ gap: spacing.sm }}>
              <Text style={styles.mediumText}>
                <Trans>Payment schedule</Trans>
              </Text>
              <View
                className={css(styles.lightScrollbar)}
                style={{ maxHeight: compact ? 90 : 150, overflowY: 'auto' }}
              >
                {payments.map((payment, index) => (
                  <View
                    key={payment.date}
                    style={{
                      ...row,
                      flexShrink: 0,
                      paddingBlock: compact ? spacing.xs : spacing.sm,
                      borderTop: '1px solid ' + theme.tableBorder,
                    }}
                  >
                    <FinancialText
                      style={{
                        ...styles.smallText,
                        color: theme.pageTextLight,
                        minWidth: 42,
                      }}
                    >
                      {index + 1} / {count}
                    </FinancialText>
                    <Text style={{ flex: 1 }}>
                      {dateFormat.format(monthUtils._parse(payment.date))}
                    </Text>
                    <FinancialText style={styles.mediumText}>
                      {integerToCurrencyWithDecimal(-payment.amount)}
                    </FinancialText>
                  </View>
                ))}
              </View>
            </View>
          )}
          {saveError && (
            <Text role="alert" style={{ color: theme.errorText }}>
              <Trans>
                Could not create installments. Check the transaction and try
                again.
              </Trans>
            </Text>
          )}
          <View
            style={{
              flexDirection: 'row',
              gap: spacing.sm,
              justifyContent: 'flex-end',
              ...(isNarrowWidth && {
                position: 'sticky',
                bottom: 0,
                marginBlock: -spacing.sm,
                paddingBlock: spacing.sm,
                backgroundColor: theme.modalBackground,
              }),
            }}
          >
            <Button
              onPress={close}
              isDisabled={saving}
              style={{ minHeight: controlHeight }}
            >
              <Trans>Cancel</Trans>
            </Button>
            <Button
              variant="primary"
              onPress={() => void create(close)}
              isDisabled={!payments.length || saving}
              style={{
                minHeight: controlHeight,
                flex: isNarrowWidth ? 1 : undefined,
              }}
            >
              <Trans>Create installments</Trans>
            </Button>
          </View>
        </View>
      )}
    </MobileSheet>
  );
}
