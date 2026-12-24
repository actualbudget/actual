import { MemoryRouter } from 'react-router';

import * as monthUtils from '@actual-app/core/shared/months';
import type { TimeFrame } from '@actual-app/core/types/models';
import type { SyncedPrefs } from '@actual-app/core/types/prefs';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { createTestAppStore, TestProviders } from '#mocks';
import { mergeSyncedPrefs } from '#prefs/prefsSlice';

import { ForecastUnscheduledEstimateEditor } from './ForecastUnscheduledEstimateEditor';

const currentMonth = monthUtils.currentMonth();

function renderEditor(timeFrame: TimeFrame, prefs: SyncedPrefs = {}) {
  const store = createTestAppStore();
  store.dispatch(mergeSyncedPrefs(prefs));
  const onChange = vi.fn();
  render(
    <MemoryRouter>
      <TestProviders store={store}>
        <ForecastUnscheduledEstimateEditor
          lineId="line"
          lineName="Line"
          estimate={{ mode: 'average', timeFrame }}
          resolved={undefined}
          dateRangeBounds={{
            allMonths: monthUtils
              .rangeInclusive(
                monthUtils.subMonths(currentMonth, 36),
                currentMonth,
              )
              .map(name => ({ name }))
              .reverse(),
            earliestTransaction: monthUtils.subMonths(currentMonth, 36),
          }}
          onChange={onChange}
        />
      </TestProviders>
    </MemoryRouter>,
  );
  return onChange;
}

describe('ForecastUnscheduledEstimateEditor', () => {
  it('freezes a live range at the months it covers now', () => {
    const onChange = renderEditor({
      start: monthUtils.subMonths(currentMonth, 7),
      end: monthUtils.subMonths(currentMonth, 2),
      mode: 'sliding-window',
    });

    fireEvent.click(screen.getByRole('button', { name: 'Live' }));

    expect(onChange).toHaveBeenCalledWith({
      mode: 'average',
      timeFrame: {
        start: monthUtils.subMonths(currentMonth, 5),
        end: currentMonth,
        mode: 'static',
      },
    });
  });

  it.each(['sliding-window', 'priorYearToDate'] as const)(
    'keeps a %s range when the picker is closed without changes',
    mode => {
      const onChange = renderEditor({
        start: monthUtils.subMonths(currentMonth, 7),
        end: monthUtils.subMonths(currentMonth, 2),
        mode,
      });

      fireEvent.click(screen.getByTestId('date-range-picker-trigger'));
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(onChange).not.toHaveBeenCalled();
    },
  );

  it('starts the day calendar on the preferred first day of the week', () => {
    renderEditor(
      { start: '2024-02-10', end: '2024-03-05', mode: 'static' },
      { firstDayOfWeekIdx: '3' },
    );

    fireEvent.click(screen.getByTestId('date-range-picker-trigger'));

    const weekdays = [...document.querySelectorAll('th')].map(
      header => header.textContent,
    );
    expect(weekdays).toEqual(['W', 'T', 'F', 'S', 'S', 'M', 'T']);
  });
});
