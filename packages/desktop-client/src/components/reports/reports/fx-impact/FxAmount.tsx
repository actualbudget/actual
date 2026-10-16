import { Trans } from 'react-i18next';

import { FinancialText } from '#components/FinancialText';
import { PrivacyFilter } from '#components/PrivacyFilter';
import { useFormat } from '#hooks/useFormat';

/** A base amount: unknown is Unavailable, never zero; gains carry a plus sign. */
export function FxAmount({ value }: { value: number | null }) {
  const format = useFormat();
  if (value === null) return <Trans>Unavailable</Trans>;
  return (
    <PrivacyFilter>
      <FinancialText>
        {value > 0 ? '+' : ''}
        {format(value, 'financial')}
      </FinancialText>
    </PrivacyFilter>
  );
}
