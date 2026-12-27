/**
 * Selectors for the floating layers that can sit above a popover.
 *
 * Keep them in one place so every outside click check agrees on what
 * counts as inside. Add a new layer here instead of hardcoding its
 * selector at each call site.
 */
export const POPOVER_SELECTOR = '[data-popover]';

export const AUTOCOMPLETE_MODAL_SELECTORS = [
  '[data-testid="account-autocomplete-modal"]',
  '[data-testid="payee-autocomplete-modal"]',
  '[data-testid="category-autocomplete-modal"]',
  '[data-testid="account-group-autocomplete-modal"]',
] as const;

export const DATEPICKER_SELECTOR = '.pika-single';

export const DIALOG_SELECTOR = '[role="dialog"]';

export const POPOVER_LAYER_SELECTORS = [
  POPOVER_SELECTOR,
  ...AUTOCOMPLETE_MODAL_SELECTORS,
  DATEPICKER_SELECTOR,
  DIALOG_SELECTOR,
] as const;

export function isInsideAutocompleteModal(element: Element): boolean {
  return AUTOCOMPLETE_MODAL_SELECTORS.some(
    selector => element.closest(selector) != null,
  );
}

export function isInsidePopoverLayer(element: Element): boolean {
  return POPOVER_LAYER_SELECTORS.some(
    selector => element.closest(selector) != null,
  );
}
