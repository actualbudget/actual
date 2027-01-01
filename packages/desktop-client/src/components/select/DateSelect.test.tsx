import { act, render, screen } from '@testing-library/react';

import { TestProviders } from '#mocks';

import { DateSelect } from './DateSelect';

describe('DateSelect', () => {
  it('saves the typed date when the field is left right after typing', async () => {
    const onSelect = vi.fn();
    render(
      <DateSelect
        value="2017-01-01"
        dateFormat="MM/dd/yyyy"
        onSelect={onSelect}
      />,
      { wrapper: TestProviders },
    );
    const input = screen.getByRole<HTMLInputElement>('textbox');
    act(() => input.focus());

    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', false);
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )?.set?.call(input, '12/20/2016');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.blur();
    vi.unstubAllGlobals();

    expect(onSelect).toHaveBeenCalledExactlyOnceWith('2016-12-20');
  });
});
