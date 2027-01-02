# Sankey Report

## What It Is

The Sankey chart shows how money flows through your budget. You can follow income into your accounts, see how you’ve allocated money to categories, or trace spending back to individual accounts. The wider a flow, the more money it represents.

The chart has two main views.

- **Spent** uses your transactions to show how money flows from payees and income categories through your accounts to category groups and categories. You can also include transfers between accounts.
- **Budgeted** shows how much money you have available to budget and how you’ve allocated it across category groups and categories.

![The Sankey report in Spent view, showing income flowing through accounts into category groups and categories](/img/reports/sankey/sankey-report-overview.png)

## Display Options

- **Date range** — Choose a fixed date range or a preset such as the last three months or the year to date.
- **Filters** — Filter by account, category, payee, tag, or other transaction details. You can edit or remove active filters above the chart. The chart updates as you make changes.
- **Grouping threshold** — Combine smaller items in each layer into **Other**. For example, if you spend $1,000 across all categories, **Group below 1%** combines categories under $10. If only one category falls below the threshold, it keeps its name.
- **Sorting** — Sort items within each group, sort all items together, or follow the order of your budget.
- **Layers** — Choose where the chart starts and ends. In **Spent** view, the layers run from **Payee** to **Category**. In **Budgeted** view, they run from **Income category** to **Category**. Select **Reset layers** to restore the full view.

The **Options** menu lets you adjust how the chart displays amounts and accounts.

- **Show as percentages** displays each item’s share of its layer instead of a monetary amount. This option is available on desktop.
- **Group accounts in Spent view** combines all accounts into one. This can make the chart easier to follow if you receive your salary in a checking account but do most of your spending on a credit card.
- **Show transfers in Spent view** includes transfers between accounts when you display them separately.

## Inspect Transactions

In **Spent** view, click an account, category, or flow to see the transactions behind it. To see which items make up **Other** and how much each contributes, hover over the flow.

On mobile, open the full report and tap an item to see its total. Tap a flow to see its amount and any available breakdown. Select **View transactions** to open the transaction list when available.

## Important Information

- A Sankey chart cannot show negative amounts directly. If you move money out of a category, for example to cover overspending with savings, the chart may show that money as a flow out of the category. Some totals in **Budgeted** view may therefore differ from the budget overview.
- In **Spent** view, refunds and discounts are subtracted from the spending in their category when the **Payee** layer is hidden. This is done for each account separately, unless the **Account** layer is also hidden or **Group accounts in Spent view** is on. When the **Payee** layer is shown, a refund is only subtracted from spending at the same payee and account, and any amount left over appears as income.
- In **Budgeted** view, only **Category** and **Category group** filters apply. The report warns you if it ignores other filters.

## Quick Troubleshooting

- **No flows visible** — Check that the selected date range and filters include the transactions or budgeted amounts you expect to see.
- **Too many items grouped into Other** — Lower the grouping threshold or choose **No percentage grouping**. The chart may still group smaller items to fit the available vertical space. Try making the chart taller to show more items.
- **Individual accounts missing** — Turn off **Group accounts in Spent view** to see the flows for each account.

## Related

- [Reports index](../reports/index.md) — other report types and tips.
- [Transactions](../transactions/filters.md) — filter and inspect transactions.
- [Budget page](../tour/budget.md) — configure categories and rollover rules.
