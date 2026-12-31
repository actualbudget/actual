import {
  clearServer,
  initServer,
} from '@actual-app/core/platform/client/connection';
import * as monthUtils from '@actual-app/core/shared/months';
import type {
  ForecastResult,
  ForecastSeries,
} from '@actual-app/core/types/models/forecast';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TestProviders } from '#mocks';

import {
  buildBalanceForecastRequest,
  buildBalanceForecastSeriesRequests,
  buildUnscheduledEstimateRequest,
  useBalanceForecastSeries,
} from './useBalanceForecast';

vi.mock(
  '@actual-app/core/platform/client/connection',
  () => import('#mocks/connection'),
);

describe('buildBalanceForecastRequest', () => {
  it('keeps schedule forecast filters and account selection', () => {
    expect(
      buildBalanceForecastRequest({
        accountIds: ['acct'],
        conditions: [{ field: 'account', op: 'is', value: 'acct' }],
        conditionsOp: 'and',
        startDate: '2024-03-01',
        endDate: '2024-03-31',
        includeAccountlessSchedules: true,
        source: 'schedules',
      }),
    ).toEqual({
      accountIds: ['acct'],
      conditions: [{ field: 'account', op: 'is', value: 'acct' }],
      conditionsOp: 'and',
      startDate: '2024-03-01',
      endDate: '2024-03-31',
      includeAccountlessSchedules: true,
      source: 'schedules',
    });
  });

  it('omits tracking budget filters and account selection when undefined', () => {
    expect(
      buildBalanceForecastRequest({
        startDate: '2024-03-01',
        endDate: '2024-03-31',
        source: 'tracking-budget',
      }),
    ).toEqual({
      startDate: '2024-03-01',
      endDate: '2024-03-31',
      source: 'tracking-budget',
    });
  });

  it('defaults to schedules when source is omitted', () => {
    expect(
      buildBalanceForecastRequest({
        startDate: '2024-03-01',
        endDate: '2024-03-31',
      }),
    ).toEqual({
      startDate: '2024-03-01',
      endDate: '2024-03-31',
      source: 'schedules',
    });
  });
});

describe('buildBalanceForecastSeriesRequests', () => {
  const params = {
    startDate: '2026-10-01',
    endDate: '2026-12-31',
    accountIds: ['legacy-account'],
    conditionsOp: 'and' as const,
    conditions: [
      { field: 'account' as const, op: 'is' as const, value: 'legacy-account' },
    ],
    includeAccountlessSchedules: false,
  };

  it('keeps legacy widgets and empty series identical to a single forecast', () => {
    for (const series of [undefined, []]) {
      expect(buildBalanceForecastSeriesRequests(series, params)).toEqual([
        { id: 'balance', request: buildBalanceForecastRequest(params) },
      ]);
    }
  });

  it('uses independent account restrictions and OR filters without inheriting legacy filters', () => {
    const result = buildBalanceForecastSeriesRequests(
      [
        {
          id: 'one',
          name: 'One',
          accounts: [],
          conditions: [],
          conditionsOp: 'and',
        },
        {
          id: 'two',
          name: 'Two',
          conditions: [
            { field: 'account', op: 'is', value: 'card' },
            { field: 'notes', op: 'contains', value: 'subscription' },
          ],
          conditionsOp: 'or',
        },
      ],
      params,
    );
    expect(result[0].request).toEqual({
      startDate: params.startDate,
      endDate: params.endDate,
      source: 'schedules',
      accountIds: [],
      conditions: [],
      conditionsOp: 'and',
      includeAccountlessSchedules: false,
    });
    expect(result[1].request).toEqual({
      startDate: params.startDate,
      endDate: params.endDate,
      source: 'schedules',
      conditions: [
        { field: 'account', op: 'is', value: 'card' },
        { field: 'notes', op: 'contains', value: 'subscription' },
      ],
      conditionsOp: 'or',
      includeAccountlessSchedules: true,
    });
  });

  it('sends each line its own unscheduled estimate', () => {
    const result = buildBalanceForecastSeriesRequests(
      [
        {
          id: 'manual',
          name: 'Manual',
          conditions: [],
          conditionsOp: 'and',
          unscheduledEstimate: { mode: 'manual', monthlyAmount: -50_000 },
        },
        {
          id: 'average',
          name: 'Average',
          conditions: [],
          conditionsOp: 'and',
          unscheduledEstimate: {
            mode: 'average',
            timeFrame: { start: '2026-01', end: '2026-06', mode: 'static' },
            conditions: [{ field: 'payee', op: 'isNot', value: 'employer' }],
            conditionsOp: 'and',
          },
        },
        { id: 'none', name: 'None', conditions: [], conditionsOp: 'and' },
      ],
      params,
    );
    expect(result.map(({ request }) => request.unscheduledEstimate)).toEqual([
      { mode: 'manual', monthlyAmount: -50_000 },
      {
        mode: 'average',
        startDate: '2026-01-01',
        endDate: '2026-06-30',
        conditions: [{ field: 'payee', op: 'isNot', value: 'employer' }],
        conditionsOp: 'and',
      },
      undefined,
    ]);
    expect(result[2].request).not.toHaveProperty('unscheduledEstimate');
  });

  it('resolves a live average range to days ending in the current month', () => {
    const currentMonth = monthUtils.currentMonth();
    expect(
      buildUnscheduledEstimateRequest({
        mode: 'average',
        timeFrame: {
          start: monthUtils.subMonths(currentMonth, 5),
          end: currentMonth,
          mode: 'sliding-window',
        },
      }),
    ).toEqual({
      mode: 'average',
      startDate: monthUtils.firstDayOfMonth(
        monthUtils.subMonths(currentMonth, 5),
      ),
      endDate: monthUtils.lastDayOfMonth(currentMonth),
      conditions: undefined,
      conditionsOp: undefined,
    });
  });

  it('passes day ranges through unchanged', () => {
    expect(
      buildUnscheduledEstimateRequest({
        mode: 'average',
        timeFrame: { start: '2026-02-10', end: '2026-03-05', mode: 'static' },
      }),
    ).toMatchObject({ startDate: '2026-02-10', endDate: '2026-03-05' });
  });

  it('leaves tracking forecasts as one whole-budget forecast', () => {
    const trackingParams = {
      startDate: params.startDate,
      endDate: params.endDate,
      source: 'tracking-budget' as const,
    };
    expect(
      buildBalanceForecastSeriesRequests(
        [
          {
            id: 'one',
            name: 'Cash',
            accounts: ['checking'],
            conditions: [],
            conditionsOp: 'and',
          },
        ],
        trackingParams,
      ),
    ).toEqual([
      { id: 'balance', request: buildBalanceForecastRequest(trackingParams) },
    ]);
  });
});

describe('useBalanceForecastSeries while refetching', () => {
  const params = { startDate: '2024-03-01', endDate: '2024-03-31' };
  const series: ForecastSeries[] = ['checking', 'card'].map(id => ({
    id,
    name: id,
    accounts: [id],
    conditions: [],
    conditionsOp: 'and',
  }));
  const forecast: ForecastResult = {
    dataPoints: [
      {
        date: params.endDate,
        balance: 10000,
        accountId: 'checking',
        accountName: 'Checking',
        transactions: [],
      },
    ],
    lowestBalance: {
      date: params.endDate,
      balance: 10000,
      accountId: 'checking',
      accountName: 'Checking',
    },
    forecastStartDate: params.startDate,
    forecastEndDate: params.endDate,
  };
  const updatedForecast: ForecastResult = {
    ...forecast,
    dataPoints: forecast.dataPoints.map(point => ({
      ...point,
      balance: 20000,
    })),
    lowestBalance: { ...forecast.lowestBalance, balance: 20000 },
  };

  beforeEach(() => {
    initServer({ 'forecast/generate': async () => forecast });
  });

  afterEach(async () => {
    await clearServer();
  });

  it.each([
    {
      change: 'legacy account selections',
      initial: { ...params, accountIds: ['checking'] },
      updated: { ...params, accountIds: ['card'] },
    },
    {
      change: 'legacy transaction filters',
      initial: params,
      updated: {
        ...params,
        conditions: [{ field: 'amount', op: 'gt', value: 0 }],
      },
    },
    {
      change: 'named line account selections and filters',
      initial: { ...params, series },
      updated: {
        ...params,
        series: series.map(line => ({
          ...line,
          accounts: ['savings'],
          conditions: [{ field: 'amount', op: 'gt', value: 0 }],
        })),
      },
    },
    {
      change: 'the date range',
      initial: params,
      updated: { ...params, endDate: '2024-04-30' },
    },
  ] satisfies Array<{
    change: string;
    initial: Parameters<typeof useBalanceForecastSeries>[0];
    updated: Parameters<typeof useBalanceForecastSeries>[0];
  }>)(
    'keeps the report visible when changing $change',
    async ({ initial, updated }) => {
      const { result, rerender } = renderHook(
        (props: Parameters<typeof useBalanceForecastSeries>[0]) =>
          useBalanceForecastSeries(props),
        { initialProps: initial, wrapper: TestProviders },
      );
      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      const previousData = result.current.data;

      let completeForecast: (value: ForecastResult) => void = vi.fn();
      const pendingForecast = new Promise<ForecastResult>(resolve => {
        completeForecast = resolve;
      });
      initServer({ 'forecast/generate': () => pendingForecast });
      rerender(updated);

      expect(result.current.isFetching).toBe(true);
      expect(result.current.isPending).toBe(false);
      expect(result.current.isPlaceholderData).toBe(true);
      expect(result.current.data).toBe(previousData);

      completeForecast(updatedForecast);
      await waitFor(() => expect(result.current.isFetching).toBe(false));
      expect(result.current.isPlaceholderData).toBe(false);
      expect(result.current.data?.map(line => line.forecast)).toEqual(
        previousData?.map(() => updatedForecast),
      );
    },
  );

  it.each([
    {
      change: 'adding a line',
      nextSeries: [
        ...series,
        { ...series[0], id: 'combined', accounts: ['checking', 'card'] },
      ],
    },
    {
      change: 'replacing a line',
      nextSeries: series.map(line => ({ ...line, id: `${line.id}-new` })),
    },
  ])('discards previous results when $change', async ({ nextSeries }) => {
    const { result, rerender } = renderHook(
      (lines: ForecastSeries[]) =>
        useBalanceForecastSeries({ ...params, series: lines }),
      { initialProps: series, wrapper: TestProviders },
    );
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    let completeForecast: (value: ForecastResult) => void = vi.fn();
    const pendingForecast = new Promise<ForecastResult>(resolve => {
      completeForecast = resolve;
    });
    initServer({ 'forecast/generate': () => pendingForecast });
    rerender(nextSeries);

    expect(result.current.isFetching).toBe(true);
    expect(result.current.isPending).toBe(true);
    expect(result.current.isPlaceholderData).toBe(false);
    expect(result.current.data).toBeUndefined();

    completeForecast(updatedForecast);
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(
      nextSeries.map(({ id }) => ({ id, forecast: updatedForecast })),
    );
  });

  it.each([
    { change: 'removing a line', nextSeries: series.slice(0, 1) },
    { change: 'reordering lines', nextSeries: [...series].reverse() },
  ])('keeps each remaining line when $change', async ({ nextSeries }) => {
    initServer({
      'forecast/generate': async ({ accountIds }) =>
        accountIds?.[0] === 'card' ? updatedForecast : forecast,
    });
    const { result, rerender } = renderHook(
      (lines: ForecastSeries[]) =>
        useBalanceForecastSeries({ ...params, series: lines }),
      { initialProps: series, wrapper: TestProviders },
    );
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    initServer({ 'forecast/generate': () => new Promise(() => {}) });
    rerender(nextSeries);

    expect(result.current.isPlaceholderData).toBe(true);
    expect(result.current.data).toEqual(
      nextSeries.map(({ id }) => ({
        id,
        forecast: id === 'card' ? updatedForecast : forecast,
      })),
    );
  });

  it('updates all lines together when the date range changes', async () => {
    const { result, rerender } = renderHook(
      (dates: typeof params) => useBalanceForecastSeries({ ...dates, series }),
      { initialProps: params, wrapper: TestProviders },
    );
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const previousData = result.current.data;

    let completeCard: (value: ForecastResult) => void = vi.fn();
    const pendingCard = new Promise<ForecastResult>(resolve => {
      completeCard = resolve;
    });
    initServer({
      'forecast/generate': async ({ accountIds }) =>
        accountIds?.[0] === 'card' ? pendingCard : updatedForecast,
    });
    rerender({ ...params, endDate: '2024-04-30' });
    // Give the finished line time to reach the hook.
    await act(() => new Promise(resolve => setTimeout(resolve, 10)));
    expect(result.current.isPlaceholderData).toBe(true);
    expect(result.current.data).toEqual(previousData);

    completeCard(updatedForecast);
    await waitFor(() => expect(result.current.isPlaceholderData).toBe(false));
    expect(result.current.data).toEqual(
      series.map(({ id }) => ({ id, forecast: updatedForecast })),
    );
  });
});
