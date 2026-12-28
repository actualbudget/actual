// @ts-strict-ignore
import React from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { useDateFormat } from '#hooks/useDateFormat';
import { useSyncedPref } from '#hooks/useSyncedPref';
import { saveSyncedPrefs } from '#prefs/prefsSlice';
import { useDispatch } from '#redux';

import { FormatFields } from './FormatFields';
import { SettingsGroup } from './SettingsGroup';

export function FormatSettings() {
  const { t } = useTranslation();
  const dispatch = useDispatch();

  const [_firstDayOfWeekIdx, setFirstDayOfWeekIdxPref] =
    useSyncedPref('firstDayOfWeekIdx'); // Sunday;
  const firstDayOfWeekIdx = _firstDayOfWeekIdx || '0';
  const dateFormat = useDateFormat() || 'MM/dd/yyyy';
  const [, setDateFormatPref] = useSyncedPref('dateFormat');
  const [_numberFormat] = useSyncedPref('numberFormat');
  const numberFormat = _numberFormat || 'comma-dot';
  const [hideFraction, setHideFractionPref] = useSyncedPref('hideFraction');

  return (
    <SettingsGroup
      title={t('Formatting')}
      description={
        <Trans>
          <span>Formatting</span> does not affect how budget data is stored, and
          can be changed at any time.
        </Trans>
      }
    >
      <FormatFields
        idPrefix="settings"
        numberFormat={numberFormat}
        isFractionHidden={String(hideFraction) === 'true'}
        dateFormat={dateFormat}
        firstDayOfWeekIdx={firstDayOfWeekIdx}
        onNumberFormatChange={format => {
          void dispatch(saveSyncedPrefs({ prefs: { numberFormat: format } }));
        }}
        onIsFractionHiddenChange={isFractionHidden =>
          setHideFractionPref(String(isFractionHidden))
        }
        onDateFormatChange={format => setDateFormatPref(format)}
        onFirstDayOfWeekIdxChange={idx => setFirstDayOfWeekIdxPref(idx)}
      />
    </SettingsGroup>
  );
}
