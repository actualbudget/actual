import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { createTestAppStore, TestProviders } from '#mocks';
import type { AppStore } from '#redux/store';

import { DateSelect } from './DateSelect';

const PREVIOUS_DATE = '2017-01-01';

let store: AppStore;

function renderDateSelect({
  dateFormat = 'MM/dd/yyyy',
  value = PREVIOUS_DATE,
}: { dateFormat?: string; value?: string } = {}) {
  const onSelect = vi.fn();
  const onUpdate = vi.fn();
  render(
    <TestProviders store={store}>
      <DateSelect
        value={value}
        dateFormat={dateFormat}
        onSelect={onSelect}
        onUpdate={onUpdate}
      />
    </TestProviders>,
  );
  return { input: screen.getByRole('textbox'), onSelect, onUpdate };
}

async function typeDate(input: HTMLElement, text: string) {
  await userEvent.clear(input);
  await userEvent.type(input, text);
}

function getWarnings() {
  return store
    .getState()
    .notifications.notifications.map(notification => notification.message);
}

describe('DateSelect', () => {
  beforeAll(() => {
    // Wide enough to render the desktop text input
    vi.stubGlobal('innerWidth', 1400);
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  beforeEach(() => {
    store = createTestAppStore();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it.each([
    ['MM/dd/yyyy', '12/05/2026'],
    ['MM/dd/yyyy', '12/5/26'],
    ['MM/dd/yyyy', '2026-12-05'],
    ['MM/dd/yyyy', '12-05-2026'],
    ['MM/dd/yyyy', '12.05.2026'],
    ['dd/MM/yyyy', '05-12-2026'],
    ['dd.MM.yyyy', '5/12/26'],
    ['dd.MM.yyyy', '2026-12-05'],
    ['dd-MM-yyyy', '05.12.2026'],
    ['yyyy-MM-dd', '2026/12/5'],
  ])('with format %s, saves %s as December 5', async (dateFormat, text) => {
    const { input, onSelect } = renderDateSelect({ dateFormat });

    await typeDate(input, text);
    act(() => input.blur());

    expect(onSelect).toHaveBeenLastCalledWith('2026-12-05');
    expect(getWarnings()).toEqual([]);
  });

  it.each([
    ['MM/dd/yyyy', '12/5'],
    ['dd.MM.yyyy', '5.12.'],
  ])(
    'with format %s, fills in the current year for %s',
    async (dateFormat, text) => {
      const { input, onSelect } = renderDateSelect({ dateFormat });

      await typeDate(input, text);
      act(() => input.blur());

      expect(onSelect).toHaveBeenLastCalledWith(
        `${new Date().getFullYear()}-12-05`,
      );
      expect(getWarnings()).toEqual([]);
    },
  );

  it.each([
    '02/30/2026',
    '25/12/2026',
    '12/05/202',
    '12/05/2026-',
    '5',
    'hello',
  ])('keeps the previous date and warns when %s is entered', async text => {
    const { input, onSelect, onUpdate } = renderDateSelect();

    await typeDate(input, text);
    act(() => input.blur());

    expect(input).toHaveValue('01/01/2017');
    expect(onSelect).not.toHaveBeenCalled();
    // Table cells save the last value reported while typing
    expect(onUpdate).toHaveBeenLastCalledWith(PREVIOUS_DATE);
    expect(getWarnings()).toEqual([expect.stringContaining(text)]);
  });

  it.each([
    ['MM/dd/yyyy', '2011-12-30'],
    ['MM/dd/yyyy', '12/30/2011'],
    ['dd.MM.yyyy', '30.12.11'],
    ['MM/dd/yyyy', '12/30'],
  ])(
    'with format %s, rejects %s in a timezone that skipped it',
    async (dateFormat, text) => {
      vi.stubEnv('TZ', 'Pacific/Apia');
      vi.setSystemTime(new Date(2011, 11, 1));
      const { input, onSelect } = renderDateSelect({ dateFormat });

      await typeDate(input, text);
      act(() => input.blur());

      expect(onSelect).not.toHaveBeenCalled();
      expect(getWarnings()).toEqual([expect.stringContaining(text)]);
    },
  );

  it('warns once when an invalid date is submitted with Enter', async () => {
    const { input, onSelect } = renderDateSelect({ value: '' });

    await typeDate(input, '02/30/2026{Enter}');
    act(() => input.blur());

    expect(input).toHaveValue('');
    expect(onSelect).not.toHaveBeenCalled();
    expect(getWarnings()).toHaveLength(1);
  });

  it.each([
    ['{ArrowRight}', '2017-01-02'],
    ['{ArrowRight}{ArrowLeft}', PREVIOUS_DATE],
  ])(
    'saves the date picked with %s after invalid text',
    async (keys, expected) => {
      const { input, onSelect } = renderDateSelect();

      await typeDate(input, `hello${keys}{Enter}`);

      expect(onSelect).toHaveBeenLastCalledWith(expected);
      expect(getWarnings()).toEqual([]);
    },
  );

  it('restores the previous date without warning when cleared', async () => {
    const { input, onSelect } = renderDateSelect();

    await typeDate(input, '2026-12-05');
    await userEvent.clear(input);
    act(() => input.blur());

    expect(onSelect).toHaveBeenLastCalledWith(PREVIOUS_DATE);
    expect(getWarnings()).toEqual([]);
  });
});
