import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { Text } from '@actual-app/components/text';
import { View } from '@actual-app/components/view';
import * as monthUtils from '@actual-app/core/shared/months';

import {
  Modal,
  ModalButtons,
  ModalCloseButton,
  ModalHeader,
} from '#components/common/Modal';
import { FinancialText } from '#components/FinancialText';
import { ReservationCurrency } from '#components/fx/ReservationCurrency';
import { ReservationsSummary } from '#components/fx/ReservationDetails';
import { RateDetails } from '#components/modals/RateDetails';
import { ValuationAmounts } from '#components/modals/ValuationAmounts';
import { PrivacyFilter } from '#components/PrivacyFilter';
import { useBudgetPrecision } from '#hooks/useAmountPrecision';
import { useFormat } from '#hooks/useFormat';
import { useFormatDate } from '#hooks/useFormatDate';
import { useFxSummary } from '#hooks/useFxSummary';
import { useFxValuation } from '#hooks/useFxValuation';
import { useLocale } from '#hooks/useLocale';

export function FxValuationDetails({ month }: { month: string }) {
  const { t } = useTranslation();
  const locale = useLocale();
  const formatDate = useFormatDate();
  const included = useFxSummary();
  const query = useFxValuation(
    month,
    included.ready ? included.amount : null,
    included.ready ? included.incomplete : null,
  );
  const precision = useBudgetPrecision();
  const format = useFormat(precision);
  const amount = (value: number | null) => (
    <PrivacyFilter>
      <FinancialText>
        {value === null ? t('Unavailable') : format(value, 'financial')}
      </FinancialText>
    </PrivacyFilter>
  );
  const bridge = query.data;

  return (
    <Modal name="fx-valuation" containerProps={{ style: { width: 620 } }}>
      {({ state }) => (
        <>
          <ModalHeader
            title={t('FX valuation details for {{month}}', {
              month: monthUtils.format(month, 'MMMM yyyy', locale),
            })}
            rightContent={<ModalCloseButton onPress={() => state.close()} />}
          />
          <View style={{ gap: 12 }}>
            {!included.ready && (
              <Text>
                <Trans>Loading included FX changes...</Trans>
              </Text>
            )}
            {included.ready && bridge && included.amount !== bridge.posted && (
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <Text>
                  <Trans>Total FX included in To Budget</Trans>
                </Text>
                {amount(included.amount)}
              </View>
            )}
            {(included.incomplete || bridge?.incomplete) && (
              <Text role="status">
                <Trans>Valuation incomplete</Trans>
              </Text>
            )}
            <Text>
              <Trans>FX changes are already included in To Budget.</Trans>
            </Text>
            {query.isPending && (
              <Text role="status">
                <Trans>Loading valuation...</Trans>
              </Text>
            )}
            {query.isError && (
              <View role="alert" style={{ gap: 8 }}>
                <Text>
                  <Trans>
                    Could not load the valuation. Included FX changes remain in
                    To Budget.
                  </Trans>
                </Text>
                <Button onPress={() => void query.refetch()}>
                  <Trans>Retry</Trans>
                </Button>
              </View>
            )}
            {bridge && (
              <>
                <View
                  role="region"
                  aria-label={t('Valuation totals')}
                  style={{ gap: 4 }}
                >
                  <Text>
                    <Trans>Calculated valuation</Trans>
                  </Text>
                  <ValuationAmounts values={bridge} amount={amount} />
                  {bridge.unavailableReason === 'amount-out-of-range' && (
                    <Text>
                      <Trans>
                        The valuation total exceeds supported bounds.
                      </Trans>
                    </Text>
                  )}
                </View>
                <Text>
                  <Trans>
                    Transaction activity uses recorded budget-currency amounts.
                    Rate changes do not alter posted transactions.
                  </Trans>
                </Text>
                {bridge.broughtForward !== 0 && (
                  <Text>
                    <Trans>
                      Brought-forward FX is a change from before the budget
                      range. It is included in To Budget separately and is not
                      part of this month's opening-to-closing reconciliation.
                    </Trans>
                  </Text>
                )}
                {bridge.accounts.length === 0 && (
                  <Text>
                    <Trans>
                      No on-budget holdings in another currency contribute to
                      this month.
                    </Trans>
                  </Text>
                )}
                {bridge.reservations && (
                  <>
                    <ReservationsSummary
                      reservations={bridge.reservations}
                      amount={amount}
                    />
                    {bridge.reservations.currencies.map(currency => (
                      <ReservationCurrency
                        key={currency.currency}
                        currency={currency}
                        amount={amount}
                      />
                    ))}
                  </>
                )}
                {bridge.accounts.map(account => (
                  <View
                    key={account.account}
                    style={{
                      gap: 6,
                      borderTop: '1px solid currentColor',
                      paddingTop: 10,
                    }}
                  >
                    <h3 style={{ margin: 0, fontSize: 16 }}>
                      <Trans>
                        {{ name: account.name }} (
                        {{ currency: account.currency }})
                      </Trans>
                    </h3>
                    <ValuationAmounts values={account} amount={amount} />
                    <RateDetails
                      date={account.openDate}
                      rate={account.openingRate}
                      value={account.opening}
                      currency={account.currency}
                      opening
                    />
                    <RateDetails
                      date={account.closeDate}
                      rate={account.rate}
                      value={account.closing}
                      currency={account.currency}
                    />
                    {account.unavailableReason === 'rate-unavailable' && (
                      <Text>
                        <Trans>
                          A rate is unavailable for this currency and date.
                        </Trans>
                      </Text>
                    )}
                    {account.unavailableReason === 'precision-unavailable' && (
                      <Text>
                        <Trans>
                          Recorded currency precision is unavailable.
                        </Trans>
                      </Text>
                    )}
                    {account.unavailableReason === 'amount-out-of-range' && (
                      <Text>
                        <Trans>The amount exceeds supported bounds.</Trans>
                      </Text>
                    )}
                    {account.covers.length > 0 && (
                      <Text>
                        <Trans>
                          Covered unresolved closes:{' '}
                          {{ dates: account.covers.map(formatDate).join(', ') }}
                        </Trans>
                      </Text>
                    )}
                  </View>
                ))}
              </>
            )}
          </View>
          <ModalButtons>
            <Button variant="primary" onPress={() => state.close()}>
              <Trans>Close</Trans>
            </Button>
          </ModalButtons>
        </>
      )}
    </Modal>
  );
}
