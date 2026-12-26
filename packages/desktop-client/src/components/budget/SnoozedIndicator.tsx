import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';

import { theme } from '@actual-app/components/theme';

type SnoozedIndicatorProps = {
  style?: CSSProperties;
};

export function SnoozedIndicator({ style }: SnoozedIndicatorProps) {
  const { t } = useTranslation();
  const label = t('Snoozed for this month');

  return (
    <svg
      width={12}
      height={12}
      viewBox="0 0 12 12"
      role="img"
      aria-label={label}
      fill="none"
      stroke={theme.pageTextLight}
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ flexShrink: 0, ...style }}
    >
      <title>{label}</title>
      <path d="M1 5.5h5L1 11h5" />
      <path d="M8 1h3L8 4.5h3" />
    </svg>
  );
}
