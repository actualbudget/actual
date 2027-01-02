import { integerToAmount } from '@actual-app/core/shared/util';
import type {
  balanceTypeOpType,
  DataEntity,
  GroupedEntity,
  IntervalEntity,
} from '@actual-app/core/types/models';
import { t } from 'i18next';

import { ReportOptions } from '#components/reports/ReportOptions';

import { stringifyCsv } from './csv-export';
import type { CsvCell } from './csv-export';

type CustomReportCsvOptions = {
  data: DataEntity;
  graphType: string;
  groupBy: string;
  mode: string;
  balanceTypeOp: balanceTypeOpType;
  interval: string;
  intervalsCount: number;
};

type RowValues = Record<balanceTypeOpType, number> & {
  intervalData: IntervalEntity[];
};

type ExportRow = { labels: string[]; values: RowValues };

// The donut sizes a group by the sum of its categories, which is not the
// group's own net amount when its categories have mixed signs.
function sumCategories(group: GroupedEntity): GroupedEntity {
  const sumOf = (type: balanceTypeOpType) =>
    (group.categories ?? []).reduce((sum, category) => sum + category[type], 0);

  return {
    ...group,
    totalAssets: sumOf('totalAssets'),
    totalDebts: sumOf('totalDebts'),
    totalTotals: sumOf('totalTotals'),
    netAssets: sumOf('netAssets'),
    netDebts: sumOf('netDebts'),
  };
}

// A group and a category can share a name, so every row names its group and
// only category rows fill the category column.
function getNestedRows(groups: GroupedEntity[]): ExportRow[] {
  return groups.flatMap(group => [
    { labels: [group.name, ''], values: group },
    ...(group.categories ?? []).map(category => ({
      labels: [group.name, category.name],
      values: category,
    })),
  ]);
}

// The rows follow what the report shows: only the table and the donut's
// Category+Group split nest categories under their groups.
function isNestedExport(graphType: string, groupBy: string) {
  return (
    groupBy === 'CategoryGroup' ||
    (groupBy === 'Category' && graphType === 'TableGraph')
  );
}

function getRows(
  data: DataEntity,
  graphType: string,
  groupBy: string,
): ExportRow[] {
  if (isNestedExport(graphType, groupBy)) {
    const groups = data.groupedData ?? [];
    return getNestedRows(
      groupBy === 'CategoryGroup' ? groups.map(sumCategories) : groups,
    );
  }

  if (groupBy === 'Interval') {
    return data.intervalData.map(intervalItem => ({
      labels: [intervalItem.date],
      values: { ...intervalItem, intervalData: [intervalItem] },
    }));
  }

  return (data.data ?? []).map(item => ({
    labels: [item.name],
    values: item,
  }));
}

function getSplitLabel(groupBy: string) {
  return (
    ReportOptions.groupBy.find(option => option.key === groupBy)?.description ??
    groupBy
  );
}

function getLabelColumns(graphType: string, groupBy: string, interval: string) {
  if (isNestedExport(graphType, groupBy)) {
    return [getSplitLabel('Group'), getSplitLabel('Category')];
  }

  if (groupBy === 'Interval') {
    return [ReportOptions.intervalMap.get(interval) ?? groupBy];
  }

  return [getSplitLabel(groupBy)];
}

export function buildCustomReportCsv({
  data,
  graphType,
  groupBy,
  mode,
  balanceTypeOp,
  interval,
  intervalsCount,
}: CustomReportCsvOptions): string {
  const isTimeMode = mode === 'time';
  // The table splits these two balance types into deposits and payments.
  const hasSplitColumns =
    !isTimeMode && ['totalTotals', 'totalBudgeted'].includes(balanceTypeOp);

  const labelColumns = getLabelColumns(graphType, groupBy, interval);

  const columns = [
    ...labelColumns,
    ...(isTimeMode ? data.intervalData.map(header => header.date) : []),
    ...(hasSplitColumns ? [t('Deposits'), t('Payments')] : []),
    t('Totals'),
    t('Average'),
  ];

  const toCells = ({ labels, values }: ExportRow): CsvCell[] => {
    const total = values[balanceTypeOp];
    const average =
      intervalsCount === 0 ? 0 : Math.round(total / intervalsCount);

    return [
      ...labels,
      ...(isTimeMode
        ? values.intervalData.map(intervalItem =>
            integerToAmount(intervalItem[balanceTypeOp]),
          )
        : []),
      ...(hasSplitColumns
        ? [
            integerToAmount(values.totalAssets),
            integerToAmount(values.totalDebts),
          ]
        : []),
      integerToAmount(total),
      integerToAmount(average),
    ];
  };

  const rows = [
    ...getRows(data, graphType, groupBy),
    {
      labels: [t('Totals'), ...labelColumns.slice(1).map(() => '')],
      values: data,
    },
  ];

  return stringifyCsv(columns, rows.map(toCells));
}
