import type {
  ForecastInflation,
  ForecastResult,
  ForecastSeries,
} from '@actual-app/core/types/models/forecast';

import {
  buildBalanceForecastChartData,
  getLowestChartDataPoint,
} from './balanceForecastChartData';
import { isDisplayableForecastBalance } from './forecastPurchasingPower';

export const MAX_FORECAST_SERIES = 4;

export function buildForecastSeriesChart({
  forecasts,
  series,
  start,
  end,
  granularity,
  inflation,
}: {
  forecasts: Array<{ id: string; forecast: ForecastResult }> | undefined;
  series?: ForecastSeries[];
  start: string;
  end: string;
  granularity: 'Daily' | 'Monthly';
  inflation?: ForecastInflation;
}) {
  function buildLines(displayInflation: ForecastInflation | undefined) {
    return (forecasts ?? []).map(({ id, forecast }, index) => {
      const points = buildBalanceForecastChartData({
        forecastData: forecast,
        start,
        end,
        granularity,
        inflation: displayInflation,
      });
      return {
        id,
        name: series?.find(line => line.id === id)?.name ?? '',
        dataKey: index === 0 ? 'balance' : `series${index}`,
        points,
        endingPoint: points.at(-1),
        lowestPoint: getLowestChartDataPoint(points),
      };
    });
  }

  const requestedLines = buildLines(inflation);
  const inflationOutOfRange =
    inflation !== undefined &&
    requestedLines.some(line =>
      line.points.some(point => !isDisplayableForecastBalance(point.balance)),
    );
  // Fall back together so a named-line comparison cannot mix units.
  const lines = inflationOutOfRange ? buildLines(undefined) : requestedLines;

  // Align by date, not array position. An empty series stays absent instead
  // of drawing a zero balance or borrowing another series' values.
  const pointsByDate = new Map<
    string,
    { date: string; [key: string]: string | number }
  >();
  for (const line of lines) {
    for (const point of line.points) {
      const row = pointsByDate.get(point.date) ?? { date: point.date };
      row[line.dataKey] = point.balance;
      pointsByDate.set(point.date, row);
    }
  }

  return {
    lines,
    inflationOutOfRange,
    chartData: [...pointsByDate.values()].sort((a, b) =>
      a.date.localeCompare(b.date),
    ),
    balances: lines.flatMap(line => line.points.map(point => point.balance)),
  };
}

export type ForecastChartLine = ReturnType<
  typeof buildForecastSeriesChart
>['lines'][number];
