import * as monthUtils from '@actual-app/core/shared/months';
import type {
  CategoryEntity,
  CategoryGroupEntity,
  CustomReportEntity,
  sortByOpType,
} from '@actual-app/core/types/models';
import { t } from 'i18next';

const startDate = monthUtils.subMonths(monthUtils.currentMonth(), 5) + '-01';
const endDate = monthUtils.currentDay();

export const defaultReport: CustomReportEntity = {
  id: '',
  name: '',
  startDate,
  endDate,
  isDateStatic: false,
  dateRange: 'Last 6 months',
  mode: 'total',
  groupBy: 'Category',
  tagScope: { mode: 'all' },
  interval: 'Monthly',
  balanceType: 'Payment',
  sortBy: 'desc',
  showEmpty: false,
  showOffBudget: false,
  showHiddenCategories: true,
  includeCurrentInterval: true,
  showUncategorized: true,
  trimIntervals: false,
  showTrendLines: false,
  graphType: 'BarGraph',
  conditions: [],
  conditionsOp: 'and',
};

const balanceTypeOptions = [
  { description: t('Payment'), key: 'Payment', format: 'totalDebts' as const },
  { description: t('Deposit'), key: 'Deposit', format: 'totalAssets' as const },
  { description: t('Net'), key: 'Net', format: 'totalTotals' as const },
  {
    description: t('Net Payment'),
    key: 'Net Payment',
    format: 'netDebts' as const,
  },
  {
    description: t('Net Deposit'),
    key: 'Net Deposit',
    format: 'netAssets' as const,
  },
  {
    description: t('Budgeted'),
    key: 'Budgeted',
    format: 'totalBudgeted' as const,
  },
];

const groupByOptions = [
  { description: t('Category'), key: 'Category' },
  { description: t('Group'), key: 'Group' },
  { description: t('Category+Group'), key: 'CategoryGroup' }, // new: two-ring donut support
  { description: t('Payee'), key: 'Payee' },
  { description: t('Account'), key: 'Account' },
  { description: t('Tag'), key: 'Tag' },
  { description: t('Interval'), key: 'Interval' },
];

const sortByOptions: {
  description: string;
  key: string;
  format: sortByOpType;
}[] = [
  { description: t('Ascending'), key: 'Ascending', format: 'asc' as const },
  { description: t('Descending'), key: 'Descending', format: 'desc' as const },
  { description: t('Name'), key: 'Name', format: 'name' as const },
  { description: t('Budget'), key: 'Budget', format: 'budget' as const },
];

/** Whether a date range makes sense for an interval, by its key. */
export function supportsInterval(range: dateRangeProps, interval: string) {
  switch (interval) {
    case 'Daily':
    case 'Weekly':
    case 'Monthly':
    case 'Quarterly':
    case 'Yearly':
      return range[interval];
    default:
      return false;
  }
}

export type dateRangeProps = {
  description: string;
  key: string;
  name: number | string;
  type?: string;
  Daily: boolean;
  Weekly: boolean;
  Monthly: boolean;
  Quarterly: boolean;
  Yearly: boolean;
};

const dateRangeOptions: dateRangeProps[] = [
  {
    description: t('This week'),
    key: 'This week',
    name: 0,
    type: 'Week',
    Daily: true,
    Weekly: true,
    Monthly: false,
    Quarterly: false,
    Yearly: false,
  },
  {
    description: t('Last week'),
    key: 'Last week',
    name: 1,
    type: 'Week',
    Daily: true,
    Weekly: true,
    Monthly: false,
    Quarterly: false,
    Yearly: false,
  },
  {
    description: t('This month'),
    key: 'This month',
    name: 0,
    type: 'Month',
    Daily: true,
    Weekly: true,
    Monthly: true,
    Quarterly: false,
    Yearly: false,
  },
  {
    description: t('Last month'),
    key: 'Last month',
    name: 'lastMonth',
    type: 'Month',
    Daily: true,
    Weekly: true,
    Monthly: true,
    Quarterly: false,
    Yearly: false,
  },
  {
    description: t('Current quarter'),
    key: 'Current quarter',
    name: 'currentQuarter',
    type: 'Month',
    Daily: true,
    Weekly: true,
    Monthly: true,
    Quarterly: true,
    Yearly: false,
  },
  {
    description: t('Previous quarter'),
    key: 'Previous quarter',
    name: 'previousQuarter',
    type: 'Month',
    Daily: true,
    Weekly: true,
    Monthly: true,
    Quarterly: true,
    Yearly: false,
  },
  {
    description: t('Last 30 days'),
    key: 'Last 30 days',
    name: 'last30Days',
    type: 'Day',
    Daily: true,
    Weekly: true,
    Monthly: true,
    Quarterly: false,
    Yearly: false,
  },
  {
    description: t('Last 3 months'),
    key: 'Last 3 months',
    name: 3,
    type: 'Month',
    Daily: true,
    Weekly: true,
    Monthly: true,
    Quarterly: false,
    Yearly: false,
  },
  {
    description: t('Last 6 months'),
    key: 'Last 6 months',
    name: 6,
    type: 'Month',
    Daily: false,
    Weekly: false,
    Monthly: true,
    Quarterly: true,
    Yearly: false,
  },
  {
    description: t('Last 12 months'),
    key: 'Last 12 months',
    name: 12,
    type: 'Month',
    Daily: false,
    Weekly: false,
    Monthly: true,
    Quarterly: true,
    Yearly: false,
  },
  {
    description: t('Year to date'),
    key: 'Year to date',
    name: 'yearToDate',
    type: 'Month',
    Daily: false,
    Weekly: true,
    Monthly: true,
    Quarterly: true,
    Yearly: true,
  },
  {
    description: t('Last year'),
    key: 'Last year',
    name: 'lastYear',
    type: 'Month',
    Daily: false,
    Weekly: true,
    Monthly: true,
    Quarterly: true,
    Yearly: true,
  },
  {
    description: t('Prior year to date'),
    key: 'Prior year to date',
    name: 'priorYearToDate',
    type: 'Month',
    Daily: false,
    Weekly: true,
    Monthly: true,
    Quarterly: true,
    Yearly: true,
  },
  {
    description: t('All time'),
    key: 'All time',
    name: 'allTime',
    type: 'Month',
    Daily: false,
    Weekly: true,
    Monthly: true,
    Quarterly: true,
    Yearly: true,
  },
];

type intervalOptionsProps = {
  description: string;
  key: string;
  name: 'Day' | 'Week' | 'Month' | 'Quarter' | 'Year';
  format: string;
  range:
    | 'dayRangeInclusive'
    | 'weekRangeInclusive'
    | 'rangeInclusive'
    | 'quarterRangeInclusive'
    | 'yearRangeInclusive';
};

const intervalOptions: intervalOptionsProps[] = [
  {
    description: t('Daily'),
    key: 'Daily',
    name: 'Day',
    format: 'yy-MM-dd',
    range: 'dayRangeInclusive',
  },
  {
    description: t('Weekly'),
    key: 'Weekly',
    name: 'Week',
    format: 'yy-MM-dd',
    range: 'weekRangeInclusive',
  },
  {
    description: t('Monthly'),
    key: 'Monthly',
    name: 'Month',
    format: "MMM ''yy",
    range: 'rangeInclusive',
  },
  {
    description: t('Quarterly'),
    key: 'Quarterly',
    name: 'Quarter',
    format: "QQQ ''yy",
    range: 'quarterRangeInclusive',
  },
  {
    description: t('Yearly'),
    key: 'Yearly',
    name: 'Year',
    format: 'yyyy',
    range: 'yearRangeInclusive',
  },
];

export const ReportOptions = {
  groupBy: groupByOptions,
  groupByItems: new Set(groupByOptions.map(item => item.key)),
  balanceType: balanceTypeOptions,
  balanceTypeMap: new Map(
    balanceTypeOptions.map(item => [item.key, item.format]),
  ),
  sortBy: sortByOptions,
  sortByMap: new Map(sortByOptions.map(item => [item.key, item.format])),
  dateRange: dateRangeOptions,
  dateRangeMap: new Map(dateRangeOptions.map(item => [item.key, item.name])),
  dateRangeType: new Map(dateRangeOptions.map(item => [item.key, item.type])),
  interval: intervalOptions,
  intervalMap: new Map<string, 'Day' | 'Week' | 'Month' | 'Quarter' | 'Year'>(
    intervalOptions.map(item => [item.key, item.name]),
  ),
  intervalFormat: new Map(intervalOptions.map(item => [item.key, item.format])),
  intervalRange: new Map<
    string,
    | 'dayRangeInclusive'
    | 'weekRangeInclusive'
    | 'rangeInclusive'
    | 'quarterRangeInclusive'
    | 'yearRangeInclusive'
  >(intervalOptions.map(item => [item.key, item.range])),
};

// Only Daily and Weekly labels spell out a day and a month, so they are the
// only intervals whose ordering a date-format preference can disagree with.
// Monthly ("MMM ''yy"), Quarterly ("QQQ ''yy") and Yearly ("yyyy") are
// unambiguous either way.
const dayLevelIntervals = new Set(['Daily', 'Weekly']);

/**
 * The display format for an interval's labels, following the user's date
 * format preference.
 *
 * @param interval one of the `intervalOptions` keys.
 * @param dateFormat the `dateFormat` synced pref, e.g. 'MM/dd/yyyy'.
 * @returns a date-fns format string, or '' for an unrecognised interval.
 */
export function getIntervalFormat(
  interval: string,
  dateFormat?: string,
): string {
  if (!dayLevelIntervals.has(interval)) {
    return ReportOptions.intervalFormat.get(interval) ?? '';
  }
  // The preference is used exactly as it is set, including a four-digit year.
  // This does make the tick labels wider than the format they replaced.
  return dateFormat || 'yyyy-MM-dd';
}

export type QueryDataEntity = {
  date: string;
  category: string | null;
  categoryHidden: boolean;
  categoryGroup: string;
  categoryGroupHidden: boolean;
  account: string;
  accountOffBudget: boolean;
  payee: string;
  transferAccount: string;
  notes?: string | null;
  tagBucketId?: string;
  amount: number;
};

type UncategorizedId = 'off_budget' | 'transfer' | 'other' | 'all';

export type UncategorizedEntity = Pick<
  CategoryEntity,
  'id' | 'name' | 'hidden'
> & {
  uncategorized_id?: UncategorizedId;
  bucketTagNames?: string[];
};

const uncategorizedCategory: UncategorizedEntity = {
  id: '',
  name: t('Uncategorized'),
  uncategorized_id: 'other',
  hidden: false,
};
const transferCategory: UncategorizedEntity = {
  id: '',
  name: t('Transfers'),
  uncategorized_id: 'transfer',
  hidden: false,
};
const offBudgetCategory: UncategorizedEntity = {
  id: '',
  name: t('Off budget'),
  uncategorized_id: 'off_budget',
  hidden: false,
};

type UncategorizedGroupEntity = Pick<
  CategoryGroupEntity,
  'name' | 'id' | 'hidden'
> & {
  categories?: UncategorizedEntity[];
  uncategorized_id?: UncategorizedId;
};

const uncategorizedGroup: UncategorizedGroupEntity = {
  name: t('Uncategorized & Off budget'),
  id: 'uncategorized',
  hidden: false,
  uncategorized_id: 'all',
  categories: [uncategorizedCategory, transferCategory, offBudgetCategory],
};

export const categoryLists = (categories: {
  list: CategoryEntity[];
  grouped: CategoryGroupEntity[];
}) => {
  const categoriesToSort = [...categories.list];
  const categoryList: UncategorizedEntity[] = [
    ...categoriesToSort.sort((a, b) => {
      const catGroupA = categories.grouped.find(f => f.id === a.group);
      const catGroupB = categories.grouped.find(f => f.id === b.group);
      return a.sort_order && b.sort_order && catGroupA && catGroupB
        ? Number(catGroupA.is_income) - Number(catGroupB.is_income) ||
            (catGroupA.sort_order ?? 0) - (catGroupB.sort_order ?? 0) ||
            a.sort_order - b.sort_order
        : 0;
    }),
    uncategorizedCategory,
    offBudgetCategory,
    transferCategory,
  ];

  const categoryGroup: UncategorizedGroupEntity[] = [
    ...categories.grouped,
    uncategorizedGroup,
  ];
  return [categoryList, categoryGroup.filter(group => group !== null)] as const;
};

export const groupBySelections = (
  groupBy: string,
  categoryList: UncategorizedEntity[],
  categoryGroup: UncategorizedEntity[],
  payees: UncategorizedEntity[],
  accounts: UncategorizedEntity[],
): [
  UncategorizedEntity[],
  'category' | 'categoryGroup' | 'payee' | 'account' | 'tagBucketId',
] => {
  let groupByList: UncategorizedEntity[];
  let groupByLabel:
    | 'category'
    | 'categoryGroup'
    | 'payee'
    | 'account'
    | 'tagBucketId';
  switch (groupBy) {
    case 'Category':
      groupByList = categoryList;
      groupByLabel = 'category';
      break;
    case 'Group':
      groupByList = categoryGroup.map(group => {
        return {
          ...group,
          id: group.id,
          name: group.name,
          hidden: group.hidden,
        };
      });
      groupByLabel = 'categoryGroup';
      break;
    // CategoryGroup uses category-level data from createCustomSpreadsheet.
    // The group-level data comes from groupedData (createGroupedSpreadsheet).
    // This case just prevents the default throw so the spreadsheet doesn't error.
    case 'CategoryGroup':
      groupByList = categoryGroup.map(group => {
        return {
          ...group,
          id: group.id,
          name: group.name,
          hidden: group.hidden,
        };
      });
      groupByLabel = 'categoryGroup';
      break;
    case 'Payee':
      groupByList = payees.map(payee => {
        return { id: payee.id, name: payee.name, hidden: false };
      });
      groupByLabel = 'payee';
      break;
    case 'Account':
      groupByList = accounts.map(account => {
        return { id: account.id, name: account.name, hidden: false };
      });
      groupByLabel = 'account';
      break;
    case 'Tag':
      groupByList = [];
      groupByLabel = 'tagBucketId';
      break;
    case 'Interval':
      groupByList = categoryList;
      groupByLabel = 'category';
      break;
    default:
      throw new Error('Error loading data into the spreadsheet.');
  }
  return [groupByList, groupByLabel];
};

/** The `shared/months` function that turns a date into the interval's key. */
export function getFromDateName(interval: string) {
  switch (ReportOptions.intervalMap.get(interval)) {
    case 'Month':
      return 'monthFromDate';
    case 'Quarter':
      return 'quarterFromDate';
    case 'Year':
      return 'yearFromDate';
    default:
      return 'dayFromDate';
  }
}
