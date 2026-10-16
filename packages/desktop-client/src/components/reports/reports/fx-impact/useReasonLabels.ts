import { useTranslation } from 'react-i18next';

import type { FxImpactReason } from '@actual-app/core/types/models';

export function useReasonLabels(): Record<FxImpactReason, string> {
  const { t } = useTranslation();
  return {
    'rate-unavailable': t('Rate unavailable'),
    'precision-unavailable': t('Recorded precision unavailable'),
    'amount-out-of-range': t('Amount exceeds supported bounds'),
    'native-missing': t('Native amount missing'),
    'sign-mismatch': t('Sign mismatch'),
    'stale-encoding': t('Recorded in an earlier currency'),
    'transfer-link-broken': t('Transfer link broken'),
    'transfer-direction-invalid': t('Transfer direction invalid'),
    'transfer-quantity-mismatch': t('Transfer amounts differ'),
    'family-sum-mismatch': t('Split does not add up'),
    'exchange-family-ambiguous': t('Exchange fee unclear'),
  };
}
