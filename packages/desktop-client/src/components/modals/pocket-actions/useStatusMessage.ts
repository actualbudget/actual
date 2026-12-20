import { useTranslation } from 'react-i18next';

import type {
  PocketTransferResult,
  PocketWriteResult,
} from '@actual-app/core/server/budget/pocket-flows';

export function useStatusMessage() {
  const { t } = useTranslation();
  return (result: PocketWriteResult | PocketTransferResult) => {
    switch (result.status) {
      case 'ok':
        return null;
      case 'encoding-mismatch':
        return t(
          'The amount was read in another currency or precision. Enter it again.',
        );
      case 'pair-encoding-mismatch':
        return t(
          'An assignment in this slot is recorded in another currency. Enter it again first.',
        );
      case 'owner-unresolved':
        return t('This slot has no resolved owner.');
      case 'rate-unavailable':
        return t('No exchange rate is available for this date.');
      default:
        return null;
    }
  };
}
