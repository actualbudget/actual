import type {
  CategoryEntity,
  CategoryGroupEntity,
  PayeeEntity,
} from '#types/models';

import {
  convertForInsert,
  convertForUpdate,
  convertFromSelect,
  schema,
  schemaConfig,
} from './aql';
import type {
  DbAccount,
  DbAccountGroup,
  DbCategory,
  DbCategoryGroup,
  DbPayee,
} from './db';
import { ValidationError } from './errors';

export function requiredFields<T extends object, K extends keyof T>(
  name: string,
  row: T,
  fields: K[],
  update?: boolean,
) {
  fields.forEach(field => {
    if (update) {
      if (row.hasOwnProperty(field) && row[field] == null) {
        throw new ValidationError(`${name} is missing field ${String(field)}`);
      }
    } else {
      if (!row.hasOwnProperty(field) || row[field] == null) {
        throw new ValidationError(`${name} is missing field ${String(field)}`);
      }
    }
  });
}

export function toDateRepr(str: string) {
  if (typeof str !== 'string') {
    throw new Error('toDateRepr not passed a string: ' + str);
  }

  return parseInt(str.replace(/-/g, ''));
}

export function fromDateRepr(number: number) {
  if (typeof number !== 'number') {
    throw new Error('fromDateRepr not passed a number: ' + number);
  }

  const dateString = number.toString();
  return (
    dateString.slice(0, 4) +
    '-' +
    dateString.slice(4, 6) +
    '-' +
    dateString.slice(6)
  );
}

export const accountModel = {
  validate(account: Partial<DbAccount>, { update }: { update?: boolean } = {}) {
    requiredFields(
      'account',
      account,
      update ? ['name', 'offbudget', 'closed'] : ['name'],
      update,
    );

    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `requiredFields` checked what the table needs
    return account as DbAccount;
  },
};

export const accountGroupModel = {
  validate<T extends Partial<DbAccountGroup>>(
    accountGroup: T,
    { update }: { update?: boolean } = {},
  ): Omit<T, 'sort_order'> {
    requiredFields<Partial<DbAccountGroup>, 'name'>(
      'accountGroup',
      accountGroup,
      ['name'],
      update,
    );

    const { sort_order: _sort_order, ...rest } = accountGroup;
    return rest;
  },
};

export const categoryModel = {
  validate(
    category: Partial<DbCategory>,
    { update }: { update?: boolean } = {},
  ): DbCategory {
    requiredFields(
      'category',
      category,
      update ? ['name', 'is_income', 'cat_group'] : ['name', 'cat_group'],
      update,
    );

    const { sort_order: _sort_order, ...rest } = category;
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `requiredFields` checked what the table needs
    return { ...rest } as DbCategory;
  },
  toDb(
    category: CategoryEntity,
    { update }: { update?: boolean } = {},
  ): DbCategory {
    return update
      ? convertForUpdate(schema, schemaConfig, 'categories', category)
      : convertForInsert(schema, schemaConfig, 'categories', category);
  },
  fromDb(category: DbCategory): CategoryEntity {
    return convertFromSelect<CategoryEntity>(
      schema,
      schemaConfig,
      'categories',
      category,
    );
  },
};

export const categoryGroupModel = {
  validate(
    categoryGroup: Partial<DbCategoryGroup>,
    { update }: { update?: boolean } = {},
  ): DbCategoryGroup {
    requiredFields(
      'categoryGroup',
      categoryGroup,
      update ? ['name', 'is_income'] : ['name'],
      update,
    );

    const { sort_order: _sort_order, ...rest } = categoryGroup;
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `requiredFields` checked what the table needs
    return { ...rest } as DbCategoryGroup;
  },
  toDb(
    categoryGroup: CategoryGroupEntity,
    { update }: { update?: boolean } = {},
  ): DbCategoryGroup {
    return update
      ? convertForUpdate(schema, schemaConfig, 'category_groups', categoryGroup)
      : convertForInsert(
          schema,
          schemaConfig,
          'category_groups',
          categoryGroup,
        );
  },
  fromDb(
    categoryGroup: DbCategoryGroup & {
      categories: DbCategory[];
    },
  ): CategoryGroupEntity {
    const { categories, ...rest } = categoryGroup;
    const categoryGroupEntity = convertFromSelect<CategoryGroupEntity>(
      schema,
      schemaConfig,
      'category_groups',
      rest,
    );

    return {
      ...categoryGroupEntity,
      categories: categories
        .filter(category => category.cat_group === categoryGroup.id)
        .map(c => categoryModel.fromDb(c)),
    };
  },
};

export const payeeModel = {
  validate(payee: Partial<DbPayee>, { update }: { update?: boolean } = {}) {
    requiredFields('payee', payee, update ? [] : ['name'], update);
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `requiredFields` checked what the table needs
    return payee as DbPayee;
  },
  toDb(
    payee: Partial<PayeeEntity>,
    { update }: { update?: boolean } = {},
  ): DbPayee {
    return update
      ? convertForUpdate(schema, schemaConfig, 'payees', payee)
      : convertForInsert(schema, schemaConfig, 'payees', payee);
  },
  fromDb(payee: Pick<DbPayee, 'id' | 'name'> & Partial<DbPayee>): PayeeEntity {
    return convertFromSelect<PayeeEntity>(
      schema,
      schemaConfig,
      'payees',
      payee,
    );
  },
};
