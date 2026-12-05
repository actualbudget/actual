# Exchange rates

This page uses the example family budget from [Multi-currency](../budgeting/multi-currency.md): a Paris apartment subleased to a brother-in-law and visits to parents in Mexico.

<ExperimentalFeatureWarning />

When Multiple currencies is on, Settings has an **Exchange rates** page. The page is hidden when Multiple currencies is off. This budget uses US dollars. The BNP Paribas account is in euros and the BBVA México account is in pesos, so the page has tabs **EUR to USD** and **MXN to USD**.

Each tab is one currency paired with the budget currency. An account in another currency gets a tab, and so does any other currency with saved rates. To save rates for a currency that has no account yet, choose it from **Add currency…**. The tab shows that pair's saved rates and its import and export tools.

Above the tabs, **Fetched rates** says where fetched rates come from, offers **Get missing rates**, holds the automatic updates setting and shows the last update. See [Fetched rates](#fetched-rates) and [Automatic updates](#automatic-updates).

Choose **Add manual entry** to open the **Manual override** dialog for the selected tab. The rate input takes dollars per 1 unit of the tab's currency. Use the swap button to enter the reverse. **Save override** saves a manual override for that date only. If the date already has a manual override, the dialog offers **Replace saved rate**.

For 10/31/2026, automatic updates have already fetched the euro rate. On **EUR to USD**, **Rate in use today** shows 1.11619968 dollars per euro from exchange-api. The **Saved rates** table shows the date, rate and source. **Edit** opens a manual override in the dialog, and **Remove** deletes a row. When the table has another page, **Load more** appears.

The screenshot shows a manual override with automatic updates turned on.

<img width="672" alt="The EUR to USD rate history with a manual fallback and automatic updates enabled" src="/img/budgeting/multi-currency-rates@2x.png" />

## Which rate Actual uses

For a transaction, Actual uses the first available option in this order:

1. **An amount or rate entered for that transaction.** An entered budget-currency amount sets the recorded conversion; otherwise an entered rate comes before saved rates. A rate typed while importing, syncing, linking or correcting accounts converts that operation only and is never saved.
2. **The manual override for that day.**
3. **A fetched rate for that day.**
4. **The most recent earlier fetched rate, up to seven days old.**

Estimates, schedules, account-currency corrections and To Budget valuations use the same order for their own date. A manual override applies to its own day only and takes precedence over a fetched rate for that day.

Rates from a later day are never used. If no rate applies, Actual reports that the rate is unavailable; it does not assume a 1:1 conversion. A zero amount needs no rate. When a conversion needs input, the prompt lets you enter a rate or a budget-currency amount.

Changing a saved rate does not automatically change the recorded budget-currency amounts of transactions already posted. To revalue existing non-transfer transactions in an open foreign account for a date range after fixing a rate, open that account's menu and choose **Recalculate recorded values…**.

## Export

**Export rates** downloads the selected tab's rates. On **EUR to USD** it saved `exchange-rates-USD-2026-10-31.csv` and said: "Rates exported: 1. Invalid rates left out: 0."

The file is UTF-8. The header is `base_currency`, `quote_currency`, `rate`, `kind`, `date`, `source`, and `timestamp`. Each rate is in units per 1 dollar. A manual fallback has the kind `dated`, and a fetched rate has the kind `fetched`. Rates that cannot be exported are counted and left out.

## Import

**Choose file** reads a CSV of manual fallbacks. The header needs `quote_currency`, `rate`, `kind`, and `date`. A `base_currency` column is accepted when every value is the budget currency. Any other column is ignored. A row whose kind is `fetched` is skipped.

The preview covers every currency in the file, including rates for other tabs. A file with a euro fallback of 0.85 euros per dollar for 2026-10-15 and a peso fallback of 20 pesos per dollar for 2026-10-31 showed **New: 2**. The other counts were 0. New rows are counted and are not listed. A fallback that matches a saved one counts as **Unchanged**, and the preview lists it by line. **Keep existing** is the selected choice. **Import** was not clicked.

<img width="672" alt="Export of one euro rate and an import preview with two new fallbacks" src="/img/budgeting/multi-currency-rate-history@2x.png" />

**Keep existing** leaves a saved fallback in place. **Replace existing** asks you to confirm how many saved rates differ, then overwrites those rates. The confirmation says you can undo the import. If the saved rates change after the preview, or the preview is no longer available, choose the file again.

**Remove** deletes the fetched rate. The next update fetches it again.

## Fetched Rates

Daily rates come from the fawazahmed0 exchange-api, which publishes market data, not official rates. A fetched row in **Saved rates** shows its source as exchange-api. No sync server is needed.

Actual reads each daily snapshot from jsDelivr (`cdn.jsdelivr.net`), then from Cloudflare (`currency-api.pages.dev`) when jsDelivr does not have the file. Those hosts can see the currency codes, the snapshot dates and your IP address. Actual requests the quote currency's file too when the direct rate is below 1, so small rates keep their precision. The saved date is the snapshot's day, not a verified capture time.

The provider menu next to **Get missing rates** chooses where rates come from. **exchange-api** is the default. **Frankfurter** reads the daily blend of central bank rates from `api.frankfurter.dev`, which sees the same currency codes, dates and IP address. History backfills request date ranges of up to one year per call instead of one request per day. If you run your own Frankfurter server, enter its URL in the optional field under the menu; it is saved on this device only. The field is not required: leave it empty to use the public API. When Actual is served over HTTPS, the browser also needs an HTTPS server URL. It rounds rates to about five significant digits, so when a rate is below 1, Actual also asks for the inverse rate, which can keep one more digit. Actual saves a Frankfurter rate only for the exact day asked; a day it answers with an earlier date, such as a holiday, counts as not published. **Open Exchange Rates** needs an App ID from openexchangerates.org. Enter it in the field that appears; Actual keeps it on this device only, so enter it on each device that should fetch. Without one, nothing is fetched. Plans without base currency selection return rates against the US dollar, so Actual divides two of them for other budget currencies. One request returns every currency for a day, and each day of history uses one request from your plan's monthly allowance. After entering the App ID, click **Get missing rates** to start. **None** stops new fetching: **Get missing rates** and automatic updates are hidden. Rates already saved, fetched ones included, stay in use. Each provider keeps its own fetched rows, so switching fetches the new provider's history too. Rates fetched earlier stay saved; when two providers have a rate for the same day, Actual uses the one whose name sorts first, so remove the old rows in **Saved rates** to use only the new provider.

**Get missing rates** fills the daily history that accounts in other currencies need, plus today's rate for any extra currency tab added on the Exchange rates page. An open account needs every day from its first transaction through today. A closed account needs its days through its last transaction, or through today while it still holds a balance. Today, month ends and transaction dates are fetched first. **Get missing rates** is also available inside the **Change currency** and **Recalculate recorded values** dialogs when dates lack rates.

**Add account** fetches today's rate when none is saved for an account in another currency. Posting a schedule by hand first tries the saved rates. When a rate is missing, Actual fetches the rate for that date and retries before it opens the conversion dialog.

## Automatic Updates

**Fetch missing daily rates automatically** is on by default. While a budget is open, Actual runs the same update as **Get missing rates** when the budget opens, about two seconds after accounts, transactions, rates or settings change on this or another device, and when the local day changes. A run that failed or left recent days missing is tried again an hour later. Automatic runs skip days the provider did not publish; **Get missing rates** asks for them again.

The line under **Get missing rates** shows the current run, such as "Updating exchange rates…" and then "Exchange rates updated: 3 added, 1 not published, 0 failed." When the provider limits requests, it says when Actual will ask again. After five failed lookups in a row, the run stops and automatic runs wait an hour.

**Stop** ends the current run. Automatic runs then wait until the budget opens again, the day changes, or the setting is turned back on. **Get missing rates** still works. Turning the setting off stops an automatic run in progress. History is then filled only when you click **Get missing rates**; adding an account or posting a schedule still fetches the one rate it needs.
