import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { View } from '@actual-app/components/view';
import * as monthUtils from '@actual-app/core/shared/months';
import type { FxImpactWidget, TimeFrame } from '@actual-app/core/types/models';

import { DateRange } from '#components/reports/DateRange';
import { LoadingIndicator } from '#components/reports/LoadingIndicator';
import { ReportCard } from '#components/reports/ReportCard';
import { ReportCardName } from '#components/reports/ReportCardName';
import { calculateTimeRange } from '#components/reports/reportRanges';
import { fxImpactSelection, useFxImpact } from '#hooks/useFxImpact';
import { useMulticurrencyAvailable } from '#hooks/useMulticurrencyAvailable';

import { FxImpactSummary } from './FxImpactSummary';

/** The last twelve months, moving with the current month. */
export function defaultFxImpactTimeFrame(): TimeFrame {
  return {
    start: monthUtils.subMonths(monthUtils.currentMonth(), 11),
    end: monthUtils.currentMonth(),
    mode: 'sliding-window',
  };
}

type FxImpactCardProps = {
  widgetId: string;
  isEditing?: boolean;
  meta?: FxImpactWidget['meta'];
  onMetaChange: (newMeta: FxImpactWidget['meta']) => void;
};

export function FxImpactCard({
  widgetId,
  isEditing,
  meta = {},
  onMetaChange,
}: FxImpactCardProps) {
  const { t } = useTranslation();
  const isAvailable = useMulticurrencyAvailable();
  const [nameMenuOpen, setNameMenuOpen] = useState(false);

  const [start, end] = calculateTimeRange(
    meta?.timeFrame,
    defaultFxImpactTimeFrame(),
  );
  const selection = fxImpactSelection(
    start,
    end,
    meta?.accounts,
    meta?.currencies,
  );
  // An unavailable budget keeps the saved configuration and reads nothing.
  const { data, isError } = useFxImpact(isAvailable ? selection : null);

  return (
    <ReportCard
      widgetId={widgetId}
      isEditing={isEditing}
      disableClick={nameMenuOpen}
      to={`/reports/fx-impact/${widgetId}`}
      onRename={() => setNameMenuOpen(true)}
    >
      <View style={{ flex: 1, padding: 16, gap: 8 }}>
        <View>
          <ReportCardName
            name={meta?.name || t('FX impact')}
            isEditing={nameMenuOpen}
            onChange={newName => {
              onMetaChange({ ...meta, name: newName });
              setNameMenuOpen(false);
            }}
            onClose={() => setNameMenuOpen(false)}
          />
          <DateRange
            start={monthUtils.getMonth(start)}
            end={monthUtils.getMonth(end)}
          />
        </View>
        {!isAvailable ? (
          <p style={{ margin: 0 }}>
            <Trans>
              The FX impact report needs multicurrency, which is turned off for
              this budget.
            </Trans>
          </p>
        ) : !selection ? (
          <p style={{ margin: 0 }}>
            <Trans>Choose a range of 120 months or fewer.</Trans>
          </p>
        ) : data ? (
          <>
            <FxImpactSummary result={data} compact />
            {isError && (
              <p role="alert" style={{ margin: 0 }}>
                <Trans>
                  Could not refresh. These figures are from the last successful
                  read.
                </Trans>
              </p>
            )}
          </>
        ) : isError ? (
          <p role="alert" style={{ margin: 0 }}>
            <Trans>Could not load the FX impact report.</Trans>
          </p>
        ) : (
          <LoadingIndicator />
        )}
      </View>
    </ReportCard>
  );
}
