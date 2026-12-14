# Balance Forecast Report

<ExperimentalFeatureWarning issueId="7669" />

## What it is

The Balance Forecast report projects future balances from posted transaction history, upcoming scheduled transactions, or Tracking Budget plans. Use it to spot possible shortfalls, compare date ranges, and see how planned income and expenses may affect your balances over time.

![The Balance Forecast report projecting the Bank of America balance day by day over the next six months](/img/experimental/balance-forecast-report/balance-forecast-report-overview@2x.webp)

## How balances are predicted

The report starts by resolving the selected accounts, filters, and forecast date range. It then calculates a starting balance from posted transactions before the forecast begins.

By default, Actual expands scheduled transactions into simulated occurrences up to the forecast end date. Schedule rules are applied to those simulated transactions, and transfer schedules generate matching transfer legs when both sides can be assigned to accounts.

For each forecast day, Actual updates the running balance with posted transactions on that day plus simulated scheduled transactions on that day. Monthly granularity shows the same running balance grouped by month.

Tracking Budget files can also use **Tracking budget** as the forecast source. This mode starts from the current on-budget balance and projects each month by adding budgeted income and subtracting budgeted expenses. It does not use schedules, account filters, or report filters, and it always uses monthly granularity.

## Unscheduled Spending Estimates

Schedules usually cover regular income and bills, but not everyday shopping or one-off payments. Without them, a forecast can look better than your real future balance. Each forecast line can include an estimate for this unscheduled spending:

1. Select **Compare lines** (or **Edit lines**) in the report header to open the line editor.
2. Under **Unscheduled spending**, choose how the line estimates it:
   - **Fixed monthly amount**: enter the amount you expect to spend each month, for example $800. Use a positive amount for extra income instead.
   - **Average of past months**: enter how many complete months to look back, for example 6. Actual adds up that line's posted transactions that are not linked to a schedule and divides the total by the number of months. The editor shows the resulting monthly amount and the months it used.
3. Select **Save widget** to keep the setting for the dashboard widget.

The monthly amount is spread evenly over each day of the month, starting today, so the current month only includes its remaining days. Days before today are never changed.

The average uses the same accounts and filters as the line. It skips the current month, starting balances, and transactions linked to a schedule. If the line has less history than the chosen number of months, Actual averages only the months that have transactions.

:::note

Only transactions that are **linked** to a schedule are left out of the average. If you enter a scheduled payment by hand without linking it, it is counted twice: once in the average and once as an upcoming schedule.

:::

## Important information

- The forecast is only as accurate as your schedules, unscheduled spending estimates, and the assumptions they represent.
- Account filters limit the forecast to the selected accounts.
- Report filters affect which posted transactions and scheduled transactions are included.
- Tracking Budget forecasts are on-budget and non-account-specific.
- Planning beyond 12 months in Tracking Budget mode is future product scope.
- Schedules without an account can be included when forecasting the total budget balance without an explicit account filter. They cannot be assigned to a specific real account.
- Transfers are included when the forecast can resolve the relevant account information.

## Display options

- **Start / End**: pick the forecast date range.
- **Quick ranges**: choose future presets from the report header.
- **Granularity**: switch between monthly and daily views.
- **Forecast source**: choose scheduled transactions, or choose Tracking Budget in Tracking Budget files.
- **Filters**: use the Filter button to narrow the transactions and schedules included in scheduled transaction forecasts. Filters are ignored when the forecast source is Tracking Budget.
- **Compare lines**: compare up to four lines with their own accounts, filters, and [unscheduled spending estimate](#unscheduled-spending-estimates).
- **Save widget**: save the current report settings back to the dashboard widget.

## Quick troubleshooting

- **Forecast looks flat**: check whether the selected range is too long or whether the balance changes are small relative to the overall account balance.
- **Schedules are missing**: verify that the schedules are active and have enough account information for the selected account scope.
- **Balance looks wrong**: check account filters, report filters, transfer schedules, and whether the relevant future transactions are scheduled.

## Related

- [Reports index](../reports/index.md) — other report types and tips.
- [Schedules](../schedules.md) — manage the scheduled transactions used by the forecast.
