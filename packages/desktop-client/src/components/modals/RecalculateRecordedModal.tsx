import { useEffect, useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { FormError } from '@actual-app/components/form-error';
import { InlineField } from '@actual-app/components/inline-field';
import { Input } from '@actual-app/components/input';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import { send } from '@actual-app/core/platform/client/connection';
import * as monthUtils from '@actual-app/core/shared/months';
import type { Handlers } from '@actual-app/core/types/handlers';
import type { OperationRate } from '@actual-app/core/types/models';
import { useQueryClient } from '@tanstack/react-query';

import { accountQueries } from '#accounts/queries';
import {
  correctionErrorMessage,
  mergeOperationRates,
} from '#components/accounts/CorrectionPreview';
import { FetchMissingRatesButton } from '#components/accounts/FetchMissingRatesButton';
import {
  Modal,
  ModalButtons,
  ModalCloseButton,
  ModalHeader,
} from '#components/common/Modal';
import { MissingRateForm } from '#components/modals/ImportTransactionsModal/MissingRateForm';
import { BudgetNotice } from '#components/transactions/BudgetNotice';
import { useAccount } from '#hooks/useAccount';
import { useSyncedPref } from '#hooks/useSyncedPref';
import { pushModal, removeModal } from '#modals/modalsSlice';
import type { Modal as ModalType } from '#modals/modalsSlice';
import { useDispatch } from '#redux';
import { confirmReconciledEdit } from '#util/foreign-edit';

type RecalculateRecordedModalProps = Extract<
  ModalType,
  { name: 'recalculate-recorded' }
>['options'];

type RecalculatePreview = Awaited<
  ReturnType<Handlers['accounts/recalculate-recorded-preview']>
>;

type PreviewState =
  | { status: 'loading' }
  | { status: 'ready'; preview: RecalculatePreview }
  | { status: 'refused'; error: string };

/**
 * Recalculates recorded budget-currency values for non-transfer transactions in
 * an open foreign account within a date range, after previewing what changes.
 */
export function RecalculateRecordedModal({
  accountId,
}: RecalculateRecordedModalProps) {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const queryClient = useQueryClient();
  const account = useAccount(accountId);
  const [budgetCurrency = ''] = useSyncedPref('defaultCurrencyCode');
  const [from, setFrom] = useState(() =>
    monthUtils.firstDayOfMonth(monthUtils.currentMonth()),
  );
  const [to, setTo] = useState(() => monthUtils.currentDay());
  const [operationRates, setOperationRates] = useState<OperationRate[]>([]);
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<({ key: string } & PreviewState) | null>(
    null,
  );
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const rangeValid = !!from && !!to && from <= to;
  const request = rangeValid
    ? {
        account: accountId,
        from,
        to,
        ...(operationRates.length > 0 && { operationRates }),
      }
    : null;
  const key = request ? `${JSON.stringify(request)}#${version}` : null;

  useEffect(() => {
    if (key === null) return;
    let cancelled = false;
    const parsed = JSON.parse(key.slice(0, key.lastIndexOf('#'))) as {
      account: string;
      from: string;
      to: string;
      operationRates?: OperationRate[];
    };
    send('accounts/recalculate-recorded-preview', parsed).then(
      preview => {
        if (!cancelled) setResult({ key, status: 'ready', preview });
      },
      (error: unknown) => {
        if (!cancelled) {
          setResult({
            key,
            status: 'refused',
            error:
              error instanceof Error || (error && typeof error === 'object')
                ? String((error as { message?: unknown }).message)
                : String(error),
          });
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [key]);

  const refresh = () => setVersion(v => v + 1);
  const state: PreviewState | null =
    key === null ? null : result?.key === key ? result : { status: 'loading' };
  const preview = state?.status === 'ready' ? state.preview : null;
  const rowError = preview?.rows.find(row => row.error)?.error ?? null;
  const refusal = state?.status === 'refused' ? state.error : rowError;
  const canApply =
    !!preview &&
    !refusal &&
    preview.missingRateQuotes.length === 0 &&
    preview.changed > 0 &&
    !busy;

  const submitting = useRef(false);

  async function apply() {
    if (!preview || !canApply || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    try {
      if (
        preview.reconciled > 0 &&
        !(await confirmReconciledEdit(dispatch, true, 'editReconciled'))
      ) {
        return;
      }
      const response = await send('accounts/recalculate-recorded', {
        account: accountId,
        from,
        to,
        ...(operationRates.length > 0 && { operationRates }),
        fingerprint: preview.fingerprint,
      });
      if (response.status === 'ok') {
        void queryClient.invalidateQueries({
          queryKey: accountQueries.lists(),
        });
        dispatch(removeModal({ name: 'recalculate-recorded' }));
        return;
      }
      setMessage(
        response.status === 'stale'
          ? t(
              'Something changed on this or another device; review the new preview.',
            )
          : null,
      );
      refresh();
    } catch (error) {
      setMessage(
        correctionErrorMessage(
          t,
          String((error as { message?: unknown })?.message),
        ),
      );
      refresh();
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <Modal
      name="recalculate-recorded"
      containerProps={{ style: { width: 520 } }}
      isDismissable={!busy}
      isKeyboardDismissDisabled={busy}
    >
      {({ state: modalState }) => (
        <>
          <ModalHeader
            title={t('Recalculate recorded values')}
            rightContent={
              busy ? null : (
                <ModalCloseButton onPress={() => modalState.close()} />
              )
            }
          />
          <View style={{ gap: 12 }}>
            <Text>
              <Trans>
                Recalculate recorded {{ budgetCurrency }} amounts for{' '}
                {{ name: account?.name ?? '' }} (
                {{ currency: account?.currency ?? '' }}) using current exchange
                rates. Native amounts and transfers are left unchanged.
              </Trans>
            </Text>
            <InlineField label={t('From')} width="100%">
              <Input
                id="recalculate-from-date"
                aria-label={t('From')}
                type="date"
                disabled={busy}
                value={from}
                onChangeValue={value => {
                  setFrom(value);
                  setMessage(null);
                }}
                style={{ flex: 1 }}
              />
            </InlineField>
            <InlineField label={t('To')} width="100%">
              <Input
                id="recalculate-to-date"
                aria-label={t('To')}
                type="date"
                disabled={busy}
                value={to}
                onChangeValue={value => {
                  setTo(value);
                  setMessage(null);
                }}
                style={{ flex: 1 }}
              />
            </InlineField>
            {from && to && from > to && (
              <FormError>
                <Trans>The start date must be on or before the end date.</Trans>
              </FormError>
            )}
            {state?.status === 'loading' && (
              <Text>
                <Trans>Checking what changes…</Trans>
              </Text>
            )}
            {preview && (
              <View style={{ gap: 8 }}>
                <Text>
                  <Trans>
                    Transactions that change: {{ count: preview.changed }}.
                  </Trans>
                </Text>
                {preview.skippedTransfers > 0 && (
                  <Text style={{ color: theme.pageTextSubdued }}>
                    <Trans>
                      Transfers left unchanged:{' '}
                      {{ count: preview.skippedTransfers }}.
                    </Trans>
                  </Text>
                )}
                <BudgetNotice
                  effects={{ status: 'ready', months: preview.effects }}
                />
                {preview.missingRateQuotes.length > 0 && (
                  <FetchMissingRatesButton
                    missingRateQuotes={preview.missingRateQuotes}
                    disabled={busy}
                    onFetched={refresh}
                  />
                )}
                {preview.missingRates.length > 0 && (
                  <MissingRateForm
                    dates={preview.missingRates}
                    currencyCode={preview.currency}
                    onSubmit={rates =>
                      setOperationRates(current =>
                        mergeOperationRates(current, rates),
                      )
                    }
                  />
                )}
              </View>
            )}
            {refusal && (
              <View style={{ gap: 6 }}>
                <FormError>{correctionErrorMessage(t, refusal)}</FormError>
                {refusal === 'correction-stale-rows-pending' && (
                  <Button
                    onPress={() =>
                      dispatch(
                        pushModal({
                          modal: {
                            name: 'stale-encoding-repair',
                            options: { accountId, onRepaired: refresh },
                          },
                        }),
                      )
                    }
                  >
                    <Trans>Repair…</Trans>
                  </Button>
                )}
              </View>
            )}
            {message && <FormError>{message}</FormError>}
          </View>
          <ModalButtons>
            <Button isDisabled={busy} onPress={() => modalState.close()}>
              <Trans>Cancel</Trans>
            </Button>
            <Button
              variant="primary"
              isDisabled={!canApply}
              onPress={() => void apply()}
              style={{ marginLeft: 10 }}
            >
              <Trans>Recalculate</Trans>
            </Button>
          </ModalButtons>
        </>
      )}
    </Modal>
  );
}
