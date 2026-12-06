import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { InputField } from './MobileForms';

describe('InputField', () => {
  const showPicker = vi.fn();

  const originalUserAgent = window.navigator.userAgent;

  const chromiumUserAgent =
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
  const firefoxUserAgent =
    'Mozilla/5.0 (Android 14; Mobile; rv:161.0) Gecko/161.0 Firefox/161.0';

  function setUserAgent(userAgent: string) {
    Object.defineProperty(window.navigator, 'userAgent', {
      value: userAgent,
      configurable: true,
    });
  }

  beforeEach(() => {
    // jsdom does not implement showPicker
    HTMLInputElement.prototype.showPicker = showPicker;
    // jsdom's user agent is neither Chromium nor Firefox; the picker nudge
    // only runs on Chromium, so default to a Chromium user agent here.
    setUserAgent(chromiumUserAgent);
  });

  afterEach(() => {
    showPicker.mockReset();
    Reflect.deleteProperty(HTMLInputElement.prototype, 'showPicker');
    setUserAgent(originalUserAgent);
    Reflect.deleteProperty(window.navigator, 'userAgentData');
  });

  it('opens the native picker when a date field with an icon is clicked', async () => {
    render(
      <InputField
        type="date"
        iconStart={<span />}
        defaultValue="2026-02-10"
        data-testid="field"
      />,
    );

    await userEvent.click(screen.getByTestId('field'));

    expect(showPicker).toHaveBeenCalledTimes(1);
  });

  it('opens the native picker when a month field without an icon is clicked', async () => {
    render(
      <InputField type="month" defaultValue="2026-02" data-testid="field" />,
    );

    await userEvent.click(screen.getByTestId('field'));

    expect(showPicker).toHaveBeenCalledTimes(1);
  });

  it('does not open a picker for a text field', async () => {
    render(<InputField data-testid="field" />);

    await userEvent.click(screen.getByTestId('field'));

    expect(showPicker).not.toHaveBeenCalled();
  });

  it('still calls the provided onClick', async () => {
    const onClick = vi.fn();
    render(<InputField type="date" onClick={onClick} data-testid="field" />);

    await userEvent.click(screen.getByTestId('field'));

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(showPicker).toHaveBeenCalledTimes(1);
  });

  it('ignores a browser that refuses to open the picker', async () => {
    showPicker.mockImplementation(() => {
      throw new DOMException('not allowed', 'NotAllowedError');
    });
    const onClick = vi.fn();
    render(<InputField type="date" onClick={onClick} data-testid="field" />);

    await userEvent.click(screen.getByTestId('field'));

    expect(showPicker).toHaveBeenCalledTimes(1);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('does not call showPicker on Firefox, which opens its native picker on tap (#9829)', async () => {
    setUserAgent(firefoxUserAgent);
    render(
      <InputField type="date" defaultValue="2026-02-10" data-testid="field" />,
    );

    await userEvent.click(screen.getByTestId('field'));

    expect(showPicker).not.toHaveBeenCalled();
  });

  it('calls showPicker when userAgentData reports a Chromium brand', async () => {
    Object.defineProperty(window.navigator, 'userAgentData', {
      value: {
        brands: [
          { brand: 'Google Chrome', version: '120' },
          { brand: 'Chromium', version: '120' },
          { brand: 'Not-A.Brand', version: '99' },
        ],
      },
      configurable: true,
    });
    render(
      <InputField type="date" defaultValue="2026-02-10" data-testid="field" />,
    );

    await userEvent.click(screen.getByTestId('field'));

    expect(showPicker).toHaveBeenCalledTimes(1);
  });

  it('does not call showPicker when userAgentData has no Chromium brand', async () => {
    Object.defineProperty(window.navigator, 'userAgentData', {
      value: { brands: [{ brand: 'Not-A.Brand', version: '99' }] },
      configurable: true,
    });
    render(
      <InputField type="date" defaultValue="2026-02-10" data-testid="field" />,
    );

    await userEvent.click(screen.getByTestId('field'));

    expect(showPicker).not.toHaveBeenCalled();
  });
});
