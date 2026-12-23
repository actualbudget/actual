import React, { useRef, useState } from 'react';

import { evalArithmetic } from '@actual-app/core/shared/arithmetic';
import {
  act,
  cleanup,
  // user-event can't press with a pen
  // oxlint-disable-next-line eslint/no-restricted-imports
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { hapticKeyPress } from '#util/haptics';

import { CalculatorButtons } from './CalculatorButtons';

vi.mock('#util/haptics', () => ({ hapticKeyPress: vi.fn() }));

function TestCalculator({ initialValue = '' }: { initialValue?: string }) {
  const [value, setValue] = useState(initialValue);
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <>
      <input
        ref={inputRef}
        aria-label="Expression"
        value={value}
        onChange={event => setValue(event.target.value)}
      />
      <CalculatorButtons
        inputRef={inputRef}
        onClear={() => {
          setValue('');
        }}
        onEquals={() => {
          setValue(evalArithmetic(value)?.toString() ?? '');
        }}
      />
    </>
  );
}

describe('CalculatorButtons', () => {
  describe('holding backspace', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      // Testing Library only advances fake timers it recognizes as Jest's
      vi.stubGlobal('jest', { advanceTimersByTime: vi.advanceTimersByTime });
    });
    afterEach(() => {
      cleanup();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    });

    const setup = () => {
      const result = render(<TestCalculator initialValue="123456789" />);
      const input = screen.getByLabelText('Expression');
      if (!(input instanceof HTMLInputElement)) {
        throw new Error('Expected expression to be an input');
      }
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
      return {
        ...result,
        user: userEvent.setup({ delay: null }),
        input,
        backspace: screen.getByRole('button', { name: '\u232B' }),
      };
    };

    it('deletes once on a short press', async () => {
      const { user, input, backspace } = setup();
      await user.pointer({ keys: '[TouchA>]', target: backspace });
      await act(() => vi.advanceTimersByTime(300));
      expect(input).toHaveValue('123456789');
      await user.pointer({ keys: '[/TouchA]', target: backspace });
      expect(input).toHaveValue('12345678');
      await act(() => vi.advanceTimersByTime(1000));
      expect(input).toHaveValue('12345678');
    });

    it('repeats during a hold and stops without an extra deletion on release', async () => {
      const { user, input, backspace } = setup();
      await user.pointer({ keys: '[TouchA>]', target: backspace });
      await act(() => vi.advanceTimersByTime(600));
      expect(input).toHaveValue('123456');
      expect(input).toHaveFocus();
      expect(input.selectionStart).toBe(6);
      await user.pointer({ keys: '[/TouchA]', target: backspace });
      await act(() => vi.advanceTimersByTime(1000));
      expect(input).toHaveValue('123456');
    });

    it('deletes the selection first, then continues at the caret', async () => {
      const { user, input, backspace } = setup();
      input.setSelectionRange(3, 6);
      await user.pointer({ keys: '[TouchA>]', target: backspace });
      await act(() => vi.advanceTimersByTime(400));
      expect(input).toHaveValue('123789');
      await act(() => vi.advanceTimersByTime(100));
      expect(input).toHaveValue('12789');
      await user.pointer({ keys: '[/TouchA]', target: backspace });
    });

    it('stops when the pointer leaves the button', async () => {
      const { user, input, backspace } = setup();
      await user.pointer({ keys: '[TouchA>]', target: backspace });
      await act(() => vi.advanceTimersByTime(400));
      await user.pointer({ pointerName: 'TouchA', target: input });
      await act(() => vi.advanceTimersByTime(1000));
      expect(input).toHaveValue('12345678');
      await user.pointer({ keys: '[/TouchA]', target: input });
    });

    it('stops on window blur and clears the timer when unmounted', async () => {
      const { user, input, backspace, unmount } = setup();
      await user.pointer({ keys: '[TouchA>]', target: backspace });
      await act(() => vi.advanceTimersByTime(400));
      act(() => {
        window.dispatchEvent(new FocusEvent('blur'));
      });
      await act(() => vi.advanceTimersByTime(1000));
      expect(input).toHaveValue('12345678');
      await user.pointer({ keys: '[/TouchA]', target: backspace });
      await user.pointer({ keys: '[TouchA>]', target: backspace });
      unmount();
      await act(() => vi.advanceTimersByTime(1000));
      expect(input).toHaveValue('12345678');
    });

    it('keeps keyboard activation as a single deletion', async () => {
      const { user, input, backspace } = setup();
      await act(async () => {
        backspace.focus();
      });
      await user.keyboard('[Space>]');
      await act(() => vi.advanceTimersByTime(1000));
      expect(input).toHaveValue('123456789');
      await user.keyboard('[/Space]');
      expect(input).toHaveValue('12345678');
    });
  });

  it('updates a controlled external input from keypad actions', async () => {
    render(<TestCalculator />);

    const input = screen.getByLabelText('Expression');

    input.focus();

    await userEvent.click(screen.getByRole('button', { name: '1' }));
    await userEvent.click(screen.getByRole('button', { name: '2' }));
    await userEvent.click(screen.getByRole('button', { name: '+' }));
    await userEvent.click(screen.getByRole('button', { name: '3' }));
    expect(input).toHaveValue('12+3');
    expect(input).toHaveFocus();
    expect(input).toHaveProperty('selectionStart', '12+3'.length);
    expect(input).toHaveProperty('selectionEnd', '12+3'.length);

    await userEvent.click(screen.getByRole('button', { name: '\u232B' }));
    expect(input).toHaveValue('12+');
    expect(input).toHaveFocus();
    expect(input).toHaveProperty('selectionStart', '12+'.length);
    expect(input).toHaveProperty('selectionEnd', '12+'.length);

    await userEvent.click(screen.getByRole('button', { name: '3' }));
    await userEvent.click(screen.getByRole('button', { name: '=' }));
    expect(input).toHaveValue('15');
    expect(input).toHaveFocus();
    expect(input).toHaveProperty('selectionStart', '15'.length);
    expect(input).toHaveProperty('selectionEnd', '15'.length);

    await userEvent.click(screen.getByRole('button', { name: 'AC' }));
    expect(input).toHaveValue('');
    expect(input).toHaveFocus();
    expect(input).toHaveProperty('selectionStart', 0);
    expect(input).toHaveProperty('selectionEnd', 0);
  });

  it('inserts and deletes at the current caret position', async () => {
    render(<TestCalculator initialValue="123" />);

    const input = screen.getByLabelText('Expression');

    if (!(input instanceof HTMLInputElement)) {
      throw new Error('Expected expression to be an input');
    }

    input.focus();
    input.setSelectionRange(1, 1);

    await userEvent.click(screen.getByRole('button', { name: '0' }));
    expect(input).toHaveValue('1023');
    expect(input).toHaveFocus();
    expect(input).toHaveProperty('selectionStart', 2);
    expect(input).toHaveProperty('selectionEnd', 2);

    await userEvent.click(screen.getByRole('button', { name: '\u232B' }));
    expect(input).toHaveValue('123');
    expect(input).toHaveFocus();
    expect(input).toHaveProperty('selectionStart', 1);
    expect(input).toHaveProperty('selectionEnd', 1);

    input.setSelectionRange(1, 3);
    await userEvent.click(screen.getByRole('button', { name: '9' }));
    expect(input).toHaveValue('19');
    expect(input).toHaveFocus();
    expect(input).toHaveProperty('selectionStart', 2);
    expect(input).toHaveProperty('selectionEnd', 2);
  });

  it('restores input focus when a keypad press starts after blur', async () => {
    render(<TestCalculator initialValue="1+2" />);

    const input = screen.getByLabelText('Expression');

    if (!(input instanceof HTMLInputElement)) {
      throw new Error('Expected expression to be an input');
    }

    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
    input.blur();

    await userEvent.click(screen.getByRole('button', { name: '3' }));

    expect(input).toHaveValue('1+23');
    expect(input).toHaveFocus();

    input.blur();

    await userEvent.click(screen.getByRole('button', { name: '=' }));

    expect(input).toHaveValue('24');
    expect(input).toHaveFocus();

    input.blur();

    await userEvent.click(screen.getByRole('button', { name: 'AC' }));

    expect(input).toHaveValue('');
    expect(input).toHaveFocus();
  });
});

describe('keypad haptics', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(cleanup);

  it('gives feedback on touch down without activating until release', async () => {
    render(<TestCalculator />);
    const key = screen.getByRole('button', { name: '1' });
    const input = screen.getByLabelText('Expression');
    const user = userEvent.setup();
    await user.pointer({ keys: '[TouchA>]', target: key });
    expect(hapticKeyPress).toHaveBeenCalledTimes(1);
    expect(input).toHaveValue('');
    await user.pointer({ keys: '[/TouchA]', target: key });
    expect(input).toHaveValue('1');
    expect(hapticKeyPress).toHaveBeenCalledTimes(1);
  });

  it('does not give feedback for a disabled key', async () => {
    render(<TestCalculator />);
    const key = screen.getByRole<HTMLButtonElement>('button', { name: '1' });
    key.disabled = true;
    await userEvent.pointer({ keys: '[TouchA>]', target: key });
    expect(hapticKeyPress).not.toHaveBeenCalled();
  });

  it('does not give feedback for mouse input', async () => {
    render(<TestCalculator />);
    await userEvent.click(screen.getByRole('button', { name: '1' }));
    expect(screen.getByLabelText('Expression')).toHaveValue('1');
    expect(hapticKeyPress).not.toHaveBeenCalled();
  });

  it('does not give feedback for pen input', () => {
    render(<TestCalculator />);
    const key = screen.getByRole('button', { name: '1' });
    fireEvent.pointerDown(key, { pointerId: 1, pointerType: 'pen', button: 0 });
    fireEvent.pointerUp(key, { pointerId: 1, pointerType: 'pen', button: 0 });
    fireEvent.click(key);
    expect(hapticKeyPress).not.toHaveBeenCalled();
  });

  it('does not give feedback for keyboard or virtual activation', async () => {
    render(<TestCalculator />);
    const key = screen.getByRole('button', { name: '1' });
    act(() => key.focus());
    await userEvent.keyboard('[Space]');
    // Assistive technology activates a key with a click and no pointer events
    act(() => key.click());
    await userEvent.type(screen.getByLabelText('Expression'), '2');
    expect(screen.getByLabelText('Expression')).toHaveValue('112');
    expect(hapticKeyPress).not.toHaveBeenCalled();
  });
});
