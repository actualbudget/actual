# Budget Analysis Report

<ExperimentalFeatureWarning issueId="6742" />

## What it is

The Budget Analysis is a financial planning tool, that tracks the balance of your budget over time.
It tracks four separate series: **Budgeted**, **Spent**, **Overspending Adjustment**, and the cumulative **Balance**.

![The Budget Analysis report for the Usual Expenses categories over six months, with budgeted, spent and overspending bars and the balance line](/img/experimental/budget-analysis/budget-analysis-report-overview@2x.webp)

## Important information

- The report pulls the numbers directly from the Budget page, so it only includes budget categories (no transfers or off‑budget accounts).
- The report's numbers reflect your filtered view, so if you exclude categories or change date ranges, the report updates accordingly.
- Category rollover rules affect negative balances:
  - If **Rollover overspending** is enabled for a category, negative balances carry forward.
  - If **Rollover overspending** is disabled, negative balances for that category are zeroed and recorded as an **Overspending Adjustment** (aggregated and shown as its own series).

## Tracking Budgets

The report follows the rules of your budget type. On a tracking budget it works differently from the description above:

- A category's balance, positive or negative, only carries into the next month if rollover is enabled for that category. Otherwise it starts over, so there is no **Overspending Adjustment** series.
- **Variance** shows how far over or under budget you were for the selected period. It is your budgeted amount plus your spending, so a negative amount means you are over budget.
- **Ending balance** only covers the last month of the period if your categories do not roll over, so it can differ a lot from the **Variance**. Both are shown in the summary, and the report card on your dashboard shows the **Variance**.
- The **Cumulative Variance** line shows how the variance builds up month by month. The current month counts as under budget until you finish spending in it. Months after the current one are left out of the variance, so planning ahead does not make you look under budget.

## Display options

- **Live / Static**: toggle a rolling window (auto-updates) or a fixed date range.
- **Start / End**: pick start and end months.
- **Quick ranges**: 1, 3, 6 months, 1 year, Year-to-date, Previous year-to-date, All time.
- **Filters**: use the Filter button → choose _Category_ to include/exclude categories; active filters appear as editable chips.
- **Graph type**: toggle Line ↔ Bar via the header icon.
- **Show/Hide balance**: toggle the running balance series.
- **Show/Hide cumulative variance**: toggle the cumulative variance series on tracking budgets.

## Quick troubleshooting

- **No data**: check that budgets and transactions exist in the selected months and that filters aren’t excluding everything.
- **Balance looks wrong**: verify category rollover settings and transaction categorization.

## Related

- [Budget page](../tour/budget.md) — configure budgets and rollover settings.
- [Reports index](../reports/index.md) — other report types and tips.
