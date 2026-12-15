import React from 'react';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';

import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { spacing } from '@actual-app/components/tokens';
import { numberFormats } from '@actual-app/core/shared/util';

import { FormatFields } from '#components/settings/FormatFields';
import { useDaysOfWeek } from '#hooks/useDaysOfWeek';
import { dateFormats } from '#util/budgetFormats';

import { CollapsibleSection } from './CollapsibleSection';

type FormattingOptionsProps = Omit<
  ComponentProps<typeof FormatFields>,
  'idPrefix'
> & {
  isExpanded: boolean;
  onIsExpandedChange: (isExpanded: boolean) => void;
};

/**
 * How the new budget writes numbers and dates. Folded away until asked for,
 * as the values it starts on suit most: its heading says what they are.
 */
export function FormattingOptions({
  isExpanded,
  onIsExpandedChange,
  ...formats
}: FormattingOptionsProps) {
  const { t } = useTranslation();
  const daysOfWeek = useDaysOfWeek();

  const numberFormat = numberFormats.find(
    format => format.value === formats.numberFormat,
  );
  const dateFormat = dateFormats.find(
    format => format.value === formats.dateFormat,
  );
  const summary = [
    formats.isFractionHidden
      ? numberFormat?.labelNoFraction
      : numberFormat?.label,
    dateFormat?.label,
    daysOfWeek[Number(formats.firstDayOfWeekIdx)],
  ]
    .filter(part => part != null)
    .join(' · ');

  return (
    <CollapsibleSection
      title={t('Formatting')}
      summary={summary}
      isExpanded={isExpanded}
      onIsExpandedChange={onIsExpandedChange}
    >
      <Text
        style={{
          ...styles.smallText,
          // In line with the rows below it
          padding: `0 ${spacing.lg}px`,
          lineHeight: 1.5,
          color: theme.settingsCardTextSubdued,
        }}
      >
        {t(
          'Set from the region of this device. You can change these at any time in the settings.',
        )}
      </Text>
      <FormatFields idPrefix="new-budget" {...formats} />
    </CollapsibleSection>
  );
}
