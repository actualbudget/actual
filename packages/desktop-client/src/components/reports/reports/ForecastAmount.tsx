import { FinancialText } from '#components/FinancialText';
import { PrivacyFilter } from '#components/PrivacyFilter';
import { useFormat } from '#hooks/useFormat';

export function ForecastAmount({
  amount,
  inline = false,
}: {
  amount: number;
  /** Set when the amount is part of running text. */
  inline?: boolean;
}) {
  const format = useFormat();
  return (
    <FinancialText style={{ whiteSpace: 'nowrap' }}>
      <PrivacyFilter style={inline ? INLINE_PRIVACY_STYLE : undefined}>
        {format(amount, 'financial-with-sign')}
      </PrivacyFilter>
    </FinancialText>
  );
}

// The redaction font is narrower than digits; centering it inside a sentence
// splits the leftover width evenly instead of leaving a gap after it.
const INLINE_PRIVACY_STYLE = {
  ' > div:nth-child(2)': { alignItems: 'center' },
};
