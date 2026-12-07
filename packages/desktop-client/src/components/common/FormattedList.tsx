import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { useFormatList } from '#hooks/useFormatList';

type FormattedListProps = {
  items: ReactNode[];
};

// Renders items as a localized list ("a, b and c"). Being a childless element,
// it can sit inside <Trans> as a stable placeholder regardless of item count.
export function FormattedList({ items }: FormattedListProps) {
  const { i18n } = useTranslation();
  return <>{useFormatList(items, i18n.language)}</>;
}
