import { format } from 'date-fns';

import { createApp } from '#server/app';
import * as db from '#server/db';
import {
  normalizeUnscheduledEstimate,
  resolveUnscheduledEstimate,
  spreadMonthlyAmount,
} from '#shared/forecast-unscheduled';
import type { RuleConditionEntity } from '#types/models';
import type {
  ForecastResult,
  ForecastSource,
  ForecastUnscheduledEstimateRequest,
} from '#types/models/forecast';

import {
  expandAccountGroupConditions,
  resolveForecastAccounts,
} from './forecast-accounts';
import type {
  AccountWithComputedBalance,
  DbAccountForRules,
} from './forecast-accounts';
import {
  buildFilterInfo,
  getEstimateHistoryTransactions,
  getTransactions,
} from './forecast-filters';
import {
  buildForecastDateContext,
  createEmptyForecastResult,
  projectForecastData,
} from './forecast-projection';
import {
  buildFutureScheduleOccurrences,
  FORECAST_UNASSIGNED_ACCOUNT_ID,
  getNormalizedSchedules,
  getPostedScheduleTransactions,
  getScheduleLinkedTransactionIds,
} from './forecast-schedules';
import { projectTrackingBudgetForecast } from './forecast-tracking-budget';

export type ForecastRequestParams = {
  accountIds?: string[];
  conditions?: RuleConditionEntity[];
  conditionsOp?: 'and' | 'or';
  startDate?: string;
  endDate?: string;
  includeAccountlessSchedules?: boolean;
  source?: ForecastSource;
  unscheduledEstimate?: ForecastUnscheduledEstimateRequest;
};

function createUnassignedForecastAccount(): AccountWithComputedBalance {
  return {
    id: FORECAST_UNASSIGNED_ACCOUNT_ID,
    name: '',
    closed: 0,
    offbudget: 0,
    balance_current: 0,
  };
}

function createUnassignedRuleAccountStub(): DbAccountForRules {
  return {
    id: FORECAST_UNASSIGNED_ACCOUNT_ID,
    name: '',
    offbudget: 0,
    closed: 0,
    tombstone: 0,
    sort_order: -1,
    bankName: '',
    bankId: '',
  } as DbAccountForRules;
}

export async function generateForecast({
  accountIds,
  conditions,
  conditionsOp,
  startDate,
  endDate,
  includeAccountlessSchedules,
  source = 'schedules',
  unscheduledEstimate,
}: ForecastRequestParams): Promise<ForecastResult> {
  const includeUnassigned = includeAccountlessSchedules ?? false;
  const dateContext = buildForecastDateContext(startDate, endDate);

  if (source === 'tracking-budget') {
    const { value: budgetType = 'envelope' } =
      (await db.first<Pick<db.DbPreference, 'value'>>(
        `SELECT value FROM preferences WHERE id = ?`,
        ['budgetType'],
      )) ?? {};

    if (budgetType !== 'tracking') {
      throw new Error(
        'Tracking budget forecasts require a Tracking Budget file.',
      );
    }

    const accounts = await resolveForecastAccounts({
      accountIds: undefined,
      plainConditions: [],
      resolvedConditionsOp: 'and',
      canRestrictAccounts: false,
    });
    const { dataPoints, lowestBalance } = projectTrackingBudgetForecast({
      accounts,
      dateContext,
    });

    return {
      dataPoints,
      lowestBalance,
      forecastStartDate: dateContext.forecastStartDate,
      forecastEndDate: dateContext.forecastEndDate,
    };
  }

  const { filterInfo, plainConditions, resolvedConditionsOp } = buildFilterInfo(
    await expandAccountGroupConditions(conditions),
    conditionsOp,
  );
  let accounts = await resolveForecastAccounts({
    accountIds,
    plainConditions,
    resolvedConditionsOp,
    canRestrictAccounts: filterInfo.canRestrictAccounts,
  });

  if (accounts.length === 0) {
    return createEmptyForecastResult(
      dateContext.forecastStartDate,
      dateContext.forecastEndDate,
    );
  }

  if (
    includeUnassigned &&
    !accounts.some(account => account.id === FORECAST_UNASSIGNED_ACCOUNT_ID)
  ) {
    accounts = [...accounts, createUnassignedForecastAccount()];
  }

  const accountIdsToQuery = accounts.map(account => account.id);
  const accountsById = new Map(accounts.map(account => [account.id, account]));
  const estimate = normalizeUnscheduledEstimate(unscheduledEstimate);
  const [schedulesRaw, transactions, ruleAccounts, scheduleLinkedIds] =
    await Promise.all([
      getNormalizedSchedules(),
      getTransactions(accountIdsToQuery, filterInfo),
      db.getAccounts(),
      estimate?.mode === 'average'
        ? getScheduleLinkedTransactionIds()
        : new Set<string>(),
    ]);
  // Only an average with its own filters needs a separate query.
  const estimateCandidates =
    estimate?.mode === 'average' && estimate.conditions?.length
      ? await getEstimateHistoryTransactions({
          accountIds: accountIdsToQuery,
          lineFilterInfo: filterInfo,
          estimateFilterInfo: buildFilterInfo(
            estimate.conditions,
            estimate.conditionsOp,
          ).filterInfo,
          startDate: estimate.startDate,
          endDate: estimate.endDate,
        })
      : transactions;
  const schedules = includeUnassigned
    ? schedulesRaw
    : schedulesRaw.filter(
        schedule => schedule._account !== FORECAST_UNASSIGNED_ACCOUNT_ID,
      );

  const ruleAccountsById = new Map(
    ruleAccounts.map(account => [account.id, account]),
  );
  if (includeUnassigned) {
    ruleAccountsById.set(
      FORECAST_UNASSIGNED_ACCOUNT_ID,
      createUnassignedRuleAccountStub(),
    );
  }

  const futureOccurrences = await buildFutureScheduleOccurrences(
    schedules,
    dateContext.endDateObj,
    accountsById,
    ruleAccountsById,
    await getPostedScheduleTransactions(schedules),
  );
  const todayString = format(new Date(), 'yyyy-MM-dd');
  const resolvedEstimate = resolveUnscheduledEstimate({
    estimate,
    historyTransactions: transactions,
    candidates: estimateCandidates,
    scheduleLinkedIds,
    today: todayString,
  });
  const { dataPoints, lowestBalance } = projectForecastData({
    accounts,
    transactions,
    futureOccurrences,
    filterInfo,
    dateContext,
    // Estimates only cover days that have not happened yet.
    estimatedByDay: resolvedEstimate
      ? spreadMonthlyAmount(
          resolvedEstimate.monthlyAmount,
          dateContext.forecastDays,
          dateContext.firstForecastDate > todayString
            ? dateContext.firstForecastDate
            : todayString,
        )
      : undefined,
  });

  return {
    dataPoints,
    lowestBalance,
    forecastStartDate: dateContext.forecastStartDate,
    forecastEndDate: dateContext.forecastEndDate,
    ...(resolvedEstimate ? { unscheduledEstimate: resolvedEstimate } : {}),
  };
}

export type ForecastHandlers = {
  'forecast/generate': (params: {
    accountIds?: string[];
    conditions?: RuleConditionEntity[];
    conditionsOp?: 'and' | 'or';
    startDate?: string;
    endDate?: string;
    includeAccountlessSchedules?: boolean;
    source?: ForecastSource;
    unscheduledEstimate?: ForecastUnscheduledEstimateRequest;
  }) => Promise<ForecastResult>;
};

export const app = createApp<ForecastHandlers>();

app.method('forecast/generate', generateForecast);
