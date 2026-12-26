import { useEffect, useEffectEvent, useRef } from 'react';

import { listen, send } from '@actual-app/core/platform/client/connection';
import * as monthUtils from '@actual-app/core/shared/months';
import type { RuleConditionEntity } from '@actual-app/core/types/models';
import type {
  ForecastResult,
  ForecastSeries,
  ForecastSource,
  ForecastUnscheduledEstimate,
  ForecastUnscheduledEstimateRequest,
} from '@actual-app/core/types/models/forecast';
import type { ServerEvents } from '@actual-app/core/types/server-events';
import { useQueries } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';

import { calculateTimeRange } from '#components/reports/reportRanges';

type UseBalanceForecastParams = {
  accountIds?: string[];
  conditions?: RuleConditionEntity[];
  conditionsOp?: 'and' | 'or';
  startDate: string;
  endDate: string;
  includeAccountlessSchedules?: boolean;
  source?: ForecastSource;
  unscheduledEstimate?: ForecastUnscheduledEstimateRequest;
  enabled?: boolean;
};

export function buildBalanceForecastRequest({
  accountIds,
  conditions,
  conditionsOp,
  startDate,
  endDate,
  includeAccountlessSchedules,
  source = 'schedules',
  unscheduledEstimate,
}: UseBalanceForecastParams) {
  return Object.fromEntries(
    Object.entries({
      accountIds,
      conditions,
      conditionsOp,
      startDate,
      endDate,
      includeAccountlessSchedules,
      source,
      unscheduledEstimate,
    }).filter(([, value]) => value !== undefined),
  );
}

export function useBalanceForecastSeries({
  series,
  enabled = true,
  ...params
}: UseBalanceForecastParams & { series?: ForecastSeries[] }) {
  const requests = buildBalanceForecastSeriesRequests(series, params);
  // useQueries starts a new observer when a line's key changes, so it has
  // no previous data of its own to keep showing.
  const previousLines = useRef(new Map<string, ForecastLineResult>());

  // One query per line, so editing a line recomputes only that line.
  const result = useQueries({
    queries: requests.map(({ id, request }) => ({
      queryKey: ['balance-forecast-series', id, request],
      queryFn: async () => ({
        id,
        forecast: await send('forecast/generate', request),
      }),
      // Keep a line visible while its dates or filters change. A new line
      // ID starts empty, so a result is never shown under the wrong line.
      placeholderData: () => previousLines.current.get(id),
      enabled,
    })),
    combine: combineLineResults,
  });
  const lines = result.data;
  useEffect(() => {
    if (lines) {
      previousLines.current = new Map(lines.map(line => [line.id, line]));
    }
  }, [lines, previousLines]);
  const onSyncEvent = useEffectEvent((event: ServerEvents['sync-event']) => {
    if (
      enabled &&
      (event.type === 'applied' || event.type === 'success') &&
      event.tables.some(table =>
        [
          'schedules',
          'schedules_next_date',
          'rules',
          'transactions',
          'accounts',
          'payees',
          'payee_mapping',
          'categories',
          'category_groups',
          'category_mapping',
        ].includes(table),
      )
    ) {
      void result.refetch();
    }
  });
  useEffect(() => listen('sync-event', onSyncEvent), []);

  return result;
}

type ForecastLineResult = { id: string; forecast: ForecastResult };

/**
 * Present the per-line queries as one result. The comparison has data only
 * once every line has a result, current or kept from before an edit.
 */
function combineLineResults(
  results: Array<UseQueryResult<ForecastLineResult>>,
) {
  const data: ForecastLineResult[] = [];
  for (const line of results) {
    if (line.data === undefined) {
      break;
    }
    data.push(line.data);
  }
  return {
    data: data.length === results.length ? data : undefined,
    error: results.find(line => line.error)?.error ?? null,
    isFetching: results.some(line => line.isFetching),
    isPending: results.some(line => line.isPending),
    isPlaceholderData: results.some(line => line.isPlaceholderData),
    isSuccess: results.every(line => line.isSuccess),
    refetch: () => Promise.all(results.map(line => line.refetch())),
  };
}

export function buildBalanceForecastSeriesRequests(
  series: ForecastSeries[] | undefined,
  params: UseBalanceForecastParams,
) {
  if (!series?.length || params.source === 'tracking-budget') {
    return [{ id: 'balance', request: buildBalanceForecastRequest(params) }];
  }

  return series.map(line => ({
    id: line.id,
    request: buildBalanceForecastRequest({
      ...params,
      accountIds: line.accounts,
      conditions: line.conditions,
      conditionsOp: line.conditionsOp,
      includeAccountlessSchedules: line.accounts === undefined,
      unscheduledEstimate: buildUnscheduledEstimateRequest(
        line.unscheduledEstimate,
      ),
    }),
  }));
}

/** Resolve a stored estimate's range, which may be live, to concrete days. */
export function buildUnscheduledEstimateRequest(
  estimate: ForecastUnscheduledEstimate | undefined,
): ForecastUnscheduledEstimateRequest | undefined {
  if (estimate?.mode !== 'average') {
    return estimate;
  }
  if (!estimate.timeFrame) {
    return undefined;
  }

  const [start, end] = calculateTimeRange(estimate.timeFrame);
  return {
    mode: 'average',
    startDate: monthUtils.isValidYearMonth(start)
      ? monthUtils.firstDayOfMonth(start)
      : start,
    endDate: monthUtils.isValidYearMonth(end)
      ? monthUtils.lastDayOfMonth(end)
      : end,
    conditions: estimate.conditions,
    conditionsOp: estimate.conditionsOp,
  };
}
