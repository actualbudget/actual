# Community Projects

The following community projects are not maintained by the Actual Budget project but integrate with it.
They are for special use cases or for developing features that have not yet been integrated into Actual.

These and other projects can be discussed in the #community-projects channel on the Actual Discord server.

If you want your project listed here, notify people in the #documentation Discord channel. Before you can ask
for it to be added, your project must have a proper README file.

## Bank Export and Importers

The following are implementations of bank syncing using the Actual API, or converters that turn bank exports into files for Actual's import dialog. For instructions on using them, see the respective repositories.

- **Akahu and Up bank sync to Actual Budget** - https://github.com/tim-smart/actualbudget-sync
- **Enable Actual: Import transactions from European banks using Enable Banking** - https://github.com/2manyvcos/enable-actual
- **ICS Cards Holland CVS exporter** - https://github.com/IeuanK/ICS-Exporter/
- **Lunch Flow: Import transactions from GoCardless, MX, Finicity, Finverse, and more** - https://github.com/lunchflow/actual-flow
- **MoneyMan an israel banks importer** - https://github.com/daniel-hauser/moneyman
- **Plaid bank sync** - https://github.com/youngcw/actualplaid
- **US bank statement converter (BofA, Chase, Citi, Amex CSV and Chase PDF) to Actual-ready CSV** - https://github.com/Ildana-ai/bank2actual
- **ANZ Plus bank PDF to OFX converter** - [PDFtoOFX](https://github.com/spydisec/PDFtoOFX/)
- **German DKB and Comdirect banks importer** - https://github.com/FridoE/actual-bank-importer
- **Indian bank statement converter (CSV, Excel, HTML and PDF) to Actual-ready CSV** - https://github.com/emilgeo/india2actual
- **Bank CSV checker: see which amounts Actual would misread before you import a CSV** - https://github.com/benjibeeptan/bank-csv-checker
  - _Runs in the browser (nothing is uploaded). Previews what Actual's CSV parser would import row by row, flags long decimals, scientific notation and unclear separators, and copies a cleaned CSV._
- **StatementDrop Converter & MCP (OFX/QFX/QIF/CSV to Actual-ready OFX/CSV + balance verification)** - https://github.com/gloomysummer/statementdrop-mcp
  - _MIT-licensed, zero-upload local converter and penny-exact balance checker (`Opening + Credits - Debits = Closing`). Exports Actual-ready OFX 1.02/2.2 and CSV locally with no account or limits via npx/MCP or browser playground; a browser-local digital PDF-to-OFX/CSV web tool is also available at [StatementDrop](https://statementdrop.com/ofx-converter) (daily free quota with Google sign-in + paid tiers)._

## Other Importers

Actual is used by some people to track money not necessarily found in bank accounts. This can be crypto currency
tracking, loyalty card paybacks, prepaid cards, etc.

- **Portuguese meal cards from My Edenred and Coverflex** - https://github.com/rodriguestiago0/actual-mealcards
  - _This script will track Portuguese prepaid meal cards from My Edenred and Coverflex providers_
- **actual-crypto-sync** - https://github.com/NicosKaralis/actual-crypto-sync
  - _Keeps off-budget accounts in line with the value of crypto wallets on Bitcoin, Ethereum, BNB Smart Chain and TRON. It reads balances from block explorers and prices from CoinGecko, CoinMarketCap or CoinPaprika, then writes one adjustment transaction per account per day. It uses public addresses only, and runs as a Docker image on a schedule._

## Budget Migration

Actual currently has official support for migrating budgets from YNAB4 and nYNAB. The following are available for migrating from YNAB or other budget apps.

- **YNAB Export** - https://github.com/StephenBrown2/ynab-export
  - _A terminal tool that exports nYNAB budget data as JSON for import into Actual._
- **MoneyMoney** - https://github.com/NikxDa/actual-moneymoney
- **Quicken on Mac** - https://github.com/slimslickner/quicken-mac-to-actual-budget

## Various utilities to enhance Actual's functionality

- **ActualTap** - https://github.com/MattFaz/actualtap
  - _Provides a simple API to integrate tap-to-pay transactions on mobile devices with Actual Budget._
- **ActualTap-Py** - https://github.com/bobokun/actualtap-py
  - _Python fork of ActualTap with additional features including offline/retry support & adding multiple transactions in a single request._
- **Actual AI** - https://github.com/sakowicz/actual-ai
  - _Categorize transactions using AI._
- **Actual Helpers** - https://github.com/psybers/actual-helpers
  - _Collection of helper scripts to track home prices and car values, add loan interest transactions, track investment accounts, etc._
- **Actual Tasks** - https://github.com/rodriguestiago0/actual_task
  - _Two utilities to help fix payees and calculate mortgages._
- **Actual Budget Backup** - https://github.com/rodriguestiago0/actualbudget-backup
  - _Tool which will back up Actual Budget and upload it to the configurable destination using the clone utility._
- **Actual Budget Prometheus Exporter** - https://github.com/sakowicz/actual-budget-prometheus-exporter
  - _Prometheus metrics exporter and Grafana Dashboard._
- **Actual Budget Auto Sync** - https://github.com/seriouslag/actual-auto-sync
  - _A background service that automatically syncs your Actual Budget accounts on a scheduled basis._
- **Actual Userscripts** - https://github.com/pogman-code/actual-userscripts
  - _A collection of JavaScript/CSS Userscripts for Actual Budget._
- **Actuali** - https://github.com/MattFaz/actuali
  - _An iOS app for Actual Budget. Connects directly to your self-hosted Actual server and supports syncing (offline supported), transactions, reports, budgets, iOS Shortcuts, and more. Available on the [App Store](https://apps.apple.com/app/actuali/id6764063765)._
- **Actua** - https://github.com/azimul-kabir/actua
  - _An open-source native Android client for Actual Budget. Supports offline budgeting, sync with a self-hosted Actual server, reports, home-screen widgets, and transaction imports from bank notifications. Available on [Google Play](https://play.google.com/store/apps/details?id=com.azimulkabir.actua)._
- **Aktual** - https://github.com/jonapoul/aktual
  - _An unofficial Android and Desktop client for Actual Budget, built with Kotlin Multiplatform. Works offline and syncs with self-hosted Actual servers. Available via [nightly builds on GitHub](https://github.com/jonapoul/aktual/releases/tag/nightly)._
- **Actual Budget iOS Widget** - https://github.com/TaylorJns/Actual-Budget-iOS-Widget
  - _An iOS widget to display your Actual Budget category balances for the current month. Requires your Actual server to be accessible via HTTPS, and the **Local REST API** community project to be installed._
- **Actual Bench** - https://github.com/x-rous/actual-bench
  - _Admin and workbench companion for Actual Budget. Bulk-edit data, manage, merge and diagnose rules, 12-month budget view, snapshot inspection, and ActualQL queries - all changes staged until you save._
- **actual2ics** - https://github.com/Ildana-ai/actual2ics
  - _Writes Actual's scheduled transactions to a standard .ics calendar file: rent, payday and the car payment beside everything else you plan around. Read-only, filters by account or schedule, stays current on a cron line without duplicate events._
- **receipt2actual** - https://github.com/Ildana-ai/receipt2actual
  - _Pairs receipt files to transactions: copies each receipt into a local folder and writes its path onto the transaction note, so the desktop app opens the file in Finder or Explorer on click. `verify` re-checks every pairing and exits non-zero on any mismatch. No OCR, no cloud, only the note field is written._

## AI Assistant Integrations (MCP)

These servers implement the [Model Context Protocol](https://modelcontextprotocol.io/), letting Claude and other MCP-compatible AI assistants read from (and optionally write to) your Actual budget. For setup instructions, see the respective repositories.

- **actual-budget-mcp** - https://github.com/henfrydls/actual-budget-mcp
  - _Connect Actual to Claude and other AI assistants. Ask about your budget in plain language, get spending analysis and projections, and create, edit, or delete transactions. Deletions wait for your confirmation, and an optional read-only mode hides the write tools entirely._
- **actual-mcp** - https://github.com/s-stefanov/actual-mcp
  - _Lets Claude and other LLM assistants query your accounts, transactions and reports (spending by category or payee, budget vs. actual, net worth, cash flow, trends). Read-only by default; the `--enable-write` flag adds tools to manage transactions, categories, payees, rules, custom reports and dashboards. Runs over stdio or HTTP (with optional bearer-token auth), via npx or Docker._
- **actual-mcp-server** - https://github.com/agigante80/actual-mcp-server
  - _Broad coverage of the Actual API, including transactions and splits, transfers, budgets, schedules, rules, tags, notes, ActualQL queries and bank sync. Runs locally over stdio for Claude Desktop, or as a remote HTTP server for LibreChat, LobeChat and other clients with bearer-token or OIDC multi-user auth. Supports switching between multiple budgets mid-conversation. Available via npx, Docker or Unraid Community Applications._

## Others

- **Amazon orders CSV exporter user script** - https://github.com/IeuanK/AmazonExporter/
  - _Allows you to capture your Amazon orders, then store them as CSV or JSON file_
- **Local REST API** - https://github.com/jhonderson/actual-http-api
  - _This is a bridging API between REST and the internal Actual APIs._
- **Actual Python API** - https://github.com/bvanelli/actualpy
  - _API to interact with the Actual server, written in Python._
- **Actual Budget Home Assistant Integration** - https://github.com/jlvcm/ha-actualbudget
  - _Home Assistant Integration with an Actual Budget server_
- **Wallos schedule importer** - https://github.com/StephenBrown2/actual-wallos-import
  - _Script to import subscriptions from [Wallos](https://github.com/ellite/Wallos) to Actual Budget schedules_
