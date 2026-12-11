import type { SummaryFontSizeMode } from '@actual-app/core/types/models';
import type { TFunction } from 'i18next';

// The ways a summary card can size its number, with the names users see.
// Shared by the card's menu and the full-page report so both offer the same
// choices in the same order.
export function getSummaryFontSizeModeOptions(
  t: TFunction,
): [SummaryFontSizeMode, string][] {
  return [
    ['matched', t('Match other cards')],
    ['dynamic', t('Fit to card')],
    ['static', t('Fixed size')],
  ];
}
