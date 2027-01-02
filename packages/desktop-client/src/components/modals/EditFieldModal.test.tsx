import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TestProviders } from '#mocks';

import { EditFieldModal } from './EditFieldModal';

describe('EditFieldModal', () => {
  const onSubmit = vi.fn();
  const alert = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('innerWidth', 1400);
    vi.stubGlobal('alert', alert);
    render(
      <TestProviders>
        <EditFieldModal name="date" onSubmit={onSubmit} onClose={vi.fn()} />
      </TestProviders>,
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  async function typeDate(text: string) {
    const input = screen.getByRole('textbox');
    await userEvent.clear(input);
    await userEvent.type(input, text);
  }

  it('applies a typed date', async () => {
    await typeDate('2026-12-05');
    await userEvent.click(screen.getByRole('button', { name: 'Apply' }));

    expect(onSubmit).toHaveBeenCalledExactlyOnceWith('date', '2026-12-05');
    expect(alert).not.toHaveBeenCalled();
  });

  it.each(['02/30/2026', '1{Backspace}'])(
    'does not apply %s with the button',
    async text => {
      await typeDate(text);
      await userEvent.click(screen.getByRole('button', { name: 'Apply' }));

      expect(onSubmit).not.toHaveBeenCalled();
      expect(alert).toHaveBeenCalledOnce();
    },
  );

  it.each(['02/30/2026', '1{Backspace}'])(
    'does not apply %s with Enter and keeps the calendar open',
    async text => {
      await typeDate(`${text}{Enter}`);

      expect(onSubmit).not.toHaveBeenCalled();
      expect(screen.getByRole('grid')).toBeInTheDocument();
    },
  );
});
