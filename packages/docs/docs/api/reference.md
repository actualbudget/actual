---
title: API Reference
---

import { types, objects, PrimitiveTypeList, PrimitiveType, StructType, Method, MethodBox } from './types';
import APIList from './APIList';

<APIList title="Budgets" sections={[
"getBudgetMonths",
"getBudgetMonth",
"setBudgetAmount",
"setBudgetCarryover",
"holdBudgetForNextMonth",
"resetBudgetHold",
"applyCategoryTemplate",
"getCategoryTemplateAmount"
]} />

<APIList title="Transactions" sections={[
"Transaction",
"addTransactions",
"importTransactions",
"getTransactions",
"updateTransaction",
"deleteTransaction",
"mergeTransactions",
"suggestTransactionChanges",
"acceptSuggestions",
"dismissSuggestions"
]} />

<APIList title="Accounts" sections={[
"Account",
"getAccounts",
"createAccount",
"updateAccount",
"closeAccount",
"reopenAccount",
"deleteAccount",
"getAccountBalance"
]} />

<APIList title="Categories" sections={[
"Category",
"getCategories",
"createCategory",
"updateCategory",
"deleteCategory"
]} />

<APIList title="Category Groups" sections={[
"Category group",
"getCategoryGroups",
"createCategoryGroup",
"updateCategoryGroup",
"deleteCategoryGroup"
]} />

<APIList title="Automations" sections={[
"Automation",
"Cleanup role",
"getCategoryAutomations",
"setCategoryAutomations",
"getCategoryAutomationCleanup",
"setCategoryAutomationCleanup",
"getAutomationCleanupGroups",
"createAutomationCleanupGroup"
]} />

<APIList title="Payees" sections={[
"Payee",
"getPayees",
"createPayee",
"updatePayee",
"deletePayee",
"mergePayees"
]} />

<APIList title="Tags" sections={[
"Tag",
"getTags",
"createTag",
"updateTag",
"deleteTag"
]} />

<APIList title="Rules" sections={[
"ConditionOrAction",
"Rule",
"getRules",
"getPayeeRules",
"createRule",
"updateRule",
"deleteRule"
]} />

<APIList title="Schedules" sections={[
"Schedule",
"RecurConfig",
"getSchedules",
"createSchedule",
"updateSchedule",
"deleteSchedule",
"getScheduleDates"
]} />

<APIList title="Notes" sections={[
"getNote",
"updateNote"
]} />

<APIList title="Dashboards" sections={[
"getDashboardPages",
"createDashboardPage",
"renameDashboardPage",
"deleteDashboardPage",
"resetDashboard",
"getDashboardWidgets",
"addDashboardWidget",
"updateDashboardWidget",
"removeDashboardWidget",
"updateDashboard",
"copyDashboardWidget"
]} />

<APIList title="Misc" sections={[
"BudgetFile",
"initConfig",
"init",
"shutdown",
"sync",
"runBankSync",
"runImport",
"getBudgets",
"loadBudget",
"downloadBudget",
"importBudget",
"exportBudget",
"batchBudgetUpdates",
"runQuery",
"getIDByName",
"getPreferences",
"setPreference"
]} />

## Types of Methods

API methods are categorized into one of four types:

- `get`
- `create`
- `update`
- `delete`

Objects may have fields specific for a type of method. For example, the `payee` field of a `transaction` is only available in a `create` method. This field doesn't exist in objects returned from a `get` method (`payee_id` is used instead).

Fields specific to a type of request are marked as such in the notes.

`id` is a special field. All objects have an `id` field. However, you don't need to specify an `id` in a `create` method; all `create` methods will return the created `id` back to you.

All `update` and `delete` methods take an `id` to specify the desired object. `update` takes the fields to update as a second argument — it does not take a full object. That means even if a field is required, you don't have to pass it to `update`. For example, a `category` requires the `group_id` field, however `updateCategory(id, { name: "Food" })` is a valid call. Required means that an `update` can't set the field to `null` and a `create` must always contain the field.

**Note:** `updateRule` is an exception — it requires the full [`Rule`](#rule) object including `id`, and returns `Promise<Rule>`.

## Primitives

These are types.

<PrimitiveTypeList />

## Budgets

#### `getBudgetMonths`

<Method name="getBudgetMonths" args={[]}  returns="Promise<month[]>" />

#### `getBudgetMonth`

<Method name="getBudgetMonth" args={[{ name: 'month', type: 'month' }]} returns="Promise<Budget>" />

#### `setBudgetAmount`

<Method name="setBudgetAmount" args={[{ name: 'month', type: 'month' }, { name: 'categoryId', type: 'id' }, { name: 'value', type: 'amount' }]} returns="Promise<null>" />

#### `setBudgetCarryover`

<Method name="setBudgetCarryover" args={[{ name: 'month', type: 'month' }, { name: 'categoryId', type: 'id' }, { name: 'flag', type: 'bool' }]} returns="Promise<null>" />

#### `holdBudgetForNextMonth`

<Method name="holdBudgetForNextMonth" args={[{ name: 'month', type: 'month' }, { name: 'value', type: 'amount' }]} returns="Promise<null>" />

#### `resetBudgetHold`

<Method name="resetBudgetHold" args={[{ name: 'month', type: 'month' }]} returns="Promise<null>" />

#### `applyCategoryTemplate`

<Method name="applyCategoryTemplate" args={[{ name: 'month', type: 'month' }, { name: 'categoryId', type: 'id' }]} returns="Promise<null>" />

Budgets the category for the month from its [budget templates](../experimental/goal-templates.md), replacing the amount already budgeted. It fails when the category has no template or one of its templates has an error.

#### `getCategoryTemplateAmount`

<Method name="getCategoryTemplateAmount" args={[{ name: 'month', type: 'month' }, { name: 'categoryId', type: 'id' }]} returns="Promise<amount>" />

Returns the amount the category's templates would budget for the month, without budgeting it. The amount ignores how much is available to budget, so it can be higher than what `applyCategoryTemplate` budgets. It fails when the category has no template.

## Transactions

#### Transaction

<StructType fields={objects.transaction} />

#### Split Transactions

A split transaction has several sub-transactions that split the total
amount across them. You can create a split transaction by specifying
an array of sub-transactions in the `subtransactions` field. This field is primarily used during creation and retrieval.

In practice, updating subtransactions individually may not work reliably. To modify split transactions, update the parent transaction and provide the full `subtransactions` array.

Subtransactions are treated as full transaction records and are validated similarly to regular transactions.

In practice, API creation commonly requires at least the fields below.

- `amount`
- `account`
- `date`
- `parent_id`
- `is_child: true`

Additionally, child transactions should explicitly set:

- `is_parent`: false

Optional fields include:

- `category`
- `notes`

If the amounts of the sub-transactions do not equal the total amount
of the transaction, currently the API call will succeed but an error
will be displayed within the app.

#### Parent Transaction Requirements

A transaction must be marked with `is_parent: true` before subtransactions can be added.

If `is_parent` is not set to `true` on the parent transaction, any provided `subtransactions` will be ignored and the transaction will be treated as a standard (non-split) transaction. No split will be created.

Subtransactions are only processed when the parent transaction has `is_parent: true`.

If subtransactions are provided but are invalid (e.g. missing required fields such as `account` or `date`), the API will return a validation error (HTTP 400) indicating that required transaction fields are missing.

A working example of API fields:

**Note:** When creating a new split transaction, you typically don't need to provide an `id` for the parent; the system will generate one. The parent transaction's `amount` should equal the sum of all subtransaction amounts.

```js
{
  "id": "parent-id",
  "is_parent": true,
  "subtransactions": [
    {
      "amount": 142000,
      "account": "9c1e5de4-ecf8-41c2-8a97-4a1e8bc385c9",
      "date": "2024-08-12",
      "parent_id": "parent-id",
      "is_child": true,
      "is_parent": false,
      "category": "71376207-72f9-4b2b-ae24-0931a226f76a",
    },
    {
      "amount": 150,
      "account": "9c1e5de4-ecf8-41c2-8a97-4a1e8bc385c9",
      "date": "2024-08-12",
      "parent_id": "parent-id",
      "is_child": true,
      "is_parent": false,
      "category": "315d3776-d2a8-4d82-8a69-648b0d80125a",
    }
  ]
}
```

#### Transfers

Existing transfers will have the `transfer_id` field which points to the transaction on the other side. **You should not change this** or you will cause unexpected behavior. (You are allowed to set this when importing, however.)

If you want to create a transfer, use the transfer payee for the account you wish to transfer to/from. Load the payees, use the [`transfer_acct`](#payee) field of the payee to find the account you want to transfer to/from, and assign that payee to the transaction. A transfer with a transaction in both accounts will be created. (See [transfer payees](#transfers-1).)

#### Methods

#### `addTransactions`

<Method name="addTransactions" args={[{ name: 'accountId', type: 'id'}, { name: 'transactions', type: 'Transaction[]'}, { name: 'runTransfers = false', type: 'bool?'}, { name: 'learnCategories = false', type: 'bool?'}]} returns="Promise<id[]>" />

Adds multiple transactions at once. Does not reconcile (see `importTransactions`). Returns an array of ids of the newly created transactions.

This method does **not** avoid duplicates. Use `importTransactions` if you want the full reconcile behavior.

This method has the following optional flags:

- `runTransfers`: create transfers for transactions where transfer payee is given (defaults to false)
- `learnCategories`: update Rules based on the category field in the transactions (defaults to false)

This method is mainly for custom importers that want to skip all the automatic stuff because it wants to create raw data. You probably want to use `importTransactions`.

#### `importTransactions`

<Method name="importTransactions" args={[{ name: 'accountId', type: 'id'}, { name: 'transactions', type: 'Transaction[]'}, { name: 'opts = {}', type: 'object?'}]} returns="Promise<{ errors, added, updated }>" />

Adds multiple transactions at once, while going through the same process as importing a file or downloading transactions from a bank.
In particular, all rules are run on the specified transactions before adding them.
Use `addTransactions` instead for adding raw transactions without post-processing.

The import will "reconcile" transactions to avoid adding duplicates. Transactions with the same `imported_id` will never be added more than once. Otherwise, the system will match transactions with the same amount and with similar dates and payees and try to avoid duplicates. If not using `imported_id` you should check the results after importing.

It will also create transfers if a transfer payee is specified. See [transfers](#transfers).

This method has the following optional flags (passed as the `opts` object):

- `defaultCleared`: whether imported transactions should be marked as cleared (defaults to `true`)
- `dryRun`: if `true`, returns what would be added/updated without actually modifying the database (defaults to `false`)
- `reimportDeleted`: if `true`, transactions that were previously imported and then deleted will be reimported; if `false`, they will be skipped (defaults to `true` for backward compatibility — note that the [file import UI](../transactions/importing.md#avoiding-duplicate-transactions) defaults to `false`)
- `payeeNameNormalization`: how `payee_name` is processed when creating a payee — `'title-case'` re-capitalizes each word, `'original'` keeps the name as given, apart from trimming surrounding whitespace (defaults to `'title-case'`)

Example using opts:

```js
await api.importTransactions(accountId, transactions, {
  reimportDeleted: false,
  defaultCleared: false,
});
```

This method returns an object with the following fields:

- `added`: an array of ids of transactions that were added
- `updated`: an array of ids of transactions that were updated (such as being cleared)
- `errors`: any errors that occurred during the process (most likely a single error with no changes to transactions)

#### `getTransactions`

<Method name="getTransactions" args={[{ name: 'accountId', type: 'id'}, { name: 'startDate', type: 'date' }, { name: 'endDate', type: 'date' }]} returns="Promise<Transaction[]>" />

Get all the transactions in `accountId` between the specified dates (inclusive). Returns an array of [`Transaction`](#transaction) objects.

#### `updateTransaction`

<Method name="updateTransaction" args={[{ name: 'id', type: 'id'}, { name: 'fields', type: 'object'} ]} />

Update fields of a transaction. `fields` can specify any field described in [`Transaction`](#transaction).

#### `deleteTransaction`

<Method name="deleteTransaction" args={[{ name: 'id', type: 'id'}]} />

Delete a transaction.

#### `mergeTransactions`

<Method name="mergeTransactions" args={[{ name: 'ids', type: 'id[]' }]} returns="Promise<id>" />

Merge exactly two distinct transactions from the same account into one. Returns the id of the surviving transaction; the other one is deleted.

The order of the ids does not decide which transaction survives:

- an imported transaction is kept over a manually entered one
- otherwise, the transaction with the earlier date is kept

The surviving transaction keeps its own field values and fills in any empty ones from the deleted transaction. It is marked cleared if either transaction was.

The merge fails if you pass the same id twice, or if the two transactions are in different accounts, have different amounts, or are transfers to different accounts.

#### `suggestTransactionChanges`

<Method name="suggestTransactionChanges" args={[{ name: 'id', type: 'id'}, { name: 'suggestions', type: 'object' }, { name: 'options', type: 'object' }]} />

:::warning Experimental
Suggestions are only shown when [Transaction suggestions](../experimental/transaction-suggestions.md) is turned on.
:::

Proposes changes to a transaction for the user to review in the app, instead of making them. Nothing on the transaction changes until the suggestion is accepted. `suggestions` can contain:

- `payee`: a payee `id`
- `notes`: a string
- `category`: a category `id`
- `split`: a list of parts, each `{ amount, category?, notes?, payee? }`. The amounts must add up to the transaction's amount, and the transaction must not be split already.
- `transfer`: the `id` of the other leg of a transfer. The two transactions must be unsplit, in different accounts, have opposite amounts and not be transfers already. The suggestion is stored on both legs. Transfers can only be suggested with this method, not with `addTransactions`, `importTransactions` or `updateTransaction`.

New suggestions are merged with the pending ones, so a later call for `notes` keeps an earlier `category` suggestion. `options` can contain a `sourceId` (a short name for your tool) and a `confidence` between 0 and 1. Both are stored with the suggestion; the app doesn't show them.

#### `acceptSuggestions`

<Method name="acceptSuggestions" args={[{ name: 'ids', type: 'id[]'}, { name: 'fields', type: 'string[]' }, { name: 'options', type: 'object' }]} />

Applies the pending suggestions of `ids`, or only those for the given `fields`. If any of `ids` is reconciled (or is a transfer whose other leg is reconciled), nothing is applied and it returns `{ status: 'needs-confirmation', reconciledIds }`; call it again with `options.allowReconciled: true` to apply them all. Otherwise it returns `{ status: 'ok', ids, staleIds }`, where `staleIds` are transactions whose split or transfer suggestion no longer fits (for example, the amount changed) and stays pending. A suggested payee or category that has been deleted since is removed without being applied.

#### `dismissSuggestions`

<Method name="dismissSuggestions" args={[{ name: 'ids', type: 'id[]'}, { name: 'fields', type: 'string[]' }]} />

Removes the pending suggestions of `ids`, or only those for the given `fields`, without applying them. Dismissing a transfer suggestion removes it from both legs. Returns `{ ids }`, the transactions that were updated, including other legs.

```js
// Suggest a cleaner payee and a category for an imported transaction
await suggestTransactionChanges(
  id,
  { payee: chefBistro.id, category: restaurants.id },
  { sourceId: 'my-categorizer', confidence: 0.8 },
);
```

#### Examples

```js
// Create a transaction of $12.00. A payee of "Kroger" will be
// automatically created if it does not exist already and
// assigned to the transaction.

await importTransactions(accountId, [
  {
    date: '2019-08-20',
    amount: 1200,
    payee_name: 'Kroger',
    category: 'c179c3f4-28a6-4fbd-a54d-195cced07a80',
  },
]);
```

```js
// Get all transactions in an account for the month of August
// (it doesn't matter that August 31st doesn't exist).

await getTransactions(accountId, '2019-08-01', '2019-08-31');
```

```js
// Assign the "Food" category to a transaction

let categories = await getCategories();
let foodCategory = category.find(cat => cat.name === 'Food');
await updateTransaction(id, { category: foodCategory.id });
```

## Accounts

#### Account

<StructType fields={objects.account} />

#### Closing Accounts

Avoid setting the `closed` property directly to close an account; instead use the `closeAccount` method. If the account still has money in it you will be required to specify another account to transfer the current balance to. This will help track your money correctly.

If you want to fully delete an account and remove it entirely from the system, use [`deleteAccount`](#deleteaccount). Note that if it's an on budget account, any money coming from that account will disappear.

#### Methods

#### `getAccounts`

<Method name="getAccounts" args={[]} returns="Promise<Account[]>" />

Get all accounts. Returns an array of [`Account`](#account) objects.

#### `createAccount`

<Method name="createAccount" args={[{ name: 'account', type: 'Account' }, { name: 'initialBalance = 0', type: 'amount?' }]} returns="Promise<id>" />

Create an account with an initial balance of `initialBalance` (defaults to 0). Remember that [`amount`](#primitives) has no decimal places. Returns the `id` of the new account.

#### `updateAccount`

<Method name="updateAccount" args={[{ name: 'id', type: 'id' }, { name: 'fields', type: 'object' }]} />

Update fields of an account. `fields` can specify any field described in [`Account`](#account).

#### `closeAccount`

<Method name="closeAccount" args={[{ name: 'id', type: 'id' }, { name: 'transferAccountId', type: 'id?' }, { name: 'transferCategoryId', type: 'id?' }]} />

Close an account. `transferAccountId` and `transferCategoryId` are optional if the balance of the account is 0, otherwise see next paragraph.

If the account has a non-zero balance, you need to specify an account with `transferAccountId` to transfer the money into. If you are transferring from an on budget account to an off budget account, you can optionally specify a category with `transferCategoryId` to categorize the transfer transaction.

Transferring money to an off budget account needs a category because money is taken out of the budget, so it needs to come from somewhere.

If you want to simply delete an account, see [`deleteAccount`](#deleteaccount).

#### `reopenAccount`

<Method name="reopenAccount" args={[{ name: 'id', type: 'id' }]} />

Reopen a closed account.

#### `deleteAccount`

<Method name="deleteAccount" args={[{ name: 'id', type: 'id' }]} />

Delete an account.

#### `getAccountBalance`

<Method name="getAccountBalance" args={[{ name: 'id', type: 'id' }, { name: 'cutoff', type: 'Date?'}]} returns="Promise<number>" />

Gets the balance for an account. If a cutoff is given, it gives the account balance as of that date. If no cutoff is given, it uses the current date as the cutoff.

#### Examples

```js
// Create a savings account
createAccount({
  name: 'Ally Savings',
});
```

```js
// Get all accounts

let accounts = await getAccounts();
```

## Account Groups

### Account Group

<StructType fields={objects.accountGroup} />

Account groups let you organize accounts into named groups, for example "Savings" or "Credit Cards". An account can belong to at most one group, set through the `account_group_id` field on [`Account`](#account).

#### Methods

#### `getAccountGroups`

<Method name="getAccountGroups" args={[]} returns="Promise<AccountGroup[]>" />

Get all account groups. Returns an array of [`Account Group`](#account-group) objects.

#### `createAccountGroup`

<Method name="createAccountGroup" args={[{ name: 'group', type: 'AccountGroup' }]} returns="Promise<id>" />

Create an account group. Returns the `id` of the new group.

#### `updateAccountGroup`

<Method name="updateAccountGroup" args={[{ name: 'id', type: 'id' }, { name: 'fields', type: 'object' }]} />

Update fields of an account group. `fields` can specify the `name` field described in [`Account Group`](#account-group).

#### `deleteAccountGroup`

<Method name="deleteAccountGroup" args={[{ name: 'id', type: 'id' }]} />

Delete an account group. Any accounts in the group are left ungrouped.

#### Examples

```js
// Group two accounts under "Savings"

const groupId = await createAccountGroup({ name: 'Savings' });
await updateAccount(allySavingsId, { account_group_id: groupId });
await updateAccount(marcusSavingsId, { account_group_id: groupId });
```

## Categories

#### Category

<StructType fields={objects.category} />

#### Methods

#### `getCategories`

<Method name="getCategories" args={[{ name: 'options = {}', type: 'object?' }]} returns="Promise<Category[]>" />

Get categories. By default, returns every category.

The `options` object supports:

- `hidden`: filter by hidden status. Pass `false` to return only visible categories, or `true` to return only hidden ones. Omit to return both.

#### `createCategory`

<Method name="createCategory" args={[{ name: 'category', type: 'Category' }]} returns="Promise<id>" />

Create a category. Returns the `id` of the new category.

#### `updateCategory`

<Method name="updateCategory" args={[{ name: 'id', type: 'id' }, { name: 'fields', type: 'object' }]} returns="Promise<null>" />

Update fields of a category. `fields` can specify any field described in [`Category`](#category).

#### `deleteCategory`

<Method name="deleteCategory" args={[{ name: 'id', type: 'id' }]} returns="Promise<null>" />

Delete a category.

### Examples

```js
{
  name: "Food",
  group_id: "238d4d38-a512-4e28-9bbe-e96fd5d99251"
}
```

#### Income Categories

Set `is_income` to `true` to create an income category. The `group_id` of the category should point to the existing income group category (currently only one ever exists, see [category group](#category-group)).

## Category Groups

#### Category Group

<StructType fields={objects.categoryGroup} />

```js
{
  name: 'Bills';
}
```

#### Income Category Groups

There should only ever be one income category group,

#### Methods

#### `getCategoryGroups`

<Method name="getCategoryGroups" args={[{ name: 'options = {}', type: 'object?' }]} returns="Promise<CategoryGroup[]>" />

Get category groups. By default, returns every group with all of its categories nested under it.

The `options` object supports:

- `hidden`: filter by hidden status, applied to both groups and their nested categories. Pass `false` to return only visible groups and categories, or `true` to return only hidden ones. Omit to return both.

#### `createCategoryGroup`

<Method name="createCategoryGroup" args={[{ name: 'group', type: 'CategoryGroup' }]} returns="Promise<id>" />

Create a category group. Returns the `id` of the new group.

#### `updateCategoryGroup`

<Method name="updateCategoryGroup" args={[{ name: 'id', type: 'id' }, { name: 'fields', type: 'object' }]} returns="Promise<id>" />

Update fields of a category group. `fields` can specify any field described in [`CategoryGroup`](#category-group).

#### `deleteCategoryGroup`

<Method name="deleteCategoryGroup" args={[{ name: 'id', type: 'id' }]} returns="Promise<null>" />

Delete a category group.

## Automations

These methods read and write a category's [budget automations](../experimental/budget-automation.md) and its [end of month cleanup](../experimental/monthly-cleanup.md) role. They work on expense categories only.

#### Automation

An automation is an object with a `type` and the fields for that type. Amounts are integers, like every other amount in the API.

| `type`          | Required fields                                                                 | Optional fields                                     |
| --------------- | ------------------------------------------------------------------------------- | --------------------------------------------------- |
| `periodic`      | `amount`, `period` (`{ period: 'day' \| 'week' \| 'month' \| 'year', amount }`) | `starting` (date), `priority`                       |
| `by`            | `amount`, `month`                                                               | `annual`, `repeat`, `priority`                      |
| `spend`         | `amount`, `month`, `from` (month)                                               | `annual`, `repeat`, `priority`                      |
| `schedule`      | `scheduleId`                                                                    | `full`, `adjustment`, `adjustmentType`, `priority`  |
| `average`       | `numMonths`                                                                     | `adjustment`, `adjustmentType`, `priority`          |
| `weeklyAverage` | `numWeeks`, `weekday` (`'sunday'` to `'saturday'`)                              | `adjustment`, `adjustmentType`, `priority`          |
| `copy`          | `lookBack` (number of months)                                                   | `priority`                                          |
| `percentage`    | `percent`, `category`                                                           | `previous`, `priority`                              |
| `refill`        |                                                                                 | `priority`                                          |
| `remainder`     |                                                                                 | `weight`                                            |
| `limit`         | `amount`, `period` (`'daily'`, `'weekly'` or `'monthly'`)                       | `hold`, `start` (date, required for a weekly limit) |
| `goal`          | `amount`                                                                        |                                                     |

- Every type also accepts a `description`.
- `starting` on a `periodic` automation is the date the interval is counted from. Left out, an automation that repeats every month budgets in every month, and any other interval starts on the first day of the current month.
- `priority` defaults to `1`. Lower priorities are budgeted first. A priority of `0` can budget more than is available.
- `category` on a `percentage` automation is the `id` or name of an income category, `'all income'` or `'available funds'`. A name is stored and returned as the category `id`. `percent` is above `0` and up to `100`.
- `adjustmentType` is `'percent'` or `'fixed'`. A `'fixed'` `adjustment` is an amount. A `'percent'` `adjustment` is above `-100` and up to `1000`. Pass both `adjustment` and `adjustmentType`, or neither.
- `repeat` is a number of months, or a number of years when `annual` is `true`.
- A category can have one `limit`, one `goal` and one `spend` automation. A `refill` needs a `limit`.
- `percentage` automations cannot take more than 100% of one source in total. The same income source with and without `previous` counts as two sources.
- A `schedule` automation is returned with the `name` of its schedule, when the schedule has one. The `name` is ignored when setting automations. An automation whose schedule cannot be identified, because it was deleted or its name matches more than one schedule, is returned without a `scheduleId` and must be given one before it can be set again.
- All `schedule` and `by` automations in a category must have the same `priority`.
- `by`, `spend` and `limit` amounts cannot be negative. `from` on a `spend` automation is on or before `month`.

#### Cleanup role

A cleanup role is an object that says how a category takes part in the end of month cleanup.

| `role`      | Fields                                       |
| ----------- | -------------------------------------------- |
| `source`    | `groupId` (optional)                         |
| `sink`      | `groupId` (optional), `weight` (default `1`) |
| `overspend` | `groupId`                                    |

`groupId` is the `id` of a cleanup group. For `source` and `sink`, leave it out or pass `null` for a role that is not part of a group. `overspend` always needs a group. When two entries have the same `role` and `groupId`, the last one is used.

#### Methods

#### `getCategoryAutomations`

<Method name="getCategoryAutomations" args={[{ name: 'categoryId', type: 'id' }]} returns="Promise<Automation[]>" />

Get the automations of a category. Returns an empty list when the category has none, or when it still uses template lines in its note.

#### `setCategoryAutomations`

<Method name="setCategoryAutomations" args={[{ name: 'categoryId', type: 'id' }, { name: 'automations', type: 'Automation[]' }]} returns="Promise<null>" />

Replace the automations of a category. Pass an empty list to remove them all. After this call the category uses automations, and the template and cleanup lines are removed from its note, along with any text written directly above a template line. A note with a line that cannot be read is left as it is. The goal for the current month is updated to match.

#### `getCategoryAutomationCleanup`

<Method name="getCategoryAutomationCleanup" args={[{ name: 'categoryId', type: 'id' }]} returns="Promise<CleanupRole[]>" />

Get the cleanup roles of a category. Returns an empty list when the category has none, or when it still uses template lines in its note.

#### `setCategoryAutomationCleanup`

<Method name="setCategoryAutomationCleanup" args={[{ name: 'categoryId', type: 'id' }, { name: 'cleanup', type: 'CleanupRole[]' }]} returns="Promise<null>" />

Replace the cleanup roles of a category. Pass an empty list to remove them all. The category must already use automations, so call `setCategoryAutomations` first. A cleanup group that no category uses is removed.

#### `getAutomationCleanupGroups`

<Method name="getAutomationCleanupGroups" args={[]} returns="Promise<{ id, name }[]>" />

Get all cleanup groups. A group that no category uses is removed the next time cleanup roles are saved, but its `id` still works in `setCategoryAutomationCleanup`.

#### `createAutomationCleanupGroup`

<Method name="createAutomationCleanupGroup" args={[{ name: 'name', type: 'string' }]} returns="Promise<id>" />

Create a cleanup group. Returns the `id` of the new group, or of the existing group with that name.

#### Examples

```js
// Budget 75.50 each month, up to a balance of 200
await setCategoryAutomations(categoryId, [
  { type: 'periodic', amount: 7550, period: { period: 'month', amount: 1 } },
  { type: 'limit', amount: 20000, period: 'monthly' },
]);
```

```js
// Move leftover money from one category to another at the end of the month.
// Both categories must already use automations.
let groupId = await createAutomationCleanupGroup('Bills');
await setCategoryAutomationCleanup(fromCategoryId, [
  { role: 'source', groupId },
]);
await setCategoryAutomationCleanup(toCategoryId, [{ role: 'sink', groupId }]);
```

## Payees

#### Payee

<StructType fields={objects.payee} />

```js
{
  name: "Kroger",
  category: "a1bccbd1-039e-410a-ba05-a76b97a74fc8"
}
```

#### Transfers

Transfers use payees to indicate which accounts to transfer money to/from. This lets the system use the same payee matching logic to manage transfers as well.

Each account has a corresponding "transfer payee" already created in the system. If a payee is a transfer payee, it will have the `transfer_acct` field set to an account id. Use this to create transfer transactions with [`importTransactions`](#importtransactions).

#### Methods

#### `getPayees`

<Method name="getPayees" args={[]} returns="Promise<Payee[]>" />

Get all payees.

#### `getCommonPayees`

<Method name="getCommonPayees" args={[]} returns="Promise<Payee[]>" />

Get common payees that appear frequently in transactions.

#### `createPayee`

<Method name="createPayee" args={[{ name: 'payee', type: 'Payee' }]} returns="Promise<id>" />

Create a payee. Returns the `id` of the new payee.

#### `updatePayee`

<Method name="updatePayee" args={[{ name: 'id', type: 'id' }, { name: 'fields', type: 'object' }]} returns="Promise<id>" />

Update fields of a payee. `fields` can specify any field described in [`Payee`](#payee).

#### `deletePayee`

<Method name="deletePayee" args={[{ name: 'id', type: 'id' }]} returns="Promise<null>" />

Delete a payee.

#### `mergePayees`

<Method name="mergePayees" args={[{ name: 'targetId', type: 'id' }, { name: 'mergeIds', type: 'id[]' }]} returns="Promise<null>" />

Merge one or more payees into the target payee, retaining the name of the target.

## Tags

#### Tag

<StructType fields={objects.tag} />

#### Methods

#### `getTags`

<Method name="getTags" args={[]} returns="Promise<Tag[]>" />

Get all tags.

#### `createTag`

<Method name="createTag" args={[{ name: 'tag', type: 'Tag' }]} returns="Promise<id>" />

Create a tag. Returns the `id` of the new tag.

#### `updateTag`

<Method name="updateTag" args={[{ name: 'id', type: 'id' }, { name: 'fields', type: 'object' }]} returns="Promise<null>" />

Update fields of a tag. `fields` can specify any field described in [`Tag`](#tag).

#### `deleteTag`

<Method name="deleteTag" args={[{ name: 'id', type: 'id' }]} returns="Promise<null>" />

Delete a tag.

#### Examples

```js
// Create a tag
await createTag({
  tag: 'groceries',
  color: '#ff0000',
  description: 'Grocery shopping expenses',
});
```

```js
// Get all tags
let tags = await getTags();
```

```js
// Update a tag's color
await updateTag(id, { color: '#00ff00' });
```

## Rules

#### ConditionOrAction

<StructType fields={objects.condition} />

#### Rule

<StructType fields={objects.rule} />

#### Methods

#### `getRules`

<Method name="getRules" args={[]} returns="Promise<Rule[]>" />

Get all rules.

#### `getPayeeRules`

<Method name="getPayeeRules" args={[{ name: 'payeeId', type: "id" }]} returns="Promise<Rule[]>" />

Get all rules associated with `payeeId`. These are ordinary `Rule` objects, in the same shape `getRules` returns. A rule is associated with a payee when one of its conditions or actions has a `payee` field referencing that id, so the returned rules have no `payee_id` property.

#### `createRule`

<Method name="createRule" args={[{ name: 'rule', type: 'Rule' }]} returns="Promise<Rule>" />

Create a rule. Returns the new rule, including the `id`.

#### `updateRule`

<Method name="updateRule" args={[{ name: 'rule', type: 'Rule' }]} returns="Promise<Rule>" />

Update a rule. Unlike other update methods, this requires the full rule object including `id`. Returns the updated rule.

#### `deleteRule`

<Method name="deleteRule" args={[{ name: 'id', type: 'id' }]} returns="Promise<null>" />

Delete a rule.

#### Examples

```js
{
  stage: 'pre',
  conditionsOp: 'and',
  conditions: [
    {
      field: 'payee',
      op: 'is',
      value: 'test-payee',
    },
  ],
  actions: [
    {
      op: 'set',
      field: 'category',
      value: 'fc3825fd-b982-4b72-b768-5b30844cf832',
    },
  ],
}
```

## Schedule

#### Schedule

<StructType fields={objects.schedule} />

#### RecurConfig

<StructType fields={objects.recurConfig} />

#### Methods

#### `getSchedules`

<Method name="getSchedules" args={[]} returns="Promise<Schedule[]>" />

Get all schedules. Returns an array of [`Schedule`](#schedule) objects.

#### `createSchedule`

<Method name="createSchedule" args={[{ name: 'schedule', type: 'Schedule' }]} returns="Promise<id>" />

Create schedule based on information filled in the schedule object. Please refer to notes of schedule object for details each field.

#### `updateSchedule`

<Method name="updateSchedule" args={[{ name: 'id', type: 'id' }, { name: 'fields', type: 'object' }]} returns="Promise<schedule>" />

Update fields of a rule. `fields` can specify any field described in [`Schedule`](#schedule). Returns the updated rule.

#### `deleteSchedule`

<Method name="deleteSchedule" args={[{ name: 'id', type: 'id' }]} returns="Promise<null>" />

#### `getScheduleDates`

<Method name="getScheduleDates" args={[{ name: 'date', type: 'date | RecurConfig' }, { name: 'options', type: '{ start?: date, end?: date, count?: number }' }]} returns="Promise<date[]>" />

Expands the `date` of a [`Schedule`](#schedule) into the dates it falls on, in ascending order. Pass a schedule's `date` field as returned by `getSchedules`, or any [`RecurConfig`](#recurconfig).

Every recurrence setting is taken into account: `frequency`, `interval`, `patterns` (including the last day or the last weekday of the month), `endMode` and, when `skipWeekend` is set, the move to the Friday before or the Monday after the weekend (`weekendSolveMode`).

- `start`: first date to include. Defaults to today.
- `end`: last date to include.
- `count`: maximum number of dates to return.

The window applies to the dates after the weekend move, so the result matches the dates Actual shows for the schedule. A date that several occurrences move onto (a daily schedule's Saturday and Sunday both landing on Monday) is listed once, and `count` counts distinct dates. A recurrence that never ends needs an `end` or a `count`.

```js
const [rent] = await api.getSchedules();

// Every date the schedule falls on in 2025
await api.getScheduleDates(rent.date, {
  start: '2025-01-01',
  end: '2025-12-31',
});

// The next three dates from today
await api.getScheduleDates(rent.date, { count: 3 });

// The same helper works on a recurrence that is not saved yet
await api.getScheduleDates(
  {
    frequency: 'monthly',
    start: '2025-01-01',
    patterns: [{ type: 'FR', value: -1 }],
  },
  { start: '2025-01-01', count: 2 },
);
// ['2025-01-31', '2025-02-28']
```

## Notes

Notes can be attached to any entity (categories, budget months, etc.) by ID. Template lines in a category note (e.g. `#template 250`, `#goal 1000`) are only used while the category has not been moved to [budget automations](../experimental/budget-automation.md).

#### `getNote`

<Method name="getNote" args={[{ name: 'id', type: 'id' }]} returns="Promise<Note | null>" />

Returns the note for the given entity ID, or `null` if no note has been set.

#### `updateNote`

<Method name="updateNote" args={[{ name: 'id', type: 'id' }, { name: 'note', type: 'string' }]} returns="Promise<void>" />

Sets the note on the entity with the given ID. Pass an empty string to clear the note.

## Dashboards

Dashboards consist of dashboard pages and widgets displayed on those pages.

#### `getDashboardPages`

<Method name="getDashboardPages" args={[]} returns="Promise<DashboardPageEntity[]>" />

Returns all dashboard pages in the budget.

#### `createDashboardPage`

<Method name="createDashboardPage" args={[{ name: 'name', type: 'string' }]} returns="Promise<id>" />

Creates a new dashboard page with the given name. Returns the `id` of the created dashboard page.

#### `renameDashboardPage`

<Method name="renameDashboardPage" args={[{ name: 'id', type: 'id' }, { name: 'name', type: 'string' }]} returns="Promise<void>" />

Renames an existing dashboard page.

#### `deleteDashboardPage`

<Method name="deleteDashboardPage" args={[{ name: 'id', type: 'id' }]} returns="Promise<void>" />

Deletes the dashboard page with the given ID and all of its associated widgets.

#### `resetDashboard`

<Method name="resetDashboard" args={[{ name: 'id', type: 'id' }]} returns="Promise<void>" />

Resets the dashboard page to its default state.

#### `getDashboardWidgets`

<Method name="getDashboardWidgets" args={[{ name: 'pageId', type: 'id?' }]} returns="Promise<DashboardWidgetEntity[]>" />

Returns all dashboard widgets. If `pageId` is specified, returns only the widgets belonging to that dashboard page.

#### `addDashboardWidget`

<Method name="addDashboardWidget" args={[{ name: 'widget', type: 'AddDashboardWidgetInput' }]} returns="Promise<void>" />

Adds a new widget to a dashboard page. If `x` and `y` coordinates are omitted, they are calculated automatically.

#### `updateDashboardWidget`

<Method name="updateDashboardWidget" args={[{ name: 'widget', type: 'object' }]} returns="Promise<void>" />

Updates properties of a single dashboard widget. The `widget` object must include the widget `id`.

#### `removeDashboardWidget`

<Method name="removeDashboardWidget" args={[{ name: 'id', type: 'id' }]} returns="Promise<void>" />

Removes the dashboard widget with the specified ID.

#### `updateDashboard`

<Method name="updateDashboard" args={[{ name: 'widgets', type: 'object[]' }]} returns="Promise<void>" />

Batch updates multiple dashboard widgets (for example, when updating a grid layout). Each item in `widgets` must include the widget `id`.

#### `copyDashboardWidget`

<Method name="copyDashboardWidget" args={[{ name: 'id', type: 'id' }, { name: 'targetDashboardPageId', type: 'id' }]} returns="Promise<void>" />

Copies an existing dashboard widget to another dashboard page.

## Misc

#### BudgetFile

<StructType fields={objects.budgetFile} />

#### InitConfig

<StructType fields={objects.initConfig} />

#### Methods

#### `init`

<Method name="init" args={[{ name: 'config', type: 'InitConfig?' }]} returns="Promise<void>" />

Initializes the API by connecting to an Actual Budget server. The config parameter is optional and defaults to `{}` (local-only mode).

#### `shutdown`

<Method name="shutdown" args={[]} returns="Promise<void>" />

Shuts down the API. This will close any open budget and clean up any resources.

#### `sync`

<Method name="sync" args={[]} returns="Promise<void>" />

Synchronizes the locally cached budget files with the server's copy.

#### `runBankSync`

<Method name="runBankSync" args={[{ name: 'args?', properties: [{ name: 'accountId', type: 'string' }] }]} returns="Promise<{ newTransactions: string[]; matchedTransactions: string[]; updatedAccounts: string[] }>" />

Run the 3rd party (GoCardless, SimpleFIN) bank sync operation. This will download the transactions and insert them into the ledger.

Omit the argument to sync every linked account. If you pass the argument, include `accountId`.

Resolves with what the sync reconciled, so a caller can tell an idle sync from one that imported something without querying the ledger:

```js
{
  newTransactions: ['id', ...],     // transactions the sync added
  matchedTransactions: ['id', ...], // existing transactions it updated
  updatedAccounts: ['id', ...]      // accounts the sync added transactions to
}
```

A sync that adds or updates nothing resolves with three empty arrays. Errors still reject, so a resolved promise always means the sync succeeded. When syncing every account, one failing account rejects the whole call, but transactions already imported for the other accounts stay in the ledger and are not reported. After a rejection, check the ledger instead of assuming nothing was imported.

#### `runImport`

<Method name="runImport" args={[{ name: 'budgetName', type: 'string' }, { name: 'func', type: 'func' }]} returns="Promise<void>" />

Creates a new budget file with the given name, and then runs the custom importer function to populate it with data.

#### `getBudgets`

<Method name="getBudgets" args={[]} returns="Promise<BudgetFile[]>" />

Returns a list of all budget files either locally cached or on the remote server. Remote files have a `state` field and local files have an `id` field.

#### `loadBudget`

<Method name="loadBudget" args={[{ properties: [{ name: 'syncId', type: 'string' }] }]} returns="Promise<void>" />

Load a locally cached budget file using its local `id` from `getBudgets()`. Downloaded budgets receive a local ID that can differ between devices; do not use the Budget ID from another device.

To download and open a budget using its Sync ID, use `downloadBudget()`.

#### `downloadBudget`

<Method name="downloadBudget" args={[{ properties: [{ name: 'syncId', type: 'string' }, { name: 'password', type: 'string?' }] }]} returns="Promise<void>" />

Load a budget file. If the file exists locally, it will load from there. Otherwise, it will download the file from the server.

#### `importBudget`

<Method name="importBudget" args={[{ name: 'input', type: 'string | ArrayBuffer | Uint8Array' }, { name: 'options', type: "{ type?: 'actual' | 'ynab4' | 'ynab5', filename?: string }?" }]} returns="Promise<{ id: string }>" />

Import a budget from an exported file and load it. `input` is either a path to the file or the raw file contents. By default the file is treated as an Actual export (a `.zip` file containing `db.sqlite` and `metadata.json`); pass `type: 'ynab4'` or `type: 'ynab5'` to import a YNAB export instead. When passing raw contents, you can supply the original file name with `filename` — some import types use it to derive the budget name. Returns the id of the imported budget, which is now the loaded budget.

#### `exportBudget`

<Method name="exportBudget" args={[]} returns="Promise<Uint8Array>" />

Export the currently loaded budget as raw bytes in the zip format. You can save the bytes to a `.zip` file, or pass them back to `importBudget` to restore the budget later.

#### `batchBudgetUpdates`

<Method name="batchBudgetUpdates" args={[{ name: 'func', type: 'func' }]} returns="Promise<void>" />

Performs a batch of budget updates. This is useful for making multiple changes to the budget in a single call to the server.

#### `runQuery`

<Method name="runQuery" args={[{ properties: [{ name: 'query', type: 'ActualQL' }] }]} returns="Promise<unknown>" />

Allows running any arbitrary ActualQL query on the open budget.

#### `getIDByName`

<Method name="getIDByName" args={[{ properties: [{ name: 'type', type: 'string' }, { name: 'string', type: 'string'}] }]} returns="Promise<string>" />

get the ID for any Account, Payee, Category or Schedule by providing the corresponding name. Allowed types are 'accounts', 'schedules', 'categories', 'payees'.

#### `getServerVersion`

<Method name="getServerVersion" args={[]} returns="Promise<{error?: string;} | {version: string;}>" />

return error or the current server versions.

#### `getPreferences`

<Method name="getPreferences" args={[]} returns="Promise<SyncedPrefs>" />

Returns the budget's synced preferences — settings that sync across devices, such as the number format (`numberFormat`, `hideFraction`), currency (`defaultCurrencyCode`, `currencySymbolPosition`, `currencySpaceBetweenAmountAndSymbol`), date format (`dateFormat`), and first day of the week (`firstDayOfWeekIdx`). All values are strings (or `undefined` if the preference has never been set). The `SyncedPrefs` type is exported from `@actual-app/api/models`.

#### `setPreference`

<Method name="setPreference" args={[{ name: 'id', type: 'keyof SyncedPrefs' }, { name: 'value', type: 'string | undefined' }]} returns="Promise<void>" />

Sets a single synced preference. The `id` must be a valid SyncedPrefs key.
