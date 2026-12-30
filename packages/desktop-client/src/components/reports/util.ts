import type { Query } from '@actual-app/core/shared/query';
import type {
  AccountEntity,
  AccountGroupEntity,
  CategoryEntity,
  CustomReportTagScope,
  PayeeEntity,
  RuleConditionEntity,
  TagEntity,
} from '@actual-app/core/types/models';

import { aqlQuery } from '#queries/aqlQuery';

export function fromDateRepr(date: string): string {
  return date.slice(0, 7);
}

export async function runAll<T extends readonly Query[]>(
  queries: [...T],
  cb: (data: {
    [K in keyof T]: Awaited<ReturnType<typeof aqlQuery>>['data'];
  }) => void,
): Promise<void> {
  const data = (await Promise.all(
    queries.map(q => {
      return aqlQuery(q).then(({ data }) => data);
    }),
  )) as { [K in keyof T]: Awaited<ReturnType<typeof aqlQuery>>['data'] };
  cb(data);
}

export function indexCashFlow<
  T extends { date: string; isTransfer: boolean; amount: number },
>(data: T[]): Record<string, Record<'true' | 'false', number>> {
  const results: Record<string, Record<'true' | 'false', number>> = {};
  data.forEach(item => {
    const key: 'true' | 'false' = item.isTransfer ? 'true' : 'false';
    const findExisting = results?.[item.date]?.[key] ?? 0;
    const result = { [key]: item.amount + findExisting };
    results[item.date] = { ...results[item.date], ...result };
  });
  return results;
}

/**
 * Checks if the given conditions have issues
 * (i.e. a non-existing category/payee/account/tag being used).
 */

export function calculateHasWarning(
  conditions: RuleConditionEntity[],
  {
    categories,
    accounts,
    accountGroups = [],
    payees,
    tags = [],
    tagScope,
  }: {
    categories: CategoryEntity[];
    accounts: AccountEntity[];
    accountGroups?: AccountGroupEntity[];
    payees: PayeeEntity[];
    tags?: TagEntity[];
    tagScope?: CustomReportTagScope;
  },
) {
  const categoryIds = new Set(categories.map(({ id }) => id));
  const payeeIds = new Set(payees.map(({ id }) => id));
  const accountIds = new Set(accounts.map(({ id }) => id));
  const accountGroupIds = new Set(accountGroups.map(({ id }) => id));
  const tagIds = new Set(tags.filter(tag => !tag.hidden).map(({ id }) => id));

  if (
    tagScope?.mode === 'selected' &&
    tagScope.tagIds.some(id => !tagIds.has(id))
  ) {
    return true;
  }

  if (!conditions) {
    return false;
  }

  for (const cond of conditions) {
    const { field, value, op } = cond;
    const isMultiCondition = Array.isArray(value);
    const isSupportedSingleCondition = ['is', 'isNot'].includes(op);

    // Regex and other more complicated operations are not supported
    if (!isSupportedSingleCondition && !isMultiCondition) {
      continue;
    }

    // Empty value.. we can skip
    if (!isMultiCondition && !value) {
      continue;
    }

    switch (field) {
      case 'account':
        if (isMultiCondition) {
          if (value.find(val => !accountIds.has(val))) {
            return true;
          }
          break;
        }

        if (!accountIds.has(value)) {
          return true;
        }
        break;
      case 'account_group':
        if (isMultiCondition) {
          if (value.find(val => !accountGroupIds.has(val))) {
            return true;
          }
          break;
        }

        if (!accountGroupIds.has(value)) {
          return true;
        }
        break;
      case 'payee':
        if (isMultiCondition) {
          if (value.find(val => !payeeIds.has(val))) {
            return true;
          }
          break;
        }

        if (!payeeIds.has(value)) {
          return true;
        }
        break;
      case 'category':
        if (isMultiCondition) {
          if (value.find(val => !categoryIds.has(val))) {
            return true;
          }
          break;
        }

        if (!categoryIds.has(value)) {
          return true;
        }
        break;
      default:
        break;
    }
  }
  return false;
}
