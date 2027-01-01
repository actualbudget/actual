import type { ComponentProps } from 'react';

import * as monthUtils from '@actual-app/core/shared/months';
import type { CustomReportEntity } from '@actual-app/core/types/models';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { TestProviders } from '#mocks';

import { defaultReport } from './ReportOptions';
import { ReportSidebar } from './ReportSidebar';

// monthUtils.currentDay() is fixed to 2017-01-01 in tests, but the picker reads
// the real clock, so these tests only use months and days before that date.
const today = monthUtils.currentDay();

function renderSidebar(
  report: Partial<CustomReportEntity>,
  props: Partial<ComponentProps<typeof ReportSidebar>> = {},
) {
  const onChangeDates = vi.fn();
  const noop = vi.fn();
  render(
    <ReportSidebar
      customReportItems={{
        ...defaultReport,
        isDateStatic: true,
        startDate: '2016-03-01',
        endDate: '2016-08-31',
        ...report,
      }}
      selectedCategories={[]}
      categories={{ list: [], grouped: [] }}
      tags={[]}
      dateRangeLine={0}
      allIntervals={[{ name: '2016-03', pretty: 'March 2016' }]}
      setDateRange={noop}
      setGraphType={noop}
      setGroupBy={noop}
      setTagScope={noop}
      setInterval={noop}
      setBalanceType={noop}
      setSortBy={noop}
      setMode={noop}
      setIsDateStatic={noop}
      setShowEmpty={noop}
      setShowOffBudget={noop}
      setShowHiddenCategories={noop}
      setShowUncategorized={noop}
      setTrimIntervals={noop}
      setShowTrendLines={noop}
      setIncludeCurrentInterval={noop}
      setSelectedCategories={noop}
      onChangeDates={onChangeDates}
      onReportChange={noop}
      disabledItems={() => []}
      defaultItems={noop}
      defaultModeItems={noop}
      earliestTransaction="2016-01-05"
      latestTransaction={today}
      firstDayOfWeekIdx="0"
      {...props}
    />,
    { wrapper: TestProviders },
  );
  return { onChangeDates };
}

const pickerTrigger = () => screen.queryByTestId('date-range-picker-trigger');

describe('ReportSidebar static dates', () => {
  it.each(['Weekly', 'Quarterly', 'Yearly'])(
    'keeps the From and To lists for a %s report',
    interval => {
      renderSidebar({ interval });

      expect(pickerTrigger()).not.toBeInTheDocument();
      expect(screen.getByText('From:')).toBeInTheDocument();
      expect(screen.getByText('To:')).toBeInTheDocument();
    },
  );

  it('does not show the picker for a live range', () => {
    renderSidebar({ interval: 'Monthly', isDateStatic: false });

    expect(pickerTrigger()).not.toBeInTheDocument();
  });

  it('shows months for a monthly report', () => {
    renderSidebar({ interval: 'Monthly' });
    expect(pickerTrigger()).toHaveTextContent('Mar 2016 – Aug 2016');
  });

  it('shows full dates for a daily report', () => {
    renderSidebar({ interval: 'Daily' });
    expect(pickerTrigger()).toHaveTextContent('03/01/2016 – 08/31/2016');
  });

  it.each(['Monthly', 'Daily'])(
    'does not change a %s report when the picker closes untouched',
    async interval => {
      const user = userEvent.setup();
      const { onChangeDates } = renderSidebar({ interval });

      await user.click(pickerTrigger()!);
      await user.keyboard('{Escape}');

      expect(onChangeDates).not.toHaveBeenCalled();
    },
  );

  it('saves whole months for a monthly report', async () => {
    const user = userEvent.setup();
    const { onChangeDates } = renderSidebar({ interval: 'Monthly' });

    await user.click(pickerTrigger()!);
    await user.click(screen.getByRole('button', { name: /^Apr/ }));
    await user.click(screen.getByRole('button', { name: /^Jun/ }));
    await user.keyboard('{Escape}');

    expect(onChangeDates).toHaveBeenCalledExactlyOnceWith(
      '2016-04-01',
      '2016-06-30',
      'static',
    );
  });

  it('starts at the first transaction when its month is picked', async () => {
    const user = userEvent.setup();
    const { onChangeDates } = renderSidebar({ interval: 'Monthly' });

    await user.click(pickerTrigger()!);
    await user.click(screen.getByRole('button', { name: /^Jan/ }));
    await user.click(screen.getByRole('button', { name: /^Feb/ }));
    await user.keyboard('{Escape}');

    expect(onChangeDates).toHaveBeenCalledExactlyOnceWith(
      '2016-01-05',
      '2016-02-29',
      'static',
    );
  });
});
