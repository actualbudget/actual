# Sankey Report

<ExperimentalFeatureWarning issueId="1919" />

## What It Is

The Sankey chart visualizes flows of money through your budget. For example, it can show income flowing into accounts, money being budgeted into categories, or spending flowing from accounts into categories. The chart emphasizes the relative sizes of flows and makes it easy to see major paths and where money is going.

The chart has two main view modes:

- **Spent** shows income flowing through payees, income categories, and accounts into category groups and categories. You can optionally include transfers between accounts.
- **Budgeted** shows available funds, budgeted amounts, and how money is allocated across category groups and categories.

![The Sankey report in Spent view, showing income flowing through accounts into category groups and categories, with grouping, sorting, and layer controls](/img/experimental/sankey/sankey-report-overview.png)

## Display Options

- **Date range**: choose a fixed range or quick ranges (1 month, 3 months, year-to-date, etc.).
- **Filters**: apply filters (Account, Category, Payee, Tag, etc.). Active filters appear as editable chips, and changes update the chart live.
- **View mode**: view either spent or budgeted money.
- **Grouping threshold**: group nodes below 0.5%, 1%, 2.5%, 5%, 7.5%, or 10% of the value in their layer into an **Other** node. A node remains visible when it is the only eligible node below the threshold. For example, at 1%, a single category worth $9 out of $1,000 (0.9%) remains visible. Choose **No percentage grouping** to disable grouping by percentage.
- **Sorting**: sort nodes per group, sort all nodes globally, or sort nodes according to their budget order.
- **Layers**: show a subset of the graph by selecting the starting and ending layers. Spent view includes layers from Payee through Category, while Budgeted view includes layers from Income category through Category. Use the reset button to return to the default layers.
- **Options**:
  - **Show as percentages** switches node labels between percentages and monetary values. This option is available on desktop only.
  - Group all accounts in Spent view. This is useful if most of your spending happens from accounts without direct income, such as when you spend from credit cards but receive your salary in a different account.
  - Show transfers between accounts in Spent view. Transfers are shown when accounts are not grouped.

## Inspect Transactions

In Spent view, click a node or flow that represents transactions to see them. In the standalone report on mobile, tap a node or flow to inspect it, then select **View transactions** when available.

## Important Information

- A Sankey chart cannot directly represent negative numbers. In some cases, such as when funds are reallocated from categories with negative budgeting (e.g. using savings to cover overspending), the chart structure may differ from the main budget overview. As a result, some category totals and flows in this diagram may not exactly match the summary figures elsewhere in the app.
- Nodes below the selected grouping threshold are grouped into an **Other** node within their layer, except when a node is the only eligible node below the threshold.
- The chart also groups smaller nodes as needed to fit the available vertical space, even when **No percentage grouping** is selected. On desktop, hover an **Other** flow to see which nodes it contains and their values. In the standalone report on mobile, tap an **Other** node to see its total, or tap a flow to see its total and any available member breakdown.
- On desktop, when **Show as percentages** is enabled, node labels show each node's share of its layer's value instead of monetary values. Account percentages use the total across account nodes. In the standalone report on mobile, the **Options** menu does not include this control and numeric node labels are hidden. Dashboard widgets show amounts or percentages based on the saved setting. Open the standalone report to inspect flows or view transactions.
- In Budgeted view, filters on fields other than Category and Category group are ignored. The report displays a warning when this happens.

## Quick Troubleshooting

- **No flows visible**: verify the date range and filters include the transactions or budgeted amounts you want to see, and that accounts and categories are present.
- **Small flows grouped into "Other"**: lower the grouping threshold or choose **No percentage grouping** to disable percentage grouping. If nodes are still grouped to fit the available space, make the chart area taller to reveal more nodes. On desktop, hover the **Other** flow to see a breakdown of the grouped items. In the standalone report on mobile, tapping an **Other** node shows only the total; tapping a flow shows any available member breakdown.
- **Per-account details hidden when accounts are grouped**: if the **Group accounts in Spent view** option is enabled the Sankey will collapse individual accounts into a single "Income/All accounts" node. Disable that option to see per‑account flows.

## Related

- [Reports index](../reports/index.md) — other report types and tips.
- [Transactions](../transactions/filters.md) — inspect the underlying transactions for flows you see in the chart.
- [Budget page](../tour/budget.md) — configure categories and rollover rules that affect how money is tracked.
