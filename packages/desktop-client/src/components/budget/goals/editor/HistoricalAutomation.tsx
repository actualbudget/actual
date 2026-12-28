import { useTranslation } from 'react-i18next';

import { useResponsive } from '@actual-app/components/hooks/useResponsive';
import { Select } from '@actual-app/components/select';
import { SpaceBetween } from '@actual-app/components/space-between';
import { WEEKDAYS } from '@actual-app/core/shared/months';
import type {
  AverageTemplate,
  CopyTemplate,
  WeeklyAverageTemplate,
} from '@actual-app/core/types/models/templates';

import { updateTemplate } from '#components/budget/goals/actions';
import type { Action } from '#components/budget/goals/actions';
import { AmountAdjustment } from '#components/budget/goals/editor/AmountAdjustment';
import {
  DESKTOP_FIELD_GAP,
  MOBILE_FIELD_GAP,
  STACKED_FIELD_FLEX,
} from '#components/budget/goals/editor/fieldLayout';
import { WholeNumberInput } from '#components/budget/goals/editor/WholeNumberInput';
import { FormField, FormLabel } from '#components/forms';
import { useDaysOfWeek } from '#hooks/useDaysOfWeek';

// The dropdown lists Monday first; `WEEKDAYS` itself is Sunday first to match
// `Date.getDay()`.
const WEEKDAY_OPTION_ORDER = [1, 2, 3, 4, 5, 6, 0];

type HistoricalAutomationProps = {
  template: CopyTemplate | AverageTemplate | WeeklyAverageTemplate;
  dispatch: (action: Action) => void;
};

export const HistoricalAutomation = ({
  template,
  dispatch,
}: HistoricalAutomationProps) => {
  const { t } = useTranslation();
  const daysOfWeek = useDaysOfWeek();
  const { isNarrowWidth } = useResponsive();
  const fieldFlex = isNarrowWidth ? STACKED_FIELD_FLEX : 1;

  const setPeriods = (periods: number) => {
    switch (template.type) {
      case 'average':
        dispatch(updateTemplate({ type: 'average', numMonths: periods }));
        break;
      case 'weeklyAverage':
        dispatch(updateTemplate({ type: 'weeklyAverage', numWeeks: periods }));
        break;
      case 'copy':
        dispatch(updateTemplate({ type: 'copy', lookBack: periods }));
        break;
      default:
        throw new Error(
          `Unknown historical template: ${String(template satisfies never)}`,
        );
    }
  };

  return (
    <>
      <SpaceBetween
        gap={isNarrowWidth ? MOBILE_FIELD_GAP : DESKTOP_FIELD_GAP}
        style={{ marginTop: 10 }}
      >
        <FormField style={{ flex: fieldFlex }}>
          <FormLabel title={t('Mode')} htmlFor="mode-field" />
          <Select
            id="mode-field"
            key="mode-picker"
            options={[
              ['copy', t('Copy a previous month')],
              ['average', t('Average of previous months')],
              ['weeklyAverage', t('Average of previous weeks')],
            ]}
            value={template.type}
            onChange={type => dispatch(updateTemplate({ type }))}
          />
        </FormField>
        <FormField style={{ flex: fieldFlex }}>
          <FormLabel
            title={
              template.type === 'weeklyAverage'
                ? t('Number of weeks back')
                : t('Number of months back')
            }
            htmlFor="look-back-field"
          />
          <WholeNumberInput
            id="look-back-field"
            min={1}
            value={getPeriodCount(template)}
            onChangeNumber={setPeriods}
          />
        </FormField>
        {template.type === 'weeklyAverage' && (
          <FormField style={{ flex: fieldFlex }}>
            <FormLabel title={t('Once every')} htmlFor="weekday-field" />
            <Select
              id="weekday-field"
              options={WEEKDAY_OPTION_ORDER.map(
                dayOfWeek =>
                  [WEEKDAYS[dayOfWeek], daysOfWeek[dayOfWeek]] as const,
              )}
              value={template.weekday}
              onChange={weekday =>
                dispatch(updateTemplate({ type: 'weeklyAverage', weekday }))
              }
            />
          </FormField>
        )}
      </SpaceBetween>
      {(template.type === 'average' || template.type === 'weeklyAverage') && (
        <AmountAdjustment template={template} dispatch={dispatch} />
      )}
    </>
  );
};

function getPeriodCount(
  template: CopyTemplate | AverageTemplate | WeeklyAverageTemplate,
): number {
  switch (template.type) {
    case 'average':
      return template.numMonths;
    case 'weeklyAverage':
      return template.numWeeks;
    case 'copy':
      return template.lookBack;
    default:
      throw new Error(
        `Unknown historical template: ${String(template satisfies never)}`,
      );
  }
}
