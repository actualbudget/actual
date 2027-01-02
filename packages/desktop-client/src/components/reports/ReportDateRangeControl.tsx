import { useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { DateRangePicker } from '@actual-app/components/date-range-picker';
import type {
  DateRangeGranularity,
  DateRangePreset,
} from '@actual-app/components/date-range-picker';
import * as monthUtils from '@actual-app/core/shared/months';
import type { TimeFrame } from '@actual-app/core/types/models';
import type { SyncedPrefs } from '@actual-app/core/types/prefs';

import { getFirstDayOfWeek } from '#components/select/getFirstDayOfWeek';
import { useDateFormat } from '#hooks/useDateFormat';
import { useLanguage } from '#hooks/useLocale';

import { buildDateRangePresets } from './dateRangePresets';
import { calculateTimeRange } from './reportRanges';

export type ReportDateRangeControlProps = {
  start: TimeFrame['start'];
  end: TimeFrame['end'];
  mode?: TimeFrame['mode'];
  show1Month?: boolean;
  showFutureRange?: boolean;
  hideModeToggle?: boolean;
  allMonths: Array<{ name: string }>;
  earliestTransaction: string;
  latestTransaction: string;
  firstDayOfWeekIdx?: SyncedPrefs['firstDayOfWeekIdx'];
  onChangeDates: (
    start: TimeFrame['start'],
    end: TimeFrame['end'],
    mode: TimeFrame['mode'],
  ) => void;
  // Granularities the picker offers; defaults to month-only. In day mode the
  // picker emits `yyyy-MM-dd` start/end.
  granularities?: DateRangeGranularity[];
  dateRangePresets?: DateRangePreset[];
};

/** The Live/Static toggle and date range picker shared by report headers. */
export function ReportDateRangeControl({
  start,
  end,
  mode,
  show1Month,
  showFutureRange,
  hideModeToggle,
  allMonths,
  earliestTransaction,
  latestTransaction,
  firstDayOfWeekIdx,
  onChangeDates,
  granularities,
  dateRangePresets,
}: ReportDateRangeControlProps) {
  const { t } = useTranslation();
  const language = useLanguage();
  const dateFormat = useDateFormat() || 'MM/dd/yyyy';

  const presets: DateRangePreset[] = buildDateRangePresets({
    t,
    onSelectRange: range => onChangeDates(...range),
    earliestTransaction,
    latestTransaction,
    show1Month,
    showFutureRange,
    includeAllTime: allMonths.length > 0,
    firstDayOfWeekIdx,
  });

  return (
    <>
      {mode && !hideModeToggle && (
        <Button
          variant={mode === 'static' ? 'normal' : 'primary'}
          onPress={() => {
            const newMode = mode === 'static' ? 'sliding-window' : 'static';
            const [newStart, newEnd] = calculateTimeRange({
              start,
              end,
              mode: newMode,
            });

            onChangeDates(newStart, newEnd, newMode);
          }}
        >
          {mode === 'static' ? t('Static') : t('Live')}
        </Button>
      )}

      <DateRangePicker
        start={start}
        end={end}
        granularities={granularities}
        // allMonths is newest-first and may be empty before reports load.
        minDate={
          allMonths.length
            ? allMonths[allMonths.length - 1].name
            : monthUtils.currentMonth()
        }
        maxDate={
          showFutureRange
            ? undefined
            : allMonths.length
              ? allMonths[0].name
              : monthUtils.currentMonth()
        }
        firstDayOfWeek={getFirstDayOfWeek(firstDayOfWeekIdx)}
        locale={language}
        formatDayLabel={date => monthUtils.format(date, dateFormat)}
        labels={{
          selectBy: t('Select by'),
          quickSelect: t('Quick select'),
          month: t('Month'),
          day: t('Day'),
          previous: t('Previous'),
          next: t('Next'),
          previousMonth: t('Previous month'),
          nextMonth: t('Next month'),
          year: t('Year'),
          dateRange: t('Date range'),
        }}
        presets={dateRangePresets ?? presets}
        onChangeDates={(newStart, newEnd) =>
          onChangeDates(newStart, newEnd, 'static')
        }
      />
    </>
  );
}
