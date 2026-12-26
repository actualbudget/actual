import type { TimeFrame } from './dashboard';
import type { RuleConditionEntity } from './rule';

export type ForecastSource = 'schedules' | 'tracking-budget';

/**
 * Expected net activity that schedules do not cover, such as everyday
 * spending. Negative amounts are outflows.
 */
export type ForecastUnscheduledEstimate =
  | { mode: 'manual'; monthlyAmount: number }
  | {
      mode: 'average';
      /** Past range to average; live modes move forward over time. */
      timeFrame: TimeFrame;
      /** Narrow the line's transactions further for the average. */
      conditions?: RuleConditionEntity[];
      conditionsOp?: 'and' | 'or';
    };

/** An estimate as sent to the server, with its range resolved to days. */
export type ForecastUnscheduledEstimateRequest =
  | { mode: 'manual'; monthlyAmount: number }
  | {
      mode: 'average';
      startDate: string;
      endDate: string;
      conditions?: RuleConditionEntity[];
      conditionsOp?: 'and' | 'or';
    };

export type ForecastSeries = {
  id: string;
  name: string;
  accounts?: string[];
  conditions: RuleConditionEntity[];
  conditionsOp: 'and' | 'or';
  unscheduledEstimate?: ForecastUnscheduledEstimate;
};

export type ForecastDataPoint = {
  date: string;
  balance: number;
  accountId: string;
  accountName: string;
  transactions: ForecastTransaction[];
  /** Net recorded activity for this day; absent for tracking-budget forecasts. */
  recordedAmount?: number;
  /** Unscheduled estimate booked on this day. */
  estimatedAmount?: number;
};

export type ForecastTransaction = {
  amount: number;
  payee: string | null;
  scheduleId: string;
  scheduleName: string;
  /** Original scheduled date, before rules can move either transfer leg. */
  occurrenceDate?: string;
  isTransfer?: boolean;
  isAccountless?: boolean;
};

export type BalanceForecastConfig = {
  id: string;
  name: string;
  forecastMonths: number;
  selectedAccounts: string[];
  showCombined: boolean;
  showIndividual: boolean;
  source?: ForecastSource;
  tombstone?: boolean;
};

export type ForecastResult = {
  dataPoints: ForecastDataPoint[];
  lowestBalance: {
    date: string;
    balance: number;
    accountId: string;
    accountName: string;
  };
  forecastStartDate: string;
  forecastEndDate: string;
  unscheduledEstimate?: ResolvedForecastUnscheduledEstimate;
};

export type ResolvedForecastUnscheduledEstimate = {
  monthlyAmount: number;
  average?: {
    /** Range actually averaged, after clipping to history and today. */
    startDate: string;
    endDate: string;
    /** Months covered; a partial month counts by its share of days. */
    months: number;
    total: number;
    /** Transactions included in the total. */
    transactionIds: string[];
  };
};
