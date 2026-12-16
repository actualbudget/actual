import React from 'react';
import { useTranslation } from 'react-i18next';

import { Select } from '@actual-app/components/select';
import { theme } from '@actual-app/components/theme';
import { numberFormats } from '@actual-app/core/shared/util';
import { css } from '@emotion/css';

import { Checkbox } from '#components/forms';
import { useDaysOfWeek } from '#hooks/useDaysOfWeek';
import { dateFormats } from '#util/budgetFormats';

import { SettingsRow } from './SettingsRow';

type FormatFieldsProps = {
  // Tells these fields from another form's on the same page
  idPrefix: string;
  numberFormat: string;
  isFractionHidden: boolean;
  dateFormat: string;
  firstDayOfWeekIdx: string;
  onNumberFormatChange: (numberFormat: string) => void;
  onIsFractionHiddenChange: (isFractionHidden: boolean) => void;
  onDateFormatChange: (dateFormat: string) => void;
  onFirstDayOfWeekIdxChange: (firstDayOfWeekIdx: string) => void;
};

/**
 * The rows that set how a budget writes numbers and dates, for inside a
 * `SettingsGroup`. They hold no value of their own: the settings page keeps
 * it in the budget, the new budget page until the budget exists.
 */
export function FormatFields({
  idPrefix,
  numberFormat,
  isFractionHidden,
  dateFormat,
  firstDayOfWeekIdx,
  onNumberFormatChange,
  onIsFractionHiddenChange,
  onDateFormatChange,
  onFirstDayOfWeekIdxChange,
}: FormatFieldsProps) {
  const { t } = useTranslation();
  const daysOfWeek = useDaysOfWeek();
  const hideFractionId = `${idPrefix}-textDecimal`;
  const numberFormatId = `${idPrefix}-numberFormat`;
  const dateFormatId = `${idPrefix}-dateFormat`;
  const firstDayOfWeekId = `${idPrefix}-firstDayOfWeek`;

  const selectButtonClassName = css({
    '&[data-hovered]': {
      backgroundColor: theme.buttonNormalBackgroundHover,
    },
  });

  return (
    <>
      <SettingsRow
        htmlFor={numberFormatId}
        titleId={getTitleId(numberFormatId)}
        title={t('Number format')}
        control={
          <Select<string>
            key={String(isFractionHidden)} // needed because label does not update
            id={numberFormatId}
            aria-labelledby={getSelectName(numberFormatId)}
            value={numberFormat}
            onChange={onNumberFormatChange}
            options={numberFormats.map(format => [
              format.value,
              isFractionHidden ? format.labelNoFraction : format.label,
            ])}
            className={selectButtonClassName}
          />
        }
      />
      <SettingsRow
        htmlFor={hideFractionId}
        title={t('Hide decimal places')}
        control={
          <Checkbox
            id={hideFractionId}
            checked={isFractionHidden}
            onChange={event =>
              onIsFractionHiddenChange(event.currentTarget.checked)
            }
            style={{ marginRight: 0 }}
          />
        }
      />
      <SettingsRow
        htmlFor={dateFormatId}
        titleId={getTitleId(dateFormatId)}
        title={t('Date format')}
        control={
          <Select<string>
            id={dateFormatId}
            aria-labelledby={getSelectName(dateFormatId)}
            value={dateFormat}
            onChange={onDateFormatChange}
            options={dateFormats.map(format => [format.value, format.label])}
            className={selectButtonClassName}
          />
        }
      />
      <SettingsRow
        htmlFor={firstDayOfWeekId}
        titleId={getTitleId(firstDayOfWeekId)}
        title={t('First day of the week')}
        control={
          <Select<string>
            id={firstDayOfWeekId}
            aria-labelledby={getSelectName(firstDayOfWeekId)}
            value={firstDayOfWeekIdx}
            onChange={onFirstDayOfWeekIdxChange}
            options={Object.entries(daysOfWeek)}
            className={selectButtonClassName}
          />
        }
      />
    </>
  );
}

function getTitleId(selectId: string) {
  return `${selectId}-title`;
}

// A select says only what it stands at. Named by the title of its row as
// well, it also says what that is the value of
function getSelectName(selectId: string) {
  return `${getTitleId(selectId)} ${selectId}`;
}
