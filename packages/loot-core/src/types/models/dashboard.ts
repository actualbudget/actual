import type { ForecastSeries, ForecastSource } from './forecast';
import type { CustomReportEntity } from './reports';
import type { RuleConditionEntity } from './rule';

export type DashboardPageEntity = {
  id: string;
  name: string;
  sort_order: number;
  tombstone: boolean;
};

export type TimeFrame = {
  start: string;
  end: string;
  mode:
    | 'sliding-window'
    | 'static'
    | 'full'
    | 'lastMonth'
    | 'lastYear'
    | 'yearToDate'
    | 'priorYearToDate'
    | 'currentQuarter'
    | 'previousQuarter';
};

type AbstractWidget<
  T extends string,
  Meta extends Record<string, unknown> | null = null,
> = {
  id: string;
  dashboard_page_id: string;
  type: T;
  x: number;
  y: number;
  width: number;
  height: number;
  meta: Meta;
  tombstone: boolean;
};

export type NetWorthWidget = AbstractWidget<
  'net-worth-card',
  {
    name?: string;
    conditions?: RuleConditionEntity[];
    conditionsOp?: 'and' | 'or';
    timeFrame?: TimeFrame;
    interval?: 'Daily' | 'Weekly' | 'Monthly' | 'Yearly';
    mode?: 'trend' | 'stacked';
  } | null
>;

export type CashFlowWidget = AbstractWidget<
  'cash-flow-card',
  {
    name?: string;
    conditions?: RuleConditionEntity[];
    conditionsOp?: 'and' | 'or';
    timeFrame?: TimeFrame;
    showBalance?: boolean;
  } | null
>;

export type SpendingAverageRange =
  | {
      mode: 'last-n-months';
      months: 3 | 6 | 12;
    }
  | {
      mode: 'year-to-date';
    }
  | {
      mode: 'all-time';
    };

export type SpendingWidget = AbstractWidget<
  'spending-card',
  {
    name?: string;
    conditions?: RuleConditionEntity[];
    conditionsOp?: 'and' | 'or';
    compare?: string;
    compareTo?: string;
    isLive?: boolean;
    mode?: 'single-month' | 'budget' | 'average';
    averageRange?: SpendingAverageRange;
  } | null
>;
export type BudgetAnalysisWidget = AbstractWidget<
  'budget-analysis-card',
  {
    name?: string;
    conditions?: RuleConditionEntity[];
    conditionsOp?: 'and' | 'or';
    timeFrame?: TimeFrame;
    interval?: 'Daily' | 'Weekly' | 'Monthly' | 'Yearly';
    graphType?: 'Line' | 'Bar';
    showBalance?: boolean;
    balanceOnly?: boolean;
    showHiddenCategories?: boolean;
  } | null
>;
export type CustomReportWidget = AbstractWidget<
  'custom-report',
  { id: string }
>;
export type CrossoverWidget = AbstractWidget<
  'crossover-card',
  {
    name?: string;
    expenseCategoryIds?: string[];
    incomeAccountIds?: string[];
    timeFrame?: TimeFrame;
    safeWithdrawalRate?: number; // 0.04 default
    estimatedReturn?: number | null; // annual
    expectedContribution?: number | null; // monthly dollar amount
    projectionType?: 'hampel' | 'median' | 'mean'; // expense projection method
    showHiddenCategories?: boolean; // show hidden categories in selector
    expenseAdjustmentFactor?: number; // multiplier for expenses (default 1.0)
  } | null
>;
export type MarkdownWidget = AbstractWidget<
  'markdown-card',
  { content: string; text_align?: 'left' | 'right' | 'center' }
>;

export type MonteCarloAllocationPreset =
  | 'equity-100'
  | 'equity-80'
  | 'equity-60'
  | 'equity-40'
  | 'cash'
  | 'custom-mix'
  | 'custom';

export type MonteCarloWithdrawalStrategy =
  | 'proportional'
  | 'sequential'
  | 'best-performer'
  | 'target-mix';

export type MonteCarloReturnModel =
  | 'normal'
  | 'historical-bootstrap'
  | 'historical-block-bootstrap'
  | 'historical-sequence';

export type MonteCarloWithdrawalRuleType =
  | 'none'
  | 'guardrails'
  | 'ratcheting'
  | 'floor-ceiling'
  | 'boundaries';

// Parameters for all rule types are kept side by side so switching between
// rules in the UI preserves each rule's settings
export type MonteCarloWithdrawalRuleMeta = {
  type: MonteCarloWithdrawalRuleType;
  // Guardrails (Guyton-Klinger)
  prosperityTriggerPct?: number; // rate fell this fraction below initial
  prosperityIncreasePct?: number;
  preservationTriggerPct?: number; // rate rose this fraction above initial
  preservationCutPct?: number;
  // Ratcheting (Kitces)
  balanceThresholdMultiple?: number; // e.g. 1.5x initial balance
  consecutiveYears?: number;
  ratchetIncreasePct?: number;
  // Floor & ceiling (Bengen)
  floorPct?: number; // fraction below the inflation-adjusted initial
  ceilingPct?: number; // fraction above the inflation-adjusted initial
  // Boundaries
  upperRateThreshold?: number; // absolute withdrawal rate, e.g. 0.06
  upperCutPct?: number;
  lowerRateThreshold?: number;
  lowerIncreasePct?: number;
};

export type MonteCarloSpendingPhaseMeta = {
  id: string;
  name?: string;
  /**
   * Age the phase begins (inclusive). Null/absent = starts immediately;
   * only meaningful on the first phase.
   */
  fromAge?: number | null;
  /** Yearly spending in minor units, in today's money */
  annualWithdrawal?: number;
};

/** How a later investment phase takes over from the previous one */
export type MonteCarloInvestmentTransition = 'at-once' | 'gradual';

/**
 * A change to what a pot is invested in from a given age: its allocation
 * (or hand-typed return and volatility) and its fees. The pot's own
 * fields are its settings until the first phase begins
 */
export type MonteCarloInvestmentPhaseMeta = {
  id: string;
  /** Age the phase takes effect (inclusive) */
  fromAge?: number;
  /**
   * 'gradual' glides from the previous phase's settings, starting at that
   * phase's own start age and arriving at fromAge; 'at-once' switches on
   * the birthday
   */
  transition?: MonteCarloInvestmentTransition;
  allocationPreset?: MonteCarloAllocationPreset;
  allocationStocks?: number;
  allocationBonds?: number;
  allocationCash?: number;
  expectedReturnMean?: number;
  returnStdDev?: number;
  annualFeeFixed?: number;
  feeAdjustsWithInflation?: boolean;
  annualFeeRate?: number;
};

export type MonteCarloPotMeta = {
  id: string;
  name?: string;
  startingBalance?: number; // integer minor units (cents)
  allocationPreset?: MonteCarloAllocationPreset;
  /**
   * Asset shares for the 'custom-mix' allocation, as decimal fractions
   * (0.85 = 85%). Relative shares - they are normalized to sum to 1
   */
  allocationStocks?: number;
  allocationBonds?: number;
  allocationCash?: number;
  expectedReturnMean?: number; // decimal fraction (0.06 = 6%)
  returnStdDev?: number; // decimal fraction
  /** Age from which the pot can fund withdrawals; null = immediately */
  accessAge?: number | null;
  /**
   * Account whose live balance supplies the starting balance;
   * null/undefined = manually entered balance
   */
  accountId?: string | null;
  /**
   * Flat tax model: effective tax rate on withdrawals from this pot as a
   * decimal fraction (0.15 = 15%)
   */
  withdrawalTaxRate?: number;
  /**
   * Bands tax model: share of a withdrawal that counts as taxable income
   * (pension ~0.75, tax-free account 0), as a decimal fraction
   */
  taxableFraction?: number;
  /** Fixed yearly fee in minor units, today's money */
  annualFeeFixed?: number;
  /** Whether the fixed fee rises with inflation */
  feeAdjustsWithInflation?: boolean;
  /** Yearly fee as a fraction of the end-of-year balance (0.0022 = 0.22%) */
  annualFeeRate?: number;
  /**
   * The plan's surplus pot: unspent money is saved into it each year and
   * it is drawn on before any other pot. At most one pot is flagged.
   */
  isSurplus?: boolean;
  /** Later changes to the pot's investment, by age */
  investmentPhases?: MonteCarloInvestmentPhaseMeta[];
};

/** One recurring yearly contribution into a pot over an age window */
export type MonteCarloContributionMeta = {
  id: string;
  name?: string;
  /** The pot the contribution is paid into */
  potId?: string;
  /** Age the contribution starts (inclusive); null/absent = starts now */
  fromAge?: number | null;
  /** Age the contribution stops (inclusive); null/absent = end of plan */
  toAge?: number | null;
  /** Yearly amount in minor units, in today's money */
  annualAmount?: number;
  /** Whether the amount rises with inflation */
  adjustsWithInflation?: boolean;
  /**
   * Income stream the contribution is paid out of; null/absent = money
   * from outside the plan
   */
  sourceIncomeStreamId?: string | null;
  /**
   * Whether an income-sourced contribution comes out of the stream's
   * gross before its tax is worked out (salary sacrifice)
   */
  beforeTax?: boolean;
};

/**
 * One recurring yearly income received without drawing on the pots
 * (state pension, annuity, rental, part-time work) over an age window
 */
export type MonteCarloIncomeStreamMeta = {
  id: string;
  name?: string;
  /** Age the income starts (inclusive); null/absent = starts now */
  fromAge?: number | null;
  /** Age the income stops (inclusive); null/absent = end of plan */
  toAge?: number | null;
  /** Yearly gross amount in minor units, in today's money */
  annualAmount?: number;
  /** Whether the amount rises with inflation */
  adjustsWithInflation?: boolean;
  /** Flat tax model: effective tax rate on the income (0.2 = 20%) */
  taxRate?: number;
  /** Bands tax model: share of the income that counts as taxable */
  taxableFraction?: number;
};

/**
 * One single withdrawal taken at an age on top of the year's spending
 * (a house deposit, a pension's tax-free lump sum), with its own tax
 * treatment and an optional pot to draw first
 */
export type MonteCarloLumpSumMeta = {
  id: string;
  name?: string;
  /** Age the money is taken; the year is age - currentAge + 1 */
  age?: number;
  /** Net amount received in minor units, in today's money */
  amount?: number;
  /** Whether the amount rises with inflation */
  adjustsWithInflation?: boolean;
  /** Pot drawn first; null/absent = follow the withdrawal order */
  sourcePotId?: string | null;
  /** Flat tax model: effective tax rate on the lump sum (0.2 = 20%) */
  taxRate?: number;
  /** Bands tax model: share of the lump sum that counts as taxable */
  taxableFraction?: number;
};

export type MonteCarloTaxModel = 'flat' | 'bands';

/** One tax band: income from `from` upward taxed at `rate` */
export type MonteCarloTaxBandMeta = {
  id: string;
  /** Annual taxable income threshold in minor units, today's money */
  from?: number;
  /** Decimal fraction (0.2 = 20%) */
  rate?: number;
};

/**
 * A saved Monte Carlo plan. This is a stable format: budgets sync it
 * between devices that may run different app versions, so a new setting is
 * added as an optional field with a default, a renamed field keeps reading
 * its old name as a fallback, and the loader (monteCarloConfigFromMeta in
 * desktop-client) replaces a missing, mistyped or unknown value with the
 * default rather than failing.
 */
export type MonteCarloWidget = AbstractWidget<
  'monte-carlo-card',
  {
    name?: string;
    pots?: MonteCarloPotMeta[];
    withdrawalStrategy?: MonteCarloWithdrawalStrategy;
    returnModel?: MonteCarloReturnModel;
    withdrawalRule?: MonteCarloWithdrawalRuleMeta;
    /** Minimum annual withdrawal in minor units; 0 or absent = no floor */
    minimumSpending?: number;
    spendingPhases?: MonteCarloSpendingPhaseMeta[];
    /** Recurring yearly contributions into pots */
    contributions?: MonteCarloContributionMeta[];
    /** Recurring yearly income that pays for spending before the pots */
    incomeStreams?: MonteCarloIncomeStreamMeta[];
    /** Single withdrawals taken at an age on top of the spending */
    lumpSums?: MonteCarloLumpSumMeta[];
    /** Mean yearly inflation as a decimal fraction; null = flat withdrawals */
    inflationMean?: number | null;
    /** Yearly inflation volatility as a decimal fraction; 0 = fixed rate */
    inflationStdDev?: number;
    /** How withdrawals are taxed; absent = 'flat' */
    taxModel?: MonteCarloTaxModel;
    /** Bands model: progressive tax bands over annual taxable income */
    taxBands?: MonteCarloTaxBandMeta[];
    currentAge?: number;
    /** Age the pot must last to; the horizon is targetAge - currentAge */
    targetAge?: number;
    simulationCount?: number;
    /** Block bootstrap model: average run of consecutive years */
    historicalBlockLength?: number;
  } | null
>;

export type AgeOfMoneyGranularity = 'daily' | 'weekly' | 'monthly';

export type AgeOfMoneyWidget = AbstractWidget<
  'age-of-money-card',
  {
    name?: string;
    conditions?: RuleConditionEntity[];
    conditionsOp?: 'and' | 'or';
    timeFrame?: TimeFrame;
    granularity?: AgeOfMoneyGranularity;
  } | null
>;

type SpecializedWidget =
  | NetWorthWidget
  | CashFlowWidget
  | SpendingWidget
  | BudgetAnalysisWidget
  | CrossoverWidget
  | MarkdownWidget
  | MonteCarloWidget
  | SummaryWidget
  | CalendarWidget
  | FormulaWidget
  | FormulaReportWidget
  | SankeyWidget
  | AgeOfMoneyWidget
  | BalanceForecastWidget;
export type DashboardWidgetEntity = SpecializedWidget | CustomReportWidget;
export type NewDashboardWidgetEntity = Omit<
  DashboardWidgetEntity,
  'id' | 'tombstone' | 'dashboard_page_id'
>;
// Exported/imported (json) widget definition
export type ExportImportCustomReportWidget = Omit<
  CustomReportWidget,
  'id' | 'meta' | 'tombstone'
> & {
  meta: Omit<CustomReportEntity, 'tombstone'>;
};
export type ExportImportDashboardWidget = Omit<
  ExportImportCustomReportWidget | SpecializedWidget,
  'tombstone'
>;

export type ExportImportDashboard = {
  // Dashboard exports can be versioned; currently we support
  // only a single version, but lets account for multiple
  // future versions
  version: 1;
  widgets: ExportImportDashboardWidget[];
};

export type SummaryWidget = AbstractWidget<
  'summary-card',
  {
    name?: string;
    conditions?: RuleConditionEntity[];
    conditionsOp?: 'and' | 'or';
    timeFrame?: TimeFrame;
    content?: string;
    fontSizeMode?: SummaryFontSizeMode;
    staticFontSize?: number;
  } | null
>;

// How a summary card sizes its number on the dashboard:
// - dynamic: as large as fits the card (the default)
// - matched: the same size as every other matched card on the dashboard
// - static: a fixed size in pixels (`staticFontSize`)
export type SummaryFontSizeMode = 'dynamic' | 'matched' | 'static';

export type BaseSummaryContent = {
  type: 'sum' | 'avgPerMonth' | 'avgPerYear' | 'avgPerTransact';
  fontSize?: number;
};

export type PercentageSummaryContent = {
  type: 'percentage';
  divisorConditions: RuleConditionEntity[];
  divisorConditionsOp: 'and' | 'or';
  divisorAllTimeDateRange?: boolean;
  fontSize?: number;
};

export type SummaryContent = BaseSummaryContent | PercentageSummaryContent;

export type CalendarWidget = AbstractWidget<
  'calendar-card',
  {
    name?: string;
    conditions?: RuleConditionEntity[];
    conditionsOp?: 'and' | 'or';
    timeFrame?: TimeFrame;
  } | null
>;

export type FormulaWidget = AbstractWidget<
  'formula-card',
  {
    name?: string;
    formula?: string;
    fontSize?: number;
    fontSizeMode?: 'dynamic' | 'static';
    staticFontSize?: number;
    showTitle?: boolean;
    colorFormula?: string;
    queriesVersion?: number;
    queries?: Record<
      string,
      {
        conditions?: RuleConditionEntity[];
        conditionsOp?: 'and' | 'or';
        timeFrame?: TimeFrame;
      }
    >;
  } | null
>;

export type FormulaReportGrouping = 'month' | 'category' | 'categoryGroup';
export type FormulaReportPlot = {
  showPoints?: boolean;
  unit?: string;
  label?: string;
  visible: boolean;
  chartTypes: Record<FormulaReportGrouping, 'line' | 'points' | 'area' | 'bar'>;
};
export type FormulaReportWidget = AbstractWidget<
  'formula-report',
  {
    name?: string;
    source: string;
    queries: NonNullable<NonNullable<FormulaWidget['meta']>['queries']>;
    timeFrame: TimeFrame;
    grouping: FormulaReportGrouping;
    visualization: {
      plots: Record<string, FormulaReportPlot>;
      view: 'combined' | 'scatter' | 'pie' | 'donut' | 'treemap';
      shareId?: string;
      axes?: { x?: string; y?: string };
      settings?: {
        guide?: boolean;
        showGrid?: boolean;
        showLegend?: boolean;
        showPercentages?: boolean;
        showCategoryLabels?: boolean;
        stack?: boolean;
      };
    };
  }
>;

export type SankeyWidget = AbstractWidget<
  'sankey-card',
  {
    name?: string;
    conditions?: RuleConditionEntity[];
    conditionsOp?: 'and' | 'or';
    timeFrame?: TimeFrame;
    mode?: 'budgeted' | 'spent';
    /** @deprecated Legacy category limit, retained to read saved widgets. */
    topNcategories?: number;
    categoryPercentage?: number;
    categorySort?: 'per-group' | 'global' | 'budget-order';
    showPercentages?: boolean;
    groupAccounts?: boolean;
    showTransfers?: boolean;
    layerFrom?: string;
    layerTo?: string;
  } | null
>;

export type BalanceForecastWidget = AbstractWidget<
  'balance-forecast-card',
  {
    name?: string;
    startDate?: string;
    endDate?: string;
    accounts?: string[];
    conditions?: RuleConditionEntity[];
    conditionsOp?: 'and' | 'or';
    timeFrame?: TimeFrame;
    granularity?: 'Daily' | 'Monthly';
    yAxisBase?: 'Zero-Based' | 'Auto';
    source?: ForecastSource;
    series?: ForecastSeries[];
    // Opt-in rolling duration for schedules; absent means the saved timeFrame applies.
    monthsFromToday?: number;
  } | null
>;
