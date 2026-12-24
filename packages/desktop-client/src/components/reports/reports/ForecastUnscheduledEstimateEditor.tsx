import type { ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { useResponsive } from '@actual-app/components/hooks/useResponsive';
import { ModeButton } from '@actual-app/components/mode-button';
import { SpaceBetween } from '@actual-app/components/space-between';
import { theme } from '@actual-app/components/theme';
import { Tooltip } from '@actual-app/components/tooltip';
import { View } from '@actual-app/components/view';
import * as monthUtils from '@actual-app/core/shared/months';
import type { TimeFrame } from '@actual-app/core/types/models';
import type {
  ForecastUnscheduledEstimate,
  ResolvedForecastUnscheduledEstimate,
} from '@actual-app/core/types/models/forecast';

import { AppliedFilters } from '#components/filters/AppliedFilters';
import { FormLabel, FormTextLabel, SectionLabel } from '#components/forms';
import { ReportDateRangeControl } from '#components/reports/ReportDateRangeControl';
import {
  calculateTimeRange,
  getLatestRange,
} from '#components/reports/reportRanges';
import { AmountInput } from '#components/util/AmountInput';
import { REDACTED_INPUT_CLASS } from '#components/util/FinancialInput';
import { useDateFormat } from '#hooks/useDateFormat';
import { useLanguage } from '#hooks/useLocale';
import { useNavigate } from '#hooks/useNavigate';
import { usePrivacyMode } from '#hooks/usePrivacyMode';
import { useSyncedPref } from '#hooks/useSyncedPref';

import { ForecastAmount } from './ForecastAmount';
import { ForecastFilterButton } from './ForecastFilterButton';
import {
  applyFilterUpdate,
  INLINE_APPLIED_FILTERS_STYLE,
} from './forecastFilterUpdate';

type EstimateMode = 'none' | ForecastUnscheduledEstimate['mode'];

export type EstimateDateRangeBounds = {
  /** Months that can be picked, newest first. */
  allMonths: Array<{ name: string }>;
  earliestTransaction: string;
};

export function ForecastUnscheduledEstimateEditor({
  lineId,
  lineName,
  estimate,
  resolved,
  dateRangeBounds,
  onChange,
}: {
  lineId: string;
  lineName: string;
  estimate: ForecastUnscheduledEstimate | undefined;
  resolved: ResolvedForecastUnscheduledEstimate | undefined;
  dateRangeBounds: EstimateDateRangeBounds;
  onChange: (estimate: ForecastUnscheduledEstimate | undefined) => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const language = useLanguage();
  const dateFormat = useDateFormat() || 'MM/dd/yyyy';
  const [firstDayOfWeekIdx] = useSyncedPref('firstDayOfWeekIdx');
  const privacyMode = usePrivacyMode();
  // Like PrivacyFilter, redaction is desktop-only for now
  const { isNarrowWidth } = useResponsive();
  // Settings saved in another shape count as not estimated.
  const mode: EstimateMode =
    estimate?.mode === 'manual' ||
    (estimate?.mode === 'average' && estimate.timeFrame)
      ? estimate.mode
      : 'none';
  const idPrefix = `forecast-estimate-${lineId}`;

  function onModeChange(newMode: EstimateMode) {
    if (newMode === mode) {
      return;
    }
    if (newMode === 'manual') {
      onChange({
        mode: 'manual',
        // Start from the average so switching keeps the projection.
        monthlyAmount: resolved?.monthlyAmount ?? 0,
      });
    } else if (newMode === 'average') {
      const [start, end, rangeMode] = getLatestRange(5);
      onChange({ mode: 'average', timeFrame: { start, end, mode: rangeMode } });
    } else {
      onChange(undefined);
    }
  }

  const modeOptions: Array<[EstimateMode, ReactNode]> = [
    ['none', <Trans key="none">Not estimated</Trans>],
    ['manual', <Trans key="manual">Fixed monthly amount</Trans>],
    ['average', <Trans key="average">Average of past months</Trans>],
  ];

  return (
    <View style={{ gap: 8 }}>
      <SectionLabel
        title={t('Unscheduled spending')}
        style={{ marginBottom: 0 }}
      />
      <View
        style={{
          display: 'grid',
          gridTemplateColumns: 'max-content minmax(0, 1fr)',
          columnGap: 12,
          rowGap: 8,
          alignItems: 'center',
        }}
      >
        <EstimateField label={t('Method')} labelId={`${idPrefix}-mode`}>
          {modeOptions.map(([value, label]) => (
            <ModeButton
              key={value}
              selected={mode === value}
              onSelect={() => onModeChange(value)}
              // Without a border, unselected buttons vanish on tableBackground
              style={{
                border: `1px solid ${mode === value ? theme.buttonPrimaryBorder : theme.buttonNormalBorder}`,
              }}
            >
              {label}
            </ModeButton>
          ))}
        </EstimateField>
        {estimate?.mode === 'manual' && (
          <EstimateField label={t('Amount')} htmlFor={`${idPrefix}-amount`}>
            <AmountInput
              id={`${idPrefix}-amount`}
              value={estimate.monthlyAmount}
              zeroSign="-"
              onUpdate={monthlyAmount =>
                onChange({ mode: 'manual', monthlyAmount })
              }
              style={{ width: 140 }}
              inputClassName={
                privacyMode && !isNarrowWidth ? REDACTED_INPUT_CLASS : undefined
              }
            />
            <span style={{ color: theme.pageTextLight }}>
              <Trans>per month</Trans>
            </span>
          </EstimateField>
        )}
        {mode === 'average' && estimate?.mode === 'average' && (
          <>
            <EstimateField label={t('Period')} labelId={`${idPrefix}-period`}>
              <ReportDateRangeControl
                {...getCurrentRange(estimate.timeFrame)}
                mode={estimate.timeFrame.mode}
                allMonths={dateRangeBounds.allMonths}
                earliestTransaction={dateRangeBounds.earliestTransaction}
                latestTransaction={monthUtils.currentDay()}
                firstDayOfWeekIdx={firstDayOfWeekIdx}
                granularities={['month', 'day']}
                onChangeDates={(start, end, rangeMode) =>
                  onChange({
                    ...estimate,
                    timeFrame: { start, end, mode: rangeMode },
                  })
                }
              />
            </EstimateField>
            <EstimateField
              label={
                <ForecastFilterButton
                  onApply={filter =>
                    onChange({
                      ...estimate,
                      ...applyFilterUpdate(
                        estimate.conditions ?? [],
                        estimate.conditionsOp ?? 'and',
                        filter,
                      ),
                    })
                  }
                />
              }
              groupLabel={t('Average filters')}
            >
              {estimate.conditions?.length ? (
                <AppliedFilters
                  style={INLINE_APPLIED_FILTERS_STYLE}
                  conditions={estimate.conditions}
                  conditionsOp={estimate.conditionsOp ?? 'and'}
                  onUpdate={(oldFilter, newFilter) =>
                    onChange({
                      ...estimate,
                      conditions: estimate.conditions?.map(filter =>
                        filter === oldFilter ? newFilter : filter,
                      ),
                    })
                  }
                  onDelete={deleted =>
                    onChange({
                      ...estimate,
                      conditions: estimate.conditions?.filter(
                        filter => filter !== deleted,
                      ),
                    })
                  }
                  onConditionsOpChange={conditionsOp =>
                    onChange({ ...estimate, conditionsOp })
                  }
                />
              ) : (
                <span style={{ color: theme.pageTextLight }}>
                  <Trans>
                    Uses all of this line's unscheduled transactions
                  </Trans>
                </span>
              )}
            </EstimateField>
            {resolved?.average && (
              <AverageSummary
                monthlyAmount={resolved.monthlyAmount}
                average={resolved.average}
                formatDate={date => monthUtils.format(date, dateFormat)}
                formatMonths={months =>
                  new Intl.NumberFormat(language, {
                    maximumFractionDigits: 1,
                  }).format(months)
                }
                onShowTransactions={transactionIds =>
                  void navigate('/accounts', {
                    state: {
                      goBack: true,
                      filterConditions: [
                        {
                          customName: t('Average for {{line}}', {
                            line: lineName,
                          }),
                          queryFilter: { id: { $oneof: transactionIds } },
                        },
                      ],
                    },
                  })
                }
              />
            )}
          </>
        )}
      </View>
    </View>
  );
}

/** The range a saved time frame covers now; live ranges move over time. */
function getCurrentRange(timeFrame: TimeFrame) {
  const [start, end] = calculateTimeRange(timeFrame);
  return {
    // "Prior year to date" ends on a day. The picker needs both ends in the
    // same shape, or it widens the end to its whole month.
    start:
      monthUtils.isValidYearMonth(start) && monthUtils.isValidYearMonthDay(end)
        ? monthUtils.firstDayOfMonth(start)
        : start,
    end,
  };
}

/**
 * One label/content row of the estimate settings grid. A non-text label (such
 * as a button) needs `groupLabel` to name the content.
 */
function EstimateField({
  label,
  labelId,
  htmlFor,
  groupLabel,
  children,
}: {
  label: ReactNode;
  labelId?: string;
  htmlFor?: string;
  groupLabel?: string;
  children: ReactNode;
}) {
  return (
    <>
      {typeof label !== 'string' ? (
        label
      ) : htmlFor ? (
        <FormLabel
          title={label}
          htmlFor={htmlFor}
          style={{ marginBottom: 0 }}
        />
      ) : (
        <FormTextLabel title={label} id={labelId} style={{ marginBottom: 0 }} />
      )}
      <View
        role="group"
        aria-label={groupLabel}
        aria-labelledby={htmlFor || groupLabel ? undefined : labelId}
      >
        <SpaceBetween gap={8}>{children}</SpaceBetween>
      </View>
    </>
  );
}

function AverageSummary({
  monthlyAmount,
  average,
  formatDate,
  formatMonths,
  onShowTransactions,
}: {
  monthlyAmount: number;
  average: NonNullable<ResolvedForecastUnscheduledEstimate['average']>;
  formatDate: (date: string) => string;
  formatMonths: (months: number) => string;
  onShowTransactions: (transactionIds: string[]) => void;
}) {
  const { t } = useTranslation();
  const transactionCount = average.transactionIds.length;

  return (
    <View style={{ gridColumn: 2 }}>
      <SpaceBetween gap={8} style={{ color: theme.pageTextLight }}>
        <span>
          {average.months === 0 ? (
            <Trans>No transactions in this range yet</Trans>
          ) : (
            <Trans count={average.months}>
              <ForecastAmount amount={monthlyAmount} inline /> per month (total{' '}
              <ForecastAmount amount={average.total} inline /> over{' '}
              {{ months: formatMonths(average.months) }} months,{' '}
              {{ startDate: formatDate(average.startDate) }} to{' '}
              {{ endDate: formatDate(average.endDate) }})
            </Trans>
          )}
        </span>
        <Tooltip content={t('Save the widget first to keep unsaved changes.')}>
          <Button
            variant="bare"
            isDisabled={transactionCount === 0}
            onPress={() => onShowTransactions(average.transactionIds)}
          >
            <Trans count={transactionCount}>
              Show {{ count: transactionCount }} transactions
            </Trans>
          </Button>
        </Tooltip>
      </SpaceBetween>
    </View>
  );
}
