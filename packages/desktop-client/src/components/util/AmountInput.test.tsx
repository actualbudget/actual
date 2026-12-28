import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { AmountInput } from './AmountInput';

vi.mock('#hooks/useSyncedPref', () => ({
  useSyncedPref: (name: string) => [
    { defaultCurrencyCode: 'JPY', hideFraction: 'true' }[name],
    vi.fn(),
  ],
}));

describe('AmountInput', () => {
  it('keeps a hidden fraction until the text is edited', async () => {
    const onUpdate = vi.fn();
    render(<AmountInput value={150050} onUpdate={onUpdate} />);
    const input = screen.getByRole('textbox');

    await userEvent.click(input);
    await userEvent.keyboard('{Enter}');
    // Pressing the button also blurs the input, which updates the amount
    await userEvent.click(
      screen.getByRole('button', { name: 'Make negative' }),
    );
    // Clearing and retyping the rounded text is an edit
    await userEvent.clear(input);
    await userEvent.type(input, '1,501');
    await userEvent.tab();

    expect(onUpdate.mock.calls).toEqual([
      [150050],
      [150050],
      [-150050],
      [-150100],
    ]);
  });

  it.each([
    // The sign button applies to the whole sum
    { typed: '50+25', negative: -7500, positive: 7500 },
    { typed: '=50+25', negative: -7500, positive: 7500 },
    { typed: '10-15', negative: 500, positive: -500 },
    // A typed sign is used instead of the button's
    { typed: '-50', negative: -5000, positive: -5000 },
    { typed: '=-50', negative: -5000, positive: -5000 },
    { typed: '\u221250', negative: -5000, positive: -5000 },
    { typed: 'USD-50', negative: -5000, positive: -5000 },
    { typed: '\u200E-50', negative: -5000, positive: -5000 },
    { typed: '\u200E+50', negative: 5000, positive: 5000 },
    { typed: '-50+20', negative: -3000, positive: -3000 },
    { typed: '-(10+5)+3', negative: -1200, positive: -1200 },
    { typed: '+50', negative: 5000, positive: 5000 },
    { typed: '+50-20', negative: 3000, positive: 3000 },
  ])('reads $typed with either sign', async ({ typed, negative, positive }) => {
    const enter = async (zeroSign: '-' | '+') => {
      const onUpdate = vi.fn();
      const { unmount } = render(
        <AmountInput value={0} zeroSign={zeroSign} onUpdate={onUpdate} />,
      );
      const input = screen.getByRole('textbox');
      await userEvent.clear(input);
      await userEvent.type(input, typed);
      await userEvent.tab();
      unmount();
      return onUpdate.mock.calls;
    };

    expect(await enter('-')).toEqual([[negative]]);
    expect(await enter('+')).toEqual([[positive]]);
  });

  it.each(['50', '-50', '50-100', '+50-100'])(
    'keeps a fixed sign when %s is typed',
    async typed => {
      const onUpdate = vi.fn();
      render(<AmountInput value={0} sign="+" onUpdate={onUpdate} />);
      const input = screen.getByRole('textbox');

      await userEvent.clear(input);
      await userEvent.type(input, typed);
      await userEvent.tab();

      expect(onUpdate.mock.calls).toEqual([[5000]]);
    },
  );
});
