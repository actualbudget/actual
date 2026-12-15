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

  const selectButtonClassName = css({
    '&[data-hovered]': {
      backgroundColor: theme.buttonNormalBackgroundHover,
    },
  });

  return (
    <>
      <SettingsRow
        title={t('Number format')}
        control={
          <Select<string>
            key={String(isFractionHidden)} // needed because label does not update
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
        title={t('Date format')}
        control={
          <Select<string>
            value={dateFormat}
            onChange={onDateFormatChange}
            options={dateFormats.map(format => [format.value, format.label])}
            className={selectButtonClassName}
          />
        }
      />
      <SettingsRow
        title={t('First day of the week')}
        control={
          <Select<string>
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
