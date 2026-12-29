import type { FormulaReportWidget } from '@actual-app/core/types/models';
import type { TFunction } from 'i18next';

import { getLatestRange } from '#components/reports/reportRanges';

export function defaultFormulaReport(
  t: TFunction,
): FormulaReportWidget['meta'] {
  const [start, end, mode] = getLatestRange(11);
  const chartTypes = {
    month: 'bar',
    category: 'bar',
    categoryGroup: 'bar',
  } as const;
  return {
    source: `Current = -QUERY("expenses")
Previous = -QUERY("expenses", -1)
Change = Current - Previous
ChangePct = IF(Previous = 0, NA(), Change / Previous * 100)`,
    queries: {
      expenses: {
        conditionsOp: 'and',
        conditions: [
          { field: 'amount', type: 'number', op: 'lt', value: 0 },
          { field: 'transfer', type: 'boolean', op: 'is', value: false },
        ],
      },
    },
    timeFrame: { start, end, mode },
    grouping: 'month',
    visualization: {
      view: 'combined',
      plots: Object.fromEntries(
        ['CURRENT', 'PREVIOUS', 'CHANGE', 'CHANGEPCT'].map(id => [
          id,
          {
            visible: id === 'CHANGEPCT',
            label: id === 'CHANGEPCT' ? t('Spending change') : undefined,
            unit: id === 'CHANGEPCT' ? '%' : undefined,
            chartTypes,
          },
        ]),
      ),
    },
  };
}

export const defaultGraphSettings = {
  guide: false,
  stack: false,
  showGrid: true,
  showLegend: true,
  showPercentages: true,
  showCategoryLabels: true,
};
