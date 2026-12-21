import {
  isInsideAutocompleteModal,
  isInsidePopoverLayer,
} from './popoverSelectors';

function elementInside(html: string): Element {
  const root = document.createElement('div');
  root.innerHTML = html;
  document.body.appendChild(root);
  const target = root.querySelector('button');
  if (!target) {
    throw new Error('Test markup needs a button');
  }
  return target;
}

describe('popoverSelectors', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('finds every autocomplete modal', () => {
    for (const name of ['account', 'payee', 'category', 'account-group']) {
      const target = elementInside(
        `<div data-testid="${name}-autocomplete-modal"><button type="button">Pick</button></div>`,
      );
      expect(isInsideAutocompleteModal(target)).toBe(true);
      expect(isInsidePopoverLayer(target)).toBe(true);
    }
  });

  it('finds popover and datepicker and dialog layers', () => {
    expect(
      isInsidePopoverLayer(
        elementInside(
          '<div data-popover><button type="button">Pick</button></div>',
        ),
      ),
    ).toBe(true);
    expect(
      isInsidePopoverLayer(
        elementInside(
          '<div class="pika-single"><button type="button">Pick</button></div>',
        ),
      ),
    ).toBe(true);
    expect(
      isInsidePopoverLayer(
        elementInside(
          '<div role="dialog"><button type="button">Pick</button></div>',
        ),
      ),
    ).toBe(true);
  });

  it('leaves plain page content outside every layer', () => {
    const target = elementInside('<button type="button">Outside</button>');
    expect(isInsideAutocompleteModal(target)).toBe(false);
    expect(isInsidePopoverLayer(target)).toBe(false);
  });
});
