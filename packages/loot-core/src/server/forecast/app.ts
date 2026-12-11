import { createApp } from '#server/app';
import * as db from '#server/db';
import type { RuleConditionEntity } from '#types/models';
import type {
  ForecastMissedOccurrences,
  ForecastMissedSchedules,
  ForecastResult,
  ForecastSource,
} from '#types/models/forecast';

import {
  expandAccountGroupConditions,
  resolveForecastAccounts,
} from './forecast-accounts';
import type {
  AccountWithComputedBalance,
  DbAccountForRules,
} from './forecast-accounts';
import { buildFilterInfo, getTransactions } from './forecast-filters';
import {
  getMissedScheduleIds,
  settleMissedScheduleOccurrences,
} from './forecast-missed-schedules';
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
  missedSchedules?: ForecastMissedSchedules;
  missedOccurrences?: ForecastMissedOccurrences;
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
  missedSchedules = 'exclude',
  missedOccurrences = 'one',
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
  const [schedulesRaw, transactions, ruleAccounts] = await Promise.all([
    getNormalizedSchedules(),
    getTransactions(accountIdsToQuery, filterInfo),
    db.getAccounts(),
  ]);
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

  const postedScheduleTransactions =
    await getPostedScheduleTransactions(schedules);
  const scheduleOccurrences = await buildFutureScheduleOccurrences(
    schedules,
    dateContext.endDateObj,
    accountsById,
    ruleAccountsById,
    postedScheduleTransactions,
  );
  // Included missed schedules settle today, so the visible projection must
  // start today for them to have anywhere to land.
  const canSettleMissedToday =
    dateContext.firstForecastDate === dateContext.today;
  const futureOccurrences =
    missedSchedules !== 'exclude' && canSettleMissedToday
      ? settleMissedScheduleOccurrences({
          occurrences: scheduleOccurrences,
          missedScheduleIds: getMissedScheduleIds(
            schedules,
            postedScheduleTransactions,
            dateContext.today,
          ),
          missedSchedules,
          missedOccurrences,
          today: dateContext.today,
        })
      : scheduleOccurrences;
  const missedSchedulesUnsupported: ForecastResult['missedSchedulesUnsupported'] =
    missedSchedules !== 'exclude' && !canSettleMissedToday
      ? 'today-outside-range'
      : undefined;
  const { dataPoints, lowestBalance } = projectForecastData({
    accounts,
    transactions,
    futureOccurrences,
    filterInfo,
    dateContext,
  });

  return {
    dataPoints,
    lowestBalance,
    forecastStartDate: dateContext.forecastStartDate,
    forecastEndDate: dateContext.forecastEndDate,
    ...(missedSchedulesUnsupported ? { missedSchedulesUnsupported } : {}),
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
    missedSchedules?: ForecastMissedSchedules;
    missedOccurrences?: ForecastMissedOccurrences;
  }) => Promise<ForecastResult>;
};

export const app = createApp<ForecastHandlers>();

app.method('forecast/generate', generateForecast);
