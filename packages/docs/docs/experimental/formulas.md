# Excel Formula Mode (Formula Cards & Rule Formulas)

<ExperimentalFeatureWarning issueId="5949" />

::::warning
All functionality described here may not be available in the latest stable release.
See [Experimental Features](./index.md) for instructions to enable experimental features. Use the `nightly` images for
the latest implementation.
::::

Excel formula mode adds these features:

- **Formula cards**: a dashboard/report card that evaluates an Excel-style formula, including totals from custom
  queries.
- **Formula reports** calculate and chart values by month, category, or category group.
- **Rule formulas**: in the Rules editor, some “set field” actions can be driven by a formula instead of a fixed value.

Under the hood, Actual evaluates formulas using [HyperFormula](https://hyperformula.handsontable.com/). Card and rule formulas **must start with `=`**. Reports use `name = formula`.

## Enable the feature

Go to `Settings -> Show advanced settings -> Experimental features` and enable:

- **Excel formula mode (Formula cards & Rule formulas)**

<img width="609" alt="The Excel formula mode row in the experimental features, with its checkbox ticked" src="/img/experimental/formulas/formulas-enable@2x.webp" />

## Formula cards

### Add a Formula card

1. Go to **Reports**
2. Click **Edit dashboard**
3. Click **Add new widget**
4. Choose **Formula card**

Click the card to open the editor (where you can save the widget).

<img width="189" alt="The Add new widget menu on the Reports dashboard with Formula card highlighted" src="/img/experimental/formulas/formulas-add-card@2x.webp" />

### Write a formula

- **Start with `=`** (example: `=SUM(1, 2, 3)`)
- You can use typical Excel-style functions (autocomplete and hover help are built into the editor).

## Formula Reports

Use a Formula report to calculate a value for each month, category, or category group. For example, you can compare spending with the previous month or see the average purchase in each category.

1. In **Settings → Experimental**, enable **Excel formula mode**, then **Formula reports**.
2. Open **Reports** and choose **Add new widget → Formula report**.
3. Open the new widget. Choose a date range and a grouping. All queries in the report use these dates.
4. Edit the calculations or query filters. Check the results in the table below the chart.
5. Select **Save widget** to keep your changes. The dashboard recalculates the report from your budget. You can copy a widget and edit each copy independently.

### Compare Monthly Spending

The new widget starts with an `expenses` query that selects negative amounts and excludes transfers. The minus sign turns those outflows into positive spending amounts.

```excel
Current = -QUERY("expenses")
Previous = -QUERY("expenses", -1)
Change = Current - Previous
ChangePct = IF(Previous = 0, NA(), Change / Previous * 100)
```

Write one named calculation per line. You can use earlier names in later lines. The `-1` asks for the previous month, even for the first month on the chart.

If spending rises from $200 to $250, the change is $50 and the bar shows 25%. A negative bar means spending fell. When the previous amount is zero, the percentage is undefined and the chart leaves a gap. A month still in progress can look unusually low compared with a full month.

Open **Graph settings** to adjust the selected chart.

- **Combined** charts let you hide gridlines, hide the legend for multiple series, and stack bars when at least two bar series are visible.
- **Scatter** plots let you hide gridlines or the legend and show the **y = x** reference line.
- **Pie**, **Donut**, and **Treemap** charts let you hide percentages. Pie and donut charts also let you hide category labels. Hover over a slice or tile to see its value and percentage.

Under **Plot settings**, select a calculation name to expand its settings and enter a **Unit**. For lines and areas, you can also turn off **Show data points**.

Units only affect how values appear. For example, entering `%` displays `25` as `25%`. If your formula returns `0.25`, multiply it by 100 first. When you plot one calculation, its display name labels the vertical axis.

Clear **Plot** to keep a calculation in the table and hide it from the chart. All visible series in a combined chart use the same vertical scale. Plotting amounts and percentages separately makes them easier to compare.

### Find the Average Purchase by Category

Keep the `expenses` query and replace the calculations with these lines.

```excel
Spent = -QUERY("expenses")
Purchases = QUERY_COUNT("expenses")
AveragePurchase = IF(Purchases = 0, NA(), Spent / Purchases)
```

Choose **Category** under **Group by**. Each row now covers the selected dates for one category. Plot only `AveragePurchase` to compare average amounts. For a scatter chart, choose `Purchases` for X and `Spent` for Y to compare how often you spend with how much you spend.

Month offsets and historical account balances such as `BALANCE_OF("Checking", -1)` require **Month** grouping. Switching groups keeps your calculations. Switch back to **Month** or remove the month-specific expressions to continue.

## Function reference

This list documents formula functions that are useful in Actual. The in-app **autocomplete/hover popover** provides a
curated subset of these functions.

:::tip
If a function isn’t listed here, it still might work. Actual uses HyperFormula under the hood, so you can also refer
to [HyperFormula’s built-in functions list](https://hyperformula.handsontable.com/guide/built-in-functions.html).
:::

| Function                        | Available in | Description                                                                                                                                                           | Syntax example                                                                                                                | Optional params                                                                                                 |
| ------------------------------- | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `ABS`                           | Query, Rules | Returns the absolute value of a number.                                                                                                                               | `=ABS(-42)`                                                                                                                   | —                                                                                                               |
| `AND`                           | Query, Rules | Returns TRUE if all arguments are TRUE.                                                                                                                               | `=AND(1=1, 2=2)`                                                                                                              | Accepts more than 2 conditions                                                                                  |
| `AVERAGE`                       | Query        | Returns the average of all numbers in a range.                                                                                                                        | `=AVERAGE(1, 2, 3)`                                                                                                           | Accepts more than 2 values                                                                                      |
| `AVERAGEA`                      | Query        | Returns the average, including text and logical values.                                                                                                               | `=AVERAGEA(1, TRUE, "2")`                                                                                                     | Accepts more than 2 values                                                                                      |
| `BALANCE_OF`                    | Query, Rules | Balance for an account; pass a quoted account id or exact account name. In rules, the running balance at this transaction; in reports, the account's current balance. | `=BALANCE_OF("550e8400-e29b-41d4-a716-446655440000"); =BALANCE_OF("Checking")`                                                | —                                                                                                               |
| `BUDGET_QUERY`                  | Query        | Returns a budget dimension total for a set of categories over a month range. Dimension is one of: `budgeted`, `spent`, `balance_start`, `balance_end`, `goal`.        | `=BUDGET_QUERY("spent", QUERY_EXTRACT_CATEGORIES("q"), QUERY_EXTRACT_TIMEFRAME_START("q"), QUERY_EXTRACT_TIMEFRAME_END("q"))` | —                                                                                                               |
| `CEILING`                       | Query, Rules | Rounds up to nearest multiple of significance.                                                                                                                        | `=CEILING(10.2, 1)`                                                                                                           | —                                                                                                               |
| `CHAR`                          | Query, Rules | Converts number to character.                                                                                                                                         | `=CHAR(65)`                                                                                                                   | —                                                                                                               |
| `CHOOSE`                        | Query        | Returns value from list based on index.                                                                                                                               | `=CHOOSE(2, "A", "B", "C")`                                                                                                   | Accepts more than 2 values                                                                                      |
| `CLEAN`                         | Rules        | Removes non-printable characters from text.                                                                                                                           | `=CLEAN(notes)`                                                                                                               | —                                                                                                               |
| `CODE`                          | Query, Rules | Returns numeric code for first character.                                                                                                                             | `=CODE("A")`                                                                                                                  | —                                                                                                               |
| `CONCATENATE`                   | Query, Rules | Combines several text strings into one.                                                                                                                               | `=CONCATENATE("Paid ", payee_name)`                                                                                           | Accepts more than 2 texts                                                                                       |
| `COS`                           | Query        | Returns the cosine of an angle.                                                                                                                                       | `=COS(1)`                                                                                                                     | —                                                                                                               |
| `COUNT`                         | Query        | Counts the number of numeric values.                                                                                                                                  | `=COUNT(1, 2, "x")`                                                                                                           | Accepts more than 2 values                                                                                      |
| `COUNTA`                        | Query        | Counts non-empty values.                                                                                                                                              | `=COUNTA(1, "", "x")`                                                                                                         | Accepts more than 2 values                                                                                      |
| `COUNTBLANK`                    | Query        | Counts empty cells.                                                                                                                                                   | `=COUNTBLANK(A1:A10)`                                                                                                         | —                                                                                                               |
| `COUNTIF`                       | Query        | Counts cells that meet a criteria.                                                                                                                                    | `=COUNTIF(A1:A10, ">0")`                                                                                                      | —                                                                                                               |
| `COUNTIFS`                      | Query        | Counts cells that meet multiple criteria.                                                                                                                             | `=COUNTIFS(A1:A10, ">0", B1:B10, "<=5")`                                                                                      | Repeat `(range, criteria)` pairs                                                                                |
| `CUMIPMT`                       | Query, Rules | Calculates cumulative interest paid between two periods.                                                                                                              | `=CUMIPMT(0.05/12, 60, 20000, 1, 12, 0)`                                                                                      | —                                                                                                               |
| `CUMPRINC`                      | Query, Rules | Calculates cumulative principal paid between two periods.                                                                                                             | `=CUMPRINC(0.05/12, 60, 20000, 1, 12, 0)`                                                                                     | —                                                                                                               |
| `DATE`                          | Query, Rules | Returns date as number of days since null date.                                                                                                                       | `=DATE(2025, 12, 16)`                                                                                                         | —                                                                                                               |
| `DATEDIF`                       | Query, Rules | Calculates distance between dates.                                                                                                                                    | `=DATEDIF("2025-01-01", "2025-12-31", "D")`                                                                                   | —                                                                                                               |
| `DATEVALUE`                     | Rules        | Parses a date string and returns it as a number.                                                                                                                      | `=DATEVALUE("2025-12-16")`                                                                                                    | —                                                                                                               |
| `DAY`                           | Query, Rules | Returns the day from a date.                                                                                                                                          | `=DAY(date)`                                                                                                                  | —                                                                                                               |
| `DAYS`                          | Query, Rules | Calculates difference between dates in days.                                                                                                                          | `=DAYS("2025-12-31", "2025-12-01")`                                                                                           | —                                                                                                               |
| `EDATE`                         | Query, Rules | Returns date shifted by specified months.                                                                                                                             | `=EDATE(date, 1)`                                                                                                             | —                                                                                                               |
| `EOMONTH`                       | Query, Rules | Returns last day of month after specified months.                                                                                                                     | `=EOMONTH(date, 0)`                                                                                                           | —                                                                                                               |
| `EXACT`                         | Query, Rules | Returns TRUE if texts are exactly the same.                                                                                                                           | `=EXACT("A", "a")`                                                                                                            | —                                                                                                               |
| `EXP`                           | Query        | Returns e raised to the power of number.                                                                                                                              | `=EXP(1)`                                                                                                                     | —                                                                                                               |
| `FALSE`                         | Query, Rules | Returns the logical value FALSE.                                                                                                                                      | `=FALSE()`                                                                                                                    | —                                                                                                               |
| `FIND`                          | Query, Rules | Finds text within text (case-sensitive).                                                                                                                              | `=FIND("foo", notes)`                                                                                                         | —                                                                                                               |
| `FIXED`                         | Query, Rules | Formats a number to a fixed amount of decimal places.                                                                                                                 | `=FIXED(1234.5, 2)`                                                                                                           | —                                                                                                               |
| `FLOOR`                         | Query, Rules | Rounds down to nearest multiple of significance.                                                                                                                      | `=FLOOR(10.8, 1)`                                                                                                             | —                                                                                                               |
| `FORMATCURRENCY`                | Query, Rules | Formats a number as currency using your app currency, number format, symbol position, and spacing settings by default.                                                | `=FORMATCURRENCY(1234.5)`                                                                                                     | `symbol`, `decimals`, `thousandsSeparator`, `decimalSeparator`, `symbolPosition`, `spaceBetweenAmountAndSymbol` |
| `FORMATNUMBER`                  | Query, Rules | Formats a number using your app number format settings by default.                                                                                                    | `=FORMATNUMBER(1234.5, 2)`                                                                                                    | `decimals`, `thousandsSeparator`, `decimalSeparator`                                                            |
| `FV`                            | Query        | Calculates future value of investment.                                                                                                                                | `=FV(0.05/12, 12, -100)`                                                                                                      | —                                                                                                               |
| `FVSCHEDULE`                    | Query        | Calculates future value of a principal using a schedule of varying interest rates.                                                                                    | `=FVSCHEDULE(1000, {0.05;0.06;0.07})`                                                                                         | —                                                                                                               |
| `HLOOKUP`                       | Query        | Searches horizontally in first row and returns value.                                                                                                                 | `=HLOOKUP("key", A1:D10, 2, TRUE)`                                                                                            | —                                                                                                               |
| `IF`                            | Query, Rules | Returns one value if condition is TRUE, another if FALSE.                                                                                                             | `=IF(amount<0, "Expense", "Income")`                                                                                          | —                                                                                                               |
| `IFERROR`                       | Query, Rules | Returns value if no error, otherwise returns alternative.                                                                                                             | `=IFERROR(1/0, 0)`                                                                                                            | —                                                                                                               |
| `IFNA`                          | Query, Rules | Returns value if not #N/A error, otherwise returns alternative.                                                                                                       | `=IFNA(VLOOKUP("x", A1:B10, 2, FALSE), 0)`                                                                                    | —                                                                                                               |
| `IFS`                           | Query, Rules | Checks multiple conditions and returns corresponding values.                                                                                                          | `=IFS(amount<0, "Expense", amount>0, "Income")`                                                                               | Repeat `(condition, value)` pairs                                                                               |
| `INDEX`                         | Query        | Returns value at specified row and column.                                                                                                                            | `=INDEX(A1:C10, 2, 3)`                                                                                                        | —                                                                                                               |
| `INTEGER_TO_AMOUNT`             | Query, Rules | Converts integer amount to decimal amount (e.g., 1234 -> 12.34).                                                                                                      | `=INTEGER_TO_AMOUNT(1234)`                                                                                                    | `decimal_places` (default: 2)                                                                                   |
| `INT`                           | Rules        | Rounds down to nearest integer.                                                                                                                                       | `=INT(10.9)`                                                                                                                  | —                                                                                                               |
| `IPMT`                          | Query, Rules | Calculates the interest portion of a loan payment for a given period.                                                                                                 | `=IPMT(0.05/12, 1, 60, 20000)`                                                                                                | —                                                                                                               |
| `IRR`                           | Query        | Calculates internal rate of return.                                                                                                                                   | `=IRR(A1:A12)`                                                                                                                | —                                                                                                               |
| `ISEVEN`                        | Rules        | Returns TRUE if number is even.                                                                                                                                       | `=ISEVEN(10)`                                                                                                                 | —                                                                                                               |
| `ISODD`                         | Rules        | Returns TRUE if number is odd.                                                                                                                                        | `=ISODD(11)`                                                                                                                  | —                                                                                                               |
| `ISBLANK`                       | Query, Rules | Returns TRUE if value is blank.                                                                                                                                       | `=ISBLANK(notes)`                                                                                                             | —                                                                                                               |
| `ISERROR`                       | Query, Rules | Returns TRUE if value is any error.                                                                                                                                   | `=ISERROR(1/0)`                                                                                                               | —                                                                                                               |
| `ISLOGICAL`                     | Query, Rules | Returns TRUE if value is logical (TRUE/FALSE).                                                                                                                        | `=ISLOGICAL(TRUE())`                                                                                                          | —                                                                                                               |
| `ISNA`                          | Query, Rules | Returns TRUE if value is #N/A error.                                                                                                                                  | `=ISNA(NA())`                                                                                                                 | —                                                                                                               |
| `ISNUMBER`                      | Query, Rules | Returns TRUE if value is a number.                                                                                                                                    | `=ISNUMBER(amount)`                                                                                                           | —                                                                                                               |
| `ISOWEEKNUM`                    | Rules        | Returns ISO week number.                                                                                                                                              | `=ISOWEEKNUM(date)`                                                                                                           | —                                                                                                               |
| `ISREF`                         | Query        | Returns TRUE if value is a reference.                                                                                                                                 | `=ISREF(A1)`                                                                                                                  | —                                                                                                               |
| `ISTEXT`                        | Query, Rules | Returns TRUE if value is text.                                                                                                                                        | `=ISTEXT(notes)`                                                                                                              | —                                                                                                               |
| `LEFT`                          | Query, Rules | Returns leftmost characters from text.                                                                                                                                | `=LEFT(imported_payee, 10)`                                                                                                   | —                                                                                                               |
| `LEN`                           | Query, Rules | Returns length of text.                                                                                                                                               | `=LEN(notes)`                                                                                                                 | —                                                                                                               |
| `LN`                            | Query        | Returns the natural logarithm.                                                                                                                                        | `=LN(10)`                                                                                                                     | —                                                                                                               |
| `LOG`                           | Query        | Returns the logarithm to specified base.                                                                                                                              | `=LOG(100, 10)`                                                                                                               | —                                                                                                               |
| `LOG10`                         | Query        | Returns the base-10 logarithm.                                                                                                                                        | `=LOG10(1000)`                                                                                                                | —                                                                                                               |
| `LOOKUP`                        | Query        | Looks up values in a vector or array.                                                                                                                                 | `=LOOKUP("x", A1:A10)`                                                                                                        | —                                                                                                               |
| `LOWER`                         | Query, Rules | Converts text to lowercase.                                                                                                                                           | `=LOWER(notes)`                                                                                                               | —                                                                                                               |
| `MATCH`                         | Query        | Returns position of value in array.                                                                                                                                   | `=MATCH("x", A1:A10, 0)`                                                                                                      | —                                                                                                               |
| `MAX`                           | Query        | Returns the maximum value.                                                                                                                                            | `=MAX(1, 2, 3)`                                                                                                               | Accepts more than 2 values                                                                                      |
| `MAXA`                          | Query        | Returns the maximum value, including text and logical values.                                                                                                         | `=MAXA(1, TRUE, "2")`                                                                                                         | Accepts more than 2 values                                                                                      |
| `MEDIAN`                        | Query        | Returns the median value.                                                                                                                                             | `=MEDIAN(1, 2, 100)`                                                                                                          | Accepts more than 2 values                                                                                      |
| `MID`                           | Query, Rules | Returns substring from specified position.                                                                                                                            | `=MID(notes, 1, 10)`                                                                                                          | —                                                                                                               |
| `MIN`                           | Query        | Returns the minimum value.                                                                                                                                            | `=MIN(1, 2, 3)`                                                                                                               | Accepts more than 2 values                                                                                      |
| `MINA`                          | Query        | Returns the minimum value, including text and logical values.                                                                                                         | `=MINA(1, TRUE, "2")`                                                                                                         | Accepts more than 2 values                                                                                      |
| `MIRR`                          | Query        | Calculates the modified internal rate of return for a series of cash flows.                                                                                           | `=MIRR(A1:A12, 0.1, 0.12)`                                                                                                    | —                                                                                                               |
| `MOD`                           | Query, Rules | Returns the remainder of division.                                                                                                                                    | `=MOD(10, 3)`                                                                                                                 | —                                                                                                               |
| `MODE`                          | Query        | Returns the most frequently occurring value.                                                                                                                          | `=MODE(1, 1, 2)`                                                                                                              | Accepts more than 2 values                                                                                      |
| `MONTH`                         | Query, Rules | Returns the month from a date.                                                                                                                                        | `=MONTH(date)`                                                                                                                | —                                                                                                               |
| `N`                             | Rules        | Converts value to a number.                                                                                                                                           | `=N(TRUE())`                                                                                                                  | —                                                                                                               |
| `NETWORKDAYS`                   | Query        | Returns number of working days between dates.                                                                                                                         | `=NETWORKDAYS("2025-12-01", "2025-12-31")`                                                                                    | —                                                                                                               |
| `NOT`                           | Query, Rules | Reverses the logical value.                                                                                                                                           | `=NOT(amount<0)`                                                                                                              | —                                                                                                               |
| `NOW`                           | Query, Rules | Returns current date and time.                                                                                                                                        | `=NOW()`                                                                                                                      | —                                                                                                               |
| `NPER`                          | Query, Rules | Calculates the number of payment periods for a loan or investment.                                                                                                    | `=NPER(0.05/12, -200, 10000)`                                                                                                 | —                                                                                                               |
| `NPV`                           | Query        | Calculates net present value.                                                                                                                                         | `=NPV(0.1, -1000, 200, 300)`                                                                                                  | Accepts more than 2 values                                                                                      |
| `OR`                            | Query, Rules | Returns TRUE if any argument is TRUE.                                                                                                                                 | `=OR(amount<0, amount>0)`                                                                                                     | Accepts more than 2 conditions                                                                                  |
| `PERCENTILE`                    | Query        | Returns the k-th percentile.                                                                                                                                          | `=PERCENTILE(A1:A100, 0.9)`                                                                                                   | —                                                                                                               |
| `PI`                            | Query        | Returns the value of PI.                                                                                                                                              | `=PI()`                                                                                                                       | —                                                                                                               |
| `PMT`                           | Query        | Calculates payment for a loan.                                                                                                                                        | `=PMT(0.05/12, 60, 10000)`                                                                                                    | —                                                                                                               |
| `POWER`                         | Query, Rules | Returns base raised to the power of exponent.                                                                                                                         | `=POWER(2, 8)`                                                                                                                | —                                                                                                               |
| `PPMT`                          | Query, Rules | Calculates the principal portion of a loan payment for a given period.                                                                                                | `=PPMT(0.05/12, 1, 60, 20000)`                                                                                                | —                                                                                                               |
| `PROPER`                        | Query, Rules | Capitalizes first letter of each word.                                                                                                                                | `=PROPER(notes)`                                                                                                              | —                                                                                                               |
| `PRODUCT`                       | Query        | Returns the product of all numbers.                                                                                                                                   | `=PRODUCT(2, 3, 4)`                                                                                                           | Accepts more than 2 values                                                                                      |
| `PV`                            | Query        | Calculates present value of investment.                                                                                                                               | `=PV(0.05/12, 12, -100)`                                                                                                      | —                                                                                                               |
| `QUARTILE`                      | Query        | Returns the quartile of a dataset.                                                                                                                                    | `=QUARTILE(A1:A100, 1)`                                                                                                       | —                                                                                                               |
| `QUERY`                         | Query        | Execute a query and return the result.                                                                                                                                | `=QUERY("expenses")`                                                                                                          | —                                                                                                               |
| `QUERY_COUNT`                   | Query        | Execute a query and return the number of matching rows.                                                                                                               | `=QUERY_COUNT("expenses")`                                                                                                    | —                                                                                                               |
| `QUERY_EXTRACT_CATEGORIES`      | Query        | Determines which categories to include based on a named query's category filters; used as the `categories` argument in `BUDGET_QUERY`.                                | `=QUERY_EXTRACT_CATEGORIES("expenses")`                                                                                       | —                                                                                                               |
| `QUERY_EXTRACT_TIMEFRAME_END`   | Query        | Extracts the end month from a named query's date range; used as the `endMonth` argument in `BUDGET_QUERY`.                                                            | `=QUERY_EXTRACT_TIMEFRAME_END("expenses")`                                                                                    | —                                                                                                               |
| `QUERY_EXTRACT_TIMEFRAME_START` | Query        | Extracts the start month from a named query's date range; used as the `startMonth` argument in `BUDGET_QUERY`.                                                        | `=QUERY_EXTRACT_TIMEFRAME_START("expenses")`                                                                                  | —                                                                                                               |
| `RANK`                          | Query        | Returns the rank of a number in a list.                                                                                                                               | `=RANK(10, A1:A10, 0)`                                                                                                        | —                                                                                                               |
| `RATE`                          | Query        | Calculates interest rate per period.                                                                                                                                  | `=RATE(60, -200, 10000)`                                                                                                      | —                                                                                                               |
| `REPLACE`                       | Query, Rules | Replaces substring at specified position.                                                                                                                             | `=REPLACE(notes, 1, 5, "")`                                                                                                   | —                                                                                                               |
| `REPT`                          | Query, Rules | Repeats text specified number of times.                                                                                                                               | `=REPT("*", 10)`                                                                                                              | —                                                                                                               |
| `REGEXEXTRACT`                  | Query, Rules | Extracts text matching a regular expression.                                                                                                                          | `=REGEXEXTRACT(notes, "foo")`                                                                                                 | `flags` (default `""`) For example: "g" (Global), "i" (Case-insensitive).                                       |
| `REGEXMATCH`                    | Query, Rules | Returns TRUE if text matches a regular expression.                                                                                                                    | `=REGEXMATCH(notes, "foo")`                                                                                                   | `flags` (default `""`) For example: "g" (Global), "i" (Case-insensitive).                                       |
| `REGEXREPLACE`                  | Query, Rules | Replaces text matching a regular expression.                                                                                                                          | `=REGEXREPLACE(notes, "foo", "bar")`                                                                                          | `replacement` (default `""`), `flags` (default `"g"`)                                                           |
| `RIGHT`                         | Query, Rules | Returns rightmost characters from text.                                                                                                                               | `=RIGHT(imported_payee, 4)`                                                                                                   | —                                                                                                               |
| `ROUND`                         | Query, Rules | Rounds a number to specified decimals.                                                                                                                                | `=ROUND(amount, 2)`                                                                                                           | —                                                                                                               |
| `ROUNDDOWN`                     | Query, Rules | Rounds down to specified decimals.                                                                                                                                    | `=ROUNDDOWN(amount, 0)`                                                                                                       | —                                                                                                               |
| `ROUNDUP`                       | Query, Rules | Rounds up to specified decimals.                                                                                                                                      | `=ROUNDUP(amount, 0)`                                                                                                         | —                                                                                                               |
| `SEARCH`                        | Query, Rules | Finds text within text (case-insensitive, supports wildcards).                                                                                                        | `=SEARCH("foo", notes)`                                                                                                       | —                                                                                                               |
| `SIGN`                          | Rules        | Returns -1 for negative, 0 for zero, 1 for positive.                                                                                                                  | `=SIGN(amount)`                                                                                                               | —                                                                                                               |
| `SIN`                           | Query        | Returns the sine of an angle.                                                                                                                                         | `=SIN(1)`                                                                                                                     | —                                                                                                               |
| `SPLIT`                         | Rules        | Splits text by space and returns part at index.                                                                                                                       | `=SPLIT(imported_payee, 0)`                                                                                                   | —                                                                                                               |
| `SQRT`                          | Query, Rules | Returns the square root.                                                                                                                                              | `=SQRT(9)`                                                                                                                    | —                                                                                                               |
| `STDEV`                         | Query        | Returns the standard deviation of a sample.                                                                                                                           | `=STDEV(A1:A10)`                                                                                                              | —                                                                                                               |
| `STDEVP`                        | Query        | Returns the standard deviation of a population.                                                                                                                       | `=STDEVP(A1:A10)`                                                                                                             | —                                                                                                               |
| `SUBSTITUTE`                    | Query, Rules | Replaces occurrences of text.                                                                                                                                         | `=SUBSTITUTE(imported_payee, " 12345", "")`                                                                                   | —                                                                                                               |
| `SUM`                           | Query, Rules | Returns the sum of all numbers in a range.                                                                                                                            | `=SUM(1, 2, 3)`                                                                                                               | Accepts more than 2 values                                                                                      |
| `SUMIF`                         | Query        | Sums cells that meet a criteria.                                                                                                                                      | `=SUMIF(A1:A10, ">0", B1:B10)`                                                                                                | —                                                                                                               |
| `SUMIFS`                        | Query        | Sums cells that meet multiple criteria.                                                                                                                               | `=SUMIFS(B1:B10, A1:A10, ">0", C1:C10, "X")`                                                                                  | Repeat `(range, criteria)` pairs                                                                                |
| `SUMPRODUCT`                    | Query        | Multiplies corresponding elements and returns the sum.                                                                                                                | `=SUMPRODUCT(A1:A10, B1:B10)`                                                                                                 | Accepts more arrays                                                                                             |
| `SUMSQ`                         | Query        | Returns the sum of the squares.                                                                                                                                       | `=SUMSQ(1, 2, 3)`                                                                                                             | Accepts more than 2 values                                                                                      |
| `SWITCH`                        | Query, Rules | Matches expression against values and returns corresponding result.                                                                                                   | `=SWITCH(category_name, "Groceries", "Food", "Fuel", "Transport")`                                                            | Repeat `(value, result)` pairs; default supported                                                               |
| `T`                             | Rules        | Returns text if value is text, empty string otherwise.                                                                                                                | `=T(notes)`                                                                                                                   | —                                                                                                               |
| `TAN`                           | Query        | Returns the tangent of an angle.                                                                                                                                      | `=TAN(1)`                                                                                                                     | —                                                                                                               |
| `TEXT`                          | Query, Rules | Converts number to text with format.                                                                                                                                  | `=TEXT(date, "MMMM yyyy")`                                                                                                    | —                                                                                                               |
| `TODAY`                         | Query, Rules | Returns current date.                                                                                                                                                 | `=TODAY()`                                                                                                                    | —                                                                                                               |
| `TRIM`                          | Query, Rules | Removes extra spaces from text.                                                                                                                                       | `=TRIM(notes)`                                                                                                                | —                                                                                                               |
| `TRUNC`                         | Rules        | Truncates number to specified decimals.                                                                                                                               | `=TRUNC(amount, 0)`                                                                                                           | —                                                                                                               |
| `TRUE`                          | Query, Rules | Returns the logical value TRUE.                                                                                                                                       | `=TRUE()`                                                                                                                     | —                                                                                                               |
| `UPPER`                         | Query, Rules | Converts text to uppercase.                                                                                                                                           | `=UPPER(notes)`                                                                                                               | —                                                                                                               |
| `VALUE`                         | Rules        | Converts text to a number.                                                                                                                                            | `=VALUE("123.45")`                                                                                                            | —                                                                                                               |
| `VAR`                           | Query        | Returns the variance of a sample.                                                                                                                                     | `=VAR(A1:A10)`                                                                                                                | —                                                                                                               |
| `VARP`                          | Query        | Returns the variance of a population.                                                                                                                                 | `=VARP(A1:A10)`                                                                                                               | —                                                                                                               |
| `VLOOKUP`                       | Query        | Searches vertically in first column and returns value.                                                                                                                | `=VLOOKUP("key", A1:D10, 2, TRUE)`                                                                                            | —                                                                                                               |
| `WEEKDAY`                       | Query, Rules | Returns day of week (1-7).                                                                                                                                            | `=WEEKDAY(date, 1)`                                                                                                           | —                                                                                                               |
| `WEEKNUM`                       | Query, Rules | Returns week number of year.                                                                                                                                          | `=WEEKNUM(date, 1)`                                                                                                           | —                                                                                                               |
| `XNPV`                          | Query        | Calculates net present value for cash flows on irregular (dated) intervals.                                                                                           | `=XNPV(0.1, A1:A5, B1:B5)`                                                                                                    | —                                                                                                               |
| `XOR`                           | Query, Rules | Returns TRUE if odd number of arguments are TRUE.                                                                                                                     | `=XOR(TRUE(), FALSE())`                                                                                                       | Accepts more than 2 conditions                                                                                  |
| `YEAR`                          | Query, Rules | Returns the year from a date.                                                                                                                                         | `=YEAR(date)`                                                                                                                 | —                                                                                                               |

### Formatting numbers and currency

`FORMATNUMBER` and `FORMATCURRENCY` use your app formatting preferences when optional arguments are omitted.

```text
=FORMATNUMBER(1234.5, 2)
=FORMATCURRENCY(1234.5)
```

You can override separators and currency display for a single formula:

```text
=FORMATCURRENCY(1234.5, "€", 2, ".", ",", "after", TRUE())
```

The `symbolPosition` argument accepts `"before"` or `"after"`. The `spaceBetweenAmountAndSymbol` argument accepts
`TRUE()` or `FALSE()`.

### Use queries with `QUERY("name")` and `QUERY_COUNT("name")`

Formula cards can reference **named queries** that you define in the right-side panel (**Query Definitions**).

- `QUERY("myQuery")` returns the **sum of transaction amounts** for that query’s filters and date range (returned in
  normal “money” units, e.g. `-123.45`).
- If a query name doesn’t exist, it evaluates as **0**.

Example:

```text
=QUERY("income") - QUERY("expenses")
```

### Account balances with `BALANCE_OF("name")`

Formula cards can also reference an account's **current balance** directly, without setting up a named query:

- `BALANCE_OF("Checking")` returns the account's current balance, in normal "money" units (e.g. `-123.45`), the same as
  `QUERY()`.
- Pass a **quoted account id** for a deterministic match, or a **quoted account name** for an exact name match.
- If the account isn't found, it evaluates as **0**.

Example:

```text
=BALANCE_OF("Checking") + BALANCE_OF("Savings")
```

:::tip
In rule formulas, `BALANCE_OF` instead returns the running balance **at a specific transaction** —
see [Rule formulas](#rule-formulas) below.
:::

### Define a query

In the Formula editor page, use **Query Definitions**:

1. **Add Query** and give it a name (the name is what you reference in `QUERY("...")`)
2. Set the date range:

- **Live**: keeps the range moving (e.g. “last 3 months”)
- **Static**: fixed start/end dates

3. Add **Filters** (same style as report filters)

<img width="1196" alt="The formula editor with two named queries in the Query Definitions panel, numbered by step" src="/img/experimental/formulas/formulas-editor-and-queries@2x.webp" />

### Budget queries with `BUDGET_QUERY`

`BUDGET_QUERY` reads directly from your **envelope budget** (budgeted amounts, spending, balances, and goals) for a
fixed set of categories over a month range.

Syntax:

```text
=BUDGET_QUERY("dimension", categories, startMonth, endMonth)
```

| Parameter    | Description                                                                                                                                                                                                                                  |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dimension`  | What to return. One of: `budgeted`, `spent`, `balance_start`, `balance_end`, `goal`                                                                                                                                                          |
| `categories` | Which categories to include — use `QUERY_EXTRACT_CATEGORIES("queryName")` to pull from a named query's filters. Advanced: a literal array of category IDs (`{"id1";"id2"}`) is also accepted, but using the extract function is recommended. |
| `startMonth` | Start month in `YYYY-MM` format, or `QUERY_EXTRACT_TIMEFRAME_START("queryName")`                                                                                                                                                             |
| `endMonth`   | End month in `YYYY-MM` format, or `QUERY_EXTRACT_TIMEFRAME_END("queryName")`                                                                                                                                                                 |

The result is in normal "money" units (e.g. `-123.45`), the same as `QUERY()`.

**Dimension reference:**

| Dimension       | Description                                                                           |
| --------------- | ------------------------------------------------------------------------------------- |
| `budgeted`      | Total amount budgeted across the month range                                          |
| `spent`         | Total amount spent (sum of transactions) across the month range                       |
| `balance_start` | Carryover balance at the **start** of the first month (leftover from the prior month) |
| `balance_end`   | Running balance at the **end** of the last month (budgeted + spent + carryover)       |
| `goal`          | Total goal amount across the month range                                              |

#### Using `QUERY_EXTRACT_*` helpers

These three helpers pull values out of a named query definition so you can reuse a query's filters and date range as
inputs to `BUDGET_QUERY`:

- **`QUERY_EXTRACT_CATEGORIES("queryName")`** — uses the query's category filters to determine which categories to
  include. If the query has no category filter, all non-income, non-hidden categories are included.
- **`QUERY_EXTRACT_TIMEFRAME_START("queryName")`** — returns the query's start month as a `YYYY-MM` string.
- **`QUERY_EXTRACT_TIMEFRAME_END("queryName")`** — returns the query's end month as a `YYYY-MM` string.

Example — total spent for the same categories and date range as a named query called `expenses`:

```text
=BUDGET_QUERY("spent", QUERY_EXTRACT_CATEGORIES("expenses"), QUERY_EXTRACT_TIMEFRAME_START("expenses"), QUERY_EXTRACT_TIMEFRAME_END("expenses"))
```

Example — compare budgeted vs actual spent for a hard-coded month range:

```text
=BUDGET_QUERY("budgeted", QUERY_EXTRACT_CATEGORIES("expenses"), "2025-01", "2025-03")
  - BUDGET_QUERY("spent", QUERY_EXTRACT_CATEGORIES("expenses"), "2025-01", "2025-03")
```

### Optional: conditional color

Formula cards support an optional **Conditional color** formula (single line) that returns a color string like `red` or
`#ff0000`.

- Use the **`RESULT`** variable to reference the main formula result.

## Rule formulas

Rule formulas let you compute a value from the current transaction and set a field to that computed result.

Note: rule formula inputs are **single-line** (line breaks are automatically replaced with spaces).

### Where to find the formula toggle

In **More -> Rules -> edit a rule**, on a **Set** action:

- Click the **ƒ** button to the right of the action input to enable/disable **formula mode** for that action.
- Formula mode is not available for actions that set **payee**, **category**, or **account** (those values are IDs).
- Rule action templating (the `</>` icon) and formulas are mutually exclusive: enabling one disables the other.

<img width="884" alt="A rule's notes action in formula mode, with the ƒ button boxed" src="/img/experimental/formulas/formulas-rule-toggle@2x.webp" />

### Available variables

Rule formulas evaluate with named variables from the transaction context, including:

**Date variables:**

- `today` — Current date in YYYY-MM-DD format (e.g., `"2025-12-19"`)
- `date` — Transaction date in YYYY-MM-DD format (e.g., `"2025-01-15"`)

**Numeric variables:**

- `amount` — Transaction amount (e.g., `123.45`)
  - Positive for income, negative for expenses
- `balance` — Account balance at this transaction, excluding the transaction itself
- `parent_amount` — Amount of the parent transaction, available when a rule splits a transaction

**Text variables:**

- `notes` — Transaction notes/memo field (string, may be empty)
- `imported_payee` — Original payee name from import before any rules applied (string)
- `payee_name` — Resolved payee name (string)
- `account_name` — Account name where transaction exists (string)
- `category_name` — Category name assigned to transaction (string)

**Boolean variables:**

- `cleared` — Whether transaction is cleared (`TRUE` or `FALSE`)
- `reconciled` — Whether transaction is reconciled (`TRUE` or `FALSE`)

:::caution
Rule formulas used to work in cents, so they had to divide by 100. Formulas you saved back then are not updated for you,
and they now produce a result 100 times too small. Open each one and remove the `/ 100`: a formula that read
`=amount / 100 * 1.05` becomes `=amount * 1.05`. The same goes for uses of the `INTEGER_TO_AMOUNT` and
`AMOUNT_TO_INTEGER` functions, your formula outputs may be off by a factor of 100 for each use. Evaluate your personal
formulas as likely you no longer need to use these functions.
:::

### Available functions

**`BALANCE_OF` (other accounts):**

```text
=BALANCE_OF("550e8400-e29b-41d4-a716-446655440000")
=BALANCE_OF("Checking")
```

- `BALANCE_OF("…")` — Running balance for another account, using the same cutoff as `balance` (same `date`,
  `sort_order`, and `id` ordering as the current transaction).
- Pass a **quoted account id** (matches an account id in your budget) for a deterministic result, or a **quoted account
  name** for an exact name match. If the account name is ambiguous (duplicates), the first match is used.
- If the account is not found, the value is **0**.
- For the **current** transaction’s account, use the `balance` variable instead of `BALANCE_OF`.
- `BALANCE_OF` is also available in Formula cards, where it returns the account's current balance instead —
  see [Account balances with `BALANCE_OF("name")`](#account-balances-with-balance_ofname) above.

**Loan payment functions (`IPMT`, `PPMT`, `NPER`, `CUMIPMT`, `CUMPRINC`):**

If you record a loan (mortgage, auto loan, etc.) payment as a single transaction, these functions let a rule split it
into interest/principal or show progress, based on the transaction's own `date`. They need a **period number**, which
you can derive from the loan's start date with `DATEDIF`:

```text
=IPMT(0.05/12, DATEDIF("2024-01-01", date, "M") + 1, 360, -300000)
```

This computes the interest portion of the payment for the month of the current transaction, for a 30-year (360-month)
loan that started 2024-01-01 at 5% annual interest on a $300,000 principal. Swap `IPMT` for `PPMT` to get the principal
portion instead, or use `CUMIPMT`/`CUMPRINC` with a `start_period` of `1` and that same period as `end_period` to get
interest/principal paid to date.

These functions return their result in the same units you pass in, so write the principal as `-300000`.

### Result types

When a rule runs, Actual converts the formula result to the field type:

- **number fields**: must produce a number (or a string that parses as a number)
- **date fields**: must produce a valid date
- **boolean fields**: `TRUE`/`FALSE` (or a string that equals `"true"`/`"false"`)
- **string fields**: converted with `String(...)`
