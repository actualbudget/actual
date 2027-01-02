import { integerToAmount } from '@actual-app/core/shared/util';
import type {
  balanceTypeOpType,
  DataEntity,
  IntervalEntity,
} from '@actual-app/core/types/models';
import { t } from 'i18next';

import { ReportOptions } from '#components/reports/ReportOptions';

import { stringifyCsv } from './csv-export';
import type { CsvCell } from './csv-export';

type CustomReportCsvOptions = {
  data: DataEntity;
  groupBy: string;
  mode: string;
  balanceTypeOp: balanceTypeOpType;
  interval: string;
  intervalsCount: number;
};

type RowValues = Record<balanceTypeOpType, number> & {
  intervalData: IntervalEntity[];
};

type ExportRow = { label: string; values: RowValues };

// Mirrors ReportTableList so the file has the same rows as the table.
function getRows(data: DataEntity, groupBy: string): ExportRow[] {
  if (groupBy === 'Category') {
    return (data.groupedData ?? []).flatMap(group => [
      { label: group.name, values: group },
      ...(group.categories ?? []).map(category => ({
        label: category.name,
        values: category,
      })),
    ]);
  }

  if (groupBy === 'Interval') {
    return data.intervalData.map(intervalItem => ({
      label: intervalItem.date,
      values: { ...intervalItem, intervalData: [intervalItem] },
    }));
  }

  return (data.data ?? []).map(item => ({ label: item.name, values: item }));
}

export function buildCustomReportCsv({
  data,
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

  const groupByLabel =
    groupBy === 'Interval'
      ? (ReportOptions.intervalMap.get(interval) ?? groupBy)
      : (ReportOptions.groupBy.find(option => option.key === groupBy)
          ?.description ?? groupBy);

  const columns = [
    groupByLabel,
    ...(isTimeMode ? data.intervalData.map(header => header.date) : []),
    ...(hasSplitColumns ? [t('Deposits'), t('Payments')] : []),
    t('Totals'),
    t('Average'),
  ];

  const toCells = ({ label, values }: ExportRow): CsvCell[] => {
    const total = values[balanceTypeOp];
    const average =
      intervalsCount === 0 ? 0 : Math.round(total / intervalsCount);

    return [
      label,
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
    ...getRows(data, groupBy),
    { label: t('Totals'), values: data },
  ];

  return stringifyCsv(columns, rows.map(toCells));
}
