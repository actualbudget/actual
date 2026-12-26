import { stringify as csvStringify } from 'csv-stringify/sync';

import { aqlQuery } from '#server/aql';
import type { Query } from '#shared/query';
import { integerToAmount } from '#shared/util';
import type { IntegerAmount } from '#shared/util';
import type {
  AccountEntity,
  CategoryEntity,
  CategoryGroupEntity,
  PayeeEntity,
  TransactionEntity,
} from '#types/models';

type ExportTransaction = Pick<
  TransactionEntity,
  | 'account'
  | 'date'
  | 'payee'
  | 'notes'
  | 'category'
  | 'amount'
  | 'cleared'
  | 'reconciled'
>;

type ExportCategoryGroup = Pick<CategoryGroupEntity, 'name'> & {
  categories?: Array<Pick<CategoryEntity, 'id' | 'name'>>;
};

type QueriedTransaction = {
  Id: string;
  Account: string | null;
  Date: string;
  Payee: string | null;
  SortOrder: number | null;
  Notes: string | null;
  CategoryGroup: string | null;
  Category: string | null;
  Amount: IntegerAmount;
  Cleared: boolean;
  Reconciled: boolean;
  IsParent: boolean;
} & ({ IsChild: true; ParentId: string } | { IsChild: false; ParentId: null });

const FORMULA_TRIGGERS = /^[=+\-@\t\r]/;

const csvStringifyOptions = {
  header: true,
  cast: {
    string: (value: string) =>
      FORMULA_TRIGGERS.test(value) ? "'" + value : value,
  },
};

export async function exportToCSV(
  transactions: ExportTransaction[],
  accounts: Array<Pick<AccountEntity, 'id' | 'name'>>,
  categoryGroups: ExportCategoryGroup[],
  payees: Array<Pick<PayeeEntity, 'id' | 'name'>>,
) {
  const accountNamesById = accounts.reduce<Record<string, string>>(
    (reduced, { id, name }) => {
      reduced[id] = name;
      return reduced;
    },
    {},
  );

  const categoryNamesById = categoryGroups.reduce<Record<string, string>>(
    (reduced, { name, categories: subCategories }) => {
      subCategories?.forEach(
        subCategory =>
          (reduced[subCategory.id] = `${name}: ${subCategory.name}`),
      );
      return reduced;
    },
    {},
  );

  const payeeNamesById = payees.reduce<Record<string, string>>(
    (reduced, { id, name }) => {
      reduced[id] = name;
      return reduced;
    },
    {},
  );

  const transactionsForExport = transactions.map(
    ({
      account,
      date,
      payee,
      notes,
      category,
      amount,
      cleared,
      reconciled,
    }) => ({
      Account: accountNamesById[account],
      Date: date,
      Payee: payee ? payeeNamesById[payee] : undefined,
      Notes: notes,
      Category: category ? categoryNamesById[category] : undefined,
      Amount: amount == null ? 0 : integerToAmount(amount),
      Cleared: cleared,
      Reconciled: reconciled,
    }),
  );

  return csvStringify(transactionsForExport, csvStringifyOptions);
}

export async function exportQueryToCSV(query: Query) {
  const { data: transactions }: { data: QueriedTransaction[] } = await aqlQuery(
    query
      .select([
        { Id: 'id' },
        { Account: 'account.name' },
        { Date: 'date' },
        { Payee: 'payee.name' },
        { ParentId: 'parent_id' },
        { IsParent: 'is_parent' },
        { IsChild: 'is_child' },
        { SortOrder: 'sort_order' },
        { Notes: 'notes' },
        { CategoryGroup: 'category.group.name' },
        { Category: 'category.name' },
        { Amount: 'amount' },
        { Cleared: 'cleared' },
        { Reconciled: 'reconciled' },
      ])
      .options({ splits: 'all' }),
  );

  // initialize a map to allow splits to have correct number of split from
  const parentsChildCount: Map<string, number> = new Map();
  const childSplitOrder: Map<string, number> = new Map();

  // find children, their order, and total # siblings
  for (const trans of transactions) {
    if (trans.IsChild) {
      let childNumber = parentsChildCount.get(trans.ParentId) || 0;
      childNumber++;
      childSplitOrder.set(trans.Id, childNumber);
      parentsChildCount.set(trans.ParentId, childNumber);
    }
  }

  // map final properties for export and grab the child count for splits from their parent transaction
  const transactionsForExport = transactions.map(trans => {
    return {
      Account: trans.Account,
      Date: trans.Date,
      Payee: trans.Payee,
      Notes: trans.IsParent
        ? '(SPLIT INTO ' +
          parentsChildCount.get(trans.Id) +
          ') ' +
          (trans.Notes || '')
        : trans.IsChild
          ? '(SPLIT ' +
            childSplitOrder.get(trans.Id) +
            ' OF ' +
            parentsChildCount.get(trans.ParentId) +
            ') ' +
            (trans.Notes || '')
          : trans.Notes,
      Category_Group: trans.CategoryGroup,
      Category: trans.Category,
      Amount: trans.IsParent
        ? 0
        : trans.Amount == null
          ? 0
          : integerToAmount(trans.Amount),
      Split_Amount: trans.IsParent ? integerToAmount(trans.Amount) : 0,
      Cleared:
        trans.Reconciled === true
          ? 'Reconciled'
          : trans.Cleared === true
            ? 'Cleared'
            : 'Not cleared',
    };
  });

  // This export is saved straight to a file. Without a BOM, Excel on Windows
  // reads the UTF-8 as the system ANSI code page and corrupts accented text.
  return csvStringify(transactionsForExport, {
    ...csvStringifyOptions,
    bom: true,
  });
}
