# Reports Dashboard

Actual features a robust report dashboard.
It is here to allow each user to do deep analysis of their transaction data.

A default dashboard is provided to get you acquainted with the capabilities of the Actual reporting system.
The dashboard is fully customizable, with many available reports and widgets.
If one dashboard is not enough, you can make as many dashboards as you like, each with its own set of reports and widgets.

All of the available reports can be tuned with filters and live or static date ranges.
This flexibility gives each user the tools they need to understand their finances in a very deep, very personal way.

![The default Reports dashboard](/img/reports/reports-dashboard@2x.webp)

Currently, Actual comes with the following built-in widgets and reports:

- [Cash Flow graph](#cash-flow-graph)
- [Net Worth graph](#net-worth-graph)
- [Spending Analysis report](#spending-analysis)
- [Summary card](#summary-card)
- [Calendar card](#calendar-card)
- [Text widget](#text-widget)
- [Custom Reports](./custom-reports.md)
- [Crossover Point](#crossover-point)
- [Monte Carlo Analysis](./monte-carlo-analysis.md)
- [Sankey report](./sankey-report.md)

The following are available as experimental features:

- [Budget Analysis report](../experimental/budget-analysis-report.md)
- [Balance Forecast report](../experimental/balance-forecast-report.md)

## Cash Flow Graph

![The Cash Flow report for the last six months](/img/reports/reports-cash-flow@2x.webp)

Cash flow shows your spending over time. It only looks at budgeted accounts and shows their balance over time, and includes separate income and expense visualizations. It's a quick way to see how your income and expenses affected your available money over time. Your budgeted accounts are considered to be "cash on hand," so this gives you a picture of how available money fluctuates.

## Net Worth Graph

![The Net Worth report in Trend mode](/img/reports/reports-net-worth@2x.webp)

Net worth shows the balance of all accounts over time. Your net worth is all of your cash and assets minus any debts you owe. This includes all of your off budget accounts. Your "net worth" is considered to be the amount you would have left if you sold all your assets and paid off as much debt as possible.

The Net Worth graph has three modes: **Trend**, **Bars** and **Stacked**.
Use **Trend** for the overall net-worth line over time.
Use **Bars** to compare your net worth from one period to the next, with one bar for each period.
Use **Stacked** to separate balances by account over time (for example, savings and investment accounts).
Stacked mode is harder to interpret when mixing positive-balance and negative-balance accounts.

![The Net Worth report in Stacked mode, filtered to savings and investment accounts](/img/reports/reports-net-worth-stacked@2x.webp)

## Spending Analysis

![The Spending Analysis report comparing this month with last month](/img/reports/reports-spending-analysis@2x.webp)

A spending analysis report tracks and compares expenses over a specified period, highlighting trends, fluctuations, and areas of overspending or savings.

## Text Widget

<img width="390" alt="A text widget with a heading and a bulleted list" src="/img/reports/reports-text-widget@2x.webp" />

Use Markdown to generate a text box to use as report headings and organizational labels.

## Summary Card

<img width="390" alt="A summary card showing the net worth change over the last few months" src="/img/reports/reports-summary-card@2x.webp" />

The summary card provides an overview of all transactions within a selected time period, offering options such as total sum or monthly average.

### Number Size

A summary card can size its number in three ways.
When each card sizes its own number, a short number is shown larger than a long one, so a dashboard with several summary cards looks more consistent when their numbers share a size.

To change how a card sizes its number, right-click the card on the dashboard, or open the card's menu while editing the dashboard, and pick an option under **Number size**:

- **Match other cards**: The number is the same size on every summary card that uses this option. The size is the largest one that fits all of those cards, and it follows along when you resize the cards or the window. New summary cards start with this option, and so do the ones on the default dashboard.
- **Fit to card**: The number is as large as the card allows.
- **Fixed size**: The number uses a font size that you choose. It is never larger than **Fit to card** would make it, so a number that is too long for the card at your chosen size is shown smaller.

The same options are available as **Card number size** when you open a summary card.
This is also where you set the font size for the **Fixed size** option, which is 32 pixels until you change it.
Select **Save widget** to apply your changes.

## Calendar Card

<img width="780" alt="A calendar card showing daily income and expenses for four months" src="/img/reports/reports-calendar-card@2x.webp" />

The calendar card displays daily income and expenses in a calendar format for a specified time period.

## Crossover Point

![The Crossover Point report projecting expenses and investment income](/img/reports/reports-crossover-point@2x.webp)

The Crossover Point report is a financial planning tool inspired by the "Your Money or Your Life" methodology. This report helps users visualize when their passive income from investments will be sufficient to cover their projected expenses, marking the point where they achieve financial independence.

### Input Parameters

The crossover point report requires four key inputs to generate projections:

| Parameter                       | Description                                                                              | Details                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Expense Categories**          | Specify which Actual Budget categories are expenses that will continue beyond retirement | Used to project expenses into the future to determine when passive income will cover living expenses.<br/>Exclude categories that won't persist beyond financial independence (e.g., retirement savings contributions, work-related expenses).                                                                                                                                         |
| **Income Accounts**             | Select accounts to include when calculating passive income                               | Include retirement accounts (401k, IRA, etc.) and investment accounts.<br/>Exclude accounts not used for retirement funding (e.g., children's education accounts).                                                                                                                                                                                                                     |
| **Safe Withdrawal Rate**        | Annual percentage of portfolio to withdraw for living expenses                           | Default: 4% (based on "The 4% Rule" from Trinity Study, 1998). Adjust based on risk tolerance and asset allocation. [More info](https://en.wikipedia.org/wiki/Retirement_spend-down#Withdrawal_rate)                                                                                                                                                                                   |
| **Expense Projection Type**     | Method for projecting future expenses from historical data                               | **Hampel Filtered Median**: Uses a [Hampel test](https://en.wikipedia.org/wiki/Hampel_test) to filter out outlier monthly expenses, then projects the median of the remaining months into the future.<br/>**Median**: Projects the median of historical monthly expenses, without any outlier filtering.<br/>**Mean**: Projects the average (mean) of all historical monthly expenses. |
| **Estimated Return** (Optional) | Anticipated annual rate of return for Income Accounts                                    | Varies based on asset allocation and risk tolerance. If not provided, calculates historical return based on the change in Income Account balance over time.<br/>**Note**: The historical calculation includes contributions, which can inflate the rate of return.                                                                                                                     |

### How It Works

Based on your selected Expense Categories and Expense Projection Type, the chart will project your expenses into the future.

Based on your selected Income Accounts, Estimated Return, and Safe Withdrawal Rate, the chart will project your passive income into the future.

When the passive income grows to exceed the projected expenses, you've achieved financial independence!

### References

- [Retirement Withdrawal Rates](https://en.wikipedia.org/wiki/Retirement_spend-down#Withdrawal_rate)
- [Hampel test](https://en.wikipedia.org/wiki/Hampel_test)
- [Your Money Or Your Life](https://en.wikipedia.org/wiki/Vicki_Robin)
