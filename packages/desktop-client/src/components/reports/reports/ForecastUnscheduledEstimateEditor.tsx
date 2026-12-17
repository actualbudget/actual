import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { useResponsive } from '@actual-app/components/hooks/useResponsive';
import { Select } from '@actual-app/components/select';
import { theme } from '@actual-app/components/theme';
import { Tooltip } from '@actual-app/components/tooltip';
import { View } from '@actual-app/components/view';
import * as monthUtils from '@actual-app/core/shared/months';
import type {
  ForecastUnscheduledEstimate,
  ResolvedForecastUnscheduledEstimate,
} from '@actual-app/core/types/models/forecast';

import { AppliedFilters } from '#components/filters/AppliedFilters';
import { FilterButton } from '#components/filters/FiltersMenu';
import { ReportDateRangeControl } from '#components/reports/ReportDateRangeControl';
import { getLatestRange } from '#components/reports/reportRanges';
import { AmountInput } from '#components/util/AmountInput';
import { REDACTED_INPUT_CLASS } from '#components/util/FinancialInput';
import { useDateFormat } from '#hooks/useDateFormat';
import { useLanguage } from '#hooks/useLocale';
import { useNavigate } from '#hooks/useNavigate';
import { usePrivacyMode } from '#hooks/usePrivacyMode';

import { ForecastAmount } from './ForecastAmount';
import { applyFilterUpdate } from './forecastFilterUpdate';
import type { ForecastFilterChange } from './forecastFilterUpdate';

type EstimateMode = 'none' | ForecastUnscheduledEstimate['mode'];
type AverageEstimate = Extract<
  ForecastUnscheduledEstimate,
  { mode: 'average' }
>;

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
  const privacyMode = usePrivacyMode();
  // Like PrivacyFilter, redaction is desktop-only for now
  const { isNarrowWidth } = useResponsive();
  // Settings saved in another shape count as not estimated.
  const mode: EstimateMode =
    estimate?.mode === 'manual' ||
    (estimate?.mode === 'average' && estimate.timeFrame)
      ? estimate.mode
      : 'none';
  const modeId = `forecast-estimate-mode-${lineId}`;
  const valueId = `forecast-estimate-value-${lineId}`;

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

  return (
    <View style={{ gap: 6 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <label htmlFor={modeId}>
          <Trans>Unscheduled spending</Trans>:
        </label>
        <Select
          id={modeId}
          value={mode}
          onChange={onModeChange}
          options={[
            ['none', t('Not estimated')],
            ['manual', t('Fixed monthly amount')],
            ['average', t('Average of past months')],
          ]}
        />
        {estimate?.mode === 'manual' && (
          <>
            <label htmlFor={valueId}>
              <Trans>Per month</Trans>
            </label>
            <AmountInput
              id={valueId}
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
          </>
        )}
        {mode === 'average' && estimate?.mode === 'average' && (
          <>
            <ReportDateRangeControl
              start={estimate.timeFrame.start}
              end={estimate.timeFrame.end}
              mode={estimate.timeFrame.mode}
              allMonths={dateRangeBounds.allMonths}
              earliestTransaction={dateRangeBounds.earliestTransaction}
              latestTransaction={monthUtils.currentDay()}
              granularities={['month', 'day']}
              onChangeDates={(start, end, rangeMode) =>
                onChange({
                  ...estimate,
                  timeFrame: { start, end, mode: rangeMode },
                })
              }
            />
            <FilterButton
              compact={false}
              hover={false}
              onApply={(filter: ForecastFilterChange) =>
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
          </>
        )}
      </View>
      {mode === 'average' && estimate?.mode === 'average' && (
        <AverageDetails
          estimate={estimate}
          resolved={resolved}
          onChange={onChange}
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
                    customName: t('Average for {{line}}', { line: lineName }),
                    queryFilter: { id: { $oneof: transactionIds } },
                  },
                ],
              },
            })
          }
        />
      )}
    </View>
  );
}

function AverageDetails({
  estimate,
  resolved,
  onChange,
  formatDate,
  formatMonths,
  onShowTransactions,
}: {
  estimate: AverageEstimate;
  resolved: ResolvedForecastUnscheduledEstimate | undefined;
  onChange: (estimate: ForecastUnscheduledEstimate) => void;
  formatDate: (date: string) => string;
  formatMonths: (months: number) => string;
  onShowTransactions: (transactionIds: string[]) => void;
}) {
  const { t } = useTranslation();
  const conditions = estimate.conditions ?? [];
  const average = resolved?.average;
  const transactionCount = average?.transactionIds.length ?? 0;

  return (
    <>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <span style={{ color: theme.pageTextLight }}>
          <Trans>Average filters</Trans>:
        </span>
        {conditions.length ? (
          <AppliedFilters
            conditions={conditions}
            conditionsOp={estimate.conditionsOp ?? 'and'}
            onUpdate={(oldFilter, newFilter) =>
              onChange({
                ...estimate,
                conditions: conditions.map(filter =>
                  filter === oldFilter ? newFilter : filter,
                ),
              })
            }
            onDelete={deleted =>
              onChange({
                ...estimate,
                conditions: conditions.filter(filter => filter !== deleted),
              })
            }
            onConditionsOpChange={conditionsOp =>
              onChange({ ...estimate, conditionsOp })
            }
          />
        ) : (
          <span style={{ color: theme.pageTextLight }}>
            <Trans>Uses all of this line's unscheduled transactions</Trans>
          </span>
        )}
      </View>
      {average && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 8,
            color: theme.pageTextLight,
          }}
        >
          <span>
            {average.months === 0 ? (
              <Trans>No transactions in this range yet</Trans>
            ) : (
              <Trans count={average.months}>
                <ForecastAmount amount={resolved?.monthlyAmount ?? 0} /> per
                month (total <ForecastAmount amount={average.total} /> over{' '}
                {{ months: formatMonths(average.months) }} months,{' '}
                {{ startDate: formatDate(average.startDate) }} to{' '}
                {{ endDate: formatDate(average.endDate) }})
              </Trans>
            )}
          </span>
          <Tooltip
            content={t('Save the widget first to keep unsaved changes.')}
          >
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
        </View>
      )}
    </>
  );
}
