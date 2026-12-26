import * as React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import { Input } from './Input';

function renderInput() {
  const onKeyDown = vi.fn();
  const onParentKeyDown = vi.fn();
  const onParentKeyUp = vi.fn();
  const onEnter = vi.fn();
  render(
    <div onKeyDown={onParentKeyDown} onKeyUp={onParentKeyUp}>
      <Input aria-label="Notes" onKeyDown={onKeyDown} onEnter={onEnter} />
    </div>,
  );
  const input = screen.getByRole('textbox');
  return { input, onKeyDown, onParentKeyDown, onParentKeyUp, onEnter };
}

describe('Input', () => {
  it('leaves the Enter that confirms an IME composition to the IME', () => {
    const { input, onKeyDown, onParentKeyDown, onParentKeyUp, onEnter } =
      renderInput();

    fireEvent.keyDown(input, { key: 'Enter', keyCode: 229, isComposing: true });
    fireEvent.keyUp(input, { key: 'Enter', keyCode: 13 });

    expect(onKeyDown).not.toHaveBeenCalled();
    expect(onParentKeyDown).not.toHaveBeenCalled();
    expect(onParentKeyUp).not.toHaveBeenCalled();
    expect(onEnter).not.toHaveBeenCalled();
  });

  it('handles the next Enter after the composition', () => {
    const { input, onKeyDown, onParentKeyDown, onParentKeyUp, onEnter } =
      renderInput();

    fireEvent.keyDown(input, { key: 'Enter', keyCode: 229, isComposing: true });
    fireEvent.keyUp(input, { key: 'Enter', keyCode: 13 });
    fireEvent.keyDown(input, { key: 'Enter', keyCode: 13 });
    fireEvent.keyUp(input, { key: 'Enter', keyCode: 13 });

    expect(onKeyDown).toHaveBeenCalledTimes(1);
    expect(onParentKeyDown).toHaveBeenCalledTimes(1);
    expect(onParentKeyUp).toHaveBeenCalledTimes(1);
    expect(onEnter).toHaveBeenCalledTimes(1);
  });
});
