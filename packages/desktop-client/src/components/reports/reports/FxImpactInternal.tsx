import { useEffect, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { useResponsive } from '@actual-app/components/hooks/useResponsive';
import { SvgDownload } from '@actual-app/components/icons/v1';
import { theme } from '@actual-app/components/theme';
import { Tooltip } from '@actual-app/components/tooltip';
import { View } from '@actual-app/components/view';
import { send } from '@actual-app/core/platform/client/connection';
import * as monthUtils from '@actual-app/core/shared/months';
import type { FxImpactWidget, TimeFrame } from '@actual-app/core/types/models';

import { EditablePageHeaderTitle } from '#components/EditablePageHeaderTitle';
import { MobileBackButton } from '#components/mobile/MobileBackButton';
import { MobilePageHeader, Page, PageHeader } from '#components/Page';
import { Header } from '#components/reports/Header';
import { LoadingIndicator } from '#components/reports/LoadingIndicator';
import { calculateTimeRange } from '#components/reports/reportRanges';
import { FxImpactAccountsButton } from '#components/reports/reports/FxImpactAccountsButton';
import { FxImpactCurrenciesButton } from '#components/reports/reports/FxImpactCurrenciesButton';
import { buildFxImpactCsv } from '#components/reports/spreadsheets/fx-impact-export';
import { fromDateRepr } from '#components/reports/util';
import { useAccounts } from '#hooks/useAccounts';
import { fxImpactSelection, useFxImpact } from '#hooks/useFxImpact';
import { useNavigate } from '#hooks/useNavigate';
import { useSyncedPref } from '#hooks/useSyncedPref';
import { addNotification } from '#notifications/notificationsSlice';
import { useDispatch } from '#redux';
import { useUpdateDashboardWidgetMutation } from '#reports/mutations';

import { defaultFxImpactTimeFrame } from './FxImpactCard';
import { FxImpactMonthlyTable } from './FxImpactMonthlyTable';
import { FxImpactRateHistory } from './FxImpactRateHistory';
import { FxImpactSummary } from './FxImpactSummary';
import { FxImpactTable } from './FxImpactTable';

export function FxImpactInternal({ widget }: { widget?: FxImpactWidget }) {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { isNarrowWidth } = useResponsive();
  const { data: accounts = [] } = useAccounts();
  const [firstDayOfWeekIdx = '0'] = useSyncedPref('firstDayOfWeekIdx');
  const [budgetCurrency = ''] = useSyncedPref('defaultCurrencyCode');

  const [timeFrame, setTimeFrame] = useState<TimeFrame>(
    widget?.meta?.timeFrame ?? defaultFxImpactTimeFrame(),
  );
  const [accountIds, setAccountIds] = useState(widget?.meta?.accounts ?? null);
  const [currencies, setCurrencies] = useState(
    widget?.meta?.currencies ?? null,
  );
  const [earliestMonth, setEarliestMonth] = useState(monthUtils.currentMonth);
  useEffect(() => {
    void send('get-earliest-transaction').then(transaction => {
      if (transaction) {
        setEarliestMonth(monthUtils.getMonth(fromDateRepr(transaction.date)));
      }
    });
  }, []);

  const [start, end] = calculateTimeRange(timeFrame);
  const selection = fxImpactSelection(start, end, accountIds, currencies);
  const { data, isError, isLoading, retry } = useFxImpact(selection);

  const allMonths = monthUtils
    .rangeInclusive(earliestMonth, monthUtils.currentMonth())
    .map(name => ({ name }))
    .reverse();
  const currencyOptions = [
    ...new Set(
      [budgetCurrency, ...accounts.map(account => account.currency)].filter(
        (code): code is string => !!code,
      ),
    ),
  ];
  const title = widget?.meta?.name || t('FX impact');
  const updateDashboardWidgetMutation = useUpdateDashboardWidgetMutation();

  function onSaveWidget() {
    if (!widget) return;
    updateDashboardWidgetMutation.mutate(
      {
        widget: {
          id: widget.id,
          meta: {
            ...widget.meta,
            timeFrame,
            accounts: accountIds ?? undefined,
            currencies: currencies ?? undefined,
          },
        },
      },
      {
        onSuccess: () =>
          dispatch(
            addNotification({
              notification: {
                type: 'message',
                message: t('Dashboard widget successfully saved.'),
              },
            }),
          ),
      },
    );
  }

  function onSaveWidgetName(newName: string) {
    if (!widget) return;
    updateDashboardWidgetMutation.mutate({
      widget: {
        id: widget.id,
        meta: { ...widget.meta, name: newName || t('FX impact') },
      },
    });
  }

  // The file holds exactly the result on screen.
  function onExport() {
    if (!data || !selection) return;
    const name = title.replace(/[^a-z0-9]/gi, '-').toLowerCase();
    void window.Actual.saveFile(
      buildFxImpactCsv(data),
      `${name}-${selection.startMonth}-${selection.endMonth}.csv`,
      t('Export FX impact'),
    );
  }

  return (
    <Page
      header={
        isNarrowWidth ? (
          <MobilePageHeader
            title={title}
            leftContent={
              <MobileBackButton onPress={() => navigate('/reports')} />
            }
          />
        ) : (
          <PageHeader
            title={
              widget ? (
                <EditablePageHeaderTitle
                  title={title}
                  onSave={onSaveWidgetName}
                />
              ) : (
                title
              )
            }
          />
        )
      }
      padding={0}
    >
      <Header
        start={start}
        end={end}
        mode={timeFrame.mode}
        allMonths={allMonths}
        earliestTransaction={earliestMonth}
        latestTransaction={monthUtils.currentDay()}
        firstDayOfWeekIdx={firstDayOfWeekIdx}
        onChangeDates={(newStart, newEnd, mode) =>
          setTimeFrame({ start: newStart, end: newEnd, mode })
        }
      >
        <FxImpactAccountsButton
          accounts={accounts}
          selected={accountIds}
          onChange={setAccountIds}
        />
        <FxImpactCurrenciesButton
          options={currencyOptions}
          selected={currencies}
          onChange={setCurrencies}
        />
        <Tooltip content={t('Export as CSV')}>
          <Button
            variant="bare"
            onPress={onExport}
            isDisabled={!data}
            aria-label={t('Export as CSV')}
          >
            <SvgDownload style={{ width: 16, height: 16 }} />
          </Button>
        </Tooltip>
        {widget && (
          <Button variant="primary" onPress={onSaveWidget}>
            <Trans>Save widget</Trans>
          </Button>
        )}
      </Header>
      <View
        style={{
          backgroundColor: theme.tableBackground,
          padding: 20,
          paddingTop: 0,
          gap: 15,
          flex: '1 0 auto',
        }}
      >
        {!selection && (
          <p style={{ margin: 0 }}>
            <Trans>Choose a range of 120 months or fewer.</Trans>
          </p>
        )}
        {isError && (
          <View role="alert" style={{ gap: 8, alignItems: 'flex-start' }}>
            <p style={{ margin: 0 }}>
              {data ? (
                <Trans>
                  Could not refresh the FX impact report. The figures below are
                  from the last successful read.
                </Trans>
              ) : (
                <Trans>Could not load the FX impact report.</Trans>
              )}
            </p>
            <Button onPress={retry}>
              <Trans>Retry</Trans>
            </Button>
          </View>
        )}
        {isLoading && <LoadingIndicator />}
        {data && (
          <>
            <FxImpactSummary result={data} />
            <FxImpactRateHistory result={data} />
            <FxImpactMonthlyTable result={data} />
            <details>
              <summary
                style={{ cursor: 'pointer', paddingBlock: 6, fontWeight: 600 }}
              >
                <Trans>Detailed FX breakdown</Trans>
              </summary>
              <View style={{ gap: 12, marginTop: 8 }}>
                <p style={{ margin: 0, color: theme.pageTextSubdued }}>
                  <Trans>
                    Positive amounts are gains. Fee expense records the amount
                    paid. The To Budget section shows FX changes already
                    included in the budget.
                  </Trans>
                </p>
                <FxImpactTable result={data} />
              </View>
            </details>
          </>
        )}
      </View>
    </Page>
  );
}
