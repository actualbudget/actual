# Rules

Rules determine how a transaction is processed. When importing or syncing transactions, they are run through a list of rules that can apply actions to the transaction. For example, a rule could process a transaction with the payee `AMAZON.COM*5C7QC7MH0 AM 10/26 PURCHASE AMZN.COM/BILL`, and because it contains the word "amazon", it could set the payee to "Amazon" and the category to "my fun stuff". Rules allow you to automate any workflow you want.

Cleaning up payees is a common use case of rules since they are ugly much of the time. But rules can do anything: they can set the "notes" field, create a transfer, and more. If you want to be super detailed, you can create all kinds of rules to automate your process away.

Here's the best part: you might never need to touch rules. Actual will **automatically create rules for you** based on your behavior. As you rename payees or categorize transactions, it will use rules as a mechanism for writing down what you've done so it will automatically happen later. For example, if you categorize the payee "Kroger" as "Food" a couple times, it will create a rule to automatically apply that category on import. As you use Actual more, your data will automatically get cleaned up for you based on your previous behavior.

Eventually, you can just import transactions and quickly see your spending without having to do a lot of repetitive work to get up-to-date.

The second best part is because you ultimately own the rules, you are free to go in and change the rules that Actual made for you. We'll show you how this works in more detail below.

## How the Rules Work

You can view all the rules by going to **More** and then **Rules** in the Sidebar.

When a transaction is imported, it runs against all of the rules **in the order that you see them**. If all of the conditions of a rule matches (the left side), then all of the actions are run (the right side). The transaction is changed, and then it continues running the rest of the rules. Each rule is always only run once. At the end, the transaction will be updated with changes from all matching rules.

If there is a conflict, for example if two rules set the category, the rule that runs last will always win out.

Rules are **automatically ranked** from least to most specific. If the conditions of one rule apply broadly, while the conditions of another are more specific, the latter will always run _after_ the former so its changes always win out. This means you can make a broad rule like "if a transaction's payee _contains_ 'cat' set the category to 'pets'", and then fix a mismatched transaction with another rule that says "if the payee _is_ 'catan' set the category to 'games'". An "is" condition always ranks higher than "contains". Generally, you don't need to worry about this and it should work like you expect.

While ranking works for the most part, you might want to say "this rule _always_ should run last no matter what". Actual allows this with **stages**. Rules are actually run in 3 stages: `pre`, `default`, and `post`. By tagging a rule as `pre` or `post`, you force it to always run before or after rules in the other stages. Within a stage, rules are still automatically ranked.

### Condition Types

- `is`/`is not` matches exactly
- `contains`/`does not contain` matches a substring
- `matches` is a [regular expressions](https://regextutorial.org/)
- `one of`/`not one of` is a multi-select
- `is between` matches a date or an amount that falls in a range. Both ends of the range are included, so `is between` 1st January and 31st January matches transactions on either of those days as well as every day in between

### Fields

Conditions can use the following fields:

- imported payee
- payee
- account
- category
- date
- notes
- amount
- amount (inflow)
- amount (outflow)
- cleared

`imported payee` is different from `payee` in that it is _always_ the original text of the payee or description field when the transaction was imported. `payee` references a payee in Actual. This matters because it allows you to rename a payee before it is created in Actual. You can have several rules that all check `imported payee` and set the payee to something without worrying about them stepping on each other. (Conditions can't reliably check `payee` if previous rules changed it)

The `inflow` and `outflow` versions of `amount` make it easier to work with amounts. If you only want to match expenses between 5 and 10 dollars, use `amount (outflow)` because that money is leaving the account. If you use `amount`, you'd have to use negative numbers and it's simply less convenient.

The `cleared` field matches whether a transaction is marked as cleared. For transactions coming from bank sync, this lets a rule treat pending and booked transactions differently.

All strings are matched case-insensitive. An `imported payee` of "PuBlix" will match a condition that is "contains 'publix'".

Actions can set the following fields:

- category
- payee
- notes
- cleared
- account
- date
- amount

Actions can also prepend or append text to the `notes` field.

## Experimental: rule formulas

Actual also has an experimental “Excel formula mode” that lets some **Set** actions compute their value from a formula (toggle with the **ƒ** button in the rule editor). See [Excel Formula Mode](../../experimental/formulas.md).

## Automatic Rules

Right now, there are two types of rules that Actual will automatically create or update for you: renaming payees and categorizing transactions.

When you change the payee of a transaction and the previous one is no longer used anywhere, Actual will ask you if you want to automatically apply that rename in the future. This creates a nice flow for cleaning up transactions: you can import transactions with ugly payees like `AMAZON.COM*5C7QC7MH0 AM 10/26 PURCHASE AMZN.COM/BILL`, and then change the payee in the transactions list. Actual will ask you if you want to do that in the future, and if you click yes, that payee will automatically be cleaned up in the future.

You can also select the "edit" option to the right of the rule. Actual will take you to the rule that it created for the rename, and you can change it however you like. For the above payee, you probably want to change the condition to "contains 'amazon'" so all amazon payees are cleaned up.

Payee renaming rules that Actual creates are always in the `pre` stage, so they always run first.

Actual also creates/updates rules for categorizing transactions. When you categorize a transaction, it will determine the best category for a transaction (basically the most common one) and create a rule that sets the category for the payee. If a rule already exists for the payee, it updates the category to set.

Over time, most categories should automatically get set for you which reduces a lot of tedious work.

Categorizing rules are always created in the default stage. Since payee renaming rules are `pre`, they always run before categorizing no matter what. In this case, we don't want them automatically ranked because we always want the payee to be set before running the category rules.

Of course, you are free to edit the rules as you like. Change the category set for a payee, or tweak the renaming rules. Actual is there to help, but ultimately you are in control.

If Actual is doing something that you simply don't like, create a `post` rule to force it to run after everything else. You could even turn off auto-categorizing altogether by create a `post` rule that matches a `date` of today or later (so all transactions would match) and sets the category to `null`.

## Managing Rules

### Creating a Rule

To create a rule, go to Settings > Rules to view all the rules and click "Add new rule" above the list. You will now be editing a new rule.

### Creating a Rule from Transactions

You can also start a rule from transactions that are already in an account:

1. Select one or more transactions by placing a checkmark on the left of each one.
2. Click the "# transactions" button above the list and choose "Create rule". You can also right-click one of the selected transactions and choose "Create rule".
3. The rule editor opens with conditions and actions filled in from your selection. Check them and change anything you need. The rule is only created when you save it.

When you select one transaction, the rule:

- matches the transaction's imported payee (or its payee, if it has no imported payee) and an amount that "is approx" the transaction's amount
- sets the transaction's category. For a split transaction, it recreates the splits with their amounts and categories.

If you select only one child transaction of a split, the rule recreates the whole split.

When you select several transactions, the rule:

- matches any of their payees with a "payee one of" condition, or with "payee is" when they all share a single payee
- doesn't match the amount
- sets the category they share. If their categories differ, the category is left empty for you to choose. Transactions without a category don't count.

Some transactions are treated differently:

- Transfers and transactions without a payee are left out completely, so they don't affect the payees or the category.
- A split transaction counts as one transaction, however many of its child transactions you select.
- If you select a whole split transaction together with other transactions, the rule doesn't recreate its splits, and the category is left empty because each child transaction has its own category. If you select only some child transactions, each one counts on its own.

When the category is left empty, choose one before you save the rule, or remove that action. A rule saved with an empty category removes the category from every transaction it matches.

:::caution
A rule created from several transactions doesn't always win over the rules Actual creates when you categorize transactions (see [Automatic Rules](#automatic-rules)):

- A "payee one of" condition ranks lower than "payee is". If Actual has already created a categorizing rule for one of the payees, that rule runs later, so its category wins for that payee.
- A rule with a single "payee is" condition that only sets the category looks exactly like a rule Actual created. Actual may change its category as you keep categorizing transactions for that payee. If Actual has already created a rule for the payee, the two rules rank the same and either one can win.

To keep the category you chose, check the existing rules for those payees, and consider turning off category learning for them (see [Disabling Payee(s) Automatic Rule Creation](#disabling-payees-automatic-rule-creation)).
:::

### Editing a Rule

When viewing a list of rules, click the "edit" button on the right to edit a rule. The "edit rule" screen lists all the conditions and actions in an editable format. You can add/remove actions and conditions, change operators or values, and more.

This screen also lists all the transactions that currently match the conditions. This gives you great feedback to see if your conditions are working the way you expect.

You can even manually apply all the actions to the transactions. You need to select the transactions from the list that you want to change (clicking in the header will select all of them) and click "Apply actions". This helps if you want the rule to apply to some existing transactions as well.

### Deleting a Rule

To delete a rule (or rules), select the ones you want to delete. Then click the "# rules" button above the list and choose "Delete".

### Viewing Rules for a Payee

To view the list of rules that apply to a specific payee, go to Settings > Payees to view the list of payees. This table shows you which payees have rules associated with them, and you can click "# associated rules" to view the rules just for that payee.

### Disabling Payee(s) Automatic Rule Creation

To disable automatic rule creation for a payee, go to Settings > Payees, right-click on the payee you would like to disable automatic rule creation for and click "Disable learning". You will see a red icon indicating learning is disabled for the payee.

To disable automatic rule creation for multiple payees, go to Settings > Payees and select the payees by placing a checkmark on the left of each payee. At the top of the screen click the "N payee" button indicating the total payees selected and click "Category learning".

### Disabling All Automatic Rule Creation

To disable automatic rule creation for all payees, disable category learning by going to Settings > Payees and choosing "Category learning settings" from the menu at the top right. Disabling category learning will not delete any existing rules but will prevent new rules from being created automatically on a global level.

## Using the Rule Editor for Sophisticated Batch Editing

This deserves its own section because this turned out to be a surprising use case. Because the rule editor shows you a list of transactions that match the conditions, and allows you to manually apply actions to some or all of them, it turns out to be a great "batch editor".

That means if you need to do a lot of work across many transactions at once, you should try the rule editor. While you can select individual transactions in the account screen and quickly change any one field, that is more targeted to changing one field across a small number of transactions. In the rule editor, you can apply any number of actions at once and get a clear view of what transactions are changing.

To do this go to Settings > Rules and click "Add new rule". You won't be actually creating a new rule, but you'll have the rule editor at your disposal for quick bulk editing.
