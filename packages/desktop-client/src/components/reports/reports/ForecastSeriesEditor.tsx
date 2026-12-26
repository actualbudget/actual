import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { Input } from '@actual-app/components/input';
import { SpaceBetween } from '@actual-app/components/space-between';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import type {
  ForecastSeries,
  ResolvedForecastUnscheduledEstimate,
} from '@actual-app/core/types/models/forecast';
import { v4 as uuidv4 } from 'uuid';

import { AppliedFilters } from '#components/filters/AppliedFilters';
import { SectionLabel } from '#components/forms';
import { useAccounts } from '#hooks/useAccounts';

import { MAX_FORECAST_SERIES } from './balanceForecastSeries';
import { ForecastFilterButton } from './ForecastFilterButton';
import {
  applyFilterUpdate,
  INLINE_APPLIED_FILTERS_STYLE,
} from './forecastFilterUpdate';
import { ForecastSeriesKey } from './ForecastSeriesKey';
import { ForecastUnscheduledEstimateEditor } from './ForecastUnscheduledEstimateEditor';
import type { EstimateDateRangeBounds } from './ForecastUnscheduledEstimateEditor';

export function ForecastSeriesEditor({
  series,
  resolvedEstimates,
  estimateDateRangeBounds,
  onChange,
}: {
  series: ForecastSeries[];
  /** Estimates as last resolved by each line's forecast, keyed by line ID. */
  resolvedEstimates?: Record<
    string,
    ResolvedForecastUnscheduledEstimate | undefined
  >;
  estimateDateRangeBounds: EstimateDateRangeBounds;
  onChange: (series: ForecastSeries[]) => void;
}) {
  const { t } = useTranslation();
  const { data: accounts = [] } = useAccounts();

  function updateLine(id: string, changes: Partial<ForecastSeries>) {
    onChange(
      series.map(line => (line.id === id ? { ...line, ...changes } : line)),
    );
  }

  return (
    <View
      id="forecast-series-editor"
      style={{ gap: 12, padding: '16px 0', flexShrink: 0 }}
    >
      {series.map((line, index) => (
        <View
          key={line.id}
          role="group"
          aria-label={t('Forecast line {{number}}', { number: index + 1 })}
          style={{
            gap: 12,
            padding: 12,
            // tableBorder is nearly invisible on tableBackground in light mode
            border: `1px solid ${theme.tableBorderSeparator}`,
            borderRadius: 6,
            backgroundColor: theme.tableBackground,
          }}
        >
          <SpaceBetween gap={8}>
            <ForecastSeriesKey
              index={index}
              name={t('Line {{number}}', { number: index + 1 })}
            />
            <Input
              aria-label={t('Line {{number}} name', { number: index + 1 })}
              value={line.name}
              maxLength={80}
              onChange={event =>
                updateLine(line.id, { name: event.target.value })
              }
              style={{ width: 200, maxWidth: '100%' }}
            />
            <Button
              variant="bare"
              isDisabled={series.length === 1}
              aria-label={t('Remove line {{number}}', { number: index + 1 })}
              onPress={() =>
                onChange(series.filter(item => item.id !== line.id))
              }
              style={{ marginLeft: 'auto' }}
            >
              <Trans>Remove</Trans>
            </Button>
          </SpaceBetween>
          <View style={{ gap: 8 }}>
            <SectionLabel
              title={t('Transactions')}
              style={{ marginBottom: 0 }}
            />
            <SpaceBetween gap={8}>
              <ForecastFilterButton
                onApply={filter =>
                  updateLine(
                    line.id,
                    applyFilterUpdate(
                      line.conditions,
                      line.conditionsOp,
                      filter,
                    ),
                  )
                }
              />
              {line.conditions.length ? (
                <AppliedFilters
                  style={INLINE_APPLIED_FILTERS_STYLE}
                  conditions={line.conditions}
                  conditionsOp={line.conditionsOp}
                  onUpdate={(oldFilter, newFilter) =>
                    updateLine(line.id, {
                      conditions: line.conditions.map(filter =>
                        filter === oldFilter ? newFilter : filter,
                      ),
                    })
                  }
                  onDelete={deleted =>
                    updateLine(line.id, {
                      conditions: line.conditions.filter(
                        filter => filter !== deleted,
                      ),
                    })
                  }
                  onConditionsOpChange={conditionsOp =>
                    updateLine(line.id, { conditionsOp })
                  }
                />
              ) : (
                <span style={{ color: theme.pageTextLight }}>
                  <Trans>No filters, includes all transactions</Trans>
                </span>
              )}
            </SpaceBetween>
            {line.accounts !== undefined && (
              <SpaceBetween gap={8}>
                <span>
                  <Trans>Saved account selection</Trans>:{' '}
                  {accounts
                    .filter(account => line.accounts?.includes(account.id))
                    .map(account => account.name)
                    .join(', ') || t('No accounts')}
                </span>
                <Button
                  variant="bare"
                  onPress={() => updateLine(line.id, { accounts: undefined })}
                >
                  <Trans>Clear account limit</Trans>
                </Button>
              </SpaceBetween>
            )}
          </View>
          <View style={{ borderTop: `1px solid ${theme.tableBorder}` }} />
          <ForecastUnscheduledEstimateEditor
            lineId={line.id}
            lineName={
              line.name.trim() || t('Line {{number}}', { number: index + 1 })
            }
            estimate={line.unscheduledEstimate}
            resolved={resolvedEstimates?.[line.id]}
            dateRangeBounds={estimateDateRangeBounds}
            onChange={unscheduledEstimate =>
              updateLine(line.id, { unscheduledEstimate })
            }
          />
        </View>
      ))}
      <SpaceBetween gap={12}>
        <Button
          isDisabled={series.length >= MAX_FORECAST_SERIES}
          onPress={() =>
            onChange([
              ...series,
              {
                id: uuidv4(),
                name: t('Line {{number}}', { number: series.length + 1 }),
                conditions: [],
                conditionsOp: 'and',
              },
            ])
          }
        >
          <Trans>Add line</Trans>
        </Button>
        <span style={{ color: theme.pageTextLight }}>
          <Trans>
            Compare up to four lines. To combine accounts, select them in one
            line's filters.
          </Trans>
        </span>
      </SpaceBetween>
    </View>
  );
}
