import { useTranslation } from 'react-i18next';

import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';

import type { CorrectionMode } from '#components/accounts/CorrectionPreview';

/** The two correction modes, listed in the order given (the default first). */
export function ModeChoice({
  mode,
  order,
  onChange,
  disabled = false,
}: {
  mode: CorrectionMode;
  order: [CorrectionMode, CorrectionMode];
  onChange: (mode: CorrectionMode) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const labels: Record<CorrectionMode, { title: string; detail: string }> = {
    keep: {
      title: t('Keep the numbers'),
      detail: t(
        "Each amount keeps its number in the new currency; budget amounts are recalculated at each date's rate.",
      ),
    },
    convert: {
      title: t('Convert existing amounts'),
      detail: t(
        "Each budget amount stays the same; amounts in the new currency are calculated at each date's rate.",
      ),
    },
  };
  return (
    <View role="radiogroup" aria-label={t('Mode')} style={{ gap: 6 }}>
      {order.map(value => (
        <label
          key={value}
          style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}
        >
          <input
            type="radio"
            name="correction-mode"
            value={value}
            checked={mode === value}
            disabled={disabled}
            onChange={() => onChange(value)}
          />
          <View>
            <Text style={{ fontWeight: 600 }}>{labels[value].title}</Text>
            <Text style={{ color: theme.pageTextSubdued }}>
              {labels[value].detail}
            </Text>
          </View>
        </label>
      ))}
    </View>
  );
}
