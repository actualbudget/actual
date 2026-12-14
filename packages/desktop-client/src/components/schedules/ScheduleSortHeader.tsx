import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { SvgArrowDown, SvgArrowUp } from '@actual-app/components/icons/v1';
import { theme } from '@actual-app/components/theme';

import type { ScheduleSortDirection } from './scheduleSort';

type ScheduleSortHeaderProps = {
  children: ReactNode;
  label: string;
  direction: ScheduleSortDirection | null;
  onPress: () => void;
};

export function ScheduleSortHeader({
  children,
  label,
  direction,
  onPress,
}: ScheduleSortHeaderProps) {
  const { t } = useTranslation();

  let ariaLabel = t('Sort by {{column}}', { column: label });
  if (direction === 'asc') {
    ariaLabel = t('{{column}}, sorted ascending', { column: label });
  } else if (direction === 'desc') {
    ariaLabel = t('{{column}}, sorted descending', { column: label });
  }

  return (
    <Button
      variant="bare"
      aria-label={ariaLabel}
      onPress={onPress}
      style={{
        justifyContent: 'flex-start',
        // Like the transactions table: keep the button's padding and shift
        // it left so the label stays aligned with the column's values
        marginLeft: -5,
        // Fit the label rather than the whole column, but never overflow it
        alignSelf: 'flex-start',
        maxWidth: 'calc(100% + 5px)',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        // Match the other table header labels
        color: theme.tableHeaderText,
        fontSize: 'inherit',
        fontWeight: 'inherit',
      }}
    >
      {children}
      {direction === 'asc' && (
        <SvgArrowDown width={10} height={10} style={{ marginLeft: 5 }} />
      )}
      {direction === 'desc' && (
        <SvgArrowUp width={10} height={10} style={{ marginLeft: 5 }} />
      )}
    </Button>
  );
}
