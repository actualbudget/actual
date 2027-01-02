# Release Notes

## 27.1.0

Release date: 2027-01-01

This release makes the redesigned sidebar with account groups the default, adds a setup page for new budgets, and moves the Sankey report, Monte Carlo report and mobile calculator out of experimental, as well as numerous other fixes.

- The redesigned sidebar is now the default. Organize your accounts into [account groups](./experimental/redesigned-sidebar.md#organizing-accounts-into-groups) on desktop and mobile, then [filter](./transactions/filters.md) transactions and reports by group
- Creating a budget now starts with a setup page, where you choose its name, budget type, number and date formats, and sync options
- The [Sankey](./reports/sankey-report.md) and [Monte Carlo](./reports/monte-carlo-analysis.md) reports are now available to everyone, with no experimental feature to turn on
- The calculator keypad is now the standard way to enter amounts on mobile. Type 1234 to get 12.34
- The web app is faster thanks to [new browser storage](./troubleshooting/browser-storage.md). Your budgets are moved over automatically the first time you open them
- [Import transactions](./transactions/importing.md) from Excel (.xlsx) files
- Leave tagged transactions out of reports, lists and rules with a new "has none of tags" [filter](./transactions/filters.md)
- Native mobile apps (beta): open bank files and budget exports straight from Files or Mail
- Experimental: lock the iOS and Android apps with Face ID, a fingerprint or your device passcode
- Experimental: goal templates now use [budget automations](./experimental/budget-automation.md) by default. Templates written in category notes are [moved over automatically](./experimental/budget-automation.md#automatic-migration) when you open your budget

:::warning Update all your devices before changing your encryption key

This only affects budgets that use [end-to-end encryption](./getting-started/sync.md#end-to-end-encryption).

Encryption keys generated in this release protect your password more strongly, but Actual 26.12.0 and older can't open a budget that uses one. Before you turn on encryption or generate a new key, update Actual on all your devices, along with any scripts that use the API or CLI. Your other devices will need to download the budget again after the key changes.

Existing keys keep working, so you don't need to do anything right away. Starting with 27.2.0, Actual will show a warning asking you to generate a new key if yours is an old one.

:::

**Docker Tag: 27.1.0**

<!-- release-notes:auto-generated -->

#### Features

- [#9923](https://github.com/actualbudget/actual/pull/9923) Make the redesigned sidebar and account groups the default, and remove the classic sidebar — thanks @matt-fidd
- [#9976](https://github.com/actualbudget/actual/pull/9976) Add a setup page for new budgets to choose the name, budget type, number and date formats, and sync options before the budget is created — thanks @MikesGlitch
- [#9796](https://github.com/actualbudget/actual/pull/9796) Open bank files and budget exports in the iPhone, iPad and Android apps straight from Files or Mail — thanks @MatissJanis
- [#9873](https://github.com/actualbudget/actual/pull/9873) Promote the Monte Carlo Analysis report to a stable feature — thanks @MikesGlitch
- [#10108](https://github.com/actualbudget/actual/pull/10108) Use the calculator keypad for entering amounts on mobile, no longer an experimental feature — thanks @MatissJanis
- [#9977](https://github.com/actualbudget/actual/pull/9977) Release the Sankey Report — thanks @youngcw

#### Enhancements

- [#9766](https://github.com/actualbudget/actual/pull/9766) Filter transactions and reports by account group. — thanks @matt-fidd
- [#9623](https://github.com/actualbudget/actual/pull/9623) Add an experimental app lock to the iOS and Android apps that asks for Face ID, a fingerprint or the device passcode — thanks @MatissJanis
- [#10031](https://github.com/actualbudget/actual/pull/10031) Add a "has none of tags" filter to leave tagged transactions out of reports, lists and rules — thanks @GHyman83
- [#9847](https://github.com/actualbudget/actual/pull/9847) Add account groups to the mobile accounts page in the experimental redesigned sidebar — thanks @matt-fidd
- [#9862](https://github.com/actualbudget/actual/pull/9862) Add API methods to read and set a category's budget automations and end of month cleanup — thanks @matt-fidd
- [#9834](https://github.com/actualbudget/actual/pull/9834) Only ask to unlock the iOS and Android apps again after they have been in the background for more than two minutes — thanks @MatissJanis
- [#9879](https://github.com/actualbudget/actual/pull/9879) Make budget automations the default for goal templates and move templates written in category notes over automatically — thanks @matt-fidd
- [#9274](https://github.com/actualbudget/actual/pull/9274) Make the web app faster with new browser storage for budgets; existing budgets are migrated automatically the first time they are opened — thanks @MikesGlitch
- [#9782](https://github.com/actualbudget/actual/pull/9782) Keep bar and line chart cards readable at small sizes by hiding the horizontal axis when there is no room for it — thanks @UnderKoen
- [#9861](https://github.com/actualbudget/actual/pull/9861) Add CLI commands for budget automations, end of month cleanup and applying a category template — thanks @matt-fidd
- [#9805](https://github.com/actualbudget/actual/pull/9805) Allow clicking the days from the previous and next month in the date picker. — thanks @matt-fidd
- [#9661](https://github.com/actualbudget/actual/pull/9661) Improve transaction scrolling by checking whether a note is truncated only when its tooltip is about to open. — thanks @lfrb
- [#9813](https://github.com/actualbudget/actual/pull/9813) Let the desktop app trust a server's self-signed certificate after checking its fingerprint — thanks @MatissJanis
- [#9996](https://github.com/actualbudget/actual/pull/9996) Show the welcome screen when the desktop app is opened for the first time, instead of the server setup page — thanks @MikesGlitch
- [#9705](https://github.com/actualbudget/actual/pull/9705) Use the month picker when changing the start or end month of a budget formula — thanks @UnderKoen
- [#9492](https://github.com/actualbudget/actual/pull/9492) Add budget autofill menu to category groups — thanks @wfg
- [#9651](https://github.com/actualbudget/actual/pull/9651) Improve the edit field modal (apply button, some styling, bug fixes) — thanks @UnderKoen
- [#9884](https://github.com/actualbudget/actual/pull/9884) Improve Android keypad and swipe feedback while preserving feedback when reversing a swipe — thanks @jfdoming
- [#9702](https://github.com/actualbudget/actual/pull/9702) Enable Banking: extract counterparty payee for ING Italy from remittance information — thanks @gedhi
- [#9726](https://github.com/actualbudget/actual/pull/9726) Give inputs the same border color as buttons, and stop disabled inputs fading out on iOS — thanks @matt-fidd
- [#9721](https://github.com/actualbudget/actual/pull/9721) Enter amounts cents-first in the experimental mobile calculator: type 123 for 1.23 — thanks @MatissJanis
- [#9747](https://github.com/actualbudget/actual/pull/9747) Use the experimental mobile calculator when covering overspending, holding for next month and entering starting balances — thanks @MatissJanis
- [#9856](https://github.com/actualbudget/actual/pull/9856) Use the experimental mobile calculator for amounts in rules and budget automations — thanks @MatissJanis
- [#9732](https://github.com/actualbudget/actual/pull/9732) Use the experimental mobile calculator for schedule amounts and budget transfers — thanks @MatissJanis
- [#9986](https://github.com/actualbudget/actual/pull/9986) Reinstate app shortcuts (press-and-hold) for the native mobile apps — thanks @jfdoming
- [#9636](https://github.com/actualbudget/actual/pull/9636) Add a month picker to the month date filter while still allowing the month to be typed — thanks @DanShinde
- [#9894](https://github.com/actualbudget/actual/pull/9894) Move the desktop app's "Load backup" option from the sidebar to the Data section of the settings — thanks @MikesGlitch
- [#9811](https://github.com/actualbudget/actual/pull/9811) Show a warning when the server password is still protected the way older versions did — thanks @MatissJanis
- [#9727](https://github.com/actualbudget/actual/pull/9727) Make totals easier to tell apart from account balances and menu names from their icons in the redesigned sidebar, and add space after open account sections — thanks @moshiur-hridoy
- [#9964](https://github.com/actualbudget/actual/pull/9964) Show "Done" instead of "Lock transactions" when there is nothing left to lock after reconciling an account — thanks @benjaminguichard75
- [#9848](https://github.com/actualbudget/actual/pull/9848) Redesign the mobile accounts page with full-width rows — thanks @matt-fidd
- [#9236](https://github.com/actualbudget/actual/pull/9236) Adds `REGEXEXTRACT`, `REGEXMATCH` and `REGEXREPLACE` formulas to the formula library. — thanks @UnderKoen
- [#10007](https://github.com/actualbudget/actual/pull/10007) Allow renaming the Balance Forecast report from its page header — thanks @PythonGermany
- [#9160](https://github.com/actualbudget/actual/pull/9160) Show income, spending, and net totals when hovering an account in the Sankey report — thanks @adrianiannantuono
- [#9160](https://github.com/actualbudget/actual/pull/9160) Click an amount in the Sankey report to see the transactions behind it — thanks @adrianiannantuono
- [#9936](https://github.com/actualbudget/actual/pull/9936) Improve Sankey grouping threshold, update mobile view and fix several bugs — thanks @emiltb
- [#9798](https://github.com/actualbudget/actual/pull/9798) Make account groups easier to create and fill from the experimental new sidebar — thanks @matt-fidd
- [#9778](https://github.com/actualbudget/actual/pull/9778) Improve spacing, indentation, keyboard focus and theme colours in the experimental redesigned sidebar, and stop striking through closed accounts — thanks @matt-fidd
- [#9922](https://github.com/actualbudget/actual/pull/9922) Work out the secondary text colors of the experimental redesigned sidebar from a theme's own sidebar text and background colors — thanks @matt-fidd
- [#9858](https://github.com/actualbudget/actual/pull/9858) Allow sorting the schedules list by name, payee, account or next date by clicking the column headers — thanks @techbudfl
- [#9925](https://github.com/actualbudget/actual/pull/9925) Use the month picker in the spending analysis report — thanks @oakawol
- [#9792](https://github.com/actualbudget/actual/pull/9792) Strengthen the protection of end-to-end encryption passwords for newly generated keys — thanks @MatissJanis
- [#9914](https://github.com/actualbudget/actual/pull/9914) Add number size options to summary cards so they can match each other or use a fixed size. — thanks @MikesGlitch
- [#9676](https://github.com/actualbudget/actual/pull/9676) Make buttons, inputs, cards, modals and more text follow the base theme colors, and add a strong border color — thanks @matt-fidd
- [#9673](https://github.com/actualbudget/actual/pull/9673) Improve the contrast of status messages, menu labels, scheduled transactions and subdued text in all three themes — thanks @matt-fidd
- [#9717](https://github.com/actualbudget/actual/pull/9717) Add an info theme color, blue in the built-in themes, and use it for the bank sync banner and the info callouts in news entries — thanks @matt-fidd
- [#9671](https://github.com/actualbudget/actual/pull/9671) Add base theme colors for backgrounds, borders and text that the page, table and menu colors follow — thanks @matt-fidd
- [#9677](https://github.com/actualbudget/actual/pull/9677) Add success, warning and error theme colors that the notice, warning and error message colors are worked out from — thanks @matt-fidd
- [#9769](https://github.com/actualbudget/actual/pull/9769) Add right-click menus to the budgeted and balance cells in tracking budgets — thanks @UnderKoen
- [#9878](https://github.com/actualbudget/actual/pull/9878) Show a warning when a budget file has grown large enough that resetting sync would speed it up — thanks @MatissJanis
- [#9481](https://github.com/actualbudget/actual/pull/9481) Import transactions from Excel (.xlsx) files: the first sheet is read like a CSV file — thanks @Tokra110

#### Bugfixes

- [#9404](https://github.com/actualbudget/actual/pull/9404) Keep the reports overview from jumping while rearranging cards that shorten the layout — thanks @junaidkhan80121
- [#9789](https://github.com/actualbudget/actual/pull/9789) Fix password managers on Android saving the server password for "localhost" instead of the Actual app — thanks @mnil
- [#10066](https://github.com/actualbudget/actual/pull/10066) Send the Android app to the background when Back is pressed on the first page — thanks @NikolaKrtinic
- [#9790](https://github.com/actualbudget/actual/pull/9790) Fix the Android app not connecting to self-hosted servers that use a user-installed certificate authority — thanks @jullanggit
- [#10000](https://github.com/actualbudget/actual/pull/10000) Show balances in the balance forecast chart tooltip and forecast line names in privacy mode — thanks @PythonGermany
- [#10024](https://github.com/actualbudget/actual/pull/10024) Keep the bank sync progress message readable on narrower windows instead of hiding it behind the top bar buttons. — thanks @MatissJanis
- [#9779](https://github.com/actualbudget/actual/pull/9779) Fix the goal progress ring sitting too high beside category balances on mobile — thanks @mattm4444
- [#10016](https://github.com/actualbudget/actual/pull/10016) Explain why signing in with OpenID failed instead of showing an unknown error, and give slow OpenID providers more time to respond — thanks @MatissJanis
- [#9967](https://github.com/actualbudget/actual/pull/9967) Close the filter menu with one outside click even when a select inside it is open — thanks @oakawol
- [#9662](https://github.com/actualbudget/actual/pull/9662) Close the transaction date picker after selecting a date. — thanks @lfrb
- [#9735](https://github.com/actualbudget/actual/pull/9735) Align the header of custom report cards on the dashboard with the other cards and show their actual date range — thanks @kavinraj7305
- [#9756](https://github.com/actualbudget/actual/pull/9756) Fix dark theme colors: outline rule conditions and actions, restore the orange warning background, and make freshly synced account names readable on mobile — thanks @matt-fidd
- [#9635](https://github.com/actualbudget/actual/pull/9635) Fix deleting users failing when no one has logged in through OpenID yet — thanks @YasinzHyper
- [#9749](https://github.com/actualbudget/actual/pull/9749) Fix Enable Banking sync failing for banks that only share a shorter transaction history — thanks @MatissJanis
- [#9933](https://github.com/actualbudget/actual/pull/9933) Fix Enable Banking bank linking failing with a 504 error behind a reverse proxy when the bank login takes longer than the proxy timeout — thanks @vassalloandrea
- [#9875](https://github.com/actualbudget/actual/pull/9875) Make the "enforce OpenID" server setting block password logins, and always ask for the server password on the first OpenID login — thanks @MatissJanis
- [#9979](https://github.com/actualbudget/actual/pull/9979) Keep controls at the bottom of the Android app above the phone’s navigation buttons — thanks @jfdoming
- [#9903](https://github.com/actualbudget/actual/pull/9903) Fix OpenID sign-in in the Android app failing when Actual is also installed to the home screen, and not finishing on devices with an older system web view — thanks @MatissJanis
- [#9758](https://github.com/actualbudget/actual/pull/9758) Fix the API rejecting the last month of the budget — thanks @samjonath
- [#9820](https://github.com/actualbudget/actual/pull/9820) Fix API lookups by name and schedule renames for names that start with `# Release Notes
   or `:` — thanks @montjeffrey
- [#10021](https://github.com/actualbudget/actual/pull/10021) Fix GoCardless bank sync adding the same transaction twice when the bank sends it twice in one sync. — thanks @MatissJanis
- [#9478](https://github.com/actualbudget/actual/pull/9478) Fix CAMT.053 imports turning batch payments without per-item amounts into several zero-amount transactions — thanks @Xnadir
- [#9889](https://github.com/actualbudget/actual/pull/9889) Fix cleanup templates allocating more than the available amount to sink categories when rounding weighted shares — thanks @Doooo4love
- [#9869](https://github.com/actualbudget/actual/pull/9869) Fix filters, rules and schedules with a text condition whose value starts with `# Release Notes
   or `:` — thanks @montjeffrey
- [#9926](https://github.com/actualbudget/actual/pull/9926) Fix "contains" and "does not contain" filters treating `%` and `?` in the text as wildcards — thanks @montjeffrey
- [#9840](https://github.com/actualbudget/actual/pull/9840) Fix custom report graphs on the dashboard leaving an unused left margin when the tallest bar is over $10k — thanks @mia03ther
- [#10005](https://github.com/actualbudget/actual/pull/10005) Fix the demo budget failing to load in Safari — thanks @MatissJanis
- [#9777](https://github.com/actualbudget/actual/pull/9777) Use the most recent booked balance instead of an opening balance when Enable Banking does not report a closing available balance. — thanks @JuanfranL
- [#9901](https://github.com/actualbudget/actual/pull/9901) Fall back to `value_date` or `transaction_date` when Enable Banking returns a placeholder `1970-01-01` `booking_date`. — thanks @KristofersSondors
- [#9962](https://github.com/actualbudget/actual/pull/9962) Keep split rows visible while editing an existing transaction and avoid adding an extra zero-amount split when the amounts balance. — thanks @akysil
- [#10217](https://github.com/actualbudget/actual/pull/10217) Fix changes made just before closing the tab being lost in some browsers — thanks @MikesGlitch
- [#9768](https://github.com/actualbudget/actual/pull/9768) Keep the "Today" line on the Balance Forecast report when it falls on the edge of the chart — thanks @matt-fidd
- [#9806](https://github.com/actualbudget/actual/pull/9806) Fix live formula card queries showing an out of date range in the query editor — thanks @matt-fidd
- [#9748](https://github.com/actualbudget/actual/pull/9748) Fix the iPhone and iPad app not connecting to a server running on the same device over https — thanks @MatissJanis
- [#10028](https://github.com/actualbudget/actual/pull/10028) Fix the iOS app not connecting to a server after you trust its certificate — thanks @MatissJanis
- [#10057](https://github.com/actualbudget/actual/pull/10057) Fix the iPhone and iPad app not connecting to a sync server on the local network — thanks @Torch4084
- [#9784](https://github.com/actualbudget/actual/pull/9784) Remove the blurred status bar from the iOS home screen app. — thanks @davidkus
- [#10054](https://github.com/actualbudget/actual/pull/10054) Fix the server address field on iOS so it no longer capitalises or autocorrects the address, and no longer adds a second https:// prefix — thanks @Torch4084
- [#9695](https://github.com/actualbudget/actual/pull/9695) Fix swiping from the screen edge to go back in the iOS app, which did not work on most screens. — thanks @MatissJanis
- [#9648](https://github.com/actualbudget/actual/pull/9648) Fix "Last month" report range including the current month. — thanks @hoanle0126
- [#9640](https://github.com/actualbudget/actual/pull/9640) Fix "Lock transactions" doing nothing after reconciling an account with a split that does not add up — thanks @matt-fidd
- [#9877](https://github.com/actualbudget/actual/pull/9877) Fix buttons at the top of the mobile app being covered on the iPhone Duo, and notifications sitting too high above the bottom navigation bar — thanks @MatissJanis
- [#9951](https://github.com/actualbudget/actual/pull/9951) Fix the iOS app not connecting after trusting a server's self-signed certificate — thanks @MatissJanis
- [#9844](https://github.com/actualbudget/actual/pull/9844) Stop Monte Carlo runs failing when income covers the year's spending and contributions to the penny — thanks @MikesGlitch
- [#9886](https://github.com/actualbudget/actual/pull/9886) Fix the 6 and 12 month average budget actions resolving before the averaged budgets were written — thanks @Doooo4love
- [#9225](https://github.com/actualbudget/actual/pull/9225) Fix monthly schedules on the 29th, 30th, or 31st to use the last day of shorter months, including schedules limited to a number of occurrences; yearly schedules that fall on February 29 now use February 28 in non-leap years instead of skipping those years — thanks @flafleur
- [#9655](https://github.com/actualbudget/actual/pull/9655) Fix tabs getting stuck on the loading screen when several tabs start at the same time, such as after an update — thanks @MikesGlitch
- [#9983](https://github.com/actualbudget/actual/pull/9983) Keep the budget month arrows and server connection form visible on narrow phone screens — thanks @jfdoming
- [#9888](https://github.com/actualbudget/actual/pull/9888) Fix transaction search with a negative amount (e.g. "-35") never matching any transactions — thanks @Doooo4love
- [#9710](https://github.com/actualbudget/actual/pull/9710) Fix the selected role not being saved when adding a user in the user directory — thanks @m-ers
- [#9451](https://github.com/actualbudget/actual/pull/9451) Fix importing an investment account OFX/QFX file that contains a single cash transaction — thanks @Xnadir
- [#9698](https://github.com/actualbudget/actual/pull/9698) Fix Tab saving a different payee, category or account than the one highlighted with the arrow keys — thanks @montjeffrey
- [#9881](https://github.com/actualbudget/actual/pull/9881) Show the app as "Actual" with its Add Transaction, Accounts and Reports shortcuts when installed as a web app — thanks @tabedzki
- [#9452](https://github.com/actualbudget/actual/pull/9452) Fix QIF import failing on files with Windows line endings and blank lines between transactions — thanks @Xnadir
- [#9645](https://github.com/actualbudget/actual/pull/9645) Don't mark an account as reconciled when exiting an unbalanced reconciliation — thanks @RomajiQuadhash
- [#9694](https://github.com/actualbudget/actual/pull/9694) Fix the app staying offline on servers with a self-signed certificate until the browser's website data was cleared — thanks @MatissJanis
- [#9764](https://github.com/actualbudget/actual/pull/9764) Fix links in account notes not opening from the redesigned sidebar, tooltips staying open on touch screens, and the account list being squeezed out on short screens — thanks @matt-fidd
- [#9895](https://github.com/actualbudget/actual/pull/9895) Fix local budgets showing a generic sync error instead of the prompt to register them with the server — thanks @MikesGlitch
- [#9807](https://github.com/actualbudget/actual/pull/9807) Fix some report pages loading forever when opened without a saved widget — thanks @matt-fidd
- [#9945](https://github.com/actualbudget/actual/pull/9945) Fix percentage splits from rules leaving a cent unassigned when the percentages add up to 100% — thanks @davidcelekli
- [#9982](https://github.com/actualbudget/actual/pull/9982) Use outstanding debt instead of available credit for Norwegian SAS EuroBonus Mastercard balances imported through Enable Banking. — thanks @MidunP
- [#9852](https://github.com/actualbudget/actual/pull/9852) Fix schedule templates budgeting nothing in a bill's due month when an earlier payment is linked to the schedule — thanks @matt-fidd
- [#9927](https://github.com/actualbudget/actual/pull/9927) Fix linking a new SimpleFIN account also re-syncing every account that was already linked — thanks @samjonath
- [#9818](https://github.com/actualbudget/actual/pull/9818) Fix the account register showing no transactions when sorted oldest first with reconciled transactions hidden — thanks @matt-fidd
- [#9565](https://github.com/actualbudget/actual/pull/9565) Fix Distribute in split transactions freezing when the split amounts cancel out, and dropping amounts on new transactions. — thanks @LostNSeeker
- [#10029](https://github.com/actualbudget/actual/pull/10029) Fix the uncategorized transactions count and account balances not updating until the page is refreshed after another tab with the same budget was closed — thanks @MatissJanis
- [#9909](https://github.com/actualbudget/actual/pull/9909) Fix Escape so it closes the dialog when the browser blocks access to a budget. — thanks @StephenBrown2
- [#9808](https://github.com/actualbudget/actual/pull/9808) Fix Escape in the colour picker discarding the new tag being added — thanks @matt-fidd
- [#9826](https://github.com/actualbudget/actual/pull/9826) Explain why a budget cannot be opened or deleted when the browser blocks its storage — thanks @MikesGlitch
- [#9638](https://github.com/actualbudget/actual/pull/9638) Fix linking ING Direct Italy accounts through GoCardless — thanks @ArvinSaini
- [#9745](https://github.com/actualbudget/actual/pull/9745) Keep waiting for slow GoCardless bank linking instead of timing out after 10 minutes, and show a notice when it is taking longer than expected — thanks @jamestract
- [#9793](https://github.com/actualbudget/actual/pull/9793) Fix the iOS and Android apps not connecting to a server that uses a self-signed certificate — thanks @MatissJanis
- [#9896](https://github.com/actualbudget/actual/pull/9896) Mobile calculator: fix the decimal key, allow editing in the middle of an amount, keep expenses negative when typing a minus sign, and press the nearest key when a tap lands between keys. — thanks @MatissJanis
- [#9770](https://github.com/actualbudget/actual/pull/9770) Fix the experimental mobile calculator saving a budget amount that was not applied, and make it follow your number format. — thanks @MatissJanis
- [#9984](https://github.com/actualbudget/actual/pull/9984) Keep summary amounts, table totals and the Balance Forecast title visible on mobile — thanks @jfdoming
- [#9985](https://github.com/actualbudget/actual/pull/9985) Keep the mobile layout in portrait on wide phones and tablets while allowing the desktop layout in landscape — thanks @jfdoming
- [#9993](https://github.com/actualbudget/actual/pull/9993) Make the new transaction keyboard shortcut follow the active keyboard layout. — thanks @montjeffrey
- [#9656](https://github.com/actualbudget/actual/pull/9656) Let `ACTUAL_OPENID_SERVER_HOSTNAME` change the OpenID redirect URL after OpenID was set up from the UI — thanks @YasinzHyper
- [#9911](https://github.com/actualbudget/actual/pull/9911) Keep separate bank purchases from merging after importing an overlapping transaction file — thanks @JohnDReynolds
- [#9857](https://github.com/actualbudget/actual/pull/9857) Stop the sync server from accepting a new budget file whose ID matches an existing one apart from letter case — thanks @MatissJanis
- [#9963](https://github.com/actualbudget/actual/pull/9963) Show deleted categories in the report filter editor so you can remove them and clear the warning. — thanks @arjunharshana
- [#9991](https://github.com/actualbudget/actual/pull/9991) Make Sankey account percentages match the displayed amounts and show income without a payee under "(No payee)" — thanks @emiltb
- [#9421](https://github.com/actualbudget/actual/pull/9421) Show missed and due scheduled transactions for daily (or similarly short-period) schedules using `is approx` dates — a transaction posted for the previous occurrence no longer hides the current one — thanks @Yahiro025
- [#9688](https://github.com/actualbudget/actual/pull/9688) Ask for location permission only once in the mobile apps — thanks @MatissJanis
- [#9892](https://github.com/actualbudget/actual/pull/9892) Sort upcoming schedules by the selected date direction while keeping them above posted transactions. — thanks @RIYA1001
- [#9836](https://github.com/actualbudget/actual/pull/9836) Fix note and tag filters so a split's parent note applies to its lines. Restores the filtered balance and custom report totals for tagged splits. — thanks @MidnightEmoClub
- [#9821](https://github.com/actualbudget/actual/pull/9821) Fix the User Directory crashing when filtering users that have no display name or role. — thanks @mia03ther
- [#9897](https://github.com/actualbudget/actual/pull/9897) Stop OpenID login from returning to the server on a different port, or over an unencrypted connection when the server uses an encrypted one — thanks @MatissJanis
- [#10034](https://github.com/actualbudget/actual/pull/10034) Preserve “Income for next month” when importing a YNAB4 budget — thanks @nate-ooley

#### Maintenance

- [#10012](https://github.com/actualbudget/actual/pull/10012) Convert the sync server config loader to TypeScript — thanks @sv1ffff
- [#10119](https://github.com/actualbudget/actual/pull/10119) Migrate `packages/sync-server/src/app-admin.test.js` to TypeScript. — thanks @Krrish1411
- [#10126](https://github.com/actualbudget/actual/pull/10126) Migrate `packages/sync-server/src/app-account.js` to TypeScript. — thanks @Krrish1411
- [#9797](https://github.com/actualbudget/actual/pull/9797) Automatically check that the Android app starts up before changes are merged — thanks @MatissJanis
- [#9743](https://github.com/actualbudget/actual/pull/9743) Change Android app name to be shorter — thanks @jfdoming
- [#9715](https://github.com/actualbudget/actual/pull/9715) Publish Android test builds to closed testing — thanks @jfdoming
- [#9704](https://github.com/actualbudget/actual/pull/9704) Automate Android uploads to Google Play — thanks @jfdoming
- [#9713](https://github.com/actualbudget/actual/pull/9713) Automate Google Play listing updates — thanks @jfdoming
- [#10100](https://github.com/actualbudget/actual/pull/10100) Attach SBOMs to the published Docker images — thanks @sweepies
- [#9733](https://github.com/actualbudget/actual/pull/9733) Automatically close inactive pull requests that have failing checks or requested changes — thanks @MatissJanis
- [#10085](https://github.com/actualbudget/actual/pull/10085) Bump various dependencies — thanks @jfdoming
- [#9720](https://github.com/actualbudget/actual/pull/9720) Update Yarn to the latest version — thanks @MatissJanis
- [#9773](https://github.com/actualbudget/actual/pull/9773) Combine the app store publishing workflows into a single workflow — thanks @MatissJanis
- [#9957](https://github.com/actualbudget/actual/pull/9957) Show how a pull request changes the size of each app build (web, desktop, mobile) instead of individual packages. — thanks @MatissJanis
- [#9729](https://github.com/actualbudget/actual/pull/9729) Add Cottage to the Additional Installation Options list — thanks @FoggyMtnDrifter
- [#9760](https://github.com/actualbudget/actual/pull/9760) Count every review and issue event when calculating contributor points, not just the first 30 — thanks @matt-fidd
- [#9965](https://github.com/actualbudget/actual/pull/9965) Add Aktual Android/Desktop app under Community Projects — thanks @jonapoul
- [#9667](https://github.com/actualbudget/actual/pull/9667) Document how to share a budget file with other users on a multi-user server — thanks @Raktim94
- [#9759](https://github.com/actualbudget/actual/pull/9759) Skip the PR description check on pull requests opened before the current template — thanks @matt-fidd
- [#9817](https://github.com/actualbudget/actual/pull/9817) Only label pull requests as containing database migrations when they actually change one — thanks @MatissJanis
- [#9774](https://github.com/actualbudget/actual/pull/9774) Fix database query types that did not match the columns being selected — thanks @UnderKoen
- [#9804](https://github.com/actualbudget/actual/pull/9804) Fix the flaky onboarding screenshot test in the desktop app — thanks @matt-fidd
- [#9690](https://github.com/actualbudget/actual/pull/9690) Fix a flaky end-to-end test for the automatic budget range — thanks @m-ers
- [#9871](https://github.com/actualbudget/actual/pull/9871) Fix flaky end-to-end tests for transaction edits syncing between tabs — thanks @MikesGlitch
- [#9987](https://github.com/actualbudget/actual/pull/9987) Fix the type check randomly failing with "is not a module" errors — thanks @YasinzHyper
- [#10088](https://github.com/actualbudget/actual/pull/10088) Fix contributor guidance that contradicted itself or pointed at deleted code — thanks @MatissJanis
- [#9832](https://github.com/actualbudget/actual/pull/9832) Fix nightly iOS and Mac App Store test builds failing after a release — thanks @MatissJanis
- [#9663](https://github.com/actualbudget/actual/pull/9663) Fix the nightly theme catalog scan failing to start — thanks @matt-fidd
- [#9908](https://github.com/actualbudget/actual/pull/9908) Stabilize schedule tests that select a recurring day. — thanks @StephenBrown2
- [#10052](https://github.com/actualbudget/actual/pull/10052) Tidy up the automation that updates screenshots on pull requests — thanks @MatissJanis
- [#10071](https://github.com/actualbudget/actual/pull/10071) Correct the version comment for `google-github-actions/auth` in the Google Play publishing workflow. — thanks @jfdoming
- [#9693](https://github.com/actualbudget/actual/pull/9693) Make the release notes generation script safer — thanks @MatissJanis
- [#9771](https://github.com/actualbudget/actual/pull/9771) Fix publishing the iOS App Store listing — thanks @MatissJanis
- [#10064](https://github.com/actualbudget/actual/pull/10064) Clarify in the contributing guide that you don't need to ask to be assigned to an issue: just open a PR. — thanks @MatissJanis
- [#9678](https://github.com/actualbudget/actual/pull/9678) Speed up CI by caching only build output between runs — thanks @matt-fidd
- [#10105](https://github.com/actualbudget/actual/pull/10105) Convert the sync server accounts password to TypeScript — thanks @KevinMalm
- [#9709](https://github.com/actualbudget/actual/pull/9709) Migrate the sync-server admin endpoints to TypeScript — thanks @m-ers
- [#9703](https://github.com/actualbudget/actual/pull/9703) Migrate the sync-server Pluggy.ai endpoints to TypeScript — thanks @m-ers
- [#9647](https://github.com/actualbudget/actual/pull/9647) Migrate the sync-server secrets endpoints to TypeScript — thanks @YasinzHyper
- [#9707](https://github.com/actualbudget/actual/pull/9707) Migrate the sync-server SimpleFIN endpoints to TypeScript — thanks @m-ers
- [#9686](https://github.com/actualbudget/actual/pull/9686) Migrate the sync-server command-line entry point to TypeScript — thanks @m-ers
- [#9701](https://github.com/actualbudget/actual/pull/9701) Migrate the sync-server plugin CORS proxy to TypeScript — thanks @YasinzHyper
- [#9712](https://github.com/actualbudget/actual/pull/9712) Migrate the sync-server files service tests to TypeScript — thanks @m-ers
- [#9683](https://github.com/actualbudget/actual/pull/9683) Migrate the sync-server database migrations to TypeScript — thanks @m-ers
- [#9691](https://github.com/actualbudget/actual/pull/9691) Migrate the sync-server Pluggy.ai service to TypeScript — thanks @m-ers
- [#9652](https://github.com/actualbudget/actual/pull/9652) Migrate the sync-server migration, password and OpenID scripts to TypeScript — thanks @m-ers
- [#9685](https://github.com/actualbudget/actual/pull/9685) Migrate the sync-server secrets service to TypeScript — thanks @m-ers
- [#9711](https://github.com/actualbudget/actual/pull/9711) Migrate the sync-server secrets tests to TypeScript — thanks @m-ers
- [#9653](https://github.com/actualbudget/actual/pull/9653) Migrate the sync-server message sync module to TypeScript — thanks @m-ers
- [#9714](https://github.com/actualbudget/actual/pull/9714) Migrate the sync-server test setup and SimpleFIN tests to TypeScript — thanks @m-ers
- [#9684](https://github.com/actualbudget/actual/pull/9684) Migrate the sync-server password and config loader tests to TypeScript — thanks @m-ers
- [#9872](https://github.com/actualbudget/actual/pull/9872) Add end-to-end and screenshot tests for the Monte Carlo report and make it load saved plans from other app versions safely — thanks @MikesGlitch
- [#9855](https://github.com/actualbudget/actual/pull/9855) Move the desktop app check into the shared platform module — thanks @MatissJanis
- [#9722](https://github.com/actualbudget/actual/pull/9722) Add Nife as an additional installation option in the installation docs — thanks @nida
- [#9799](https://github.com/actualbudget/actual/pull/9799) Show the Netlify preview builds as GitHub deployments on pull requests — thanks @UnderKoen
- [#9719](https://github.com/actualbudget/actual/pull/9719) Delete lage cache entries older than 14 days when installing dependencies — thanks @MatissJanis
- [#9800](https://github.com/actualbudget/actual/pull/9800) Add Android downloads alongside desktop installers in GitHub releases — thanks @jfdoming
- [#10014](https://github.com/actualbudget/actual/pull/10014) Redesign the website download page to lead with the download for the visitor's computer — thanks @MikesGlitch
- [#9904](https://github.com/actualbudget/actual/pull/9904) Remove the checklist from the pull request template — thanks @MatissJanis
- [#10020](https://github.com/actualbudget/actual/pull/10020) Remove the balance history chart shown when hovering over account names in the sidebar. — thanks @MatissJanis
- [#9833](https://github.com/actualbudget/actual/pull/9833) Replace outdated development tools with maintained alternatives — thanks @MatissJanis
- [#10050](https://github.com/actualbudget/actual/pull/10050) Restyle the website with the app's colours and font, including a new dark theme — thanks @MikesGlitch
- [#9757](https://github.com/actualbudget/actual/pull/9757) Retry the dependency install in CI when a package download fails — thanks @matt-fidd
- [#9672](https://github.com/actualbudget/actual/pull/9672) Shorten the agent skill descriptions for committing and proving changes — thanks @MatissJanis
- [#9970](https://github.com/actualbudget/actual/pull/9970) Stop the store publishing and stale pull request workflows from running automatically on forks — thanks @MatissJanis
- [#9990](https://github.com/actualbudget/actual/pull/9990) Make the automated Android app checks more reliable by downloading build dependencies from a mirror — thanks @MatissJanis
- [#9754](https://github.com/actualbudget/actual/pull/9754) Make the mobile app build more reliable — thanks @MatissJanis
- [#9669](https://github.com/actualbudget/actual/pull/9669) Add a feedback link to the experimental browser storage engine setting — thanks @MikesGlitch
- [#9948](https://github.com/actualbudget/actual/pull/9948) Make the desktop-client style, markdown, rule, schedule, and version helpers strict TypeScript — thanks @brzzdev
- [#10123](https://github.com/actualbudget/actual/pull/10123) Make the account and payee name display and the server error screen strict TypeScript — thanks @Hermit210
- [#9885](https://github.com/actualbudget/actual/pull/9885) Make the loot-core AQL query runner, migration CLI, Electron encryption helpers and async storage mock pass the strict TypeScript check — thanks @YasinzHyper
- [#10093](https://github.com/actualbudget/actual/pull/10093) Make the loot-core client connection, Node file system and desktop app preference storage strict — thanks @YasinzHyper
- [#10027](https://github.com/actualbudget/actual/pull/10027) Make the loot-core server connection and sync encoder strict — thanks @YasinzHyper
- [#10096](https://github.com/actualbudget/actual/pull/10096) Make the loot-core CSV export pass the strict TypeScript check — thanks @AkosKappel
- [#10074](https://github.com/actualbudget/actual/pull/10074) Make the loot-core encryption keys and sync reset strict — thanks @YasinzHyper
- [#9752](https://github.com/actualbudget/actual/pull/9752) Make the loot-core file path helpers, budget import entry point and query benchmark script pass the strict TypeScript check — thanks @YasinzHyper
- [#9801](https://github.com/actualbudget/actual/pull/9801) Make the spreadsheet dependency graph, QIF parser and sync test message helper pass the strict TypeScript check — thanks @YasinzHyper
- [#10061](https://github.com/actualbudget/actual/pull/10061) Make the loot-core id mappings, sync parent id migration and AQL view builder strict — thanks @YasinzHyper
- [#9898](https://github.com/actualbudget/actual/pull/9898) Make the loot-core rule indexer and snapshot test helpers strict TypeScript — thanks @YasinzHyper
- [#9725](https://github.com/actualbudget/actual/pull/9725) Make four small loot-core server utility files pass the strict TypeScript check — thanks @YasinzHyper
- [#10127](https://github.com/actualbudget/actual/pull/10127) Make the loot-core mock sync server and the database, AQL and split transaction tests strict — thanks @YasinzHyper
- [#9843](https://github.com/actualbudget/actual/pull/9843) Make the loot-core sync server mock and five tests pass the strict TypeScript check — thanks @YasinzHyper
- [#9868](https://github.com/actualbudget/actual/pull/9868) Make the loot-core database update, sync repair and Actual file importer pass the strict TypeScript check — thanks @YasinzHyper
- [#9916](https://github.com/actualbudget/actual/pull/9916) Make the loot-core web async storage, spreadsheet test and sync migration test strict — thanks @YasinzHyper
- [#10128](https://github.com/actualbudget/actual/pull/10128) Enable strict TypeScript checks for custom report chart labels — thanks @paramouxt
- [#10067](https://github.com/actualbudget/actual/pull/10067) Make the budget month contexts, budget page header and tracking budget summary totals pass the strict TypeScript check — thanks @TimSorrow
- [#9950](https://github.com/actualbudget/actual/pull/9950) Make the `useOnVisible` tests and the focus, platform request, schedule edit, sheet name, single active edit form, and transaction filter hooks pass the strict TypeScript check — thanks @brzzdev
- [#9949](https://github.com/actualbudget/actual/pull/9949) Make the desktop-client live and paged query modules and their tests pass the strict TypeScript check — thanks @brzzdev
- [#9674](https://github.com/actualbudget/actual/pull/9674) Add a generated reference page listing every theme variable — thanks @matt-fidd
- [#10083](https://github.com/actualbudget/actual/pull/10083) Update Node.js in the Docker images and leave out package managers and build tools the server does not use — thanks @MikesGlitch
- [#9692](https://github.com/actualbudget/actual/pull/9692) Upgrade the code linting and formatting tools to their latest versions — thanks @MatissJanis
- [#10092](https://github.com/actualbudget/actual/pull/10092) Fix the transaction table test for zero-amount transactions — thanks @nihar777

## 26.12.0

Release date: 2026-12-01

This release makes Enable Banking and Akahu bank sync available to everyone, adds API keys for individual budgets, and lets you budget up to five years ahead, as well as numerous other fixes.

- [Enable Banking](./advanced/bank-sync/enable-banking.md) (European banks) and [Akahu](./advanced/bank-sync/akahu.md) (New Zealand banks) bank sync are now available to everyone, with no experimental feature to turn on
- Create and revoke [API keys](./api/index.md#api-keys) for individual budgets from Security settings, so scripts can use a key you can revoke on its own
- Budget up to 5 years ahead
- [Filter](./transactions/filters.md) dates and amounts with a new "is between" option
- Use a quarterly interval in [custom reports](./reports/custom-reports.md)
- Manage [tags](./transactions/tags.md) on mobile with a new Tags page
- Themes now have an [accent color](./custom-themes.md#changing-the-accent-color) that drives buttons, links and selected rows
- Experimental: compare up to four [balance forecast](./experimental/balance-forecast-report.md) lines, add one-off withdrawals to the [Monte Carlo report](./reports/monte-carlo-analysis.md), and see [goal progress](./experimental/budget-automation.md) as a ring beside category balances
- Experimental: a [new browser storage engine](./troubleshooting/browser-storage.md) that keeps budget files in the browser's private file system (OPFS). It should be faster and use less memory than the current one
- Native mobile apps: we're looking to publish Actual as official native iOS and Android apps, and we need testers who want early access and can report back issues. On iOS, [join the beta on TestFlight](https://testflight.apple.com/join/Sk6BEyBQ). On Android, please join the [actualbudget-nightly Google group](https://groups.google.com/g/actualbudget-nightly) and then you'll be able to install it [from Google Play](https://play.google.com/store/apps/details?id=org.actualbudget) (it might take a few minutes to show up if you just joined). We need at least 12 Android testers to release! Please note that the test versions of these apps track the `nightly` release, not the latest stable release

**Docker Tag: 26.12.0**

<!-- release-notes:auto-generated -->

#### Features

- [#9559](https://github.com/actualbudget/actual/pull/9559) Add the Amethyst theme to the custom theme catalog — thanks @geogabrielp
- [#9347](https://github.com/actualbudget/actual/pull/9347) Add a Quarterly interval to custom reports — thanks @kareemhalabi
- [#9547](https://github.com/actualbudget/actual/pull/9547) Add the Tokyo Night theme to the custom theme catalog — thanks @williamcorsel
- [#9343](https://github.com/actualbudget/actual/pull/9343) Add server support for creating and revoking API keys for individual budgets — thanks @jfdoming
- [#9345](https://github.com/actualbudget/actual/pull/9345) Create and revoke API keys for individual budgets from Security settings — thanks @jfdoming
- [#9344](https://github.com/actualbudget/actual/pull/9344) Allow scripts to download and update selected budgets using a separately revocable API key — thanks @jfdoming
- [#8878](https://github.com/actualbudget/actual/pull/8878) Add an "is between" option to date and amount filters. The filter is inclusive for both start and end values. — thanks @DavidGrinberg
- [#9432](https://github.com/actualbudget/actual/pull/9432) Add one-off withdrawals to the Monte Carlo report so a lump sum such as a house deposit or pension tax-free cash can be taken at an age — thanks @MikesGlitch
- [#9426](https://github.com/actualbudget/actual/pull/9426) Make Akahu bank sync (New Zealand banks) available to everyone without enabling an experimental feature — thanks @MatissJanis
- [#9620](https://github.com/actualbudget/actual/pull/9620) Enable Banking bank sync for European banks is now available to everyone — thanks @MatissJanis

#### Enhancements

- [#9509](https://github.com/actualbudget/actual/pull/9509) Add a mobile Tags page for adding, editing, filtering and deleting tags — thanks @matt-fidd
- [#9382](https://github.com/actualbudget/actual/pull/9382) Add haptic feedback to the keypad, swipe actions and pull to refresh in the iOS and Android apps — thanks @MatissJanis
- [#9271](https://github.com/actualbudget/actual/pull/9271) Add a hidden setting to try the new browser storage engine, and move the API's browser build to it so pages using it no longer need cross-origin isolation headers — thanks @MikesGlitch
- [#9260](https://github.com/actualbudget/actual/pull/9260) Add `applyCategoryTemplate` and `getCategoryTemplateAmount` to the API to budget a category from its templates — thanks @nowak-mariusz
- [#8981](https://github.com/actualbudget/actual/pull/8981) Add support for managing dashboard pages and widgets through `@actual-app/api`. — thanks @andycarlberg
- [#9485](https://github.com/actualbudget/actual/pull/9485) Allow API keys to sync SimpleFIN and Pluggy accounts using credentials configured for the budget — thanks @jfdoming
- [#9486](https://github.com/actualbudget/actual/pull/9486) Add an option to allow API keys to sync shared bank connections — thanks @jfdoming
- [#9293](https://github.com/actualbudget/actual/pull/9293) Automatically extend budget planning beyond 12 months, up to 5 years ahead, in Envelope and Tracking modes. — thanks @x-rous
- [#9405](https://github.com/actualbudget/actual/pull/9405) Add an "Average of previous weeks" budget automation — thanks @tim-smart
- [#9208](https://github.com/actualbudget/actual/pull/9208) Show the largest scheduled inflows and outflows behind a balance forecast, with links to review and edit each schedule. — thanks @samaluk
- [#9207](https://github.com/actualbudget/actual/pull/9207) Add balance forecasts that start today, keep saved ranges moving forward, and label today or the current month on the chart. — thanks @samaluk
- [#9517](https://github.com/actualbudget/actual/pull/9517) Make stacked dialogs faster by only blurring the background of the top dialog — thanks @RandomSpaceship
- [#9297](https://github.com/actualbudget/actual/pull/9297) Show a small ring beside the balance of categories whose goal is not yet funded, which fills as the goal is funded, and stop coloring envelope income categories by goals left from a tracking budget — thanks @mattm4444
- [#9197](https://github.com/actualbudget/actual/pull/9197) Show the horizontal axis labels on bar and line chart cards in the reports dashboard — thanks @RandomSpaceship
- [#9209](https://github.com/actualbudget/actual/pull/9209) Compare up to four named balance forecast lines with separate account and transaction filters, and save them to your dashboard — thanks @samaluk
- [#9218](https://github.com/actualbudget/actual/pull/9218) Move the actions on the payees, tags, rules and schedules pages into a toolbar above the list and give those pages and bank sync a consistent layout — thanks @matt-fidd
- [#9438](https://github.com/actualbudget/actual/pull/9438) Allow mobile users to copy/paste into the transaction amount field. — thanks @rjinnette
- [#9604](https://github.com/actualbudget/actual/pull/9604) Mobile: menus and dialogs now glide into place when the on-screen keyboard opens or closes, and no longer slide under the status bar at the top of the screen. — thanks @MatissJanis
- [#9459](https://github.com/actualbudget/actual/pull/9459) implemented better payee name and bank transfer info parsing for Fineco bank — thanks @guglicap
- [#9383](https://github.com/actualbudget/actual/pull/9383) Mobile apps: stop registering the web update mechanism, and hide the "new version available" notice and the self-hosting setup hint, since updates and setup work differently there — thanks @MatissJanis
- [#9304](https://github.com/actualbudget/actual/pull/9304) Show a category's goal as soon as you save its budget automations, without changing the budgeted amount — thanks @mattm4444
- [#9406](https://github.com/actualbudget/actual/pull/9406) Allow the Reports page to be hidden from the sidebar — thanks @RandomSpaceship
- [#9121](https://github.com/actualbudget/actual/pull/9121) Improve how quickly the budget appears when opening it. — thanks @aelxxs
- [#9320](https://github.com/actualbudget/actual/pull/9320) Monte carlo - Load the reports dashboard faster when it has a Monte Carlo card — thanks @MikesGlitch
- [#9093](https://github.com/actualbudget/actual/pull/9093) Add a button to remove a tag from a transaction's notes when hovering the tag — thanks @rtwfroody
- [#9409](https://github.com/actualbudget/actual/pull/9409) Reorder report dashboards by dragging them in the dashboard selector — thanks @RandomSpaceship
- [#8862](https://github.com/actualbudget/actual/pull/8862) Budget schedules using a smarter forecast that stops adding to a category once it holds what its upcoming bills need — thanks @MikeBishop
- [#9326](https://github.com/actualbudget/actual/pull/9326) Scroll to and highlight the other side of a transfer when opening it from the transfer arrow — thanks @rapastranac
- [#9540](https://github.com/actualbudget/actual/pull/9540) Show the setting for trying the new browser storage engine in Experimental settings — thanks @MikesGlitch
- [#9462](https://github.com/actualbudget/actual/pull/9462) Skip goal template targets whose month has passed instead of failing the whole template run, and stop `by` and `spend` targets from pulling money back out of a category that is already funded beyond them — thanks @e13h
- [#9329](https://github.com/actualbudget/actual/pull/9329) Make the iOS and Android apps much smaller to download and install. — thanks @MatissJanis
- [#9384](https://github.com/actualbudget/actual/pull/9384) Sync and re-check the server connection when the iOS and Android apps return to the foreground — thanks @MatissJanis
- [#9633](https://github.com/actualbudget/actual/pull/9633) Add an accent color to themes. One color now drives buttons, links and selected rows, and custom themes can set it — thanks @matt-fidd
- [#9573](https://github.com/actualbudget/actual/pull/9573) Check a budget moved to the new browser storage engine against the original before the original is removed, and offer a way back to the previous engine when a move fails — thanks @MikesGlitch

#### Bugfixes

- [#8791](https://github.com/actualbudget/actual/pull/8791) Fix an occasional API crash on shutdown while schedules are being processed — thanks @cakeni
- [#9564](https://github.com/actualbudget/actual/pull/9564) Accept Quicken QIF transaction detail codes during import — thanks @sshnox
- [#9466](https://github.com/actualbudget/actual/pull/9466) Fix recurring schedules without an assigned account not advancing after being paid — thanks @saiyam-jain-dev
- [#9535](https://github.com/actualbudget/actual/pull/9535) GoCardless: use the merchant as the payee for Alior Bank credit card payments too, not only debit card payments — thanks @muhimu
- [#9523](https://github.com/actualbudget/actual/pull/9523) Prevent the background artwork from flickering during updates. — thanks @lfrb
- [#9331](https://github.com/actualbudget/actual/pull/9331) Fix Crossover report resetting to a blank slate on page refresh by awaiting category and account selection initialization — thanks @grzdev
- [#9263](https://github.com/actualbudget/actual/pull/9263) Handle Date values when checking the current month or day. — thanks @fallintoplace
- [#9226](https://github.com/actualbudget/actual/pull/9226) Fix the sync server not starting on systems with IPv6 disabled — thanks @grzdev
- [#9374](https://github.com/actualbudget/actual/pull/9374) Prevent categories from becoming orphaned when updated with an invalid group ID. — thanks @emadleo13
- [#9554](https://github.com/actualbudget/actual/pull/9554) Fix Akahu bank sync failing before 1pm New Zealand time and dropping transactions from the first hours of the day — thanks @EnesKartal
- [#9602](https://github.com/actualbudget/actual/pull/9602) Fix the API's `deleteTransaction` resolving before the transaction is deleted — thanks @montjeffrey
- [#9393](https://github.com/actualbudget/actual/pull/9393) Show a clear error with recovery steps when the API finds a budget that is out of sync with the server. — thanks @bubbletroubles
- [#9410](https://github.com/actualbudget/actual/pull/9410) Fix automatic bank sync not running in the iOS and Android apps — thanks @MatissJanis
- [#9470](https://github.com/actualbudget/actual/pull/9470) Fix the Budget Analysis report counting categories in hidden groups and leaving out overspending from the month before the selected period — thanks @tabedzki
- [#9372](https://github.com/actualbudget/actual/pull/9372) Mention budgeted amounts in the delete category warning, not only transactions — thanks @vulinh1704
- [#9625](https://github.com/actualbudget/actual/pull/9625) Fix End of month cleanup budgeting negative amounts when To Budget is negative — thanks @rapastranac
- [#9471](https://github.com/actualbudget/actual/pull/9471) Fix accented characters appearing corrupted when opening exported CSV files in Excel — thanks @tabedzki
- [#9541](https://github.com/actualbudget/actual/pull/9541) Respect date filters when calculating averages in custom transaction reports. — thanks @wunsir
- [#9278](https://github.com/actualbudget/actual/pull/9278) Fix reports added on one device never showing up on your other devices, and bring back any that went missing — thanks @youngcw
- [#9467](https://github.com/actualbudget/actual/pull/9467) Fix the category donut chart turning black when theme chart colors use hsl values — thanks @Edzard9
- [#9456](https://github.com/actualbudget/actual/pull/9456) Fix deleted transactions coming back after every sync for some Enable Banking banks — thanks @MatissJanis
- [#9549](https://github.com/actualbudget/actual/pull/9549) Fix Enable Banking importing pending transactions when that setting is turned off, and marking holds and scheduled payments as cleared — thanks @MatissJanis
- [#9468](https://github.com/actualbudget/actual/pull/9468) Fix Enable Banking syncs that some banks rejected, or that failed when the bank could not report a balance — thanks @MatissJanis
- [#9454](https://github.com/actualbudget/actual/pull/9454) Show a clear error when Enable Banking setup fails or its list of banks cannot be loaded — thanks @MatissJanis
- [#9455](https://github.com/actualbudget/actual/pull/9455) Add dark and tinted iOS app icons and a dark-mode splash screen — thanks @bmuna
- [#9479](https://github.com/actualbudget/actual/pull/9479) Fix exporting the budget and other files in the iOS and Android apps — thanks @MatissJanis
- [#9592](https://github.com/actualbudget/actual/pull/9592) Keep popovers and dropdown lists clear of the iOS status bar and home indicator — thanks @NikolaKrtinic
- [#9601](https://github.com/actualbudget/actual/pull/9601) Keep toast notifications above the mobile navigation bar and iOS bottom safe area. — thanks @EnesKartal
- [#9529](https://github.com/actualbudget/actual/pull/9529) Fix wrong balances and crashes when linking Pluggy.ai or Akahu accounts — thanks @samjonath
- [#9497](https://github.com/actualbudget/actual/pull/9497) Stop the search box from covering the add button on the tags, rules and schedules pages at narrow widths — thanks @matt-fidd
- [#9588](https://github.com/actualbudget/actual/pull/9588) Fix the "Request Location" button not working in the iOS and Android apps — thanks @MatissJanis
- [#9335](https://github.com/actualbudget/actual/pull/9335) Fix long payee names being cut off in the rule editor on mobile — thanks @vulinh1704
- [#9590](https://github.com/actualbudget/actual/pull/9590) Fix the mobile selection bar covering the last transaction in the list — thanks @hskl18
- [#9414](https://github.com/actualbudget/actual/pull/9414) Monte carlo - Stop the minimum spending floor raising a cheaper spending phase above its planned amount — thanks @MikesGlitch
- [#9484](https://github.com/actualbudget/actual/pull/9484) Fix transaction edits not appearing immediately in other open tabs — thanks @emadleo13
- [#9309](https://github.com/actualbudget/actual/pull/9309) Prevent invalid calculations from interrupting transaction amount editing. — thanks @doksanbes
- [#9394](https://github.com/actualbudget/actual/pull/9394) Fix OpenID sign-in in the iOS and Android apps: the sign-in page now opens in the system browser and returns to the app when done — thanks @MatissJanis
- [#9539](https://github.com/actualbudget/actual/pull/9539) Fix reconciling with hidden decimal places creating an adjustment for the hidden cents — thanks @samjonath
- [#9576](https://github.com/actualbudget/actual/pull/9576) Fix the app getting stuck on loading when a budget that failed to open is opened again in the same tab — thanks @MikesGlitch
- [#9402](https://github.com/actualbudget/actual/pull/9402) Fix custom reports showing unchecked or hidden categories when “Show empty rows” is enabled. — thanks @sraylanka
- [#9566](https://github.com/actualbudget/actual/pull/9566) Fix reports resetting to their default settings when the on-screen keyboard opens on mobile devices — thanks @thomasjbarrett82
- [#9308](https://github.com/actualbudget/actual/pull/9308) Fix downloading a report snapshot in Firefox — thanks @pendevster
- [#9579](https://github.com/actualbudget/actual/pull/9579) Fix reports not loading without an internet connection — thanks @MatissJanis
- [#9212](https://github.com/actualbudget/actual/pull/9212) Show the running balance when transactions are sorted by date with the oldest first — thanks @kikoval
- [#9613](https://github.com/actualbudget/actual/pull/9613) Budget a schedule template whose schedule has no amount as 0 instead of failing with "Cannot read properties of null" — thanks @YasinzHyper
- [#9617](https://github.com/actualbudget/actual/pull/9617) Don't let the service worker intercept Cloudflare Access (/cdn-cgi/) and other auth-proxy callback URLs — thanks @adnit
- [#9501](https://github.com/actualbudget/actual/pull/9501) Fix undo not reverting the last change after opening a settings page — thanks @matt-fidd
- [#9612](https://github.com/actualbudget/actual/pull/9612) Fix SimpleFIN opening balances when the bank sends amounts without exactly two decimal places — thanks @heychaewong
- [#9461](https://github.com/actualbudget/actual/pull/9461) Fix HTTP_PROXY support for SimpleFIN connections — thanks @jfdoming
- [#9351](https://github.com/actualbudget/actual/pull/9351) Fix SimpleFIN connection failures on recent nightly builds — thanks @jfdoming
- [#9480](https://github.com/actualbudget/actual/pull/9480) Fix sync failing for budgets with a long history after importing them into a new server — thanks @danielkuhnen
- [#9542](https://github.com/actualbudget/actual/pull/9542) Fixes Docker image builds for the sync server. — thanks @lfrb
- [#9367](https://github.com/actualbudget/actual/pull/9367) Fix Tab skipping to the cleared column after picking a transaction date with the mouse — thanks @matt-fidd
- [#9494](https://github.com/actualbudget/actual/pull/9494) Fix keyboard focus getting stuck on tables and show a focus outline when a table is focused — thanks @matt-fidd
- [#9502](https://github.com/actualbudget/actual/pull/9502) Fix tags not updating after undoing a tag change — thanks @matt-fidd
- [#9511](https://github.com/actualbudget/actual/pull/9511) Make zero and neutral amounts easier to read in all themes — thanks @matt-fidd
- [#9483](https://github.com/actualbudget/actual/pull/9483) Fix menus and dialogs appearing offscreen on iPhone at higher zoom levels — thanks @jfdoming
- [#9433](https://github.com/actualbudget/actual/pull/9433) Hide the "Warning" link in the top bar of the iOS and Android apps when the phone is rotated to landscape — thanks @MatissJanis
- [#9401](https://github.com/actualbudget/actual/pull/9401) Use the current selected file for option-driven re-parses in the transaction import modal. — thanks @Hrushikesh-ramilla
- [#9609](https://github.com/actualbudget/actual/pull/9609) Allow swiping from the screen edge to go back in the iOS app. — thanks @MatissJanis
- [#9172](https://github.com/actualbudget/actual/pull/9172) Keep the search on mobile account transaction lists when opening a transaction and going back. — thanks @costajohnt
- [#9360](https://github.com/actualbudget/actual/pull/9360) Keep the account search applied after showing or hiding reconciled transactions — thanks @boutchitos
- [#9363](https://github.com/actualbudget/actual/pull/9363) Keep transactions and running balances after sorting by date while reconciled transactions are hidden — thanks @boutchitos
- [#9387](https://github.com/actualbudget/actual/pull/9387) Fix Linux AppImage dock icon grouping by setting StartupWMClass to match the window class (`actual`). — thanks @junaidkhan80121
- [#9328](https://github.com/actualbudget/actual/pull/9328) Keep the bank sync status pill below the notch in the iOS mobile app — thanks @MatissJanis
- [#9369](https://github.com/actualbudget/actual/pull/9369) Fix transaction notes with line breaks being rewritten when the notes field is focused — thanks @YasinzHyper
- [#9527](https://github.com/actualbudget/actual/pull/9527) Read comma decimal amounts in OFX imports instead of multiplying them by 100 — thanks @jayhemnani9910
- [#9132](https://github.com/actualbudget/actual/pull/9132) Fix scheduled transactions that come back after you post them early. — thanks @kikoval
- [#9173](https://github.com/actualbudget/actual/pull/9173) Keep skipped schedule dates when editing a schedule — thanks @SomSamantray
- [#8905](https://github.com/actualbudget/actual/pull/8905) Prevent a device with an incorrect clock from breaking sync for everyone sharing the budget. — thanks @jsoberg
- [#9545](https://github.com/actualbudget/actual/pull/9545) Open the desktop app's file picker in the folder you last picked a file from, instead of always starting in Downloads — thanks @rapastranac
- [#8904](https://github.com/actualbudget/actual/pull/8904) Restore the sync clock when a batch of received changes fails to apply, so the failure no longer leaves the clock advanced — thanks @jsoberg
- [#9434](https://github.com/actualbudget/actual/pull/9434) Fix the mobile bottom navigation bar staying hidden after scrolling on a settings page and going back — thanks @MatissJanis
- [#9386](https://github.com/actualbudget/actual/pull/9386) Fix scheduled transactions failing to catch up after a temporary error without duplicating transactions already posted — thanks @tim-smart
- [#9599](https://github.com/actualbudget/actual/pull/9599) Return to the iOS and Android apps automatically after linking a bank account — thanks @MatissJanis
- [#9574](https://github.com/actualbudget/actual/pull/9574) Fix aggregation bug in Sankey chart for mixed deposits/payments for a category across several accounts — thanks @emiltb
- [#9575](https://github.com/actualbudget/actual/pull/9575) Break transfer cycles into net transfer chains to prevent recursion error — thanks @emiltb
- [#9316](https://github.com/actualbudget/actual/pull/9316) Fix schedule templates over-budgeting a category when the schedule's rule has a split with no category (e.g. a transfer) — thanks @e13h
- [#9487](https://github.com/actualbudget/actual/pull/9487) Show the required server version for API key settings instead of a loading error on older servers — thanks @jfdoming
- [#9299](https://github.com/actualbudget/actual/pull/9299) Show a clear message when SimpleFIN cannot be reached or is down for maintenance, instead of a generic internal error — thanks @A-RYAN-1
- [#9490](https://github.com/actualbudget/actual/pull/9490) Stop completed schedules from linking to new transactions that match them — thanks @tabedzki
- [#9313](https://github.com/actualbudget/actual/pull/9313) Fix amounts in currencies without decimals (yen, won, rial) being shown or saved at the wrong scale. Re-enter budget, rule and schedule amounts typed in these currencies before this fix; goal templates are unaffected, and running them again corrects the amounts they set. — thanks @rapastranac
- [#9339](https://github.com/actualbudget/actual/pull/9339) Fix the server reporting that it started and then quietly exiting when its port is already in use or can't be opened. — thanks @tabedzki
- [#9232](https://github.com/actualbudget/actual/pull/9232) Fix transaction search treating digits inside words like `35mm` as an amount — thanks @abakarovy
- [#9368](https://github.com/actualbudget/actual/pull/9368) Include the whole last week in weekly custom reports with a static date range — thanks @YasinzHyper
- [#9436](https://github.com/actualbudget/actual/pull/9436) Fix the budget file list being squished on mobile — thanks @MatissJanis

#### Maintenance

- [#9398](https://github.com/actualbudget/actual/pull/9398) Add podway to the Additional Installation Options list — thanks @velsa
- [#9580](https://github.com/actualbudget/actual/pull/9580) Add Simafri to the Additional Installation Options list — thanks @simon-vasconcelos-lee
- [#9591](https://github.com/actualbudget/actual/pull/9591) Add ZopDay to the Additional Installation Options list — thanks @muskanbandta23
- [#9533](https://github.com/actualbudget/actual/pull/9533) Add an automated check that the iOS app still starts — thanks @MatissJanis
- [#9269](https://github.com/actualbudget/actual/pull/9269) Add the official SQLite WebAssembly build as a storage engine for the browser, not yet enabled — thanks @MikesGlitch
- [#9270](https://github.com/actualbudget/actual/pull/9270) Add the browser storage layer for the new SQLite engine (not yet enabled) — thanks @MikesGlitch
- [#9519](https://github.com/actualbudget/actual/pull/9519) Allow AI tools to help write pull request descriptions, require proof screenshots or a video for app changes, and drop the "[AI]" and "[WIP]" title prefixes — thanks @MatissJanis
- [#9600](https://github.com/actualbudget/actual/pull/9600) Add signed Android release builds — thanks @jfdoming
- [#9603](https://github.com/actualbudget/actual/pull/9603) Build the iOS app with the latest Apple developer tools so it keeps being accepted by the App Store — thanks @MatissJanis
- [#9512](https://github.com/actualbudget/actual/pull/9512) Make the bundle size check find builds reliably, skip waiting on the mobile build, and stop early when a build has failed — thanks @tabedzki
- [#9520](https://github.com/actualbudget/actual/pull/9520) Count contributor points for work done in the `actual-gh-bot` repository too — thanks @MatissJanis
- [#9627](https://github.com/actualbudget/actual/pull/9627) Make the design reference list the spacing and radius values the code exports — thanks @matt-fidd
- [#9606](https://github.com/actualbudget/actual/pull/9606) Remove the docs advice against using the desktop app with a server — thanks @MikesGlitch
- [#9425](https://github.com/actualbudget/actual/pull/9425) Docs: fix the broken MASH Ansible playbook link under additional installation options. — thanks @spatterIight
- [#9610](https://github.com/actualbudget/actual/pull/9610) Fix systemd unit file path and enable command in build-from-source docs — thanks @Ron5474
- [#9439](https://github.com/actualbudget/actual/pull/9439) Add a security policy explaining how to report vulnerabilities and that bank sync credentials set up by an admin are shared with all users on the server — thanks @MatissJanis
- [#9622](https://github.com/actualbudget/actual/pull/9622) Remove an unsupported setting from the automated code review configuration — thanks @MatissJanis
- [#9503](https://github.com/actualbudget/actual/pull/9503) Fix a flaky end-to-end test for range selection in the transaction table — thanks @matt-fidd
- [#9465](https://github.com/actualbudget/actual/pull/9465) Fix the iOS app not launching when built with Xcode 27 — thanks @MatissJanis
- [#9496](https://github.com/actualbudget/actual/pull/9496) Keep the iOS App Store description and screenshots in the repository and publish them automatically with each release; stop the clock and status icons from covering buttons on large-screen devices in the mobile app — thanks @MatissJanis
- [#9628](https://github.com/actualbudget/actual/pull/9628) Apply the shared lint rules to the component library again — thanks @matt-fidd
- [#9629](https://github.com/actualbudget/actual/pull/9629) Add lint rules that stop new hard-coded colors and misused theme tokens — thanks @matt-fidd
- [#9546](https://github.com/actualbudget/actual/pull/9546) Speed up the docs site by lazy-loading images and trimming the search index — thanks @MikesGlitch
- [#9522](https://github.com/actualbudget/actual/pull/9522) Migrate the sync-server database wrapper to TypeScript — thanks @YasinzHyper
- [#9314](https://github.com/actualbudget/actual/pull/9314) Publish iOS app builds to TestFlight from CI on every master merge, release, or manual run — thanks @MatissJanis
- [#9327](https://github.com/actualbudget/actual/pull/9327) Add a sandboxed Mac App Store build of the desktop app and publish it to TestFlight from CI — thanks @MatissJanis
- [#9429](https://github.com/actualbudget/actual/pull/9429) Remove AUR actual-appimage from community install docs — thanks @MikesGlitch
- [#9324](https://github.com/actualbudget/actual/pull/9324) Document that iOS publishing from CI needs an Admin App Store Connect key — thanks @MatissJanis
- [#9358](https://github.com/actualbudget/actual/pull/9358) Move the donut chart's colour helpers and hover labels into their own files — thanks @RandomSpaceship
- [#9643](https://github.com/actualbudget/actual/pull/9643) Make the iOS app test in CI more reliable by starting the simulator before the test and retrying on failure — thanks @MatissJanis
- [#9669](https://github.com/actualbudget/actual/pull/9669) Add a feedback link to the experimental browser storage engine setting — thanks @MikesGlitch
- [#9330](https://github.com/actualbudget/actual/pull/9330) Submit the iOS and Mac App Store builds for review automatically on each release, and send nightly TestFlight builds to the external beta testers group instead of uploading on every merge — thanks @MatissJanis
- [#9626](https://github.com/actualbudget/actual/pull/9626) Upgrade oxlint and switch type-aware linting from tsgolint to tsrs to halve lint memory usage — thanks @MatissJanis
- [#9510](https://github.com/actualbudget/actual/pull/9510) Add a contrast test for theme color pairs — thanks @matt-fidd
- [#9499](https://github.com/actualbudget/actual/pull/9499) Use theme tokens in the command bar and chart colors instead of raw CSS variable names — thanks @matt-fidd
- [#9498](https://github.com/actualbudget/actual/pull/9498) Remove unused theme colors and add two that were missing from the dark theme — thanks @matt-fidd
- [#9508](https://github.com/actualbudget/actual/pull/9508) Define theme colors in a single source file instead of one CSS file per theme — thanks @matt-fidd
- [#9411](https://github.com/actualbudget/actual/pull/9411) Upgrade the `akahu` bank sync client to 2.6.0 — thanks @MatissJanis
- [#9450](https://github.com/actualbudget/actual/pull/9450) Upgrade dependencies to resolve security advisories — thanks @MatissJanis
- [#9664](https://github.com/actualbudget/actual/pull/9664) Run yarn lock hash once — thanks @UnderKoen

## 26.11.0

Release date: 2026-11-01

This release includes automatic bank syncing, reports grouped by tags, and more customisable navigation, as well as numerous other fixes.

- Sync linked bank accounts automatically at a chosen interval while Actual is open
- Group custom reports by tags and choose which tags to include
- Show, hide, and reorder sidebar pages, and choose your start page
- Support for per-budget SimpleFIN credentials
- Optimizations for performance and memory usage on large budget
- Experimental: Add investment phases and a pot balances chart to the [Monte Carlo analysis report](./reports/monte-carlo-analysis.md)

:::warning Breaking changes

- If you're running your own custom SimpleFIN bridge on a private network address, you must now configure the [server allowlist](./config/index.md#actual_simplefin_allowed_networks-configjson-simplefinallowednetworks) to prevent SSRF attacks. (If you don't know what this means, it probably doesn't apply to you.)
- As of this release we are no longer publishing standalone `.flatpak` downloads on the release page. You can still use Flathub or the AppImage on Linux.

:::

**Docker Tag: 26.11.0**

<!-- release-notes:auto-generated -->

#### Features

- [#9312](https://github.com/actualbudget/actual/pull/9312) Add the Porcelain theme to the custom theme catalog — thanks @tostasmistas
- [#9032](https://github.com/actualbudget/actual/pull/9032) Add South African Rand (ZAR) to the currency picker. — thanks @bvdwalt
- [#8744](https://github.com/actualbudget/actual/pull/8744) Add a setting to sync linked bank accounts automatically at a chosen interval — thanks @emilgeo
- [#8998](https://github.com/actualbudget/actual/pull/8998) The API's `runBankSync` now tells you what the sync did, so tools built on it can stay quiet when nothing new arrived and speak up when transactions are waiting. — thanks @agigante80
- [#9193](https://github.com/actualbudget/actual/pull/9193) Add a setting to choose which pages appear in the sidebar, their order and the page Actual opens on — thanks @matt-fidd
- [#9233](https://github.com/actualbudget/actual/pull/9233) Add investment phases to Monte Carlo pots so a pot's allocation and fees can change with age — thanks @MikesGlitch
- [#8948](https://github.com/actualbudget/actual/pull/8948) Group custom reports by tags, with the option to choose which tags to include. — thanks @jfdoming

#### Enhancements

- [#9119](https://github.com/actualbudget/actual/pull/9119) Add the Bangladeshi Taka to the list of available currencies — thanks @emilgeo
- [#9256](https://github.com/actualbudget/actual/pull/9256) Add the Norwegian Krone to the list of available currencies — thanks @mirfire
- [#9109](https://github.com/actualbudget/actual/pull/9109) Add Tanzanian Shilling (TZS) currency — thanks @ierique
- [#9257](https://github.com/actualbudget/actual/pull/9257) Allow hiding reconciled transactions from "All Accounts" view (desktop & mobile) — thanks @ilia-novikov
- [#9020](https://github.com/actualbudget/actual/pull/9020) Add `getScheduleDates` to the API to list the dates a schedule falls on — thanks @agigante80
- [#9129](https://github.com/actualbudget/actual/pull/9129) Add support to choose a Zero-Based y-axis or auto-generated y-axis in the balance forecast screen and widget. — thanks @rjinnette
- [#9083](https://github.com/actualbudget/actual/pull/9083) Hold the calculator's backspace button to delete continuously. — thanks @Hrushikesh-ramilla
- [#9281](https://github.com/actualbudget/actual/pull/9281) Show budget goal progress in the category balance menu, and add an option to fund an underfunded goal from To Budget, up to what is left to budget that month — thanks @mattm4444
- [#9176](https://github.com/actualbudget/actual/pull/9176) Speed up resetting the budget cache and remove outdated entries from it — thanks @mbrevda
- [#9178](https://github.com/actualbudget/actual/pull/9178) Speed up opening large budgets in the browser — thanks @mbrevda
- [#9143](https://github.com/actualbudget/actual/pull/9143) Make resetting the budget cache much faster on large budgets — thanks @youngcw
- [#9174](https://github.com/actualbudget/actual/pull/9174) Speed up saving the budget cache when opening large budgets — thanks @mbrevda
- [#9122](https://github.com/actualbudget/actual/pull/9122) Speed up opening a budget after downloading, importing, or resetting the cache — thanks @mbrevda
- [#8778](https://github.com/actualbudget/actual/pull/8778) Show the reason GoCardless rejected a request (such as an IP block or a rate limit) when loading the bank list fails, instead of always blaming misconfigured credentials. — thanks @zannis
- [#9127](https://github.com/actualbudget/actual/pull/9127) Show menus on mobile as bottom sheets — thanks @matt-fidd
- [#9101](https://github.com/actualbudget/actual/pull/9101) Add a historical return model to the Monte Carlo report that replays blocks of consecutive real years — thanks @MikesGlitch
- [#9158](https://github.com/actualbudget/actual/pull/9158) Add a pot balances chart to the Monte Carlo report showing what each pot is worth at the end of every year — thanks @MikesGlitch
- [#9084](https://github.com/actualbudget/actual/pull/9084) Make the Notifications page easier to read, with collapsible lists of changes that work from the keyboard — thanks @MikesGlitch
- [#9175](https://github.com/actualbudget/actual/pull/9175) Allow clicking a custom report split by interval to view that interval's transactions — thanks @RandomSpaceship
- [#9202](https://github.com/actualbudget/actual/pull/9202) Allow cash flow and summary dashboard cards to be resized narrower — thanks @RandomSpaceship
- [#8717](https://github.com/actualbudget/actual/pull/8717) Use everyday amounts instead of cents in rule formulas — thanks @youngcw
- [#9112](https://github.com/actualbudget/actual/pull/9112) Redesign the settings pages as grouped rows with shorter descriptions — thanks @matt-fidd
- [#9110](https://github.com/actualbudget/actual/pull/9110) Move payees, rules, bank sync and tags from the sidebar into the settings page, which now has its own navigation — thanks @StephenBrown2 & @matt-fidd
- [#9245](https://github.com/actualbudget/actual/pull/9245) Require server administrators to explicitly allow private SimpleFIN bridges in the server configuration. — thanks @jfdoming
- [#9214](https://github.com/actualbudget/actual/pull/9214) Allow separate SimpleFIN credentials for each budget. — thanks @jfdoming
- [#9115](https://github.com/actualbudget/actual/pull/9115) Experimental sidebar: remove the budget name/switch/settings dropdown in the header — thanks @matt-fidd
- [#9123](https://github.com/actualbudget/actual/pull/9123) Make number cards adapt more smoothly when resizing the screen. — thanks @aelxxs
- [#9247](https://github.com/actualbudget/actual/pull/9247) Show Swiss franc amounts with the official "CHF" abbreviation instead of "Fr." — thanks @zotabee

#### Bugfixes

- [#8355](https://github.com/actualbudget/actual/pull/8355) Fix Enable Banking HypoVereinsbank authentication routing to personal banking portal and resolve data access errors — thanks @cakallie
- [#8950](https://github.com/actualbudget/actual/pull/8950) Allow clicking to place the cursor when renaming a category in Firefox — thanks @costajohnt
- [#9189](https://github.com/actualbudget/actual/pull/9189) Fix editing notes or account on mobile after a split rule runs, which previously triggered an internal error. — thanks @junaidkhan80121
- [#9205](https://github.com/actualbudget/actual/pull/9205) Preserve the category when making a transfer between on-budget and off-budget accounts — thanks @devilking7x
- [#9258](https://github.com/actualbudget/actual/pull/9258) Fix `api.updateCategory` and `api.updateCategoryGroup` throwing a TypeError on partial updates that omit the name — thanks @junaidkhan80121
- [#9307](https://github.com/actualbudget/actual/pull/9307) Keep the category and amount of a split transaction's child when updating some of its fields through the API — thanks @aloki-alok
- [#9014](https://github.com/actualbudget/actual/pull/9014) Fix budget files being left half-written if saving fails or the desktop app or sync server crashes mid-save — thanks @laforcem
- Prevent certain Commerzbank payee names from stalling transaction imports. — thanks @jfdoming
- [#9135](https://github.com/actualbudget/actual/pull/9135) Fix CSV import that merged a new transaction into an existing one with the same amount after you unchecked a matched row. — thanks @kikoval
- [#9056](https://github.com/actualbudget/actual/pull/9056) Keep loading off-screen dashboard widgets after toggling "Edit Dashboard" — thanks @YasinzHyper
- [#9266](https://github.com/actualbudget/actual/pull/9266) Prevent per-budget bank sync credential reuse after a budget is deleted — thanks @jfdoming
- Keep sign-in and bank connection credentials out of server request logs. — thanks @jfdoming
- [#9142](https://github.com/actualbudget/actual/pull/9142) Fix the day count moving out of place when revealed in the Age of Money report with privacy mode enabled — thanks @samaluk
- [#9128](https://github.com/actualbudget/actual/pull/9128) Fix balances moving out of place when revealed in the Balance Forecast report with privacy mode enabled — thanks @samaluk
- [#9131](https://github.com/actualbudget/actual/pull/9131) Fix high memory use in the browser after opening a large budget — thanks @mbrevda
- [#8910](https://github.com/actualbudget/actual/pull/8910) Prevent the custom CSS indicator from overlapping theme selectors when using System default. — thanks @femedici
- [#9296](https://github.com/actualbudget/actual/pull/9296) Fix error when disabling the date Excel formula. — thanks @UnderKoen
- [#9046](https://github.com/actualbudget/actual/pull/9046) Prevent duplicate transactions when Enable Banking repeats a continuation key during pagination — thanks @Guo-Yixin
- [#9204](https://github.com/actualbudget/actual/pull/9204) Fix Enable Banking imports selecting the account holder as the payee when the counterparty name is missing, using the transaction description as a fallback instead. — thanks @anuragverma57
- [#9286](https://github.com/actualbudget/actual/pull/9286) Fixes an edge case where very small budgets exported from the desktop app could not be reimported. — thanks @StephenBrown2
- [#9001](https://github.com/actualbudget/actual/pull/9001) When fuzzy matching bank candidates, prefer a candidate that has not already been linked in a previous sync — thanks @ahawkins318
- [#9088](https://github.com/actualbudget/actual/pull/9088) Fix GoCardless bank sync failing with a generic error when the server's access token is no longer accepted — thanks @matt-fidd
- [#9311](https://github.com/actualbudget/actual/pull/9311) Fix the iOS mobile app getting stuck on the splash screen and the page header being hidden behind the notch — thanks @MatissJanis
- [#9098](https://github.com/actualbudget/actual/pull/9098) Fix live spending reports not moving to the current month when the month changes — thanks @youngcw
- [#9213](https://github.com/actualbudget/actual/pull/9213) Fix moving a category to another group with drag and drop on the mobile budget page — thanks @jkugsiya
- [#9192](https://github.com/actualbudget/actual/pull/9192) Fix category learning for transactions entered or edited on mobile — thanks @kikoval
- [#8926](https://github.com/actualbudget/actual/pull/8926) Fix clearing the payee when editing a transaction on mobile — thanks @danielnieto
- [#9107](https://github.com/actualbudget/actual/pull/9107) Fix the wrong running balance on the oldest shown transaction on mobile when reconciled transactions are hidden — thanks @kikoval
- [#9252](https://github.com/actualbudget/actual/pull/9252) Monte carlo - Fix the run summary misstating what a withdrawal rule change moved spending from — thanks @MikesGlitch
- [#9272](https://github.com/actualbudget/actual/pull/9272) Fix multi-tab hand-over: a budget created in one tab is shared with tabs opened later, and requests made while a tab takes over the budget no longer fail — thanks @MikesGlitch
- [#9141](https://github.com/actualbudget/actual/pull/9141) Fix amounts moving out of place when revealed in the Net Worth report with privacy mode enabled — thanks @samaluk
- [#9164](https://github.com/actualbudget/actual/pull/9164) Monte carlo - Fix amount and number fields bouncing focus when tabbing through them quickly — thanks @MikesGlitch
- [#9021](https://github.com/actualbudget/actual/pull/9021) Prevent invalid repeating budget automations from freezing the budget. — thanks @mattm4444
- [#9125](https://github.com/actualbudget/actual/pull/9125) Fix selecting the running balance text on the account page — thanks @kikoval
- [#8951](https://github.com/actualbudget/actual/pull/8951) Post scheduled transactions that automatically add a transaction on their due date, even when the schedule was created or edited later the same day — thanks @galshir
- [#9191](https://github.com/actualbudget/actual/pull/9191) Fix new and edited schedules skipping a weekend date that moves to the next weekday — thanks @agigante80
- [#8824](https://github.com/actualbudget/actual/pull/8824) Fix `#template schedule` underfunding a category when the schedule repeats every N days or weeks and N spans more than a month — thanks @arbelonson-source
- [#9219](https://github.com/actualbudget/actual/pull/9219) Fix renaming an account or group in the redesigned sidebar closing when pressing the arrow keys — thanks @junyuanz1
- [#9351](https://github.com/actualbudget/actual/pull/9351) Fix SimpleFIN connection failures on recent nightly builds — thanks @jfdoming
- [#9318](https://github.com/actualbudget/actual/pull/9318) Exclude income from the budgeted spending total in Spending Analysis when using Tracking Budget. — thanks @emadleo13
- [#8968](https://github.com/actualbudget/actual/pull/8968) Fix the desktop app getting stuck on "Loading global preferences" when installed from the Microsoft Store — thanks @MikesGlitch
- [#8963](https://github.com/actualbudget/actual/pull/8963) Show a clear error message and configuration prompt when GoCardless credentials are missing instead of an internal error — thanks @Marshmellow31
- [#9156](https://github.com/actualbudget/actual/pull/9156) Align the Gruvbox Light and Dark catalog previews with the updated theme palettes. — thanks @Dakyne
- [#9265](https://github.com/actualbudget/actual/pull/9265) Fix HTTPS key and certificate environment variables when newlines are written as `\n` — thanks @spa77k
- [#9080](https://github.com/actualbudget/actual/pull/9080) Allow translators to translate the news "Post" badge and the update "notes" link separately from the rule stage and notes field — thanks @piyush97
- [#9100](https://github.com/actualbudget/actual/pull/9100) Fix imported amounts being read without their decimal point when a currency symbol or code follows the number — thanks @YasinzHyper
- [#8792](https://github.com/actualbudget/actual/pull/8792) Keep explicitly cleared fields (e.g. a pre-assigned category) empty while entering a new transaction instead of letting rules immediately re-fill them. — thanks @bsmarsh333
- [#8977](https://github.com/actualbudget/actual/pull/8977) Keep the filter on the mobile payees and rules lists when opening and leaving a payee or rule. — thanks @mnil
- [#8894](https://github.com/actualbudget/actual/pull/8894) Keep keyboard focus on the parent payment field when splitting a new transaction, and move to the first split line when tabbing past the parent row — thanks @Yahiro025
- [#9154](https://github.com/actualbudget/actual/pull/9154) Stop category learning from creating a rule when a "payee is one of" rule already sets the same category. — thanks @kikoval
- [#9064](https://github.com/actualbudget/actual/pull/9064) Make the Reconciled toggle work when editing a transaction on mobile, so a reconciled transaction can be unlocked, and match its size to the Cleared toggle. — thanks @youngcw
- [#9303](https://github.com/actualbudget/actual/pull/9303) Return to the accounts list with one tap on Back after reconciling an account on mobile. — thanks @AlejandroDeBlas
- [#9041](https://github.com/actualbudget/actual/pull/9041) Preserve matching categories when importing transactions from QIF files — thanks @Soba101
- [#9288](https://github.com/actualbudget/actual/pull/9288) Preserve disappearing split payees (in schedules) after posting transactions — thanks @AlzShaeri
- [#8909](https://github.com/actualbudget/actual/pull/8909) Prevent new bank transactions from matching parts of an already matched split transaction — thanks @madesst
- Prevent CSV text beginning with invisible byte-order marks from being interpreted as spreadsheet formulas. — thanks @jfdoming
- Prevent downloaded and imported budgets from replacing unrelated local budgets. — thanks @jfdoming
- [#9277](https://github.com/actualbudget/actual/pull/9277) Show reports added or changed on another device right away, instead of only after switching pages — thanks @youngcw
- Require administrator permission to configure Enable Banking. — thanks @jfdoming
- Prevent misleading web addresses from being treated as trusted desktop app pages. — thanks @jfdoming
- Allow desktop links to open only web pages, and prevent network paths from opening through the file-manager action. — thanks @jfdoming
- Block unsafe network address ranges when connecting to banking services, including when private-network access is enabled. — thanks @jfdoming
- Sign out existing sessions when the server password changes. — thanks @jfdoming
- End server sessions when signing out or shutting down a password-authenticated API client — thanks @jfdoming
- [#9238](https://github.com/actualbudget/actual/pull/9238) Stop the rule editor from showing an error while a "matches" regex is still being typed — thanks @Apu-Emdad
- [#9017](https://github.com/actualbudget/actual/pull/9017) Fix "payee is nothing" and "category is nothing" rule conditions not matching synced transactions that have no payee or category — thanks @YasinzHyper
- [#9295](https://github.com/actualbudget/actual/pull/9295) Payments from income categories and deposits to categories now fall back to showing category name if Payee is missing — thanks @emiltb
- [#8976](https://github.com/actualbudget/actual/pull/8976) Show the commit hash alongside the version number for edge/nightly builds, so it's possible to tell which commit is actually running — thanks @vatsanbalaji-ossagent
- [#8917](https://github.com/actualbudget/actual/pull/8917) Fix the stacked bar report showing an unnecessary "..." when all spending categories were visible — thanks @bean-1129
- [#9038](https://github.com/actualbudget/actual/pull/9038) Fix the tour's "To Budget" step pointing off screen when the current month is not displayed — thanks @YasinzHyper
- Update dependencies to address security vulnerabilities, including compromised eMudhra certificates in the desktop app — thanks @jfdoming
- Reject invalid password requests before processing them. — thanks @jfdoming
- Require the current server password before changing it in settings. — thanks @jfdoming
- [#9198](https://github.com/actualbudget/actual/pull/9198) Import YNAB4 month notes and category budget notes — thanks @StephenBrown2

#### Maintenance

- [#8783](https://github.com/actualbudget/actual/pull/8783) Add mobile e2e coverage for the transaction calendar report — thanks @zannis
- [#9044](https://github.com/actualbudget/actual/pull/9044) Label possible low-quality pull requests using CodeRabbit slop detection — thanks @MikesGlitch
- [#9002](https://github.com/actualbudget/actual/pull/9002) Add standard size presets to the shared UI components — thanks @flafleur
- [#9183](https://github.com/actualbudget/actual/pull/9183) Add @tabedzki to the list of main contributors. — thanks @tabedzki
- [#9280](https://github.com/actualbudget/actual/pull/9280) Send one sync instead of one per widget when rearranging the report dashboard, and run widget layout updates through the schema — thanks @youngcw
- [#9179](https://github.com/actualbudget/actual/pull/9179) Update `brace-expansion` to 2.1.7 and 5.0.12 to address security advisories reported against the server image. — thanks @tabedzki
- [#9244](https://github.com/actualbudget/actual/pull/9244) Bump various dependencies — thanks @matt-fidd
- [#9298](https://github.com/actualbudget/actual/pull/9298) Bump Node.js and Electron — thanks @matt-fidd
- [#9060](https://github.com/actualbudget/actual/pull/9060) Close WIP pull requests that have had no activity for two weeks — thanks @MikesGlitch
- [#9140](https://github.com/actualbudget/actual/pull/9140) Harden the desktop app's Electron build options — thanks @MikesGlitch
- [#8966](https://github.com/actualbudget/actual/pull/8966) Add Rauthy to the list of tested OpenID providers in the OpenID documentation — thanks @jonesfionn101-dotcom
- [#8962](https://github.com/actualbudget/actual/pull/8962) Add the india2actual Indian bank statement converter to the community repositories docs — thanks @emilgeo
- [#9171](https://github.com/actualbudget/actual/pull/9171) Add an AI Assistant Integrations (MCP) section to the community projects docs — thanks @bubbletroubles
- [#9026](https://github.com/actualbudget/actual/pull/9026) Docs: list the MASH Ansible playbook under additional installation options. — thanks @spatterIight
- [#9248](https://github.com/actualbudget/actual/pull/9248) Enable React Compiler and Vitest lint rules — thanks @matt-fidd
- [#9186](https://github.com/actualbudget/actual/pull/9186) Point experimental feature feedback to GitHub issues instead of Discord, and link more docs pages to their feedback issue. — thanks @tabedzki
- [#9139](https://github.com/actualbudget/actual/pull/9139) Fix the desktop startup logging test after changes to preferences loading. — thanks @jfdoming
- [#9114](https://github.com/actualbudget/actual/pull/9114) Fix a flaky settings e2e test that could run before the light theme was applied — thanks @matt-fidd
- [#9194](https://github.com/actualbudget/actual/pull/9194) Fix the dev server failing to build the loot-core backend on Windows because `yarn` cannot be spawned by name. — thanks @grzdev
- [#9030](https://github.com/actualbudget/actual/pull/9030) Migrate the sync-server `app-sync` validation and error modules to TypeScript. — thanks @YasinzHyper
- [#9203](https://github.com/actualbudget/actual/pull/9203) Prune Lage cache entries in CI so the cache stops growing indefinitely — thanks @matt-fidd
- [#9221](https://github.com/actualbudget/actual/pull/9221) Stop publishing the standalone .flatpak for desktop releases. Linux users should install from Flathub or use the AppImage — thanks @MikesGlitch
- [#8993](https://github.com/actualbudget/actual/pull/8993) Fix timing-dependent flakiness in the budget automations modal and the transaction notes tooltip e2e test — thanks @yury-s
- [#9073](https://github.com/actualbudget/actual/pull/9073) Remove the npm warning about unknown `publishConfig` fields when publishing packages. — thanks @matt-fidd
- [#8947](https://github.com/actualbudget/actual/pull/8947) Add calculation and storage support for splitting custom reports by tags. — thanks @jfdoming

## 26.10.0

Release date: 2026-10-02

This release speeds up transaction editing, makes syncing more resilient to version mismatches, adds an in-app Notifications page, and introduces an experimental redesigned sidebar with account groups, as well as numerous other fixes.

- Speeds up transaction editing, especially in larger budgets
- Adds a [Notifications](./notifications.md) page to catch up on what's new in each release without leaving the app
- Makes Actual more resilient to version mismatches, improving syncing between devices running different versions
- Improves bank file imports, fixing accented letters (like é or ü) showing up garbled and supporting more CSV formats
- Experimental: Adds a [redesigned sidebar](./experimental/redesigned-sidebar.md), based on the winning entry from the [sidenav design competition](../blog/sidenav-design-winner), that lets you organise accounts into groups, reorder them by drag and drop, and search them
- Experimental: Adds income streams, a yearly cashflow chart, custom stocks/bonds/cash mixes and much more to the [Monte Carlo analysis report](./reports/monte-carlo-analysis.md)
- Experimental: Adds an option to show transfers in the spent view of the [Sankey report](./reports/sankey-report.md)

**Docker Tag: 26.10.0**

<!-- release-notes:auto-generated -->

#### Features

- [#8832](https://github.com/actualbudget/actual/pull/8832) Experimental: Add the ability to organise accounts into custom groups — thanks @matt-fidd
- [#8930](https://github.com/actualbudget/actual/pull/8930) Add the Karma theme to the custom theme catalog — thanks @sreetamdas
- [#8892](https://github.com/actualbudget/actual/pull/8892) Redesign the account list in the experimental new sidebar with collapsible account groups, balances, net worth, and sync status indicators — thanks @matt-fidd
- [#8974](https://github.com/actualbudget/actual/pull/8974) Support reordering accounts and groups and moving accounts between groups by drag and drop in the experimental new sidebar — thanks @matt-fidd
- [#8882](https://github.com/actualbudget/actual/pull/8882) Add the experimental new sidebar shell with a redesigned header, navigation, and light theme support — thanks @matt-fidd
- [#8780](https://github.com/actualbudget/actual/pull/8780) Add option to show transfers in Sankey spent view — thanks @emiltb
- [#8802](https://github.com/actualbudget/actual/pull/8802) Add a Notifications panel that shows recent release highlights and announcements inside the app, which can be turned off in Settings — thanks @MikesGlitch

#### Enhancements

- [#8893](https://github.com/actualbudget/actual/pull/8893) The api can now set synced preferences, (eg. csv colum mappings for specific accounts) — thanks @Alex-J-Lopez
- [#8969](https://github.com/actualbudget/actual/pull/8969) Add context menus and a balance history hover tooltip to accounts and groups in the experimental new sidebar — thanks @matt-fidd
- [#8914](https://github.com/actualbudget/actual/pull/8914) Add account search to the experimental new sidebar — thanks @matt-fidd
- [#9013](https://github.com/actualbudget/actual/pull/9013) Add a border between the redesigned sidebar and the main content in the light theme — thanks @x-rous
- [#8866](https://github.com/actualbudget/actual/pull/8866) Suggest matching tags as you type # in the notes field when bulk editing transaction notes — thanks @Dreptschar
- [#8877](https://github.com/actualbudget/actual/pull/8877) Add `mergeTransactions` to the API so integrations can merge two duplicate transactions — thanks @haimgel
- [#8925](https://github.com/actualbudget/actual/pull/8925) Warn API and CLI users when synced changes from a newer version of Actual are waiting for an update — thanks @MatissJanis
- [#8944](https://github.com/actualbudget/actual/pull/8944) Speed up saving transaction edits, especially on large budgets in the browser — thanks @MikesGlitch
- [#8956](https://github.com/actualbudget/actual/pull/8956) Show a progress bar and the current stage while importing a budget from YNAB4 or nYNAB — thanks @StephenBrown2
- [#8519](https://github.com/actualbudget/actual/pull/8519) Keep syncing working when other devices run a newer version of Actual — their changes appear once you update the app — thanks @MatissJanis
- [#8557](https://github.com/actualbudget/actual/pull/8557) Add the new DateRange component in the FormulaCard — thanks @RonanPresle
- [#8928](https://github.com/actualbudget/actual/pull/8928) Show a clear error in the desktop app, with the folder path and an option to pick another folder, when Actual can't create its data folder instead of loading forever — thanks @MikesGlitch
- [#8988](https://github.com/actualbudget/actual/pull/8988) Make the Monte Carlo report respond faster when switching between the chart, cashflow and runs views — thanks @MikesGlitch
- [#8903](https://github.com/actualbudget/actual/pull/8903) Add a cashflow chart to the Monte Carlo report showing yearly money in and out of your pots for a chosen scenario — thanks @MikesGlitch
- [#8971](https://github.com/actualbudget/actual/pull/8971) Warn when a Monte Carlo contribution is larger than the income stream it is paid from — thanks @MikesGlitch
- [#8881](https://github.com/actualbudget/actual/pull/8881) Monte Carlo: let pots use a custom stocks/bonds/cash allocation mix, and show each mix's measured historical return and volatility under the historical return models — thanks @MikesGlitch
- [#8852](https://github.com/actualbudget/actual/pull/8852) Pair each simulated year with its actual historical inflation in the Monte Carlo historical return models — thanks @MikesGlitch
- [#8955](https://github.com/actualbudget/actual/pull/8955) Add income streams to the Monte Carlo report — thanks @MikesGlitch
- [#8847](https://github.com/actualbudget/actual/pull/8847) Name Monte Carlo pots after their linked account automatically, and list accounts in the same order as the sidebar — thanks @MikesGlitch
- [#8863](https://github.com/actualbudget/actual/pull/8863) Explain how each year's withdrawal was calculated in the Monte Carlo run breakdown — thanks @MikesGlitch
- [#8946](https://github.com/actualbudget/actual/pull/8946) Speed up editing transactions by only calculating the running balance when a rule uses it — thanks @MikesGlitch
- [#8898](https://github.com/actualbudget/actual/pull/8898) Allow split rule formulas to read the parent transaction's notes, imported payee, payee, and account. — thanks @krzysztofwojt
- [#8868](https://github.com/actualbudget/actual/pull/8868) Secrets can now be read from a file instead of being passed in an environment variable — thanks @ColinHebert

#### Bugfixes

- [#4985](https://github.com/actualbudget/actual/pull/4985) Fix issue where `To Budget` actions list does not show in Firefox after using one of `Hold for next month`, `Move to a category`, or `Cover from a category`. — thanks @terrylockett
- [#8800](https://github.com/actualbudget/actual/pull/8800) Fix the CLI failing to push changes to end-to-end encrypted budgets — thanks @ivanovart
- [#8973](https://github.com/actualbudget/actual/pull/8973) Fix YNAB4 import so non-transfer split children keep the parent transaction's payee. — thanks @costajohnt
- [#8818](https://github.com/actualbudget/actual/pull/8818) Fixes a typo on the "Envelope Budgeting" page of the docs. — thanks @chris-t-jansen
- [#8994](https://github.com/actualbudget/actual/pull/8994) Keep account group totals in the experimental new sidebar up to date after syncing transfers from another device — thanks @matt-fidd
- [#9027](https://github.com/actualbudget/actual/pull/9027) Fix a rare freeze when saving a change in the browser — thanks @MikesGlitch
- [#8913](https://github.com/actualbudget/actual/pull/8913) Fix special characters (ä, ö, ü) being garbled when importing CAMT bank files — thanks @P1tt187
- [#8763](https://github.com/actualbudget/actual/pull/8763) Fix the budget category and group menus not opening after a rename until the page is reloaded — thanks @MannXo
- [#8829](https://github.com/actualbudget/actual/pull/8829) Keep net worth reports stable while linked transfers cross reporting intervals — thanks @sambai-dev
- [#8957](https://github.com/actualbudget/actual/pull/8957) Accept the "Sept" month abbreviation when parsing dates during CSV import — thanks @costajohnt
- [#8924](https://github.com/actualbudget/actual/pull/8924) Fix CSV transaction import failing on UTF-16 encoded bank export files, automatically detect their byte order mark, and add a per-account encoding selector for less common encodings — thanks @flafleur
- [#8911](https://github.com/actualbudget/actual/pull/8911) Keep custom report charts at a stable height when scrolling a long legend. — thanks @femedici
- [#8798](https://github.com/actualbudget/actual/pull/8798) add vite-plugin-peggy workspace to sync-server.Dockerfile — thanks @ahawkins318
- [#8811](https://github.com/actualbudget/actual/pull/8811) Rank exact payee matches above longer tied substring matches in autocomplete — thanks @J-LCRX
- [#9071](https://github.com/actualbudget/actual/pull/9071) Fix the date picker not opening on mobile in recent versions of Chrome — thanks @MikesGlitch
- [#8861](https://github.com/actualbudget/actual/pull/8861) Fix Monte Carlo withdrawal rules misbehaving when retirement starts after years of zero planned spending — thanks @MikesGlitch
- [#8964](https://github.com/actualbudget/actual/pull/8964) Fix the Monte Carlo cashflow chart showing spending below the minimum spending floor in the years after a plan runs out — thanks @MikesGlitch
- [#9003](https://github.com/actualbudget/actual/pull/9003) Fix light custom themes losing their sidebar colours in the experimental new sidebar — thanks @matt-fidd
- [#9025](https://github.com/actualbudget/actual/pull/9025) Fix the app failing to start when opened offline in the browser — thanks @MikesGlitch
- [#8874](https://github.com/actualbudget/actual/pull/8874) Fix corrupted accented characters when importing OFX/QFX files. — thanks @flafleur
- [#8715](https://github.com/actualbudget/actual/pull/8715) Show daily and weekly report dates using your chosen date format — thanks @Divergent-Code
- [#8854](https://github.com/actualbudget/actual/pull/8854) Fix schedules set to run before the weekend getting stuck on the same date and no longer posting — thanks @matt-fidd
- [#8922](https://github.com/actualbudget/actual/pull/8922) Fix the browser theme colour staying at its fallback on startup or lagging behind theme changes. — thanks @tim-smart
- [#8885](https://github.com/actualbudget/actual/pull/8885) For balance forecast report cards/widgets, use the granularity defined in the report (daily / monthly) instead of always monthly — thanks @carru
- [#8801](https://github.com/actualbudget/actual/pull/8801) Keep automatically posted schedules visible as paid on the day they run instead of jumping straight to the next date — thanks @matt-fidd
- [#8790](https://github.com/actualbudget/actual/pull/8790) Fix Sankey chart error in Budgeted mode when selecting months without data — thanks @emiltb
- [#8706](https://github.com/actualbudget/actual/pull/8706) Prevent timestamp counter overflow when downloading a large sync. — thanks @StephenBrown2

#### Maintenance

- [#8834](https://github.com/actualbudget/actual/pull/8834) Add spacing presets for more consistent design — thanks @matt-fidd
- [#8736](https://github.com/actualbudget/actual/pull/8736) Upgrade better-sqlite3 to v13 — thanks @matt-fidd
- [#8808](https://github.com/actualbudget/actual/pull/8808) Update nanoid to address a security vulnerability. — thanks @tim-smart
- [#8923](https://github.com/actualbudget/actual/pull/8923) Update vitest to address a security vulnerability. — thanks @MatissJanis
- [#8833](https://github.com/actualbudget/actual/pull/8833) Fix flaky e2e test caused by dropped keystrokes — thanks @matt-fidd
- [#8940](https://github.com/actualbudget/actual/pull/8940) Fix the getting started tips and tricks [help page](https://actualbudget.org/docs/getting-started/tips-tricks/#show-the-running-balance) to reflect new menu layout. — thanks @danielcovill
- [#8916](https://github.com/actualbudget/actual/pull/8916) Merge the duplicate `Themes` and `themes` directories in the component library so the repository can be checked out on case-insensitive filesystems — thanks @youngcw
- [#8851](https://github.com/actualbudget/actual/pull/8851) Migrate the create-folders sync-server migration to TypeScript. — thanks @barislabs
- [#8842](https://github.com/actualbudget/actual/pull/8842) Rework the release cut automation to open PRs into the release branch instead of pushing directly, avoid monthly sync merge conflicts, and stop hotfix changelogs re-listing already-shipped notes — thanks @matt-fidd
- [#8796](https://github.com/actualbudget/actual/pull/8796) Reorganize the documentation site navigation, adding a Community section, to make it easier for new users to find things — thanks @MikesGlitch
- [#8979](https://github.com/actualbudget/actual/pull/8979) Retry nightly translation updates when another update is already in progress — thanks @jfdoming
- [#9008](https://github.com/actualbudget/actual/pull/9008) Add feedback issue link to new sidebar experimental feature — thanks @matt-fidd
- [#8884](https://github.com/actualbudget/actual/pull/8884) Stop posting PR welcome checklist on maintainer PRs — thanks @matt-fidd

## 26.9.0

Release date: 2026-09-01

This release makes the transaction table customizable, adds an in-app tour for new users and a new experimental retirement report, as well as numerous other fixes.

- Show, hide, and reorder columns in the transaction table with the new column manager
- New users now experience an in-app tour that guides them through getting started
- Rename a [tag](./transactions/tags.md) from the Tags page
- A new Schedule button lets you schedule future-dated transactions, replacing the "Convert to Schedule" prompt
- Reorder upcoming scheduled transactions by drag and drop
- Experimental: Add a [Monte Carlo analysis report](./reports/monte-carlo-analysis.md) that estimates how long your savings will last in retirement
- Experimental: Add four more currencies (Israeli New Shekel, Macedonian Denar, Peruvian Sol, Uruguayan Peso)
- Experimental: Formula reports can use BALANCE_OF, and formula editors now autocomplete loan and investment functions

:::warning Breaking change

This release updated the Node version for our container images to Node 24. This means that we are dropping support for 32-bit ARM in our Ubuntu images. If you are still using this platform, we'd recommend switching to the Alpine image (`:26.9.0-alpine`), which continues to be supported.

:::

**Docker Tag: 26.9.0**

<!-- release-notes:auto-generated -->

#### Features

- [#8771](https://github.com/actualbudget/actual/pull/8771) Add the Palenight theme to the custom theme catalog — thanks @mafsi
- [#8764](https://github.com/actualbudget/actual/pull/8764) Add backend support for grouping accounts into custom account groups — thanks @matt-fidd
- [#8656](https://github.com/actualbudget/actual/pull/8656) Add an initial in-app tour to guide first-time users in getting started — thanks @matt-fidd
- [#8551](https://github.com/actualbudget/actual/pull/8551) Add experimental Monte Carlo analysis report that estimates how long your savings will last in retirement — thanks @MikesGlitch
- [#8752](https://github.com/actualbudget/actual/pull/8752) Rename a tag from the Tags page, updating the hashtag in every transaction note that uses it — thanks @tim-smart
- [#8441](https://github.com/actualbudget/actual/pull/8441) Add Group column to the transaction list to show which category group each transaction belongs to — thanks @ngoc-minh-do

#### Enhancements

- [#8740](https://github.com/actualbudget/actual/pull/8740) Allow rules to match transactions by cleared status — thanks @matt-fidd
- [#8705](https://github.com/actualbudget/actual/pull/8705) Add autocomplete and help text for loan and investment formula functions like IPMT, PPMT, NPER, and XNPV — thanks @youngcw
- [#8716](https://github.com/actualbudget/actual/pull/8716) Add Macedonian Denar (MKD) to the list of available currencies. — thanks @Thelosophy
- [#8773](https://github.com/actualbudget/actual/pull/8773) Add the Peruvian Sol to the list of available currencies — thanks @davidlitmanowicz
- [#8607](https://github.com/actualbudget/actual/pull/8607) Add Current Quarter and Previous Quarter presets to report date ranges — thanks @ildyria
- [#8638](https://github.com/actualbudget/actual/pull/8638) Add Uruguayan Peso (UYU) to the list of available currencies. — thanks @diecoscai
- [#8722](https://github.com/actualbudget/actual/pull/8722) Allow selecting future months in the Budget Analysis report date range, so you can plan ahead. — thanks @tabedzki
- [#8710](https://github.com/actualbudget/actual/pull/8710) Add a `payeeNameNormalization` option to the API's `importTransactions`, so payee names can be kept as supplied instead of always being title-cased. — thanks @haimgel
- [#8591](https://github.com/actualbudget/actual/pull/8591) Allow the BALANCE_OF function to be used in formula reports — thanks @youngcw
- [#8588](https://github.com/actualbudget/actual/pull/8588) Replace the "Convert to Schedule" prompt for future-dated transactions with a new "Schedule" button, which asks for confirmation only when the scheduled date falls beyond your upcoming length setting. You can also press Ctrl+Shift+Enter (Cmd+Shift+Enter on macOS) in the new transaction row to create a schedule. — thanks @CalebBurton
- [#8559](https://github.com/actualbudget/actual/pull/8559) ILS currency added — thanks @mbrevda
- [#8641](https://github.com/actualbudget/actual/pull/8641) Add yearly contributions to the Monte Carlo analysis report — thanks @MikesGlitch
- [#8667](https://github.com/actualbudget/actual/pull/8667) Ask the browser to protect local budget data from being automatically deleted when disk space runs low — thanks @MatissJanis
- [#8385](https://github.com/actualbudget/actual/pull/8385) Drag-and-drop reordering for upcoming scheduled transactions. — thanks @StephenBrown2
- [#8583](https://github.com/actualbudget/actual/pull/8583) Fit the summary report on narrow screens — thanks @zannis
- [#8580](https://github.com/actualbudget/actual/pull/8580) Add a column manager to the transaction table for showing, hiding, and reordering columns — thanks @MatissJanis
- [#8645](https://github.com/actualbudget/actual/pull/8645) Payment, Deposit, and Balance columns in the account register now widen automatically to fit the longest amount — thanks @StephenBrown2
- [#8454](https://github.com/actualbudget/actual/pull/8454) Add an opt-in checkbox under the date picker for transfer transactions to also update the date of the other side of the transfer — thanks @StephenBrown2
- [#8759](https://github.com/actualbudget/actual/pull/8759) Notes which are long enough to be truncated in the transaction table can now be hovered over to show a tooltip with the full contents of the note. — thanks @DavidGrinberg

#### Bugfixes

- [#8523](https://github.com/actualbudget/actual/pull/8523) Fix crossover reports showing an infinite loading spinner when the budget has no accounts — thanks @MeGaurav4
- [#8689](https://github.com/actualbudget/actual/pull/8689) Fix the Rule API default stage handling. — thanks @cakeni
- [#8738](https://github.com/actualbudget/actual/pull/8738) GoCardless: use the merchant from the transaction description as the payee for Alior Bank card payments, instead of the account holder — thanks @marad
- [#8603](https://github.com/actualbudget/actual/pull/8603) Report an error when changing the password on an instance with no password auth method configured, instead of reporting success without saving. — thanks @Gautamstar
- [#8719](https://github.com/actualbudget/actual/pull/8719) Remove duplicate payees from rules after merging payees — thanks @SomSamantray
- [#8733](https://github.com/actualbudget/actual/pull/8733) Fix an issue where an entered amount reset to zero when the Cleared icon was clicked while the amount field was focused. — thanks @ParaPsychic
- [#8625](https://github.com/actualbudget/actual/pull/8625) Bank sync: show the correct bank name when two accounts at the same bank are connected through separate logins — thanks @junyuanz1
- [#8750](https://github.com/actualbudget/actual/pull/8750) Fix bank sync setting an opening balance of 0 when a custom starting date is chosen without a custom starting balance — thanks @Islinger19
- [#8765](https://github.com/actualbudget/actual/pull/8765) Fix the misformatted date picker when bulk editing transaction dates — thanks @zannis
- [#8668](https://github.com/actualbudget/actual/pull/8668) Fix the Butterfly custom theme being listed as dark instead of light — thanks @youngcw
- [#8570](https://github.com/actualbudget/actual/pull/8570) Fix category autocomplete keyboard selection to match the highlighted item — thanks @harshmathurx
- [#8587](https://github.com/actualbudget/actual/pull/8587) Rules and filters using "category group" as a condition now correctly match live transactions during import and manual entry. — thanks @ReticentEclectic
- [#8749](https://github.com/actualbudget/actual/pull/8749) Skip overspent categories when a named cleanup pool collects leftover funds, instead of moving their negative balance onto the other categories in the pool — thanks @Islinger19
- [#8521](https://github.com/actualbudget/actual/pull/8521) Allow custom reports to be created in budgets without transactions — thanks @mestredosmagos314
- [#8676](https://github.com/actualbudget/actual/pull/8676) Fix the formula card on the reports dashboard flickering between its value and a loading placeholder — thanks @youngcw
- [#8609](https://github.com/actualbudget/actual/pull/8609) Show the schedule name in place of notes for upcoming scheduled transactions with no notes on mobile — thanks @youngcw
- [#8732](https://github.com/actualbudget/actual/pull/8732) Fix the Monte Carlo analysis explanation incorrectly saying fees and taxes are ignored by the simulation — thanks @MikesGlitch
- [#8658](https://github.com/actualbudget/actual/pull/8658) Show a deposit-appropriate payee placeholder on the mobile transaction entry form when the amount is an inflow — thanks @KesleyDavid
- [#8756](https://github.com/actualbudget/actual/pull/8756) Fix a phantom overspent amount appearing after deleting a category that had money moved out of it — thanks @youngcw
- [#8726](https://github.com/actualbudget/actual/pull/8726) Default new transaction amount filters to a positive value — thanks @JerryNee
- [#8624](https://github.com/actualbudget/actual/pull/8624) Show the payee on upcoming/preview schedule rows that split into multiple categories instead of nothing — thanks @youngcw
- [#8699](https://github.com/actualbudget/actual/pull/8699) Show upcoming split transfers as deposits in their destination accounts — thanks @JerryNee
- [#8568](https://github.com/actualbudget/actual/pull/8568) Show a clearer error when SimpleFIN can't be reached while linking accounts, instead of wrongly reporting the token as invalid — thanks @matt-fidd
- [#8648](https://github.com/actualbudget/actual/pull/8648) Return to login when a saved server session is no longer valid — thanks @rezanmz
- [#8718](https://github.com/actualbudget/actual/pull/8718) Fix the "Update now" button getting stuck doing nothing, and show useful details instead of "[object Object]" on the startup error screen — thanks @MatissJanis
- [#8801](https://github.com/actualbudget/actual/pull/8801) Keep automatically posted schedules visible as paid on the day they run instead of jumping straight to the next date — thanks @matt-fidd
- [#8774](https://github.com/actualbudget/actual/pull/8774) Show the filtered transaction list (with a filters-applied badge) when tapping a report or budget category on mobile, instead of the unfiltered accounts screen — thanks @joelbrenstrum
- [#8709](https://github.com/actualbudget/actual/pull/8709) Fix the Monte Carlo analysis configuration tabs and contributions table overflowing on small screens — thanks @MikesGlitch
- [#8602](https://github.com/actualbudget/actual/pull/8602) Allow searching for 'Transfer: ' prefix on payees page — thanks @jfdoming

#### Maintenance

- [#8597](https://github.com/actualbudget/actual/pull/8597) Update PikaPods deployment cost in README — thanks @MAkcanca
- [#8611](https://github.com/actualbudget/actual/pull/8611) Add GitHub action that sends a Discord notification when a new tag is pushed or a release is published — thanks @MatissJanis
- [#8653](https://github.com/actualbudget/actual/pull/8653) Add design context files (PRODUCT.md and DESIGN.md) and hook wiring for the impeccable AI design skill — thanks @MatissJanis
- [#8651](https://github.com/actualbudget/actual/pull/8651) Fix agent hook scripts to show a clear, actionable error when jq is missing instead of a misleading parse error or a silent skip — thanks @MatissJanis
- [#8678](https://github.com/actualbudget/actual/pull/8678) Omit empty WHERE clauses from AQL instead of emitting a tautology placeholder — thanks @MatissJanis
- [#8808](https://github.com/actualbudget/actual/pull/8808) Update nanoid to address a security vulnerability. — thanks @tim-smart
- [#8753](https://github.com/actualbudget/actual/pull/8753) Compare pull request bundle sizes against the exact base commit — thanks @tim-smart
- [#8573](https://github.com/actualbudget/actual/pull/8573) Wrap the mobile accounts list and category transactions pages in scoped error boundaries, so rendering errors show a recoverable fallback instead of crashing the whole app. — thanks @russlan23
- [#8677](https://github.com/actualbudget/actual/pull/8677) Upsize Docker build runners — thanks @matt-fidd
- [#8770](https://github.com/actualbudget/actual/pull/8770) Fix the desktop VRT update workflow failing to build native modules against Electron 43 — thanks @MikesGlitch
- [#8572](https://github.com/actualbudget/actual/pull/8572) Fix feature request workflows by using the feature type — thanks @youngcw
- [#8599](https://github.com/actualbudget/actual/pull/8599) Migrate the sync-server health-check script to TypeScript — thanks @anjupathak03
- [#8784](https://github.com/actualbudget/actual/pull/8784) The nYNAB migration guide now explains why credit card payment categories can leave money in To Budget. — thanks @StephenBrown2
- [#8711](https://github.com/actualbudget/actual/pull/8711) Add agent hooks that block AI agents from creating GitHub issues — thanks @MatissJanis
- [#8650](https://github.com/actualbudget/actual/pull/8650) Run React Compiler on .js/.ts files (e.g. hooks) in addition to .jsx/.tsx — thanks @MatissJanis
- [#8684](https://github.com/actualbudget/actual/pull/8684) Remove the agentic stop-hook (turn-end typecheck + test) from all agent platforms — thanks @MatissJanis
- [#8539](https://github.com/actualbudget/actual/pull/8539) Decrease time after which a PR is considered stale — thanks @matt-fidd
- [#8553](https://github.com/actualbudget/actual/pull/8553) Migrate packages/sync-server/src/util/title to TypeScript — thanks @shahidsarker
- [#8769](https://github.com/actualbudget/actual/pull/8769) Upgrade the desktop Electron runtime from 41 to 43 — thanks @MikesGlitch
- [#8604](https://github.com/actualbudget/actual/pull/8604) \[BREAKING CHANGE\] Update release artifacts to use Node.js 24 by default and drop Ubuntu image support for 32-bit ARM devices — thanks @jfdoming
- [#8657](https://github.com/actualbudget/actual/pull/8657) Update vrt-update comment to reflect a more realistic time — thanks @matt-fidd

## 26.8.1

Release date: 2026-08-07

This hotfix resolves some performance issues reported in 26.8.0 as well as some other minor bugs

**Docker Tag: 26.8.1**

<!-- release-notes:auto-generated -->

#### Bugfixes

- [#8628](https://github.com/actualbudget/actual/pull/8628) Fix intermittent app freezes with 100% CPU usage — thanks @matt-fidd
- [#8662](https://github.com/actualbudget/actual/pull/8662) Fix context menu showing on multi-account views — thanks @matt-fidd
- [#8663](https://github.com/actualbudget/actual/pull/8663) Fix the transaction list getting slower as a budget grows, especially when adding, clearing, or deleting transactions and when reconciling — thanks @youngcw
- [#8616](https://github.com/actualbudget/actual/pull/8616) Restore the "Delete" option in the schedule row menu on the Schedules page — thanks @bzupnick

#### Maintenance

- [#8606](https://github.com/actualbudget/actual/pull/8606) Prevent context menu listeners from rebinding every render — thanks @youngcw

## 26.8.0

Release date: 2026-08-02

This release promotes Age of Money and Payee Locations to stable features, improves onboarding and mobile bank sync setup, and adds day-level date ranges to reports, as well as numerous other fixes.

- Age of Money report released as a first-party feature
- [Payee Locations](../../docs/transactions/payee-locations) released as a first-party feature
- Redesigned onboarding screens and a smoother first-account setup
- Add account reconciliation on mobile
- Set up bank sync providers and link accounts from the mobile Bank Sync page
- Day-level date range selection in reports
- Export Budget Analysis reports as CSV
- The `@actual-app/api` package can now be used in browser context; allowing to build your own UI for Actual or custom tools - [demo - financial analysis](https://github.com/actualbudget/browser-app-demo)

**Docker Tag: 26.8.0**

<!-- release-notes:auto-generated -->

#### Features

- [#8540](https://github.com/actualbudget/actual/pull/8540) Promote the Age of Money report to a stable feature — thanks @youngcw
- [#8511](https://github.com/actualbudget/actual/pull/8511) Promote Payee Locations to a stable feature. — thanks @MatissJanis

#### Enhancements

- [#7952](https://github.com/actualbudget/actual/pull/7952) Restore budget table scroll position when navigating back from the spent transactions view. — thanks @clintharris
- [#8245](https://github.com/actualbudget/actual/pull/8245) Improve formula editors with visual badges and context-aware completions for queries, variables, budget fields, categories, and timeframes — thanks @lelemm
- [#8316](https://github.com/actualbudget/actual/pull/8316) Allow bank sync credentials to be stored globally or for a specific budget file (currently only supported for Pluggy.ai). — thanks @lelemm
- [#8380](https://github.com/actualbudget/actual/pull/8380) Add corrected installment dates for Pluggy credit card transactions, available as a mappable date field in bank sync settings. — thanks @lelemm
- [#8436](https://github.com/actualbudget/actual/pull/8436) Added "4Rules Blurple - Dark" to the custom theme catalog; renamed "You Need A Dark Mode" to "4Rules Cyan - Dark". — thanks @distantvapor
- [#8447](https://github.com/actualbudget/actual/pull/8447) Add Dracula and Alucard to the custom theme catalog. — thanks @lelemm
- [#8414](https://github.com/actualbudget/actual/pull/8414) Add importBudget and exportBudget functions to the API for importing and exporting budget files directly — thanks @MatissJanis
- [#8470](https://github.com/actualbudget/actual/pull/8470) Add a tooltip to the cleared column header explaining the transaction status icons — thanks @rtwfroody
- [#8384](https://github.com/actualbudget/actual/pull/8384) Add ability to reconcile accounts on mobile — thanks @matt-fidd
- [#8344](https://github.com/actualbudget/actual/pull/8344) Added button to mobile transaction edit to allow easier access to # in mobile, and added tags to demo budget — thanks @alecbakholdin
- [#8295](https://github.com/actualbudget/actual/pull/8295) Add Thyrium to the custom theme catalog. — thanks @Carlisle96
- [#8396](https://github.com/actualbudget/actual/pull/8396) Add Zero Dark to the custom theme catalog. — thanks @Deathblade666
- [#8440](https://github.com/actualbudget/actual/pull/8440) Add tooltips to the theme, privacy, and server status icons in the top bar — thanks @tabedzki
- [#8163](https://github.com/actualbudget/actual/pull/8163) Budget Analysis reports can now be exported as CSV — thanks @tabedzki
- [#8164](https://github.com/actualbudget/actual/pull/8164) Budget analysis report: add "show hidden categories" option, group options into dropdown — thanks @tabedzki
- [#8410](https://github.com/actualbudget/actual/pull/8410) The API can now read a budget's formatting preferences, such as its number and currency format. — thanks @MatissJanis
- [#8515](https://github.com/actualbudget/actual/pull/8515) Use a month picker instead of a full date picker when choosing months in budget automations — thanks @matt-fidd
- [#8496](https://github.com/actualbudget/actual/pull/8496) Improve the process to add a first account — thanks @matt-fidd
- [#8356](https://github.com/actualbudget/actual/pull/8356) Shows label name of hovered stacked bar chart group even if the label would have been hidden in compact mode — thanks @dsmaugy
- [#8495](https://github.com/actualbudget/actual/pull/8495) Redesign onboarding screens — thanks @matt-fidd
- [#8106](https://github.com/actualbudget/actual/pull/8106) Improved context menu ergonomics under the hood — thanks @alecbakholdin
- [#8552](https://github.com/actualbudget/actual/pull/8552) Update the iOS and Android app icons and launch screens to match the PWA — thanks @jfdoming
- [#8497](https://github.com/actualbudget/actual/pull/8497) Allow setting up bank sync providers and linking accounts from the mobile Bank Sync page — thanks @matt-fidd
- [#8427](https://github.com/actualbudget/actual/pull/8427) Add day-level date range selection to reports: the new date range picker lets you switch between picking whole months or exact days, and works the same in every browser — thanks @tabedzki, @rznn7, & @MatissJanis
- [#8318](https://github.com/actualbudget/actual/pull/8318) Add Pluggy.ai settings support for configuring credentials on a specific budget file. — thanks @lelemm
- [#8317](https://github.com/actualbudget/actual/pull/8317) Use per-budget-file credentials for Pluggy.ai bank sync. — thanks @lelemm
- [#8391](https://github.com/actualbudget/actual/pull/8391) Support clicking on category groups in reports to see the filtered transactions — thanks @matt-fidd
- [#8415](https://github.com/actualbudget/actual/pull/8415) Simplify the getCategories API to always return a flat list of categories. — thanks @MatissJanis
- [#8437](https://github.com/actualbudget/actual/pull/8437) Common API failures now include a stable code so apps built on the API can show their own clear message for each kind of failure. — thanks @MatissJanis
- [#8335](https://github.com/actualbudget/actual/pull/8335) Add performance indices for transactions table — thanks @alecbakholdin

#### Bugfixes

- [#8032](https://github.com/actualbudget/actual/pull/8032) Skip Enable Banking PSU headers when the detected client IP is local or private. — thanks @Nustinua
- [#8244](https://github.com/actualbudget/actual/pull/8244) Fix Formula card query sliding-window timeframes to use the same live range calculation as reports. — thanks @lelemm
- [#8351](https://github.com/actualbudget/actual/pull/8351) avoid the full-page reset and scroll jump when editing crossover report filters — thanks @lucasboebel
- [#8505](https://github.com/actualbudget/actual/pull/8505) Fix OIDC login on iPad and harden the OIDC callback on all browsers — thanks @MikesGlitch
- [#8526](https://github.com/actualbudget/actual/pull/8526) Fix login issue that happens after signing out of a server with OIDC on Electron. — thanks @MikesGlitch
- [#8397](https://github.com/actualbudget/actual/pull/8397) Fix using a custom data directory in the browser version of the API, and show the real error message when something goes wrong in the background — thanks @MatissJanis
- [#8289](https://github.com/actualbudget/actual/pull/8289) api: the browser version of the API now works out of the box in any web app, with no extra setup. — thanks @MatissJanis
- [#8457](https://github.com/actualbudget/actual/pull/8457) Fix app becoming unresponsive on Android when reopening after being in the background for a while. — thanks @martin-lukas
- [#8503](https://github.com/actualbudget/actual/pull/8503) Fix Age of Money account filters so transfers between included and filtered-out on-budget accounts count as money entering or leaving the filtered accounts. — thanks @saahiljaffer
- [#8467](https://github.com/actualbudget/actual/pull/8467) Fixed a crash when converting a regular transaction into a split via the API. — thanks @aturzone
- [#8365](https://github.com/actualbudget/actual/pull/8365) Allow previously linked bank-sync accounts to be selected again when reconnecting the same provider. — thanks @mooons
- [#8448](https://github.com/actualbudget/actual/pull/8448) Fetch the latest custom theme CSS when installing themes from the catalog. — thanks @lelemm
- [#8510](https://github.com/actualbudget/actual/pull/8510) Fix GoCardless account linking in the desktop app — thanks @matt-fidd
- [#8301](https://github.com/actualbudget/actual/pull/8301) Fix deleting categories and category groups with transactions on mobile — thanks @edwei06
- [#8421](https://github.com/actualbudget/actual/pull/8421) Fix mobile swipe-to-delete gesture not working on payees, rules, and schedules — thanks @youngcw
- [#8525](https://github.com/actualbudget/actual/pull/8525) Fix relinking a bank account that had been unlinked. — thanks @youngcw
- [#8339](https://github.com/actualbudget/actual/pull/8339) Fix some SimpleFIN setup tokens failing to claim and link accounts — thanks @matt-fidd
- [#8479](https://github.com/actualbudget/actual/pull/8479) Fix the split transaction popover sometimes not rendering at full height — thanks @matt-fidd
- [#8549](https://github.com/actualbudget/actual/pull/8549) Fix budget templates/automations with a priority not allocating funds properly in tracking budgets — thanks @youngcw
- [#8402](https://github.com/actualbudget/actual/pull/8402) Fix Query Manager hints for QUERY and QUERY_COUNT to show double-quoted query names, matching the syntax formulas actually require. — thanks @lelemm
- [#8383](https://github.com/actualbudget/actual/pull/8383) Recognise GoCardless responses advising that the EUA has expired as relink requests — thanks @matt-fidd
- [#8392](https://github.com/actualbudget/actual/pull/8392) Prevent Pluggy bank sync from repeatedly rewriting uncategorized and transfer transactions — thanks @lelemm
- [#8490](https://github.com/actualbudget/actual/pull/8490) Refresh running balances after editing a transaction — thanks @tianrking
- [#8360](https://github.com/actualbudget/actual/pull/8360) When a rule action sets payee_name, resolve it to the actual payee ID immediately during rule execution instead of waiting until finalization. — thanks @julienvincent
- [#8424](https://github.com/actualbudget/actual/pull/8424) Stop the nYNAB importer from creating an unused duplicate payee for each linked transfer account. — thanks @claude
- [#8478](https://github.com/actualbudget/actual/pull/8478) Translate budget template action notifications. — thanks @DarthAmk97
- [#8516](https://github.com/actualbudget/actual/pull/8516) Respect reduced motion settings in the new onboarding screen — thanks @matt-fidd

#### Maintenance

- [#7829](https://github.com/actualbudget/actual/pull/7829) Switch from bcrypt to argon2id hashing algorithm — thanks @matt-fidd
- [#8100](https://github.com/actualbudget/actual/pull/8100) Add scoped error boundaries around the mobile budget, account, and transaction edit pages so a rendering error in one of them no longer crashes the entire app. — thanks @BIGSUS24
- [#8369](https://github.com/actualbudget/actual/pull/8369) Refactor formula autocomplete metadata to share a single catalog for report and rule formula suggestions. — thanks @lelemm
- [#8545](https://github.com/actualbudget/actual/pull/8545) Migrate api/app/query to TypeScript — thanks @shahidsarker
- [#8398](https://github.com/actualbudget/actual/pull/8398) Add a Claude skill for writing release notes — thanks @MatissJanis
- [#8477](https://github.com/actualbudget/actual/pull/8477) Add an agent skill documenting how to run and update visual regression tests — thanks @MatissJanis
- [#8493](https://github.com/actualbudget/actual/pull/8493) Allow `null` in database query parameter types via a shared `SqlParam` type — thanks @MatissJanis
- [#8528](https://github.com/actualbudget/actual/pull/8528) Tweak testing framework for templates/automations — thanks @matt-fidd
- [#8462](https://github.com/actualbudget/actual/pull/8462) Make Codex-based agent harnesses (ChatGPT desktop app, Codex CLI/IDE) run the repo agent hooks and discover the shared skills — thanks @MatissJanis
- [#8456](https://github.com/actualbudget/actual/pull/8456) E2E test fixes for easier local runs — thanks @StephenBrown2
- [#8535](https://github.com/actualbudget/actual/pull/8535) Fix maintainer points counting script PR categorisation — thanks @matt-fidd
- [#8533](https://github.com/actualbudget/actual/pull/8533) Bump various dependencies — thanks @matt-fidd
- [#8534](https://github.com/actualbudget/actual/pull/8534) Bump playwright — thanks @matt-fidd
- [#8337](https://github.com/actualbudget/actual/pull/8337) Speed up desktop app builds in CI — thanks @matt-fidd
- [#8446](https://github.com/actualbudget/actual/pull/8446) Enforce in CI that shipped database migration files are never edited or deleted, and warn on migrations that look destructive — thanks @MatissJanis
- [#8381](https://github.com/actualbudget/actual/pull/8381) Prevent duplicate draft releases being created by the Electron release job — thanks @matt-fidd
- [#8331](https://github.com/actualbudget/actual/pull/8331) Prefix agent-authored GitHub comments, reviews and issues with the robot emoji 🤖. — thanks @MatissJanis
- [#8388](https://github.com/actualbudget/actual/pull/8388) Update build configuration to support mobile app — thanks @jfdoming
- [#8387](https://github.com/actualbudget/actual/pull/8387) Check in basic structure for mobile app PWA wrapper — thanks @jfdoming
- [#8547](https://github.com/actualbudget/actual/pull/8547) Wrap the mobile schedules, payees, and bank sync pages in scoped error boundaries, so a rendering error in one of these sections shows a recoverable fallback instead of crashing the whole app. — thanks @BasilTh
- [#8536](https://github.com/actualbudget/actual/pull/8536) Dont add duplicate labels to bug and feature issues when there is already a type set — thanks @youngcw
- [#8330](https://github.com/actualbudget/actual/pull/8330) Clarify nYNAB export options when the third-party web exporter is unavailable. — thanks @archit-goyal
- [#8463](https://github.com/actualbudget/actual/pull/8463) Enable React Compiler for all monorepo packages with React code instead of only desktop-client — thanks @MatissJanis
- [#8368](https://github.com/actualbudget/actual/pull/8368) Fix release note generation script to resolve links in cherry-picked changes — thanks @matt-fidd
- [#8393](https://github.com/actualbudget/actual/pull/8393) Replace adm-zip with fflate and safe wrappers for zip handling. — thanks @StephenBrown2
- [#8362](https://github.com/actualbudget/actual/pull/8362) Reorganise the SimpleFIN key saving logic — thanks @matt-fidd
- [#8461](https://github.com/actualbudget/actual/pull/8461) Migrate node version validation to TypeScript — thanks @Ehtasham-Yasin

## 26.7.0

Release date: 2026-07-01

This release adds a new experimental bank sync provider, releases the CLI as stable, improves reports and tag management, as well as numerous other fixes.

- A failed bank sync status now persists across reloads and syncs across your devices
- The [Actual CLI](./api/cli.md) (`@actual-app/cli`) released as stable (no longer experimental)
- Add show/hide tags, better bulk tag actions, and new "has any tag" / "has all tags" filters
- Add configurable average ranges to the Monthly Spending report and trend lines to line reports
- Add the ability to quickly sort categories alphabetically within a budget group
- Experimental: Add [Akahu](./advanced/bank-sync/akahu.md) as a New Zealand bank sync provider
- Experimental: Continued improvements to the [budget automations](./experimental/budget-automation.md) UI, including mobile support
- Experimental: Add a mobile calculator for amount inputs

**Docker Tag: 26.7.0**

<!-- release-notes:auto-generated -->

#### Features

- [#6041](https://github.com/actualbudget/actual/pull/6041) Add New Zealand bank sync via Akahu — thanks @ItsThatDude
- [#7919](https://github.com/actualbudget/actual/pull/7919) Add ability to show or hide tags and added better handling of bulk tag actions — thanks @alecbakholdin
- [#7920](https://github.com/actualbudget/actual/pull/7920) Add configurable average ranges to Monthly Spending report — thanks @MattFaz
- [#8017](https://github.com/actualbudget/actual/pull/8017) Accounts with a failed bank sync now stay flagged as failed after reloading, instead of losing that status on refresh. — thanks @jcam & @MatissJanis
- [#8166](https://github.com/actualbudget/actual/pull/8166) api: add a browser build so `@actual-app/api` can run in the browser (loot-core in a Web Worker). — thanks @MatissJanis
- [#8200](https://github.com/actualbudget/actual/pull/8200) Add an experimental mobile calculator for amount inputs — thanks @tim-smart

#### Enhancements

- [#7831](https://github.com/actualbudget/actual/pull/7831) You can now sort categories within a budget group alphabetically (A→Z or Z→A) on desktop and mobile. — thanks @davidbettis
- [#7848](https://github.com/actualbudget/actual/pull/7848) Introduced selector to "has tag" filter. Introduced new "has any tag" filter and renamed "has tag" to "has all tags" — thanks @alecbakholdin
- [#7883](https://github.com/actualbudget/actual/pull/7883) When editing a transaction on mobile a new chip on the payee field now surfaces a lack of geolocation permissions. — thanks @mannkind
- [#7884](https://github.com/actualbudget/actual/pull/7884) Balance Forecast can now use future tracking budget entries to project balances without relying on schedules. — thanks @samaluk
- [#7906](https://github.com/actualbudget/actual/pull/7906) Automation UI: Add per-automation notes and a tooltip for budget page — thanks @matt-fidd
- [#7912](https://github.com/actualbudget/actual/pull/7912) Add keyboard shortcut for overwrite templates — thanks @youngcw
- [#7922](https://github.com/actualbudget/actual/pull/7922) Display a warning indicator in titlebar when browser does not support SharedArrayBuffer — thanks @awaissaeed530
- [#7945](https://github.com/actualbudget/actual/pull/7945) Add IRR currency — thanks @YoungMind1
- [#7948](https://github.com/actualbudget/actual/pull/7948) Add docs on how to use the stacked net worth graph. — thanks @mnil
- [#7954](https://github.com/actualbudget/actual/pull/7954) Add trend line to line reports — thanks @matt-fidd
- [#7957](https://github.com/actualbudget/actual/pull/7957) Improve Balance Forecast captions with ending balance and lowest point context. — thanks @samaluk
- [#7962](https://github.com/actualbudget/actual/pull/7962) Fix visual issues in mobile transaction entry forms, enhancing styling and border consistency. — thanks @MatissJanis
- [#7989](https://github.com/actualbudget/actual/pull/7989) Improve formulas based on user feedback — thanks @lelemm
- [#7990](https://github.com/actualbudget/actual/pull/7990) Remove regex dependency from Excel formula execution for improved performance and reliability. — thanks @lelemm
- [#7993](https://github.com/actualbudget/actual/pull/7993) Add Pakistani PKR currency — thanks @awaissaeed530
- [#7998](https://github.com/actualbudget/actual/pull/7998) Add color variables so items added/updated show up bold and colored, if desired. Default behavior unchanged. — thanks @Juulz
- [#8026](https://github.com/actualbudget/actual/pull/8026) Show a clear "update required" message instead of a cryptic `no such column` error when an outdated client or API connects to a budget that uses a newer database schema — thanks @MatissJanis
- [#8028](https://github.com/actualbudget/actual/pull/8028) Add a Usage type selection for Enable Banking bank linking and forward the selected PSU type through the authorization flow. — thanks @Nustinua
- [#8060](https://github.com/actualbudget/actual/pull/8060) Add Mexican Peso as usable currency — thanks @youngcw
- [#8079](https://github.com/actualbudget/actual/pull/8079) Enable case-insensitive searching for payees and categories in autocomplete components. — thanks @jdcorona96
- [#8080](https://github.com/actualbudget/actual/pull/8080) Automation UI: Improve scaling on various screen sizes and zoom levels — thanks @matt-fidd
- [#8088](https://github.com/actualbudget/actual/pull/8088) Automation UI: Add warning when schedule/save by automation priorities don't match — thanks @matt-fidd
- [#8099](https://github.com/actualbudget/actual/pull/8099) Automation UI: add mobile support — thanks @matt-fidd
- [#8150](https://github.com/actualbudget/actual/pull/8150) Fix Cash Flow Report card text flashing by memoizing recharts animations — thanks @Kennedy242 & @MatissJanis
- [#8102](https://github.com/actualbudget/actual/pull/8102) The Actual CLI (`@actual-app/cli`) is no longer marked as experimental. — thanks @MatissJanis
- [#8214](https://github.com/actualbudget/actual/pull/8214) Added Rose Pine, Rose Pine Moon and Rose Pine Dawn themes custom theme catalog — thanks @PencilKnot
- [#8162](https://github.com/actualbudget/actual/pull/8162) [AI] feat(budget analysis report): Add Balance & Category selector — thanks @tabedzki
- [#8116](https://github.com/actualbudget/actual/pull/8116) Use Akahu transaction description as fallback payee name — thanks @tim-smart
- [#8115](https://github.com/actualbudget/actual/pull/8115) Refresh Akahu account if stale — thanks @tim-smart
- [#8114](https://github.com/actualbudget/actual/pull/8114) Budget averages now exclude incomplete months — thanks @tim-smart
- [#8170](https://github.com/actualbudget/actual/pull/8170) Show the bank sync error banner on the accounts even if the error occurred on a different device — thanks @matt-fidd
- [#8140](https://github.com/actualbudget/actual/pull/8140) Improved budget loading speed for long-running budgets with many years of data — thanks @MatissJanis
- [#8222](https://github.com/actualbudget/actual/pull/8222) Use ± symbol for 'between' amount schedules and improve tooltip wording. — thanks @tjmills-dev
- [#8234](https://github.com/actualbudget/actual/pull/8234) Start split transactions in the desktop app with two empty splits instead of one, matching the mobile app. — thanks @citrus-it
- [#8308](https://github.com/actualbudget/actual/pull/8308) Budget automations now link to schedules by ID, so they still remain linked when a schedule is renamed — thanks @matt-fidd
- [#8335](https://github.com/actualbudget/actual/pull/8335) Add performance indices for transactions table — thanks @alecbakholdin

#### Bugfixes

- [#7827](https://github.com/actualbudget/actual/pull/7827) Fixed CSV import settings being reset when changing “Skip end lines”. — thanks @Hui66cs
- [#7955](https://github.com/actualbudget/actual/pull/7955) Fix Balance Forecast double-counting posted split transactions. — thanks @samaluk
- [#7959](https://github.com/actualbudget/actual/pull/7959) Trim schedule names when saving so template lookups are not affected by leading or trailing spaces. — thanks @Will-thom
- [#7971](https://github.com/actualbudget/actual/pull/7971) Fix OIDC login on iOS — thanks @MikesGlitch
- [#7977](https://github.com/actualbudget/actual/pull/7977) Fixed a sync-server permission issue so only file owners or admins can perform sensitive file-management actions. — thanks @MatissJanis
- [#7978](https://github.com/actualbudget/actual/pull/7978) Fix fatal error preventing PWA launch when offline on iOS devices. — thanks @MatissJanis
- [#7992](https://github.com/actualbudget/actual/pull/7992) Fix empty scrollbars in the schedule edit modal — thanks @youngcw
- [#7997](https://github.com/actualbudget/actual/pull/7997) Post every missed auto-post scheduled transaction when catching up. — thanks @sjh9714
- [#8001](https://github.com/actualbudget/actual/pull/8001) Fix custom report drilldowns for transfer bars so they only show transfer transactions. — thanks @kikiminyes
- [#8005](https://github.com/actualbudget/actual/pull/8005) Clear the hidden parent payee when splitting transactions. — thanks @meaqua9420
- [#8006](https://github.com/actualbudget/actual/pull/8006) Fixes a bug where selecting Link Account from the account page required reselecting the same account in the modal even though it’s prepopulated. — thanks @mnil
- [#8012](https://github.com/actualbudget/actual/pull/8012) Add SSRF protection to the SimpleFIN bank sync integration. — thanks @MatissJanis
- [#8018](https://github.com/actualbudget/actual/pull/8018) Fix Docusaurus documentation build by pinning webpackbar dependency to version ^7.0.0. — thanks @MatissJanis
- [#8029](https://github.com/actualbudget/actual/pull/8029) Fix Balance Forecast double-counting scheduled transactions that were already posted. — thanks @samaluk
- [#8030](https://github.com/actualbudget/actual/pull/8030) Fix Balance Forecast report Y-axis numbers being cut off for large balances. — thanks @samaluk
- [#8031](https://github.com/actualbudget/actual/pull/8031) Fix Balance Forecast chart line colors with custom themes by using report color tokens instead of notice/error text colors. — thanks @samaluk
- [#8037](https://github.com/actualbudget/actual/pull/8037) Importing `@actual-app/api` in a Node.js environment was causing a ReferenceError, due to how the build handles relative paths. — thanks @kyleslattery
- [#8043](https://github.com/actualbudget/actual/pull/8043) Fix monthly spending reports to correctly filter budgets by category groups. — thanks @sys044
- [#8052](https://github.com/actualbudget/actual/pull/8052) Fix api/bank-sync to work on accounts with a single SimpleFin account — thanks @dzickusrh
- [#8068](https://github.com/actualbudget/actual/pull/8068) Fix SimpleFIN credential reset not resetting accessKey after resetting token. — thanks @KevinIsMyName
- [#8082](https://github.com/actualbudget/actual/pull/8082) Automation UI: rework balance cap and fix error when clearing fields — thanks @matt-fidd
- [#8085](https://github.com/actualbudget/actual/pull/8085) Fix incorrect schedule value when saving full amount for a yearly schedule. — thanks @mnil
- [#8086](https://github.com/actualbudget/actual/pull/8086) Enable Banking: skip transactions that can't be imported (no date, or a non-numeric amount) instead of failing the entire account sync. — thanks @mheiland
- [#8113](https://github.com/actualbudget/actual/pull/8113) Fix bank sync hanging indefinitely (most visible on mobile, where the sync spinner never stopped). — thanks @MatissJanis
- [#8118](https://github.com/actualbudget/actual/pull/8118) Fix SharedArrayBuffer warning showing in new warning indicator when using desktop app — thanks @MikesGlitch
- [#8154](https://github.com/actualbudget/actual/pull/8154) Translate the `(none)` placeholder shown in the budget transfer menu. — thanks @Procoder1234556
- [#8177](https://github.com/actualbudget/actual/pull/8177) Fix shift-click selection including hidden reconciled transactions in the account view — thanks @augustocbx
- [#8196](https://github.com/actualbudget/actual/pull/8196) Fix entered amount being lost sometimes when tapping the Nearby payee chip before field loses focus — thanks @mannkind
- [#8266](https://github.com/actualbudget/actual/pull/8266) Fixed editing a schedule's amount not updating a `set amount` action on its rule, which caused auto-posted transactions to keep using the old amount. — thanks @zannis
- [#8258](https://github.com/actualbudget/actual/pull/8258) Fix various QOL and parsing bugs in the Automation UI — thanks @matt-fidd
- [#8117](https://github.com/actualbudget/actual/pull/8117) Fix `actual server version` so it works without an open budget. — thanks @tifandotme
- [#8159](https://github.com/actualbudget/actual/pull/8159) Dashboard import now supports all widget types, including balance-forecast and age-of-money cards. — thanks @samaluk
- [#8243](https://github.com/actualbudget/actual/pull/8243) Improve fallback logic for extracting payee names in easybank transactions. — thanks @neuos
- [#8320](https://github.com/actualbudget/actual/pull/8320) Fix Age of Money report widget title not saving correctly. — thanks @youngcw
- [#8300](https://github.com/actualbudget/actual/pull/8300) Fix append and prepend notes rules being ignored when adding a new transaction that already has a note, without duplicating the added text. — thanks @MatissJanis
- [#8273](https://github.com/actualbudget/actual/pull/8273) Fix a CORS proxy security issue that could expose private GitHub repositories. — thanks @MatissJanis
- [#8101](https://github.com/actualbudget/actual/pull/8101) Fixed desktop settings (such as the selected language) being reset to defaults after an interrupted app update. — thanks @MatissJanis
- [#8301](https://github.com/actualbudget/actual/pull/8301) Fix deleting categories and category groups with transactions on mobile — thanks @edwei06
- [#8281](https://github.com/actualbudget/actual/pull/8281) Fix Payee page. Rule counts no longer include rules associated with completed schedules. — thanks @Juulz
- [#8181](https://github.com/actualbudget/actual/pull/8181) Fix the installed web app title bar color to follow the active app theme. — thanks @PaolinPaperin
- [#8339](https://github.com/actualbudget/actual/pull/8339) Fix some SimpleFIN setup tokens failing to claim and link accounts — thanks @matt-fidd
- [#8195](https://github.com/actualbudget/actual/pull/8195) Fix binary sync failing with `network-failure` on Alpine Linux. — thanks @MatissJanis
- [#8169](https://github.com/actualbudget/actual/pull/8169) Sankey 'Budgeted' view no longer breaks when an amount is left to budget. — thanks @emiltb
- [#8171](https://github.com/actualbudget/actual/pull/8171) Prioritise category name matches over group matches in the category autocomplete — thanks @matt-fidd
- [#8093](https://github.com/actualbudget/actual/pull/8093) Make tag search case-insensitive — thanks @alecbakholdin
- [#8184](https://github.com/actualbudget/actual/pull/8184) Fix nYNAB import failing with a not-ynab5 error for exports from YNAB's current API — thanks @kbremont
- [#8201](https://github.com/actualbudget/actual/pull/8201) Fix nynab schedule import adding in unneeded specific days — thanks @youngcw
- [#8250](https://github.com/actualbudget/actual/pull/8250) Disable the include current month option when using the "last month" live date range in custom reports — thanks @youngcw

#### Maintenance

- [#7658](https://github.com/actualbudget/actual/pull/7658) Add scoped error boundaries to individual report routes to prevent feature-level crashes from taking down the entire reports area. — thanks @tmchow
- [#7949](https://github.com/actualbudget/actual/pull/7949) Prevent release cut workflow from running on forks — thanks @MikesGlitch
- [#7951](https://github.com/actualbudget/actual/pull/7951) Fix ineffective dynamic import warning for `responsive/wide` by removing the static barrel import from `FinancesApp`. — thanks @MatissJanis
- [#7958](https://github.com/actualbudget/actual/pull/7958) Only count PRs based on master towards maintainer points — thanks @matt-fidd
- [#7965](https://github.com/actualbudget/actual/pull/7965) Update Playwright tests to use fixed version strings for consistent test behavior. — thanks @MatissJanis
- [#7967](https://github.com/actualbudget/actual/pull/7967) Add project-scoped Claude Code skills. — thanks @MatissJanis
- [#7975](https://github.com/actualbudget/actual/pull/7975) Address zizmor findings on GitHub Actions workflows. — thanks @MatissJanis
- [#7982](https://github.com/actualbudget/actual/pull/7982) Upgrade dependencies to address security advisories and enhance overall package stability. — thanks @MatissJanis
- [#8011](https://github.com/actualbudget/actual/pull/8011) Add a 3-day minimum age gate for npm dependencies to harden against supply-chain attacks — thanks @MatissJanis
- [#8027](https://github.com/actualbudget/actual/pull/8027) Move i18n usage outside of loot-core. — thanks @MatissJanis
- [#8044](https://github.com/actualbudget/actual/pull/8044) Upgraded the desktop Electron runtime from 39.8.5 (EOL) to 41.7.1. — thanks @MikesGlitch
- [#8049](https://github.com/actualbudget/actual/pull/8049) Fix react compiler application on Windows Electron app — thanks @matt-fidd
- [#8064](https://github.com/actualbudget/actual/pull/8064) Adds internal currency-aware helpers to `currencies.ts` and `util.ts`. — thanks @StephenBrown2
- [#8065](https://github.com/actualbudget/actual/pull/8065) Add auto-generated documentation page for upcoming release notes in Docusaurus. — thanks @MatissJanis
- [#8067](https://github.com/actualbudget/actual/pull/8067) Remove unnecessary playwright container pulls to speed up CI — thanks @matt-fidd
- [#8089](https://github.com/actualbudget/actual/pull/8089) Move mechanical agent rules into shared agent hooks (wired for Claude, Codex, and Cursor). — thanks @MatissJanis
- [#8090](https://github.com/actualbudget/actual/pull/8090) Add a CI check that fails when a pull request has the "do not merge" label. — thanks @MatissJanis
- [#8103](https://github.com/actualbudget/actual/pull/8103) Upgrade Pluggy.ai's transaction API from deprecated page-sized pagination to cursor pagination. Update transaction-parsing for Pluggy.ai. — thanks @KevinIsMyName & @lelemm
- [#8142](https://github.com/actualbudget/actual/pull/8142) Drop the `ACTIONS_UPDATE_TOKEN` PAT from the release workflows. — thanks @MatissJanis
- [#8143](https://github.com/actualbudget/actual/pull/8143) Move the browser Web Worker bootstrap and multi-tab coordinator from desktop-client into loot-core. — thanks @MatissJanis
- [#8192](https://github.com/actualbudget/actual/pull/8192) Fix agent git-guard hook false positives on heredoc-style and multi-paragraph commit messages — thanks @MatissJanis
- [#8205](https://github.com/actualbudget/actual/pull/8205) Migrate CI workflows to Depot runners — thanks @MatissJanis
- [#8209](https://github.com/actualbudget/actual/pull/8209) Improved performance on large budgets via optimistic update and non-blocking rendering — thanks @MikesGlitch
- [#8211](https://github.com/actualbudget/actual/pull/8211) Pinning desktop app workflows to the 2022 GitHub runners — thanks @MikesGlitch
- [#8212](https://github.com/actualbudget/actual/pull/8212) Add Docker, GitHub, and Anthropic sponsor logos to README — thanks @MatissJanis
- [#8249](https://github.com/actualbudget/actual/pull/8249) Replace the archived check-spelling docs CI action with crate-ci/typos — thanks @MatissJanis
- [#8285](https://github.com/actualbudget/actual/pull/8285) Replace the `vite-plugin-peggy-loader` dependency with a small in-repo Vite plugin that compiles Peggy grammars using the existing `peggy` dependency. — thanks @MatissJanis
- [#8309](https://github.com/actualbudget/actual/pull/8309) Add the knip tool to automatically find unused files, dependencies and exports, and remove the dead code it surfaced. — thanks @MatissJanis
- [#8267](https://github.com/actualbudget/actual/pull/8267) Update internal themes to use page color variables as default for bare buttons. — thanks @Juulz
- [#8252](https://github.com/actualbudget/actual/pull/8252) Improve CI yarn cache to make the fetch step quicker — thanks @matt-fidd
- [#8208](https://github.com/actualbudget/actual/pull/8208) CLI: Search for config file in parent directories and global config directory. — thanks @thromer
- [#8185](https://github.com/actualbudget/actual/pull/8185) Skip the release notes check for Dependabot pull requests — thanks @MatissJanis
- [#8235](https://github.com/actualbudget/actual/pull/8235) Bump various dependencies — thanks @matt-fidd
- [#8251](https://github.com/actualbudget/actual/pull/8251) Add a Dependency Review workflow that scans lockfile changes for known vulnerabilities — thanks @MatissJanis
- [#8262](https://github.com/actualbudget/actual/pull/8262) Report Vitest and Playwright test results to Depot for CI test observability. — thanks @matt-fidd
- [#8110](https://github.com/actualbudget/actual/pull/8110) Disable ESLint in the CodeRabbit configuration since the project uses oxlint. — thanks @MatissJanis
- [#8324](https://github.com/actualbudget/actual/pull/8324) Add Actuali iOS app under Community Projects, update FAQ Mobile Application information — thanks @MattFaz
- [#8270](https://github.com/actualbudget/actual/pull/8270) Document the accepted user-enumeration trade-off on the sync server `/admin/users` endpoint. — thanks @MatissJanis
- [#8306](https://github.com/actualbudget/actual/pull/8306) Enable the oxlint `no-useless-default-assignment` rule, disabling it only in packages that are not yet strict TS compatible — thanks @MatissJanis
- [#8311](https://github.com/actualbudget/actual/pull/8311) Scope the CI Lage cache key per job to fix the persistent cache miss — thanks @MatissJanis
- [#8305](https://github.com/actualbudget/actual/pull/8305) Cache Lage's real cache directory in CI so build and test results are reused across runs — thanks @MatissJanis
- [#8323](https://github.com/actualbudget/actual/pull/8323) Fix flaky schedules VRT test by increasing the timeout — thanks @matt-fidd
- [#8248](https://github.com/actualbudget/actual/pull/8248) Fix some flaky tests — thanks @matt-fidd
- [#8092](https://github.com/actualbudget/actual/pull/8092) Run the "do not merge" label check on merge_group events so it can be a required check in the merge queue. — thanks @MatissJanis
- [#8263](https://github.com/actualbudget/actual/pull/8263) Move publish jobs back to GitHub runners — thanks @matt-fidd
- [#8135](https://github.com/actualbudget/actual/pull/8135) Surface the AI usage and self-review expectations to contributors when they open a pull request — thanks @MatissJanis
- [#8254](https://github.com/actualbudget/actual/pull/8254) Migrate remaining CI workflows to depot action runners — thanks @MatissJanis
- [#8194](https://github.com/actualbudget/actual/pull/8194) Minify the web bundle while keeping original function and variable names so user-reported stack traces stay debuggable — thanks @MatissJanis
- [#8241](https://github.com/actualbudget/actual/pull/8241) Add payee locations documentation — thanks @mannkind
- [#8212](https://github.com/actualbudget/actual/pull/8212) Use Vite's `import.meta.env` instead of `process.env` for build-time `REACT_APP_*` variables in client-only desktop-client code. — thanks @StephenBrown2
- [#8278](https://github.com/actualbudget/actual/pull/8278) Reduce the number of bundled dependencies by replacing several with native browser APIs and small built-in helpers. — thanks @MatissJanis
- [#7963](https://github.com/actualbudget/actual/pull/7963) Allow descriptive filenames for release notes (no longer required to be named after the PR number). — thanks @MatissJanis
- [#8091](https://github.com/actualbudget/actual/pull/8091) ci: remove no longer necessary "environment" from release-notes ci job. — thanks @MatissJanis
- [#8304](https://github.com/actualbudget/actual/pull/8304) Replace `ts-node` with Node's native TypeScript support for internal scripts. — thanks @MatissJanis
- [#8326](https://github.com/actualbudget/actual/pull/8362) Reorganise the SimpleFIN key saving logic — thanks @matt-fidd
- [#8310](https://github.com/actualbudget/actual/pull/8310) Strip ANSI color codes in the `expectSnapshotWithDiffer` test helper so diff snapshots are deterministic regardless of terminal color detection. — thanks @MatissJanis
- [#8293](https://github.com/actualbudget/actual/pull/8293) Remove forced waits to speed up some Playwright tests — thanks @matt-fidd
- [#8284](https://github.com/actualbudget/actual/pull/8284) Move `typescript-strict-plugin` to `devDependencies` in `loot-core` — thanks @MatissJanis
- [#8303](https://github.com/actualbudget/actual/pull/8303) Add a `.vscode/extensions.json` so contributors are prompted to install the recommended oxc formatter, Playwright, and Vitest extensions. — thanks @MatissJanis

## 26.6.0

Release date: 2026-06-01

This release adds new reports, a new bank sync provider, a UI for budget automations (goal templates) and releases custom themes as stable, as well as numerous other fixes.

- [Crossover report](./reports/index.md#crossover-point) released as a first-party feature
- [Custom themes](./custom-themes.md) released as a first-party feature
- Redesigned bank sync configuration and account linking process
- Add Tag autocomplete when editing transaction notes
- Experimental: Add a [UI for budget automations](./experimental/budget-automation.md) (goal templates)
- Experimental: Add [Enable Banking integration](./advanced/bank-sync/enable-banking.md) as a bank sync provider
- Experimental: Add [Balance Forecast report](./experimental/balance-forecast-report.md)

:::warning Deprecation

Starting this release, rule action templating is deprecated in favour of formulae and will be removed in a future release. For more information, see [Rule Action Templating](./experimental/rule-templating.md).

:::

:::warning Docker

The `edge` tag has been renamed to `nightly`. If you follow pre-release images, please update your Docker configuration to pull `:nightly` or `:nightly-alpine`.

:::

**Docker Tag: 26.6.0**

<!-- release-notes:auto-generated -->

#### Features

- [#7310](https://github.com/actualbudget/actual/pull/7310) New Balance Forecast Report — thanks @samaluk
- [#7345](https://github.com/actualbudget/actual/pull/7345) Integrate Enable Banking as a bank sync provider — thanks @AurelDemiri
- [#7420](https://github.com/actualbudget/actual/pull/7420) Add 'Copy until year end' option to the per-category budget menu in tracking budget mode, which copies the current month's budgeted amount to all remaining months of the same calendar year. — thanks @nikhilweee
- [#7597](https://github.com/actualbudget/actual/pull/7597) Visual overhaul of the experimental budget automation UI — thanks @matt-fidd
- [#7654](https://github.com/actualbudget/actual/pull/7654) Added dropdown for tags when entering '#' on desktop and mobile — thanks @alecbakholdin
- [#7750](https://github.com/actualbudget/actual/pull/7750) Added an `R` keyboard shortcut for the "Make transfer" action when two conjugate transactions are selected. — thanks @nikhilweee
- [#7775](https://github.com/actualbudget/actual/pull/7775) Release custom themes as a stable feature. — thanks @MatissJanis
- [#7804](https://github.com/actualbudget/actual/pull/7804) Release Crossover report — thanks @youngcw

#### Enhancements

- [#7261](https://github.com/actualbudget/actual/pull/7261) Improve the search algorithm when selecting a payee or category — thanks @riid
- [#7449](https://github.com/actualbudget/actual/pull/7449) Redesign bank sync and add account flows around the new Bank Sync page. — thanks @lelemm
- [#7539](https://github.com/actualbudget/actual/pull/7539) CLI commands now cache downloaded budgets briefly, while the new `actual sync` command lets users refresh, inspect, or clear the local cache. — thanks @MatissJanis
- [#7600](https://github.com/actualbudget/actual/pull/7600) Merge now prioritizes transfers and is only allowed for same-account transactions — thanks @alecbakholdin
- [#7611](https://github.com/actualbudget/actual/pull/7611) Moved the bank sync indicator on mobile to the right side of the text — thanks @alecbakholdin
- [#7638](https://github.com/actualbudget/actual/pull/7638) Ensure mobile transaction amount field maintains consistent height when empty. — thanks @MatissJanis
- [#7639](https://github.com/actualbudget/actual/pull/7639) Add icons, placeholders, and dropdown chevrons to mobile transaction form fields for improved UI. — thanks @MatissJanis
- [#7682](https://github.com/actualbudget/actual/pull/7682) Improved Sankey chart handling of large datasets, better color mapping and many bug fixes. — thanks @emiltb
- [#7722](https://github.com/actualbudget/actual/pull/7722) No longer require transfers to have the same date — thanks @StephenBrown2
- [#7761](https://github.com/actualbudget/actual/pull/7761) Surface the backend init failures with a custom error screen and message. — thanks @MatissJanis
- [#7769](https://github.com/actualbudget/actual/pull/7769) Add `getNote` and `updateNote` to the public `@actual-app/api`, enabling programmatic read/write of category notes (templates, goals, etc.) without internal API access. — thanks @whlapinel
- [#7786](https://github.com/actualbudget/actual/pull/7786) CLI: hide hidden categories by default in list commands. — thanks @Matissjanis
- [#7790](https://github.com/actualbudget/actual/pull/7790) Automation UI: change dry run logic to only run on a single category — thanks @matt-fidd
- [#7791](https://github.com/actualbudget/actual/pull/7791) Automation UI: Add options section for one-off settings — thanks @matt-fidd
- [#7792](https://github.com/actualbudget/actual/pull/7792) Automation UI: Add long-term goal functionality — thanks @matt-fidd
- [#7810](https://github.com/actualbudget/actual/pull/7810) Automation UI: Allow "save by date" automations not to repeat — thanks @matt-fidd
- [#7811](https://github.com/actualbudget/actual/pull/7811) Automation UI: select the first automation when the modal opens — thanks @matt-fidd
- [#7815](https://github.com/actualbudget/actual/pull/7815) Automation UI: add end-of-month cleanup functionality — thanks @matt-fidd
- [#7823](https://github.com/actualbudget/actual/pull/7823) Automation UI: add spend from functionality — thanks @matt-fidd
- [#7841](https://github.com/actualbudget/actual/pull/7841) Add alternating row colors for the transaction table. — thanks @mnil
- [#7842](https://github.com/actualbudget/actual/pull/7842) Keep mobile page header mounted during navigation to eliminate flashing effects. — thanks @MatissJanis
- [#7864](https://github.com/actualbudget/actual/pull/7864) Tighten VRT per-pixel threshold to improve detection of faint overlays in screenshots. — thanks @MatissJanis
- [#7881](https://github.com/actualbudget/actual/pull/7881) Automation UI: add ability to increase/decrease historical and schedule templates — thanks @matt-fidd
- [#7882](https://github.com/actualbudget/actual/pull/7882) Added ability to create tags using the new tag autocomplete on mobile and desktop — thanks @alecbakholdin & @PuddleOfFat
- [#7906](https://github.com/actualbudget/actual/pull/7906) Automation UI: Add per-automation notes and a tooltip for budget page — thanks @matt-fidd
- [#7907](https://github.com/actualbudget/actual/pull/7907) Add animations to more reports cards — thanks @matt-fidd
- [#7913](https://github.com/actualbudget/actual/pull/7913) Schedules are now sorted alphabetically in the Automations UI. — thanks @mnil

#### Bugfixes

- [#7299](https://github.com/actualbudget/actual/pull/7299) Ensure automatic daily schedules are performed each day; deactivate 2-day lookback for payments — thanks @anoff
- [#7375](https://github.com/actualbudget/actual/pull/7375) Disable Inter font contextual alternates to prevent unwanted x→× character substitutions. — thanks @rudra496
- [#7511](https://github.com/actualbudget/actual/pull/7511) Prevent the generic "Something internally went wrong" error when adding a transaction after clearing the date field. DateSelect now restores the previous valid date on blur instead of saving an empty string that the server rejects. — thanks @tmchow
- [#7521](https://github.com/actualbudget/actual/pull/7521) Fix clearing pre-assigned category on new transactions in the category autocomplete modal. — thanks @yosofbadr & @youngcw
- [#7526](https://github.com/actualbudget/actual/pull/7526) Adds budgeted, received, balance and carryover to api for tracking budget — thanks @JSkinnerUK
- [#7623](https://github.com/actualbudget/actual/pull/7623) Fix infinite loop when applying remainder templates with an amount that can not be divided — thanks @matt-fidd
- [#7629](https://github.com/actualbudget/actual/pull/7629) Fix Category Group filtering for Budgeted custom reports. — thanks @Kelpy2004
- [#7632](https://github.com/actualbudget/actual/pull/7632) Fix Sankey income being shown as spent money, when payee was not set — thanks @emiltb
- [#7637](https://github.com/actualbudget/actual/pull/7637) Added logic to improve dropdown behavior when switching window focus — thanks @alecbakholdin
- [#7672](https://github.com/actualbudget/actual/pull/7672) Fixed Spending reports not preserving saved date range selections. — thanks @Aurora-Flipped
- [#7674](https://github.com/actualbudget/actual/pull/7674) Fix refresh (sync) icon centering in Titlebar. — thanks @Juulz
- [#7687](https://github.com/actualbudget/actual/pull/7687) Fix Cover Overspending dropdown closing when window is too narrow — thanks @emiltb
- [#7691](https://github.com/actualbudget/actual/pull/7691) Fix schedules not appearing on the mobile view when the date is changed by rules — thanks @matt-fidd
- [#7694](https://github.com/actualbudget/actual/pull/7694) Fix percentage calculation in automation UI error message — thanks @matt-fidd
- [#7704](https://github.com/actualbudget/actual/pull/7704) Fixed cannot read properties of null in throwIfNot200 (reading 'toLowerCase') — thanks @alecbakholdin
- [#7723](https://github.com/actualbudget/actual/pull/7723) Duplicated transactions are marked as uncleared and unlocked — thanks @youngcw
- [#7760](https://github.com/actualbudget/actual/pull/7760) Fix sporadic text blur in modals by removing unnecessary `will-change: transform` on the modal overlay. — thanks @totallynotjon
- [#7768](https://github.com/actualbudget/actual/pull/7768) Fix dashboard report widgets saved with the "Last month" live range restoring as static. — thanks @ADGJSD
- [#7774](https://github.com/actualbudget/actual/pull/7774) Mobile: add live value tracking for user input in mobile transactions. — thanks @MatissJanis
- [#7784](https://github.com/actualbudget/actual/pull/7784) Fix mobile bank sync indicators not updating live during sync. — thanks @MatissJanis
- [#7788](https://github.com/actualbudget/actual/pull/7788) Fix an issue where the CORS proxy could be bypassed. — thanks @MatissJanis
- [#7803](https://github.com/actualbudget/actual/pull/7803) Fix crossover report bugs — thanks @youngcw
- [#7808](https://github.com/actualbudget/actual/pull/7808) Fix the "Notes > has tags" transaction filter returning every transaction when the input is missing a `#` — it now matches nothing instead. — thanks @MaksZhukov
- [#7814](https://github.com/actualbudget/actual/pull/7814) Fix split transaction popover layout so translated buttons remain visible. — thanks @impetus82
- [#7840](https://github.com/actualbudget/actual/pull/7840) Fix docker healthcheck script and add backwards compatibility — thanks @matt-fidd
- [#7849](https://github.com/actualbudget/actual/pull/7849) Fix the Balance Forecast report's All future range. — thanks @samaluk
- [#7850](https://github.com/actualbudget/actual/pull/7850) Color the Balance Forecast line by zero-balance crossing. — thanks @samaluk
- [#7859](https://github.com/actualbudget/actual/pull/7859) Prevent exported CSV files from being interpreted as spreadsheet formulas when opened in Excel, LibreOffice Calc, or Google Sheets. — thanks @MatissJanis
- [#7861](https://github.com/actualbudget/actual/pull/7861) Update Dockerfile to ensure `yarn build:server` works after lage migration. — thanks @MatissJanis
- [#7862](https://github.com/actualbudget/actual/pull/7862) Restrict the sync-server secrets API to admins in OpenID mode so non-admin users can no longer enumerate configured bank-sync integrations. — thanks @MatissJanis
- [#7869](https://github.com/actualbudget/actual/pull/7869) Preserve categories from QIF transaction imports so they can appear in the import review modal. — thanks @mturac
- [#7878](https://github.com/actualbudget/actual/pull/7878) Fix CSV import previews showing false updates when a mapped category does not exist. — thanks @mturac
- [#7889](https://github.com/actualbudget/actual/pull/7889) Fix live custom report date ranges when opening filtered transactions. — thanks @Haldoctor
- [#7890](https://github.com/actualbudget/actual/pull/7890) Use flags provided by GoCardless to detect banks with special continuous access requirements — thanks @matt-fidd
- [#7891](https://github.com/actualbudget/actual/pull/7891) Validate transaction amounts as integers during import to prevent data entry errors. — thanks @KarelTestSpecial
- [#7902](https://github.com/actualbudget/actual/pull/7902) Show schedule names in upcoming transaction notes again. — thanks @GHX5T-SOL
- [#7903](https://github.com/actualbudget/actual/pull/7903) Fix handling of negative budgeting and "positive" spending in Sankey chart — thanks @emiltb
- [#7905](https://github.com/actualbudget/actual/pull/7905) Make percentage inputs in budget automations more consistent — thanks @matt-fidd
- [#7909](https://github.com/actualbudget/actual/pull/7909) Automations UI: gray out the icon when the UI isn't the active source — thanks @matt-fidd
- [#7917](https://github.com/actualbudget/actual/pull/7917) Fix `yarn typecheck` MODULE_NOT_FOUND error on Apple Silicon — thanks @clintharris
- [#7930](https://github.com/actualbudget/actual/pull/7930) Fix off-by-one error with Enable Banking trying to sync 91 days instead of the max 90 days. — thanks @mnil
- [#7940](https://github.com/actualbudget/actual/pull/7940) Invalidate disabled user sessions when using OpenID. — thanks @MatissJanis
- [#7955](https://github.com/actualbudget/actual/pull/7955) Fix Balance Forecast double-counting posted split transactions. — thanks @samaluk
- [#7971](https://github.com/actualbudget/actual/pull/7971) Fix OIDC login on iOS — thanks @MikesGlitch
- [#7978](https://github.com/actualbudget/actual/pull/7978) Fix fatal error preventing PWA launch when offline on iOS devices. — thanks @MatissJanis

#### Maintenance

- [#7535](https://github.com/actualbudget/actual/pull/7535) crdt: move from 'google-protobuf' to '@bufbuild/protobuf' — thanks @MatissJanis
- [#7560](https://github.com/actualbudget/actual/pull/7560) Added ErrorBoundary wrapping to the Modal component to gracefully handle runtime errors in modal dialogs. — thanks @diodijon
- [#7602](https://github.com/actualbudget/actual/pull/7602) Build scripts: port browser build version to using lage — thanks @MatissJanis
- [#7620](https://github.com/actualbudget/actual/pull/7620) Increase test coverage for budget templates — thanks @matt-fidd
- [#7635](https://github.com/actualbudget/actual/pull/7635) Fix release note generation script failing when conflicting changes are present — thanks @matt-fidd
- [#7640](https://github.com/actualbudget/actual/pull/7640) Make release note generation script respect cherry picked commits — thanks @matt-fidd
- [#7641](https://github.com/actualbudget/actual/pull/7641) Refactor VRT workflow to enable parallel execution of browser and desktop tests. — thanks @MatissJanis
- [#7642](https://github.com/actualbudget/actual/pull/7642) TypeScript: fix running TS on test files — thanks @MatissJanis
- [#7655](https://github.com/actualbudget/actual/pull/7655) Fix the release notes link in the pull request template. — thanks @arjunrawal1
- [#7664](https://github.com/actualbudget/actual/pull/7664) Enable automatic issue enrichment in CodeRabbit configuration — thanks @MatissJanis
- [#7670](https://github.com/actualbudget/actual/pull/7670) Replace support contact link with auto-closing tech support issue template. — thanks @MatissJanis
- [#7693](https://github.com/actualbudget/actual/pull/7693) Link budget automation UI experimental feature to a feedback issue — thanks @matt-fidd
- [#7699](https://github.com/actualbudget/actual/pull/7699) Fix VRT update workflow failing — thanks @matt-fidd
- [#7702](https://github.com/actualbudget/actual/pull/7702) Refactor module resolution to load `@actual-app/crdt` from source during development. — thanks @MatissJanis
- [#7712](https://github.com/actualbudget/actual/pull/7712) Fix the desktop app dev mode not starting successfully — thanks @MikesGlitch
- [#7728](https://github.com/actualbudget/actual/pull/7728) Update the preview-builds contributing doc to reflect the current `deploy-preview-{pr-number}.demo.actualbudget.org` URL pattern and mention the Storybook and website previews. — thanks @nikhilweee
- [#7729](https://github.com/actualbudget/actual/pull/7729) Document the Dev Container and Docker Compose options as alternatives to local Node and Yarn setup in the contributor development-setup guide. — thanks @nikhilweee
- [#7740](https://github.com/actualbudget/actual/pull/7740) Improve Github workflows with suggestions from the code scan. — thanks @MikesGlitch
- [#7742](https://github.com/actualbudget/actual/pull/7742) Fix disabled settings of the bank sync options — thanks @youngcw
- [#7755](https://github.com/actualbudget/actual/pull/7755) Fix npm dependency caching in publish-npm-packages workflow by removing cache disabling setting. — thanks @MatissJanis
- [#7757](https://github.com/actualbudget/actual/pull/7757) Alter desktop app publish workflow to publish to Microsoft store after release is published — thanks @MikesGlitch
- [#7780](https://github.com/actualbudget/actual/pull/7780) Stabilize size comparison workflow by pinning artifact downloads to specific run IDs. — thanks @MatissJanis
- [#7781](https://github.com/actualbudget/actual/pull/7781) Fix update-vrt workflow — thanks @MatissJanis
- [#7783](https://github.com/actualbudget/actual/pull/7783) Fix /update-vrt merge step failing on Playwright container with `shopt: not found` — thanks @MatissJanis
- [#7794](https://github.com/actualbudget/actual/pull/7794) Persist end-of-month cleanup templates in the database — thanks @matt-fidd
- [#7800](https://github.com/actualbudget/actual/pull/7800) Link feedback issue to the Enable Banking experimental feature — thanks @matt-fidd
- [#7802](https://github.com/actualbudget/actual/pull/7802) Fix `/update-vrt` screenshot merge operation when exactly one patch is generated — thanks @MatissJanis
- [#7805](https://github.com/actualbudget/actual/pull/7805) Require an `@actual-app/crdt` version bump when files in `packages/crdt` change, and automatically publish the new version to npm once merged. — thanks @MatissJanis
- [#7806](https://github.com/actualbudget/actual/pull/7806) Fix flaky API test timeouts and use a synchronous file write in the sync-server upload test — thanks @MatissJanis
- [#7809](https://github.com/actualbudget/actual/pull/7809) Clean up GoCardless bank factory loading process — thanks @matt-fidd
- [#7813](https://github.com/actualbudget/actual/pull/7813) Replace any-typed Modal in undo state with a defined structural type. — thanks @MatissJanis
- [#7817](https://github.com/actualbudget/actual/pull/7817) Add a GitHub Actions workflow that labels `[AI]`-prefixed pull requests as "AI generated". — thanks @MatissJanis
- [#7818](https://github.com/actualbudget/actual/pull/7818) CRDT: release v3.0.0 — thanks @MatissJanis
- [#7819](https://github.com/actualbudget/actual/pull/7819) Automation UI: tweak font colors to be more readable — thanks @matt-fidd
- [#7825](https://github.com/actualbudget/actual/pull/7825) Disable postinstall scripts except for an allowlist — thanks @jfdoming
- [#7826](https://github.com/actualbudget/actual/pull/7826) Fix some issues with GitHub actions caught by zizmor — thanks @jfdoming
- [#7832](https://github.com/actualbudget/actual/pull/7832) Automation UI: various tweaks and fixes — thanks @matt-fidd
- [#7844](https://github.com/actualbudget/actual/pull/7844) Split the release process into two branches — thanks @matt-fidd
- [#7845](https://github.com/actualbudget/actual/pull/7845) Update package.json for @actual-app/crdt with missing metadata. — thanks @MatissJanis
- [#7846](https://github.com/actualbudget/actual/pull/7846) Add explicit permissions to GitHub Actions workflows for enhanced security and token scope control. — thanks @MatissJanis
- [#7847](https://github.com/actualbudget/actual/pull/7847) Run sync-server test files sequentially to avoid races on the shared account.sqlite database. — thanks @MatissJanis
- [#7851](https://github.com/actualbudget/actual/pull/7851) Convert built-in themes from TypeScript modules to plain CSS files. — thanks @MatissJanis
- [#7852](https://github.com/actualbudget/actual/pull/7852) Refactor workflows to utilize native `gh` CLI commands instead of third-party GitHub Actions. — thanks @MatissJanis
- [#7856](https://github.com/actualbudget/actual/pull/7856) Reference dedicated environments for workflows that consume secrets, satisfying zizmor's `secrets-without-environment` audit. — thanks @MatissJanis
- [#7858](https://github.com/actualbudget/actual/pull/7858) Fix template injection in setup action's Lage cache step. — thanks @MatissJanis
- [#7860](https://github.com/actualbudget/actual/pull/7860) Upgrade `vite-plugin-node-polyfills` to 0.27.0. — thanks @MatissJanis
- [#7865](https://github.com/actualbudget/actual/pull/7865) Deprecate rule action templating in favour of formulae — thanks @matt-fidd
- [#7898](https://github.com/actualbudget/actual/pull/7898) Swap Docker naming from edge to nightly. — thanks @matt-fidd
- [#7901](https://github.com/actualbudget/actual/pull/7901) Fix Docker nightly tag naming — thanks @matt-fidd
- [#7904](https://github.com/actualbudget/actual/pull/7904) Convert GoCardless sync-server code to Typescript — thanks @matt-fidd
- [#7908](https://github.com/actualbudget/actual/pull/7908) Fix zizmor issues with release workflows — thanks @matt-fidd
- [#7939](https://github.com/actualbudget/actual/pull/7939) Update Alpine base image for sync-server Docker image to version 3.23.4. — thanks @camcast3
- [#7965](https://github.com/actualbudget/actual/pull/7965) Update Playwright tests to use fixed version strings for consistent test behavior. — thanks @MatissJanis

## 26.5.1 & 26.5.2

Release date: 2026-05-08

This patch release delivers bugfixes for authentication rate limiting, self-signed certificate handling, and UUID generation compatibility in insecure context (HTTP).

**Note:** versions 26.5.1 and 26.5.2 are functionally identical. The additional release was created solely to resolve an issue with publishing on the Windows Store.

**Docker Tag: 26.5.1 / 26.5.2**

#### Bugfixes

- [#7707](https://github.com/actualbudget/actual/pull/7707) Count only failed login attempts against the authentication rate limit — thanks @danielhopkins
- [#7713](https://github.com/actualbudget/actual/pull/7713) Fix Desktop app self-signed certificates functionality — thanks @MikesGlitch
- [#7734](https://github.com/actualbudget/actual/pull/7734) Revert UUID generation to use `uuid` library instead of `crypto.randomUUID()`. — thanks @MatissJanis

## 26.5.0

Release date: 2026-05-03

This release introduces powerful new reporting capabilities as well as numerous fixes:

- Experimental: Age of Money and Sankey Diagram reports
- Experimental: Custom themes expanded with five new community themes (Nord, Ilavenil, Gruvbox Light/Dark, You Need A Theme Light/Dark)
- Tax-style distribution in split transactions

**Docker Tag: 26.5.0**

<!-- release-notes:auto-generated -->

#### Features

- [#6685](https://github.com/actualbudget/actual/pull/6685) Added Age of Money report. — thanks @sztomi
- [#7220](https://github.com/actualbudget/actual/pull/7220) Add Sankey diagram report with two view modes (spent and budgeted) to visualize money flow through categories — thanks @emiltb & @andrewhumble

#### Enhancements

- [#7116](https://github.com/actualbudget/actual/pull/7116) Add Category Group support to Budget Analysis Report — thanks @tabedzki
- [#7217](https://github.com/actualbudget/actual/pull/7217) Add "Last 30 days" date range option to custom reports live mode — thanks @kenkuo
- [#7257](https://github.com/actualbudget/actual/pull/7257) Add option to distribute remaining amount proportionally — thanks @victle
- [#7335](https://github.com/actualbudget/actual/pull/7335) Add BALANCE_OF function to rules formulas for other account balances — thanks @StephenBrown2
- [#7346](https://github.com/actualbudget/actual/pull/7346) Add CLP currency — thanks @vectorcrumb
- [#7378](https://github.com/actualbudget/actual/pull/7378) cli: account ordering, better agent instructions, fix types — thanks @MatissJanis
- [#7382](https://github.com/actualbudget/actual/pull/7382) Add error boundary to dashboard widgets, displaying fallback UI for rendering failures. — thanks @MatissJanis
- [#7392](https://github.com/actualbudget/actual/pull/7392) Clarify that end-to-end encryption only protects budget data, excluding bank sync tokens. — thanks @MatissJanis
- [#7423](https://github.com/actualbudget/actual/pull/7423) Change formatting of reconcile form for clarity and ease of use. — thanks @Juulz
- [#7432](https://github.com/actualbudget/actual/pull/7432) Add rate limiting to authentication endpoints to prevent brute-force attacks. — thanks @actualbudget
- [#7434](https://github.com/actualbudget/actual/pull/7434) Add per-schedule custom upcoming length override, allowing each schedule to have its own "upcoming" notification window instead of using only the global setting. — thanks @jreniel
- [#7437](https://github.com/actualbudget/actual/pull/7437) Add scoped ErrorBoundary to Rules page to contain rendering crashes. — thanks @tmchow
- [#7441](https://github.com/actualbudget/actual/pull/7441) 🎨 You Need A Theme Light, based on 2026 nYNAB light — thanks @Juulz
- [#7442](https://github.com/actualbudget/actual/pull/7442) Add more filtering options for transactions in Spent mode of the Sankey chart — thanks @emiltb
- [#7447](https://github.com/actualbudget/actual/pull/7447) 🎨 You Need A Theme Dark, based on 2026 nYNAB dark theme colors. — thanks @Juulz
- [#7476](https://github.com/actualbudget/actual/pull/7476) Added a new Sankey Options menu with a toggle to view values as percentages. — thanks @emiltb
- [#7495](https://github.com/actualbudget/actual/pull/7495) Custom Themes: custom CSS overrides now persist across theme changes and show a visible indicator next to the Theme dropdown when active — thanks @MatissJanis
- [#7513](https://github.com/actualbudget/actual/pull/7513) Add nord theme to custom catalog — thanks @aadhithbala
- [#7543](https://github.com/actualbudget/actual/pull/7543) Added theme Ilavenil to custom theme catalog — thanks @aadhithbala
- [#7571](https://github.com/actualbudget/actual/pull/7571) Add Gruvbox Light and Gruvbox Dark custom themes to the theme catalog. — thanks @Dakyne
- [#7581](https://github.com/actualbudget/actual/pull/7581) API: export model types via "@actual-app/api/models". — thanks @MatissJanis
- [#7582](https://github.com/actualbudget/actual/pull/7582) Optimize Sankey chart datamodel to include income sources, allow layer filtering and better budget handling — thanks @emiltb
- [#7605](https://github.com/actualbudget/actual/pull/7605) Make double Ctrl-f trigger browser find — thanks @jfdoming
- [#7610](https://github.com/actualbudget/actual/pull/7610) Reimport Deleted is now on by default and persisted between imports — thanks @alecbakholdin

#### Bugfixes

- [#7242](https://github.com/actualbudget/actual/pull/7242) Fix `api.updateTransaction()` corrupting split parent transactions when doing partial updates — thanks @lwarrenthompson
- [#7253](https://github.com/actualbudget/actual/pull/7253) Custom Themes: improved responsiveness of the theme catalog — thanks @MatissJanis
- [#7269](https://github.com/actualbudget/actual/pull/7269) Show confirmation dialog when editing/duplicating/deleting transfers where the other half is reconciled — thanks @matt-fidd
- [#7270](https://github.com/actualbudget/actual/pull/7270) Fix transaction quick search incorrectly treating "?" and "%" as wildcards, causing all transactions to be returned instead of only those matching the literal character — thanks @eduardopio03
- [#7283](https://github.com/actualbudget/actual/pull/7283) Standardise ledger scrolling when using keyboard shortcuts — thanks @JSkinnerUK
- [#7284](https://github.com/actualbudget/actual/pull/7284) Handle normalisation of some common non-latin diacritic characters, ł, ø, ß, œ. — thanks @JSkinnerUK
- [#7296](https://github.com/actualbudget/actual/pull/7296) Fix Net Worth graph showing a time-interval less than specified — thanks @emiltb
- [#7304](https://github.com/actualbudget/actual/pull/7304) Fix UUID showing when switching filter operators — thanks @sk10727-a11y
- [#7324](https://github.com/actualbudget/actual/pull/7324) Fixes transaction query by tag when tag starts with $ — thanks @gust0717
- [#7347](https://github.com/actualbudget/actual/pull/7347) Update code to record timestamp from account linking using handleSyncResponse. — thanks @JkBoyo
- [#7356](https://github.com/actualbudget/actual/pull/7356) Fix custom report editor retaining unsaved settings when navigating between routes. — thanks @tmchow
- [#7368](https://github.com/actualbudget/actual/pull/7368) Allow end to end encryption of budget files in the desktop apps — thanks @pickle-and-pork
- [#7373](https://github.com/actualbudget/actual/pull/7373) Fix date variable in rule formulas — thanks @youngcw
- [#7381](https://github.com/actualbudget/actual/pull/7381) Fix crash when viewing account ledger with expired recurring schedules. — thanks @MatissJanis
- [#7428](https://github.com/actualbudget/actual/pull/7428) Fix path traversal vulnerability in file upload sanitization — thanks @MatissJanis
- [#7453](https://github.com/actualbudget/actual/pull/7453) Fixes unlocking on child split transactions — thanks @JSkinnerUK
- [#7460](https://github.com/actualbudget/actual/pull/7460) Fix bug where total selected balance is not shown when it is zero — thanks @Kennedy242
- [#7468](https://github.com/actualbudget/actual/pull/7468) Ship .d.ts declaration files from @actual-app/core so that downstream API consumers with strict TypeScript settings no longer get type errors. — thanks @MatissJanis
- [#7478](https://github.com/actualbudget/actual/pull/7478) Resolve subpath imports when running server locally — thanks @MatissJanis
- [#7487](https://github.com/actualbudget/actual/pull/7487) Fix bank sync account linking modal being disabled when relinking existing accounts — thanks @matt-fidd
- [#7496](https://github.com/actualbudget/actual/pull/7496) Fixes inconsistency between web UI and mobile UI where make transfer is not available on uncategorized transaction menu. — thanks @tempiz
- [#7515](https://github.com/actualbudget/actual/pull/7515) Fix unreadable "Use Regular Expressions" checkbox label in the notes find-and-replace modal by applying the correct theme color. — thanks @JasmineLCY
- [#7522](https://github.com/actualbudget/actual/pull/7522) Fix runImport failing when ACTUAL_DATA_DIR environment variable is not set — thanks @matt-fidd
- [#7524](https://github.com/actualbudget/actual/pull/7524) Fix build error with typescript v6 — thanks @matt-fidd
- [#7532](https://github.com/actualbudget/actual/pull/7532) Fix error when clearing the payee field of a transaction — thanks @matt-fidd
- [#7564](https://github.com/actualbudget/actual/pull/7564) Fix Docker container failing to start due to unresolved workspace dependencies. — thanks @MatissJanis
- [#7565](https://github.com/actualbudget/actual/pull/7565) crdt: fix nightly publishing of the packages — thanks @MatissJanis
- [#7572](https://github.com/actualbudget/actual/pull/7572) Fix transaction row drag interfering with inline text edits. — thanks @StephenBrown2
- [#7608](https://github.com/actualbudget/actual/pull/7608) Disallow reconfiguring OpenID after initialization — thanks @jfdoming
- [#7619](https://github.com/actualbudget/actual/pull/7619) Sankey card should follow report settings — thanks @matt-fidd
- [#7623](https://github.com/actualbudget/actual/pull/7623) Fix infinite loop when applying remainder templates with an amount that can not be divided — thanks @matt-fidd
- [#7632](https://github.com/actualbudget/actual/pull/7632) Fix Sankey income being shown as spent money, when payee was not set — thanks @emiltb
- [#7656](https://github.com/actualbudget/actual/pull/7656) Fix shared worker resumption after tab suspend — thanks @jfdoming

#### Maintenance

- [#6815](https://github.com/actualbudget/actual/pull/6815) Skip release notes generation for pull requests that contain only documentation changes. — thanks @StephenBrown2
- [#7254](https://github.com/actualbudget/actual/pull/7254) Remove special "\*.browser.ts" file extension; remove file resolutions via alias (prefer conditions) — thanks @MatissJanis
- [#7281](https://github.com/actualbudget/actual/pull/7281) Fix yarn generate:icons command — thanks @JSkinnerUK
- [#7344](https://github.com/actualbudget/actual/pull/7344) Add claude code worktree folder to .gitignore — thanks @MatissJanis
- [#7350](https://github.com/actualbudget/actual/pull/7350) Remove some unused/unnecessary dependencies — thanks @matt-fidd
- [#7352](https://github.com/actualbudget/actual/pull/7352) Replace nordigen-node with our own GoCardless implementation — thanks @matt-fidd
- [#7354](https://github.com/actualbudget/actual/pull/7354) Fix useless assignments to local variables — thanks @matt-fidd
- [#7355](https://github.com/actualbudget/actual/pull/7355) Pin minimatch versions to resolve vulnerability reports — thanks @matt-fidd
- [#7360](https://github.com/actualbudget/actual/pull/7360) Add documentation for bypassing self-signed SSL certificate verification in CLI usage. — thanks @MatissJanis
- [#7367](https://github.com/actualbudget/actual/pull/7367) Bump electron dependencies — thanks @dependabot & @matt-fidd
- [#7380](https://github.com/actualbudget/actual/pull/7380) Bump lodash from 4.17.23 to 4.18.1 — thanks @dependabot
- [#7383](https://github.com/actualbudget/actual/pull/7383) Improved module resolution for better platform compatibility. — thanks @MatissJanis
- [#7393](https://github.com/actualbudget/actual/pull/7393) Improve post-checkout hook to automatically install dependencies for newly created git worktrees. — thanks @MatissJanis
- [#7397](https://github.com/actualbudget/actual/pull/7397) Add documentation for configuring Docker health checks with self-signed certificates using `NODE_EXTRA_CA_CERTS`. — thanks @Kennedy242
- [#7398](https://github.com/actualbudget/actual/pull/7398) Bump vite from 8.0.0 to 8.0.5 — thanks @dependabot
- [#7406](https://github.com/actualbudget/actual/pull/7406) Consolidate all GitHub actions into the main repository — thanks @matt-fidd
- [#7407](https://github.com/actualbudget/actual/pull/7407) Improve release note actions — thanks @matt-fidd
- [#7408](https://github.com/actualbudget/actual/pull/7408) Improve release automation to generate docs pages directly from release notes — thanks @matt-fidd
- [#7411](https://github.com/actualbudget/actual/pull/7411) Fix redirect to login page after signing out of a server — thanks @matt-fidd
- [#7412](https://github.com/actualbudget/actual/pull/7412) Moving View styles into the component library — thanks @MikesGlitch
- [#7417](https://github.com/actualbudget/actual/pull/7417) Migrate svg add-attribute plugin to typescript — thanks @JSkinnerUK
- [#7418](https://github.com/actualbudget/actual/pull/7418) Change release automation to stop us from requiring a merge freeze every month — thanks @matt-fidd
- [#7429](https://github.com/actualbudget/actual/pull/7429) Migrate loot-core internal imports to use Node.js subpath imports (`#server/*`, `#shared/*`, etc.) — thanks @MatissJanis
- [#7430](https://github.com/actualbudget/actual/pull/7430) Pin check-spelling GitHub Actions to commit SHAs in docs-spelling workflow — thanks @MatissJanis
- [#7431](https://github.com/actualbudget/actual/pull/7431) Update browserslist caniuse-lite database — thanks @MatissJanis
- [#7433](https://github.com/actualbudget/actual/pull/7433) Fix script injection patterns in GitHub Actions workflows — thanks @actualbudget
- [#7445](https://github.com/actualbudget/actual/pull/7445) Update Docs to the latest Docusaurus — thanks @MikesGlitch
- [#7446](https://github.com/actualbudget/actual/pull/7446) Standardise module imports in desktop-client — thanks @MatissJanis
- [#7448](https://github.com/actualbudget/actual/pull/7448) Add input validation for release notes and refactor credential handling in GitHub workflows. — thanks @MatissJanis
- [#7461](https://github.com/actualbudget/actual/pull/7461) Update pre-commit hook configuration so it auto-executes. — thanks @MatissJanis
- [#7462](https://github.com/actualbudget/actual/pull/7462) Standardise module imports across all packages — thanks @MatissJanis
- [#7463](https://github.com/actualbudget/actual/pull/7463) Upgrade oxlint, oxfmt, and oxlint-tsgolint to latest versions. — thanks @MatissJanis
- [#7465](https://github.com/actualbudget/actual/pull/7465) Add GitHub Actions check step via `zizmor` — thanks @jfdoming
- [#7466](https://github.com/actualbudget/actual/pull/7466) Refactor browser mode configuration to use `--mode=browser` instead of an environment variable. — thanks @MatissJanis
- [#7467](https://github.com/actualbudget/actual/pull/7467) Add ESLint rule to enforce architectural boundaries and prevent import violations. — thanks @MatissJanis
- [#7469](https://github.com/actualbudget/actual/pull/7469) Add publishConfig.imports sync validator with pre-commit integration — thanks @MatissJanis
- [#7480](https://github.com/actualbudget/actual/pull/7480) Clean up installed dependencies — thanks @MatissJanis
- [#7484](https://github.com/actualbudget/actual/pull/7484) Add desktop app test to check sync server status — thanks @MikesGlitch
- [#7490](https://github.com/actualbudget/actual/pull/7490) Fix the Electron Playwright VRT setup — thanks @MikesGlitch
- [#7493](https://github.com/actualbudget/actual/pull/7493) Update sync error message — thanks @youngcw
- [#7494](https://github.com/actualbudget/actual/pull/7494) Added desktop app tests to ensure budget export saves to disk — thanks @MikesGlitch
- [#7497](https://github.com/actualbudget/actual/pull/7497) Add scoped error boundaries to prevent feature-level crashes from taking down the entire app — thanks @tempiz
- [#7499](https://github.com/actualbudget/actual/pull/7499) Remove duplicate exclusion of package.json and package-lock.json from documentation spelling checks. — thanks @MatissJanis
- [#7503](https://github.com/actualbudget/actual/pull/7503) Optimize CI e2e tests by using pre-built bundles, reducing build time. — thanks @MatissJanis
- [#7506](https://github.com/actualbudget/actual/pull/7506) Bump various dependencies — thanks @matt-fidd
- [#7507](https://github.com/actualbudget/actual/pull/7507) Bump GitHub actions — thanks @matt-fidd
- [#7508](https://github.com/actualbudget/actual/pull/7508) Upgrade eslint to v10 and improve lint plugin performance — thanks @matt-fidd
- [#7520](https://github.com/actualbudget/actual/pull/7520) Clean up some GitHub code quality findings — thanks @matt-fidd
- [#7523](https://github.com/actualbudget/actual/pull/7523) Fix potentially inconsistent state updates — thanks @matt-fidd
- [#7527](https://github.com/actualbudget/actual/pull/7527) Consolidate the internal naming patterns used for budget types — thanks @matt-fidd
- [#7528](https://github.com/actualbudget/actual/pull/7528) Remove unused dependencies — thanks @matt-fidd
- [#7529](https://github.com/actualbudget/actual/pull/7529) Remove some dependencies that can now be replaced by Node.js builtins — thanks @matt-fidd
- [#7533](https://github.com/actualbudget/actual/pull/7533) Run `zizmor` auto-fix tool — thanks @jfdoming
- [#7534](https://github.com/actualbudget/actual/pull/7534) crdt: typecheck test files; fix lint issues — thanks @MatissJanis
- [#7536](https://github.com/actualbudget/actual/pull/7536) Update storybook logo and fonts to match the docs site — thanks @MikesGlitch
- [#7537](https://github.com/actualbudget/actual/pull/7537) Migrate CRDT package build to Vite and generate bundle statistics for CI/CD. — thanks @MatissJanis
- [#7538](https://github.com/actualbudget/actual/pull/7538) Disable bundle minification so production error messages and stack traces are human-readable — thanks @actualbudget
- [#7541](https://github.com/actualbudget/actual/pull/7541) Server: consume latest version of crdt package — thanks @MatissJanis
- [#7547](https://github.com/actualbudget/actual/pull/7547) Disable fail-fast in Electron build workflows to allow all matrix jobs to complete independently. — thanks @MatissJanis
- [#7548](https://github.com/actualbudget/actual/pull/7548) docs: AI usage policy for contributors — thanks @MatissJanis
- [#7551](https://github.com/actualbudget/actual/pull/7551) Share the CI dependency install across `check.yml` and `build.yml` jobs via a single upstream `setup` job to cut redundant `yarn install` runs on cache-cold workflow runs. — thanks @actualbudget
- [#7553](https://github.com/actualbudget/actual/pull/7553) Remove guidance on redundant inline type imports from TypeScript code style documentation. — thanks @MatissJanis
- [#7555](https://github.com/actualbudget/actual/pull/7555) Reduce permissions in `stale` workflow — thanks @jfdoming
- [#7556](https://github.com/actualbudget/actual/pull/7556) Enable [Trusted Publishing](https://docs.npmjs.com/trusted-publishers) for nightly `npm` packages — thanks @jfdoming
- [#7566](https://github.com/actualbudget/actual/pull/7566) Custom Themes: nightly scan to catch broken themes — thanks @MatissJanis
- [#7574](https://github.com/actualbudget/actual/pull/7574) Fix trusted publishing by installing npm version 11.5.1 — thanks @jfdoming
- [#7577](https://github.com/actualbudget/actual/pull/7577) Update nightly package publishing workflow to use Node.js 24 — thanks @jfdoming
- [#7578](https://github.com/actualbudget/actual/pull/7578) Add repository details to package.json files — thanks @matt-fidd
- [#7579](https://github.com/actualbudget/actual/pull/7579) Enable trusted publishing for release `npm` packages — thanks @jfdoming
- [#7583](https://github.com/actualbudget/actual/pull/7583) Consolidate release and nightly npm publishing workflow — thanks @jfdoming
- [#7587](https://github.com/actualbudget/actual/pull/7587) Switch from tsgo development channel to beta — thanks @matt-fidd
- [#7595](https://github.com/actualbudget/actual/pull/7595) Notify Discord when the nightly custom theme catalog scan fails. — thanks @MatissJanis
- [#7606](https://github.com/actualbudget/actual/pull/7606) Migrate file service to TypeScript — thanks @jfdoming
- [#7609](https://github.com/actualbudget/actual/pull/7609) Enable stricter electron build options — thanks @jfdoming
- [#7613](https://github.com/actualbudget/actual/pull/7613) Bump postcss from 8.5.8 to 8.5.10 — thanks @jfdoming
- [#7620](https://github.com/actualbudget/actual/pull/7620) Increase test coverage for budget templates — thanks @matt-fidd
- [#7635](https://github.com/actualbudget/actual/pull/7635) Fix release note generation script failing when conflicting changes are present — thanks @matt-fidd
- [#7640](https://github.com/actualbudget/actual/pull/7640) Make release note generation script respect cherry picked commits — thanks @matt-fidd

## 26.4.0

Release date: 2026-04-05

This release contains the following notable improvements, along with numerous fixes:

- Reorder transactions by drag and drop when they share the same date
- Concentric donut charts that show category groups in an outer ring
- Smarter autocomplete with an improved search algorithm for payees and categories
- Experimental: Payee Locations: Actual can now remember where you've used a payee and suggest payees based on nearby locations
- Experimental: Actual CLI: a new command-line tool for interacting with your budget, see [the docs](./api/cli.md) to get started

**Docker Tag: 26.4.0**

#### Features

- [#6157](https://github.com/actualbudget/actual/pull/6157) MVP for payee locations support, including YNAB5 import — thanks @mannkind
- [#6653](https://github.com/actualbudget/actual/pull/6653) Add drag&drop reordering for transactions within the same day — thanks @StephenBrown2
- [#7208](https://github.com/actualbudget/actual/pull/7208) Actual-cli: tool for accessing your budget via the command line. Useful for AI agents — thanks @MatissJanis

#### Enhancements

- [#6414](https://github.com/actualbudget/actual/pull/6414) Add the ability to use Formula Rules when setting the split amount. — thanks @sjones512
- [#6620](https://github.com/actualbudget/actual/pull/6620) Add notes to monthly budget cell — thanks @erwannc
- [#6693](https://github.com/actualbudget/actual/pull/6693) Display/save refill templates — thanks @jfdoming
- [#6903](https://github.com/actualbudget/actual/pull/6903) Add a new budgeted type to the custom report widget. — thanks @diepala
- [#6972](https://github.com/actualbudget/actual/pull/6972) Improve autocomplete sorting with tiered ranking for payee and category dropdowns — thanks @J-LCRX
- [#7005](https://github.com/actualbudget/actual/pull/7005) Change Titlebar 'Sync' to syncing icon only to alleviate confusion with Bank Sync. Add disabled state and aria disabled label when offline. — thanks @Juulz
- [#7038](https://github.com/actualbudget/actual/pull/7038) Introduce concentric donut chart for categories in custom reports — thanks @karimkodera
- [#7069](https://github.com/actualbudget/actual/pull/7069) Converted Electron backups to zip with metadata.json for easy importing — thanks @MikesGlitch
- [#7071](https://github.com/actualbudget/actual/pull/7071) Refactor account hooks to return full React Query states, enhancing data handling and component integration. — thanks @joel-jeremy
- [#7078](https://github.com/actualbudget/actual/pull/7078) Add BUDGET_QUERY and QUERY_EXTRACT functions for formula-based budget analysis. — thanks @sys044
- [#7095](https://github.com/actualbudget/actual/pull/7095) Add New Taiwan Dollar (TWD) to the list of available currencies. — thanks @yhc0712
- [#7101](https://github.com/actualbudget/actual/pull/7101) Add an option to swap payee/memo when importing transaction from file. — thanks @sylvercode
- [#7111](https://github.com/actualbudget/actual/pull/7111) Reload server version when visibility to the page changes — thanks @MatissJanis
- [#7139](https://github.com/actualbudget/actual/pull/7139) Add "only import transactions since" to import dialog — thanks @kivikakk
- [#7144](https://github.com/actualbudget/actual/pull/7144) Sort theme catalog items alphabetically by name for improved user interface organization. — thanks @MatissJanis
- [#7145](https://github.com/actualbudget/actual/pull/7145) Custom Themes: separate light and dark theme options when selecting "system default" theme. — thanks @MatissJanis
- [#7151](https://github.com/actualbudget/actual/pull/7151) Add "Notion-inspired Dark Mode" custom theme to the theme catalogue — thanks @vcruzdesigns
- [#7181](https://github.com/actualbudget/actual/pull/7181) Enable strict linting for template expressions, ensuring better error handling and message clarity. — thanks @MatissJanis
- [#7188](https://github.com/actualbudget/actual/pull/7188) Add a confirmation modal when users merge payees in /payees — thanks @AsgerMogensen
- [#7194](https://github.com/actualbudget/actual/pull/7194) Add light/dark mode specificity to custom themes — thanks @MatissJanis
- [#7207](https://github.com/actualbudget/actual/pull/7207) Add admin and password authentication requirements for changing passwords in sessions. — thanks @MatissJanis
- [#7236](https://github.com/actualbudget/actual/pull/7236) Custom Themes: allow adding custom overrides to themes via the textarea box — thanks @MatissJanis
- [#7239](https://github.com/actualbudget/actual/pull/7239) Custom Themes: allow using a custom font — thanks @MatissJanis
- [#7240](https://github.com/actualbudget/actual/pull/7240) cli: improved aql support — thanks @MatissJanis

#### Bugfixes

- [#6741](https://github.com/actualbudget/actual/pull/6741) When filtering for accounts in e.g. the net worth graph the modal closes the filter tooltip so it's impossible to add e.g. accounts to the filter. — thanks @mnil
- [#6926](https://github.com/actualbudget/actual/pull/6926) Import: added override option allowing users to control whether previously deleted (or merged) transactions are reimported. — thanks @totallynotjon
- [#7041](https://github.com/actualbudget/actual/pull/7041) [Mobile] Show running balance on upcoming transactions when respective setting is toggled — thanks @LeviBorodenko
- [#7047](https://github.com/actualbudget/actual/pull/7047) Make mobile account page colors more consistent — thanks @Juulz
- [#7057](https://github.com/actualbudget/actual/pull/7057) Fix skipping schedules that move before weekend — thanks @Triscal
- [#7092](https://github.com/actualbudget/actual/pull/7092) Stop font size fluctuations showing in summary cards — thanks @matt-fidd
- [#7118](https://github.com/actualbudget/actual/pull/7118) Fix budget analysis report padding when the value is large. — thanks @mnil
- [#7125](https://github.com/actualbudget/actual/pull/7125) Refactor error handling to isolate errors per account in SimpleFin batch synchronization. — thanks @MatissJanis
- [#7146](https://github.com/actualbudget/actual/pull/7146) Fix migrations retrieval when running the docker images — thanks @MikesGlitch
- [#7149](https://github.com/actualbudget/actual/pull/7149) Fix CSV import incorrectly parsing transaction amounts that contain trailing whitespace (e.g. amounts from Excel-saved CSV files). — thanks @mibragimov
- [#7152](https://github.com/actualbudget/actual/pull/7152) Handle missing accounts in SimpleFin batch sync with localized error messaging for users. — thanks @MatissJanis
- [#7155](https://github.com/actualbudget/actual/pull/7155) Fixed a privilege escalation issue affecting password changes — thanks @MatissJanis
- [#7166](https://github.com/actualbudget/actual/pull/7166) Fixed a bug where selecting an item in autocomplete on mobile required two taps. — thanks @Alieksieiev0
- [#7172](https://github.com/actualbudget/actual/pull/7172) Fix multi-tab sync by sharing a single backend via SharedWorker — thanks @MikesGlitch
- [#7177](https://github.com/actualbudget/actual/pull/7177) Fix schedule link being lost when merging transactions — thanks @okxint
- [#7179](https://github.com/actualbudget/actual/pull/7179) Number formatting: normalize apostrophe-dot thousands separator to U+2019 for consistency across Node/ICU versions. — thanks @StephenBrown2
- [#7191](https://github.com/actualbudget/actual/pull/7191) Fix Spending Analysis report to use tracking budgets when tracking budgeting is enabled — thanks @pranayseela
- [#7202](https://github.com/actualbudget/actual/pull/7202) Fix navigator access error in Node.js environments by adding existence checks and defaults. — thanks @MatissJanis
- [#7219](https://github.com/actualbudget/actual/pull/7219) Fix adm-zip dependency resolution in `@actual-app/core` — thanks @MatissJanis
- [#7243](https://github.com/actualbudget/actual/pull/7243) Fix `balance_current` not syncing to API clients after bank sync — thanks @lwarrenthompson
- [#7245](https://github.com/actualbudget/actual/pull/7245) Fix schedule advancement tracking by saving timestamps only on successful sync completions. — thanks @dearlordylord
- [#7264](https://github.com/actualbudget/actual/pull/7264) This PR fixes a bug where the transaction context menu (right-click) would remain stuck on the screen if opened while a transaction cell was in edit mode. — thanks @nathaliaacouto
- [#7267](https://github.com/actualbudget/actual/pull/7267) Fix mobile transactions view hiding older transactions when hiding reconciled transactions is enabled — thanks @matt-fidd
- [#7268](https://github.com/actualbudget/actual/pull/7268) Fix transaction amounts sometimes not being saved when adding through the desktop view on a touch device — thanks @matt-fidd
- [#7272](https://github.com/actualbudget/actual/pull/7272) Fixed an issue that prevented category's leftover from being able to cover an overbudgeted amount. — thanks @JSkinnerUK
- [#7274](https://github.com/actualbudget/actual/pull/7274) Fixes a bug that prevented scheduled transactions from being included in the selected balance when selecting multiple transactions — thanks @iaewing
- [#7275](https://github.com/actualbudget/actual/pull/7275) Fix a typo in the Repair Transactions paragraph — thanks @tdavis6
- [#7305](https://github.com/actualbudget/actual/pull/7305) Amend maintainer points counting script docs file filter — thanks @matt-fidd
- [#7309](https://github.com/actualbudget/actual/pull/7309) Change maintainer points counting script to fetch the release note from the PR directly — thanks @matt-fidd
- [#7322](https://github.com/actualbudget/actual/pull/7322) Fix mobile Post transaction today on All Accounts, On budget, and Off budget lists so scheduled previews post with today's date, matching single-account mobile and desktop. — thanks @pranayseela
- [#7334](https://github.com/actualbudget/actual/pull/7334) Fix password login functionality when OIDC is enabled, ensuring proper authentication method handling. — thanks @MatissJanis
- [#7361](https://github.com/actualbudget/actual/pull/7361) Fix unrecoverable UI error after login when command bar encounters items with missing names. — thanks @MatissJanis
- [#7372](https://github.com/actualbudget/actual/pull/7372) Fix split transaction popover not rendering properly — thanks @youngcw & @victle

#### Maintenance

- [#6809](https://github.com/actualbudget/actual/pull/6809) Remove cyclic dependency between API and loot-core — thanks @MatissJanis
- [#7044](https://github.com/actualbudget/actual/pull/7044) Bump ajv dependency — thanks @matt-fidd
- [#7050](https://github.com/actualbudget/actual/pull/7050) Remove reliance on the API package in YNAB importers — thanks @MatissJanis
- [#7051](https://github.com/actualbudget/actual/pull/7051) TypeScript: strengthen schedule type — thanks @MatissJanis
- [#7053](https://github.com/actualbudget/actual/pull/7053) TypeScript: move ImportTransactionsOpts from the api package to loot-core — thanks @MatissJanis
- [#7055](https://github.com/actualbudget/actual/pull/7055) Lint: add "--quiet" flag to stop reporting warnings — thanks @MatissJanis
- [#7062](https://github.com/actualbudget/actual/pull/7062) TypeScript: start using composite references — thanks @MatissJanis
- [#7073](https://github.com/actualbudget/actual/pull/7073) Bump bn.js dependency — thanks @matt-fidd
- [#7074](https://github.com/actualbudget/actual/pull/7074) Move some sync-server utilities to TypeScript — thanks @jfdoming
- [#7075](https://github.com/actualbudget/actual/pull/7075) Move migrations CI script to typescript + ci-actions — thanks @jfdoming
- [#7091](https://github.com/actualbudget/actual/pull/7091) TypeScript: clean up some types — thanks @MatissJanis
- [#7096](https://github.com/actualbudget/actual/pull/7096) Fix API reference documentation discrepancies — thanks @tifandotme
- [#7104](https://github.com/actualbudget/actual/pull/7104) Allow "unfreeze" workflow to work in fork PRs — thanks @MatissJanis
- [#7105](https://github.com/actualbudget/actual/pull/7105) Add reference to AGENTS.md in CLAUDE.md for improved documentation connectivity. — thanks @MatissJanis
- [#7107](https://github.com/actualbudget/actual/pull/7107) Skip AI-generated release notes for PRs originating from `release/*` branches to avoid redundancy. — thanks @jfdoming
- [#7117](https://github.com/actualbudget/actual/pull/7117) Automatically publish to Flathub when the GitHub release is published — thanks @MikesGlitch
- [#7140](https://github.com/actualbudget/actual/pull/7140) Bump `express-rate-limit` dependency version from 8.2.1 to 8.3.0 for improvements. — thanks @dependabot
- [#7141](https://github.com/actualbudget/actual/pull/7141) Adding more retries to the Docker test in the pipeline — thanks @MikesGlitch
- [#7142](https://github.com/actualbudget/actual/pull/7142) Refactor TypeScript typings by moving window import to globals.ts for cleaner configuration. — thanks @MatissJanis
- [#7153](https://github.com/actualbudget/actual/pull/7153) Establish centralized AI governance documentation for commit and pull request standards. — thanks @MatissJanis
- [#7163](https://github.com/actualbudget/actual/pull/7163) Lint: fix typescript/unbound-method issues — thanks @MatissJanis
- [#7168](https://github.com/actualbudget/actual/pull/7168) Lint: fix 'typescript/no-floating-promises' and 'typescript/require-array-sort-compare' issues — thanks @MatissJanis
- [#7180](https://github.com/actualbudget/actual/pull/7180) Refactor TypeScript build process to use project references for improved incremental builds. — thanks @MatissJanis
- [#7183](https://github.com/actualbudget/actual/pull/7183) TypeScript: upgrade to tsgo — thanks @MatissJanis
- [#7184](https://github.com/actualbudget/actual/pull/7184) Upgrade to Vite 8 — thanks @jfdoming
- [#7187](https://github.com/actualbudget/actual/pull/7187) Remove `deep-equal` package — thanks @jfdoming
- [#7193](https://github.com/actualbudget/actual/pull/7193) Elevate `typescript/no-for-in-array` lint rule from warning to error, refactor affected code. — thanks @MatissJanis
- [#7195](https://github.com/actualbudget/actual/pull/7195) Remove crdt import aliases in favour of package.json exports — thanks @MatissJanis
- [#7196](https://github.com/actualbudget/actual/pull/7196) lint: enable more lint rules that should be fixed over time — thanks @MatissJanis
- [#7199](https://github.com/actualbudget/actual/pull/7199) Fix documentation formatting by removing duplicated content for improved readability in accounts section. — thanks @gaffneyd4
- [#7200](https://github.com/actualbudget/actual/pull/7200) Publish loot-core package and rename it to "@actual-app/core" — thanks @MatissJanis
- [#7209](https://github.com/actualbudget/actual/pull/7209) api: simplify bundling by removing loot-core type inlining — thanks @MatissJanis
- [#7222](https://github.com/actualbudget/actual/pull/7222) Mid-month dependency update — thanks @matt-fidd
- [#7223](https://github.com/actualbudget/actual/pull/7223) Bump react types — thanks @matt-fidd
- [#7224](https://github.com/actualbudget/actual/pull/7224) Bump react-spring — thanks @matt-fidd
- [#7227](https://github.com/actualbudget/actual/pull/7227) Migrate `get-next-package-version.js` to TypeScript — thanks @jfdoming
- [#7229](https://github.com/actualbudget/actual/pull/7229) Add Yarn constraints to ensure consistent dependency versions across all workspace packages. — thanks @MatissJanis
- [#7230](https://github.com/actualbudget/actual/pull/7230) Run `yarn install` when switching branches if `yarn.lock` changed — thanks @MatissJanis
- [#7232](https://github.com/actualbudget/actual/pull/7232) Remove development theme from all configurations and components across multiple packages. — thanks @MatissJanis
- [#7234](https://github.com/actualbudget/actual/pull/7234) Bump GitHub actions versions — thanks @matt-fidd
- [#7248](https://github.com/actualbudget/actual/pull/7248) Add post-merge hook to automatically install dependencies when yarn.lock changes after merges. — thanks @MatissJanis
- [#7286](https://github.com/actualbudget/actual/pull/7286) Bump yaml from 1.10.2 to 1.10.3 — thanks @dependabot
- [#7287](https://github.com/actualbudget/actual/pull/7287) Bump picomatch from 2.3.1 to 2.3.2 — thanks @dependabot
- [#7293](https://github.com/actualbudget/actual/pull/7293) Bump convict from 6.2.4 to 6.2.5 — thanks @dependabot
- [#7298](https://github.com/actualbudget/actual/pull/7298) Bump handlebars from 4.7.8 to 4.7.9 — thanks @dependabot
- [#7306](https://github.com/actualbudget/actual/pull/7306) Bump brace-expansion from 1.1.12 to 1.1.13 — thanks @dependabot
- [#7307](https://github.com/actualbudget/actual/pull/7307) Bump node-forge from 1.3.2 to 1.4.0 — thanks @dependabot
- [#7308](https://github.com/actualbudget/actual/pull/7308) Bump axios from 1.12.2 to 1.14.0 — thanks @dependabot
- [#7343](https://github.com/actualbudget/actual/pull/7343) Pin axios dependency to version 1.14.0 to mitigate vulnerabilities in version 1.14.1. — thanks @MatissJanis
- [#7348](https://github.com/actualbudget/actual/pull/7348) Bump @xmldom/xmldom from 0.8.11 to 0.8.12 — thanks @dependabot

## 26.3.0

Release date: 2026-03-02

This release contains an important security fix for all users of the sync server. We suggest you update as soon as feasible.

This release also includes several user-facing improvements and performance work, along with numerous other fixes:

- Reports: now accessible via the command bar

- Bank sync: UX improvements to the account linking flow, as well as API support for balance updates

- Tags: Support for managing tags via the API

- Performance and responsiveness improvements

- Custom themes: bar/pie chart theming support, simpler custom-theme CSS variables, and a new high-contrast light theme.

**Docker Tag: 26.3.0**

#### Features

- [#6702](https://github.com/actualbudget/actual/pull/6702) Adds "Back" button to reports config pages — thanks @aelxxs
- [#6746](https://github.com/actualbudget/actual/pull/6746) Adds API support to manage tags (`getTags`, `createTag`, `updateTag`, `deleteTag`). — thanks @pouwerkerk
- [#6909](https://github.com/actualbudget/actual/pull/6909) add theme variables for bar/pie chart pieces for custom themes — thanks @Karimkodera
- [#7028](https://github.com/actualbudget/actual/pull/7028) Adds Dominican Peso (DOP) currency — thanks @csuriel

#### Enhancements

- [#6629](https://github.com/actualbudget/actual/pull/6629) Add ability to specify custom starting date and balance when linking new bank sync accounts — thanks @StephenBrown2
- [#6690](https://github.com/actualbudget/actual/pull/6690) Implement missing logic for refill template type — thanks @jfdoming
- [#6692](https://github.com/actualbudget/actual/pull/6692) Add limit/refill automation editors — thanks @jfdoming
- [#6748](https://github.com/actualbudget/actual/pull/6748) Month-year dates are now correctly formatted without a comma, e.g., "January 2026" instead of "January, 2026" — thanks @TDurrr1
- [#6798](https://github.com/actualbudget/actual/pull/6798) automatically sign out on token expiry — thanks @saahiljaffer
- [#6834](https://github.com/actualbudget/actual/pull/6834) Add filter option for category groups — thanks @bonroyage & @ericparton
- [#6844](https://github.com/actualbudget/actual/pull/6844) Import nYNAB scheduled transactions into Actual schedules — thanks @StephenBrown2
- [#6846](https://github.com/actualbudget/actual/pull/6846) Add South Korean Won to list of currencies — thanks @jintakhan
- [#6850](https://github.com/actualbudget/actual/pull/6850) Add bank sync option to allow overwriting dates with the bank's value. — thanks @kleinweby
- [#6857](https://github.com/actualbudget/actual/pull/6857) Add Catppuccin Themes to custom theme catalog — thanks @noahjalex
- [#6866](https://github.com/actualbudget/actual/pull/6866) Apply tag colors to match YNAB flags when importing from nYNAB — thanks @StephenBrown2
- [#6880](https://github.com/actualbudget/actual/pull/6880) Migrate payee and account state management from Redux to React Query for improved performance. — thanks @joel-jeremy
- [#6891](https://github.com/actualbudget/actual/pull/6891) Add "You Need A Dark Mode" custom theme to the theme catalog — thanks @distantvapor
- [#6896](https://github.com/actualbudget/actual/pull/6896) Add option to hide reconciled transactions using the mobile interface — thanks @adastx
- [#6900](https://github.com/actualbudget/actual/pull/6900) Added Butterfly custom theme — thanks @samekh248
- [#6915](https://github.com/actualbudget/actual/pull/6915) The Account API now allows `balance_current` to be set, making balances visible for reconciliation when using custom importers. — thanks @totallynotjon
- [#6941](https://github.com/actualbudget/actual/pull/6941) Migrate tag management from Redux to React Query for improved state handling and performance. — thanks @joel-jeremy
- [#6957](https://github.com/actualbudget/actual/pull/6957) Refactor dashboard data fetching to use React Query for improved performance and maintainability. — thanks @joel-jeremy
- [#6958](https://github.com/actualbudget/actual/pull/6958) Improve error handling in category server app and React Query mutations for better clarity. — thanks @joel-jeremy
- [#6960](https://github.com/actualbudget/actual/pull/6960) Include category groups on transaction export — thanks @yzAlvin
- [#7002](https://github.com/actualbudget/actual/pull/7002) Add reports to command bar — thanks @bonroyage
- [#7012](https://github.com/actualbudget/actual/pull/7012) When covering overspending the initial focus should be on the category, not the amount. — thanks @Dagur
- [#7018](https://github.com/actualbudget/actual/pull/7018) Custom themes: allow using simple CSS variables — thanks @MatissJanis
- [#7032](https://github.com/actualbudget/actual/pull/7032) 🎨 High-contrast (7.0:1 or higher) light theme. — thanks @Juulz

#### Bugfixes

- [#6346](https://github.com/actualbudget/actual/pull/6346) Fix sync-server migrations to use ESM loader — thanks @jgranick
- [#6765](https://github.com/actualbudget/actual/pull/6765) Simplified compact view handling for more consistent CashFlow behavior — thanks @MatthiasBenaets
- [#6812](https://github.com/actualbudget/actual/pull/6812) The app now checks your preferred browser languages in order and uses the first one we support, otherwise English. — thanks @elevennprime
- [#6843](https://github.com/actualbudget/actual/pull/6843) Fix double negative sign in budget summary amounts — thanks @StephenBrown2
- [#6845](https://github.com/actualbudget/actual/pull/6845) Fixing Widget Delete button translation issue — thanks @namos2502
- [#6849](https://github.com/actualbudget/actual/pull/6849) Fix report card tooltips from being obscured by adjacent widgets — thanks @MatthiasBenaets
- [#6858](https://github.com/actualbudget/actual/pull/6858) Update DesktopLinkedNotes so links stay inline — thanks @Juulz
- [#6875](https://github.com/actualbudget/actual/pull/6875) Budget Analysis Fix: correct date range calculation for card view — thanks @tabedzki
- [#6878](https://github.com/actualbudget/actual/pull/6878) Avoid duplicate category import errors in YNAB5 importer — thanks @StephenBrown2
- [#6905](https://github.com/actualbudget/actual/pull/6905) Fix crash when setting a rule date field and leaving it empty — thanks @rznn7
- [#6911](https://github.com/actualbudget/actual/pull/6911) Fix Ctrl+Enter losing amount value when adding transaction — thanks @xaviuzz
- [#6914](https://github.com/actualbudget/actual/pull/6914) Fix feedback link for budget analysis report experimental flag. — thanks @diepala
- [#6922](https://github.com/actualbudget/actual/pull/6922) Fix template balance carryover handling in the tracking budget — thanks @youngcw
- [#6925](https://github.com/actualbudget/actual/pull/6925) Prevent past missed schedule dates from being marked as upcoming — thanks @rznn7
- [#6942](https://github.com/actualbudget/actual/pull/6942) Update `send` function to propagate any errors and fix `catchErrors` to return the error in result when an unknown command/method is sent to the browser server. — thanks @joel-jeremy
- [#6945](https://github.com/actualbudget/actual/pull/6945) Fix mobile budget amount inputs when hide decimal places is enabled — thanks @piyush-1337
- [#6953](https://github.com/actualbudget/actual/pull/6953) Fix react query cache not being cleared when switching budgets — thanks @joel-jeremy
- [#6966](https://github.com/actualbudget/actual/pull/6966) Prevent single-slash paths from being parsed as filepaths — thanks @PratikSilwal5
- [#6968](https://github.com/actualbudget/actual/pull/6968) Correctly calculate the net worth change value on the first month of the report. — thanks @PratikSilwal5
- [#6983](https://github.com/actualbudget/actual/pull/6983) Fix status bar color synchronization on iOS Safari by enhancing theme color management. — thanks @MatissJanis
- [#6993](https://github.com/actualbudget/actual/pull/6993) Fix arithmetic expression parsing so operators with the same precedence (`*`/`/`, `+`/`-`) are evaluated left-to-right. — thanks @HadiAyache
- [#7007](https://github.com/actualbudget/actual/pull/7007) Fix redirect to accounts page when no accounts exist, improving user experience. — thanks @joel-jeremy
- [#7030](https://github.com/actualbudget/actual/pull/7030) Hide selected accounts in the filter. — thanks @mnil
- [#7031](https://github.com/actualbudget/actual/pull/7031) Fix missing tooltip on imported payee column in rule result window — thanks @danielalanbates
- [#7048](https://github.com/actualbudget/actual/pull/7048) Change menuAutoCompleteTextHover color to green400 in Midnight theme. — thanks @Juulz
- [#7067](https://github.com/actualbudget/actual/pull/7067) Validate file IDs for correctness — thanks @jfdoming
- [#7076](https://github.com/actualbudget/actual/pull/7076) Fix server migrations when running on Windows — thanks @MikesGlitch
- [#7081](https://github.com/actualbudget/actual/pull/7081) Mobile: adjust rules list for better alignment and full-width container display. — thanks @MatissJanis
- [#7084](https://github.com/actualbudget/actual/pull/7084) API: fix module resolution — thanks @MatissJanis
- [#7103](https://github.com/actualbudget/actual/pull/7103) Fix bugfix categorization in contributor points counting script — thanks @matt-fidd

#### Maintenance

- [#5977](https://github.com/actualbudget/actual/pull/5977) Move redux state to react query - category states — thanks @joel-jeremy
- [#6140](https://github.com/actualbudget/actual/pull/6140) Migrate account state management from Redux to React Query with updated hooks. — thanks @joel-jeremy
- [#6481](https://github.com/actualbudget/actual/pull/6481) ci: update contributor point counting script to account for PR authors — thanks @MatissJanis
- [#6721](https://github.com/actualbudget/actual/pull/6721) lint: fix low-hanging fruit violations — thanks @MatissJanis
- [#6757](https://github.com/actualbudget/actual/pull/6757) Refactor useTransactions hook to utilize react-query for improved transaction data fetching. — thanks @joel-jeremy
- [#6784](https://github.com/actualbudget/actual/pull/6784) Enhance bug report template with clearer structure and detailed reproduction requirements for users. — thanks @MatissJanis
- [#6796](https://github.com/actualbudget/actual/pull/6796) lint: disallow importing theme files directly — thanks @MatissJanis
- [#6801](https://github.com/actualbudget/actual/pull/6801) typescript: port arithmetic.ts to strict TS — thanks @MatissJanis
- [#6805](https://github.com/actualbudget/actual/pull/6805) lint: add "import/consistent-type-specifier-style" rule — thanks @MatissJanis
- [#6820](https://github.com/actualbudget/actual/pull/6820) Use consistent color variables for desktop budget pages, both envelope and tracking. — thanks @Juulz
- [#6840](https://github.com/actualbudget/actual/pull/6840) Switch to node alpine docker image — thanks @matt-fidd
- [#6861](https://github.com/actualbudget/actual/pull/6861) Generalize `findSortDown` and `findSortUp` functions to accept any type with `id: string`. — thanks @joel-jeremy
- [#6862](https://github.com/actualbudget/actual/pull/6862) Refactor modal closing behavior to improve code clarity and eliminate eslint disable patterns. — thanks @joel-jeremy
- [#6863](https://github.com/actualbudget/actual/pull/6863) Fix react-hooks/exhaustive-deps in in PayeeTable — thanks @joel-jeremy
- [#6864](https://github.com/actualbudget/actual/pull/6864) Fix react-hooks/exhaustive-deps in DateSelect — thanks @joel-jeremy
- [#6867](https://github.com/actualbudget/actual/pull/6867) Fix type safety issues and react-hooks/exhaustive-deps errors in CustomReport — thanks @joel-jeremy
- [#6868](https://github.com/actualbudget/actual/pull/6868) Fix react-hooks/exhaustive-deps in ImportTransactionsModal — thanks @joel-jeremy
- [#6874](https://github.com/actualbudget/actual/pull/6874) Adding more components to the Storybook docs & improving storybook caching — thanks @MikesGlitch
- [#6882](https://github.com/actualbudget/actual/pull/6882) Migrate category state management from Redux to React Query, updating hooks and components accordingly. — thanks @joel-jeremy
- [#6883](https://github.com/actualbudget/actual/pull/6883) Add Electron build artifacts to TypeScript configuration excludes to improve compilation efficiency. — thanks @joel-jeremy
- [#6910](https://github.com/actualbudget/actual/pull/6910) Automated the Flathub release PR to be draft until we publish the main release. — thanks @MikesGlitch
- [#6924](https://github.com/actualbudget/actual/pull/6924) Styling updates to the design system, reorganization and additional component docs — thanks @MikesGlitch
- [#6928](https://github.com/actualbudget/actual/pull/6928) Remove duplicate type definition for CrossoverData — thanks @jonner
- [#6936](https://github.com/actualbudget/actual/pull/6936) Add refetchOnSync option to useTransactions hook to consolidate duplicate sync-event handling logic. — thanks @joel-jeremy
- [#6940](https://github.com/actualbudget/actual/pull/6940) Add remaining component-library components to design system docs — thanks @MikesGlitch
- [#6943](https://github.com/actualbudget/actual/pull/6943) Rename fetch module to connection, simplifying imports and reducing confusion with native fetch. — thanks @joel-jeremy
- [#6951](https://github.com/actualbudget/actual/pull/6951) Refactor report data fetching to utilize React Query for improved performance and reliability. — thanks @joel-jeremy
- [#6955](https://github.com/actualbudget/actual/pull/6955) Upgrade oxlint and oxfmt — thanks @MatissJanis
- [#6963](https://github.com/actualbudget/actual/pull/6963) Add Claude Code Pro subscription benefit details for core contributors in documentation. — thanks @MatissJanis
- [#6964](https://github.com/actualbudget/actual/pull/6964) Establish mandatory [AI] prefix for commit messages and PR titles in AGENTS.md documentation. — thanks @MatissJanis
- [#6965](https://github.com/actualbudget/actual/pull/6965) Add Architecture Decision Records documentation page with bank sync credential storage example. — thanks @MatissJanis
- [#6969](https://github.com/actualbudget/actual/pull/6969) Fix some low-hanging-fruit `@ts-strict-ignore` — thanks @jfdoming
- [#6970](https://github.com/actualbudget/actual/pull/6970) lint: convert warnings to errors — thanks @MatissJanis
- [#6984](https://github.com/actualbudget/actual/pull/6984) lint: introduce type-aware linting — thanks @MatissJanis
- [#6985](https://github.com/actualbudget/actual/pull/6985) config: update how CodeRabbit handles 'suspect ai generated' labels — thanks @MatissJanis
- [#6987](https://github.com/actualbudget/actual/pull/6987) lint: fix typescript/await-thenable and typescript/no-floating-promises issues — thanks @MatissJanis
- [#6989](https://github.com/actualbudget/actual/pull/6989) Add structured sections to the pull request template for standardized submissions. — thanks @MatissJanis
- [#6992](https://github.com/actualbudget/actual/pull/6992) Address some more low-hanging fruit for ts-strict-ignore — thanks @jfdoming
- [#7009](https://github.com/actualbudget/actual/pull/7009) Refactor `useAccounts` to return full query states, enhancing data handling across components. — thanks @joel-jeremy
- [#7013](https://github.com/actualbudget/actual/pull/7013) Mid-month dependency bump — thanks @matt-fidd
- [#7019](https://github.com/actualbudget/actual/pull/7019) TypeScript: individual tsconfig files per package, running via lage — thanks @MatissJanis
- [#7020](https://github.com/actualbudget/actual/pull/7020) Bump @isaacs/brace-expansion — thanks @matt-fidd
- [#7021](https://github.com/actualbudget/actual/pull/7021) Bump @playwright/test — thanks @matt-fidd
- [#7022](https://github.com/actualbudget/actual/pull/7022) Bump recharts — thanks @matt-fidd
- [#7033](https://github.com/actualbudget/actual/pull/7033) Remove usage of 'web' file types — thanks @MatissJanis
- [#7052](https://github.com/actualbudget/actual/pull/7052) Bump version number — thanks @MatissJanis
- [#7058](https://github.com/actualbudget/actual/pull/7058) Rename 'Okabe Ito' theme to 'Color-blind (dark)'. — thanks @Juulz
- [#7087](https://github.com/actualbudget/actual/pull/7087) Remove 'suspect ai generated' label and delete associated workflow for streamlined labeling system. — thanks @Copilot
- [#7088](https://github.com/actualbudget/actual/pull/7088) Add Cursor Cloud setup instructions and troubleshooting tips to AGENTS.md documentation. — thanks @MatissJanis
- [#7094](https://github.com/actualbudget/actual/pull/7094) Add 'unfreeze' label that can be used to unfreeze PRs during the merge freeze — thanks @MatissJanis

## 26.2.1

Release date: 2026-02-22

This release contains two critical security fixes for users of SimpleFin, Pluggy or the multi-user feature. If you do not use these features: feel free to skip this version.

**Docker Tag: 26.2.1**

#### Bugfixes

- [#7034](https://github.com/actualbudget/actual/pull/7034) Fix: simplefin and pluggy not requiring auth — thanks @MatissJanis
- [#7040](https://github.com/actualbudget/actual/pull/7040) Fix: unauthorized file access in multi-user setups — thanks @MatissJanis

## 26.2.0

Release date: 2026-02-02

This release contains the following notable improvements, along with numerous fixes:

- Allow multiple dashboard pages
- Experimental feature: Custom themes [docs](https://actualbudget.org/docs/custom-themes)
- Experimental feature: Budget analysis report [docs](https://actualbudget.org/docs/experimental/budget-analysis-report)

**Docker Tag: 26.2.0**

#### Features

- [#6137](https://github.com/actualbudget/actual/pull/6137) Add "Budget Analysis" : a report that tracks the balance of your budget categories over time. Displays budgeted amounts, actual spending, overspending adjustments, and cumulative balance, considering category rollover settings. — thanks @tabedzki
- [#6411](https://github.com/actualbudget/actual/pull/6411) Add multiple tabs/pages to "Reports" allowing for different widget layouts per page — thanks @Durbatuluk1701
- [#6540](https://github.com/actualbudget/actual/pull/6540) Add session token authentication option to API initialization, enhancing authentication flexibility. — thanks @BCNelson
- [#6603](https://github.com/actualbudget/actual/pull/6603) Creates an option for a stacked line graph in the net worth card. — thanks @mnil
- [#6612](https://github.com/actualbudget/actual/pull/6612) Ability to install custom color themes — thanks @MatissJanis
- [#6639](https://github.com/actualbudget/actual/pull/6639) Add the ability to specify expected contributions to the crossover point report. — thanks @jonner

#### Enhancements

- [#6234](https://github.com/actualbudget/actual/pull/6234) Add server preferences for improved user settings consistency across devices. — thanks @lelemm
- [#6282](https://github.com/actualbudget/actual/pull/6282) Add find and replace (with RegEx support) mode when editing transaction notes — thanks @matt8100
- [#6373](https://github.com/actualbudget/actual/pull/6373) Allow user to adjust target income in crossover report — thanks @jonner
- [#6438](https://github.com/actualbudget/actual/pull/6438) Fixes redacted content to work with currency symbols — thanks @StephenBrown2
- [#6448](https://github.com/actualbudget/actual/pull/6448) Tags: add light colors to tag color picker, update tag hover depending on tag background brightness — thanks @Juulz
- [#6493](https://github.com/actualbudget/actual/pull/6493) Proper formatting of the Formula Card — thanks @MatthiasBenaets
- [#6500](https://github.com/actualbudget/actual/pull/6500) Added Czech Koruna (CZK) and Hungarian Forint (HUF) to the list of available currencies. — thanks @Andrii256
- [#6543](https://github.com/actualbudget/actual/pull/6543) Sort import preview transactions by (parsed) date, descending — thanks @kivikakk
- [#6551](https://github.com/actualbudget/actual/pull/6551) Improves the notification UX for mobile devices by stacking notifications on the z-axis in a card-like fashion, placing the action button on the same row to make more compact and added rounded corners to align with other components such as cards and alerts. — thanks @danielkerwin
- [#6559](https://github.com/actualbudget/actual/pull/6559) Update category schedule indicator to honor the upcoming days length setting — thanks @joel-jeremy
- [#6589](https://github.com/actualbudget/actual/pull/6589) Add new projection types to crossover point report — thanks @jonner
- [#6622](https://github.com/actualbudget/actual/pull/6622) Update job trigger for auto-generated release notes to improve automation and efficiency. — thanks @Copilot
- [#6645](https://github.com/actualbudget/actual/pull/6645) Add FIXED to EXCEL functions — thanks @matt-fidd
- [#6661](https://github.com/actualbudget/actual/pull/6661) Apply tabular number styles more consistently — thanks @matt-fidd
- [#6672](https://github.com/actualbudget/actual/pull/6672) Use consistent colours on the reports page — thanks @matt-fidd
- [#6681](https://github.com/actualbudget/actual/pull/6681) Themes: async fetch the theme catalog — thanks @MatissJanis
- [#6688](https://github.com/actualbudget/actual/pull/6688) Add Black Gold custom theme to theme catalog — thanks @MikesGlitch
- [#6689](https://github.com/actualbudget/actual/pull/6689) Themes: improved error handling and more themes in the catalog. — thanks @MatissJanis
- [#6696](https://github.com/actualbudget/actual/pull/6696) Add Simple Dark and Okabe Ito custom themes to theme catalog — thanks @Juulz
- [#6697](https://github.com/actualbudget/actual/pull/6697) Adds consistent styling (border, border radius, background colors) to tables — thanks @aelxxs
- [#6711](https://github.com/actualbudget/actual/pull/6711) Enhance Average Goal Template to allow adjusting the budgeted amount from the average by a percent or fixed amount — thanks @totallynotjon
- [#6722](https://github.com/actualbudget/actual/pull/6722) Themes: use color palette for preview instead of screenshots — thanks @MatissJanis
- [#6730](https://github.com/actualbudget/actual/pull/6730) Theme from 1970. Custom light theme based on the colors of 1970. — thanks @Juulz
- [#6739](https://github.com/actualbudget/actual/pull/6739) Light custom theme in shades of gray (and a few colors). — thanks @Juulz
- [#6747](https://github.com/actualbudget/actual/pull/6747) Use consistent colours on the budget page — thanks @matt-fidd
- [#6754](https://github.com/actualbudget/actual/pull/6754) Add toBudgetPositive, toBudgetZero and toBudgetNegative color variables. — thanks @Juulz
- [#6755](https://github.com/actualbudget/actual/pull/6755) Mobile: improve transaction list performance — thanks @MatissJanis
- [#6789](https://github.com/actualbudget/actual/pull/6789) Add user-friendly error message for clock-drift issues — thanks @MatissJanis

#### Bugfixes

- [#6459](https://github.com/actualbudget/actual/pull/6459) Avoid truncating numbers in budgeted column by collapsing the dropdown arrow. — thanks @diepala
- [#6497](https://github.com/actualbudget/actual/pull/6497) Fix month filter edit popup showing date in wrong format for non-default date formats. — thanks @Faizanq
- [#6499](https://github.com/actualbudget/actual/pull/6499) Prevent renaming category groups to existing names. — thanks @skliaruk
- [#6501](https://github.com/actualbudget/actual/pull/6501) Unsplit transaction without losing parent's transaction information (amount, notes, etc.) — thanks @skliaruk
- [#6533](https://github.com/actualbudget/actual/pull/6533) Fix LHV bank adapter not being loaded, causing card payment payee names to show full remittance string instead of extracted merchant name. — thanks @lnagel
- [#6538](https://github.com/actualbudget/actual/pull/6538) Fix fatal error on budget page load when using tracking budget type — thanks @copilot
- [#6552](https://github.com/actualbudget/actual/pull/6552) Move saved filters to end of dropdown with separator — thanks @FictionFics
- [#6554](https://github.com/actualbudget/actual/pull/6554) Remove responsive prop from StackedBarGraph to prevent infinite loop — thanks @FictionFics
- [#6561](https://github.com/actualbudget/actual/pull/6561) Fix transactions table payee schedule icon not showing if linked schedule has a different account configured — thanks @joel-jeremy
- [#6566](https://github.com/actualbudget/actual/pull/6566) Fix refill templates not handling negative carryover properly — thanks @youngcw
- [#6567](https://github.com/actualbudget/actual/pull/6567) Fix crash when changing Notes filter to "one of" or "not one of" operation — thanks @majiayu000
- [#6569](https://github.com/actualbudget/actual/pull/6569) Skip schedule prompt when editing transaction already linked to a schedule — thanks @majiayu000
- [#6570](https://github.com/actualbudget/actual/pull/6570) Closes the popover on second Escape press once autocomplete options are closed. — thanks @skliaruk
- [#6572](https://github.com/actualbudget/actual/pull/6572) Fix autoDecimal behaviour based on hideFraction preference — thanks @skliaruk
- [#6573](https://github.com/actualbudget/actual/pull/6573) Update KeybordShortcutModal.tsx so "E" is set date for selected transactions. Regroup and rearrange list to match docs. — thanks @Juulz
- [#6577](https://github.com/actualbudget/actual/pull/6577) Enable include current month option for last month — thanks @csenel
- [#6583](https://github.com/actualbudget/actual/pull/6583) Fix iOS keyboard suddenly hiding while editing budget amounts — thanks @joelson-c
- [#6594](https://github.com/actualbudget/actual/pull/6594) Fix payee filter functionality to improve transaction filtering in the application. — thanks @RMcGhee
- [#6610](https://github.com/actualbudget/actual/pull/6610) Fix schedule template regressions where categories are being underbudgeted and to improve functionality and user experience. — thanks @youngcw
- [#6625](https://github.com/actualbudget/actual/pull/6625) Remove url check that throws error in development — thanks @RMcGhee
- [#6669](https://github.com/actualbudget/actual/pull/6669) Fix reports link highlighting issue in the sidebar for improved user navigation. — thanks @Copilot
- [#6675](https://github.com/actualbudget/actual/pull/6675) Fix inaccuracies in net payment/deposit calculations — thanks @matt-fidd
- [#6695](https://github.com/actualbudget/actual/pull/6695) Limit custom css textarea to resize vertically — thanks @MatthiasBenaets
- [#6698](https://github.com/actualbudget/actual/pull/6698) Fix mobile Calendar crash by adding DisplayPayeeProvider context to TransactionListMobile component. — thanks @Copilot
- [#6716](https://github.com/actualbudget/actual/pull/6716) Fix show completed schedules toggle being persisted — thanks @matt-fidd
- [#6723](https://github.com/actualbudget/actual/pull/6723) Auth settings: handle server offline & no-server state — thanks @MatissJanis
- [#6729](https://github.com/actualbudget/actual/pull/6729) Fix notification container width for improved positioning on desktop screens. — thanks @MatissJanis
- [#6733](https://github.com/actualbudget/actual/pull/6733) Reports: correctly render categories with identical names — thanks @MatissJanis
- [#6756](https://github.com/actualbudget/actual/pull/6756) Fix monthly spending number colouring — thanks @matt-fidd
- [#6758](https://github.com/actualbudget/actual/pull/6758) Fix rendering issue in mobile uncategorised transactions banner — thanks @matt-fidd
- [#6763](https://github.com/actualbudget/actual/pull/6763) Fix report drag and drop reordering — thanks @matt-fidd
- [#6764](https://github.com/actualbudget/actual/pull/6764) Make colors on budget page more legible and increase number coloring consistency — thanks @matt-fidd
- [#6767](https://github.com/actualbudget/actual/pull/6767) Update package versions with release action when explicit version passed — thanks @matt-fidd
- [#6791](https://github.com/actualbudget/actual/pull/6791) Fix Budget Analysis graph to enhance Balance (line and points) for legibility. — thanks @Juulz
- [#6792](https://github.com/actualbudget/actual/pull/6792) Mobile: fix schedule amount color — thanks @MatissJanis
- [#6795](https://github.com/actualbudget/actual/pull/6795) Fix arithmetic parser to accept keyboard apostrophe in apostrophe-dot format. — thanks @Copilot
- [#6803](https://github.com/actualbudget/actual/pull/6803) Mobile: show bottom nav bar in the reports page — thanks @MatissJanis
- [#6808](https://github.com/actualbudget/actual/pull/6808) Fix keyboard navigation not working on desktop datepicker — thanks @MatissJanis
- [#6821](https://github.com/actualbudget/actual/pull/6821) Fix crossover report resizing bug — thanks @matt-fidd
- [#6823](https://github.com/actualbudget/actual/pull/6823) Fix spacing and borders on bank sync page — thanks @matt-fidd
- [#6824](https://github.com/actualbudget/actual/pull/6824) Fix reconciliation when experimental currency support is enabled — thanks @matt-fidd
- [#6825](https://github.com/actualbudget/actual/pull/6825) Fix bank sync table borders. — thanks @aelxxs

#### Maintenance

- [#6436](https://github.com/actualbudget/actual/pull/6436) Migrate Inter font from inter-ui to @fontsource-variable/inter — thanks @StephenBrown2
- [#6468](https://github.com/actualbudget/actual/pull/6468) lint: create new custom rules for eslint rules that are not in oxlint — thanks @MatissJanis
- [#6506](https://github.com/actualbudget/actual/pull/6506) test: add mobile payees page unit test — thanks @MatissJanis
- [#6530](https://github.com/actualbudget/actual/pull/6530) Add token-based authentication to GitHub Actions for PR creation and release notes generation. — thanks @MatissJanis
- [#6531](https://github.com/actualbudget/actual/pull/6531) Disable some CI workflows in forks — thanks @jfdoming
- [#6536](https://github.com/actualbudget/actual/pull/6536) Disable CodeRabbit generated PR summaries — thanks @MatissJanis
- [#6544](https://github.com/actualbudget/actual/pull/6544) Fix electron workflow job ordering for calculating hashes for Flathub release. — thanks @MikesGlitch
- [#6545](https://github.com/actualbudget/actual/pull/6545) Fix electron master publish to Flathub caused by hashes calculation — thanks @MikesGlitch
- [#6560](https://github.com/actualbudget/actual/pull/6560) Upgrade oxlint and oxfmt dependencies, improve accessibility, and fix JSON formatting issues. — thanks @MatissJanis
- [#6581](https://github.com/actualbudget/actual/pull/6581) Add merge_group trigger to e2e tests workflow for executing during merge queue events. — thanks @MatissJanis
- [#6582](https://github.com/actualbudget/actual/pull/6582) Update CodeRabbit configuration to include review workflow and labeling instructions. — thanks @MatissJanis
- [#6584](https://github.com/actualbudget/actual/pull/6584) Remove ESLint, migrate to oxlint, and enforce new import sorting rules across files. — thanks @MatissJanis
- [#6592](https://github.com/actualbudget/actual/pull/6592) Add custom checks to CodeRabbit configuration for settings evaluation, linting, and typecheck enforcement. — thanks @MatissJanis
- [#6593](https://github.com/actualbudget/actual/pull/6593) Switch Flathub validation to flatpak-builder-lint for metainfo validations — thanks @MikesGlitch
- [#6608](https://github.com/actualbudget/actual/pull/6608) Bump react-router version from 7.9.6 to 7.12.0 for improved functionality and performance. — thanks @dependabot
- [#6611](https://github.com/actualbudget/actual/pull/6611) Update Flathub screenshots to better comply with quality guidelines — thanks @MikesGlitch
- [#6626](https://github.com/actualbudget/actual/pull/6626) Remove the force reload feature from the application settings. — thanks @MatissJanis
- [#6627](https://github.com/actualbudget/actual/pull/6627) Copy hex color definitions from colors.ts (oldColors) into palette.ts — thanks @Juulz
- [#6636](https://github.com/actualbudget/actual/pull/6636) lint: patch some low-hanging fruit lint violations — thanks @MatissJanis
- [#6638](https://github.com/actualbudget/actual/pull/6638) Remove obsolete help text after removing linear trend from crossover report — thanks @jonner
- [#6641](https://github.com/actualbudget/actual/pull/6641) Fix lint warnings in generated release notes for improved clarity and consistency. — thanks @Copilot
- [#6642](https://github.com/actualbudget/actual/pull/6642) lint: patch some no-empty-function violations — thanks @MatissJanis
- [#6647](https://github.com/actualbudget/actual/pull/6647) Update baseline browser mapping — thanks @matt-fidd
- [#6656](https://github.com/actualbudget/actual/pull/6656) Bump various dependencies — thanks @matt-fidd
- [#6657](https://github.com/actualbudget/actual/pull/6657) Add GitHub workflow to automatically welcome contributors of forked pull requests. — thanks @MatissJanis
- [#6658](https://github.com/actualbudget/actual/pull/6658) Bump undici dependency version from 7.16.0 to 7.18.2 for improved performance and security. — thanks @dependabot
- [#6659](https://github.com/actualbudget/actual/pull/6659) Give contributor points for marking issues as duplicates — thanks @matt-fidd
- [#6665](https://github.com/actualbudget/actual/pull/6665) Add missing theme color variable `sidebarBudgetName`. — thanks @Juulz
- [#6667](https://github.com/actualbudget/actual/pull/6667) lint: patch some react oxlint violations — thanks @MatissJanis
- [#6670](https://github.com/actualbudget/actual/pull/6670) LLM: add code review guidelines — thanks @MatissJanis
- [#6677](https://github.com/actualbudget/actual/pull/6677) Post bundle size comparison comment in the PR body instead — thanks @matt-fidd
- [#6679](https://github.com/actualbudget/actual/pull/6679) lint: fix various a11y issues — thanks @MatissJanis
- [#6680](https://github.com/actualbudget/actual/pull/6680) lint: sort named imports — thanks @MatissJanis
- [#6691](https://github.com/actualbudget/actual/pull/6691) Correct capitalization of "Flathub" in documentation and spelling expectations, removing duplicates. — thanks @jfdoming
- [#6694](https://github.com/actualbudget/actual/pull/6694) Run `yarn dedupe` on the repository — thanks @jfdoming
- [#6699](https://github.com/actualbudget/actual/pull/6699) Reduce payees E2E test flakiness. — thanks @MatissJanis
- [#6703](https://github.com/actualbudget/actual/pull/6703) Bump electron versions — thanks @matt-fidd
- [#6707](https://github.com/actualbudget/actual/pull/6707) Update release notes category from 'Bugfix' to 'Bugfixes' for consistency. — thanks @jfdoming
- [#6715](https://github.com/actualbudget/actual/pull/6715) Add separator between PR body and bundle statistics — thanks @matt-fidd
- [#6717](https://github.com/actualbudget/actual/pull/6717) Upgrade various React dependencies — thanks @matt-fidd
- [#6719](https://github.com/actualbudget/actual/pull/6719) lint: upgrade oxlint & oxfmt — thanks @MatissJanis
- [#6720](https://github.com/actualbudget/actual/pull/6720) lint: enable oxfmt on the docs package — thanks @MatissJanis
- [#6728](https://github.com/actualbudget/actual/pull/6728) Mobile: unify file-switching experience — thanks @MatissJanis
- [#6731](https://github.com/actualbudget/actual/pull/6731) Remove broken bank identifier link from GoCardless README and clarify its non-existence. — thanks @Copilot
- [#6751](https://github.com/actualbudget/actual/pull/6751) Reinstate nightly edge deploys — thanks @MikesGlitch
- [#6753](https://github.com/actualbudget/actual/pull/6753) Fix edge nightly workflow — thanks @MikesGlitch
- [#6770](https://github.com/actualbudget/actual/pull/6770) Add Storybook Documentation into the component library — thanks @MikesGlitch
- [#6810](https://github.com/actualbudget/actual/pull/6810) Remove 'suspect ai generated' label when 'AI Generated' is added — thanks @StephenBrown2
- [#6822](https://github.com/actualbudget/actual/pull/6822) Remove GitHub pages deploys in favor of Netlify — thanks @MikesGlitch

## 26.1.0

Release date: 2026-01-04

This release contains the following notable improvements, along with numerous fixes:

- **Currency display in budget** — Shows currency symbols in the budget view
- **Mobile schedules page** — Full schedules functionality now available on mobile devices
- **Link detection in transaction notes** — URLs in transaction notes are now automatically detected and made clickable
- **Historical data** — Minimum transaction year extended from 2000 to 1995

For Linux users, we have officially released to [Flathub](https://flathub.org/en/apps/com.actualbudget.actual)!

**Docker Tag: 26.1.0**

#### Features

- [#5908](https://github.com/actualbudget/actual/pull/5908) Adds currency display to the budget — thanks @misu-dev
- [#6158](https://github.com/actualbudget/actual/pull/6158) Mobile schedules page — thanks @MatissJanis
- [#6306](https://github.com/actualbudget/actual/pull/6306) Add link detection in transaction notes — thanks @raf-vale
- [#6432](https://github.com/actualbudget/actual/pull/6432) Add feedback mechanism for Excel formulas to enhance user experience and error handling. — thanks @lelemm

#### Enhancements

- [#5985](https://github.com/actualbudget/actual/pull/5985) Add INTEGER_TO_AMOUNT function, enhance formula card styling, and introduce balance field to formula rule action execution. — thanks @lelemm
- [#6222](https://github.com/actualbudget/actual/pull/6222) Adds date filter "Last Month" on reports — thanks @espege
- [#6235](https://github.com/actualbudget/actual/pull/6235) Use more concise language in the category and group menus for applying budget templates to reflect actual functionality. — thanks @Juulz
- [#6240](https://github.com/actualbudget/actual/pull/6240) Preserve splits when manually merging transactions — thanks @Golenspade & @Respheal
- [#6245](https://github.com/actualbudget/actual/pull/6245) Improve tag readability in light theme. All themes now use same custom color schema. — thanks @Juulz
- [#6287](https://github.com/actualbudget/actual/pull/6287) [WIP] Ensure proper line-endings for bin/ scripts — thanks @jgranick
- [#6335](https://github.com/actualbudget/actual/pull/6335) Add keywords, categories and comment to Linux .desktop file for better searchability — thanks @MikesGlitch
- [#6355](https://github.com/actualbudget/actual/pull/6355) Right-align report table numeric columns — thanks @StephenBrown2
- [#6359](https://github.com/actualbudget/actual/pull/6359) Implement parallelization of E2E tests using matrix-based sharding in GitHub Actions workflow. — thanks @MatissJanis
- [#6384](https://github.com/actualbudget/actual/pull/6384) Add a nest egg field to show projected net worth on the crossover point report — thanks @sjones512
- [#6413](https://github.com/actualbudget/actual/pull/6413) Enhance formula feedback functionality for improved user experience and interaction. — thanks @lelemm
- [#6440](https://github.com/actualbudget/actual/pull/6440) Change minimum transaction year from 2000 to 1995 — thanks @MatissJanis
- [#6503](https://github.com/actualbudget/actual/pull/6503) Expand `verbose: false` support in the API — thanks @matt-fidd

#### Bugfix

- [#6247](https://github.com/actualbudget/actual/pull/6247) Fix number parsing to recognize Unicode minus as a valid negative indicator. — thanks @MatissJanis
- [#6263](https://github.com/actualbudget/actual/pull/6263) Exclude transfers from summary cards in the default dashboard — thanks @mreimbold
- [#6268](https://github.com/actualbudget/actual/pull/6268) Fix schedule templates not budgeting enough under certain conditions — thanks @youngcw
- [#6272](https://github.com/actualbudget/actual/pull/6272) Makes category group rows fully clickable in the mobile budget view, allowing users to tap anywhere on a row to expand or collapse it. This improves touch accessibility and overall mobile usability while keeping the existing arrow functionality intact. — thanks @KaiBelmo
- [#6274](https://github.com/actualbudget/actual/pull/6274) Fix for budget can't be balanced when "Hide decimal places" in the setting is on — thanks @rcgomezap
- [#6296](https://github.com/actualbudget/actual/pull/6296) Fix failing GoCardless sync when incorrect account information is received — thanks @matt-fidd
- [#6298](https://github.com/actualbudget/actual/pull/6298) Fix PWA icon showing white border on older versions of ios — thanks @MikesGlitch
- [#6324](https://github.com/actualbudget/actual/pull/6324) Fixed a grammar error in the repair transactions description. — thanks @Andrew-T-Smith
- [#6331](https://github.com/actualbudget/actual/pull/6331) Updates the `Query` class in `packages/api/app/query.js` to include the missing `reset()` and `serializeAsString()` methods. — thanks @BHChen24
- [#6336](https://github.com/actualbudget/actual/pull/6336) Add error handling prompts for missing accounts and categories on the transaction creation page. — thanks @MatissJanis
- [#6337](https://github.com/actualbudget/actual/pull/6337) Fix API `downloadBudget` failing with "Could not get remote files" error when authentication fails silently during `init()`. — thanks @MatissJanis
- [#6338](https://github.com/actualbudget/actual/pull/6338) Fix authorization bypass preventing non-owners from deleting shared budgets in the application. — thanks @Copilot
- [#6367](https://github.com/actualbudget/actual/pull/6367) Exclude transfers from calendar summary card in the default dashboard — thanks @TildenWinston
- [#6371](https://github.com/actualbudget/actual/pull/6371) Fix incorrect detection of crossover point for low expense months — thanks @jonner
- [#6372](https://github.com/actualbudget/actual/pull/6372) Change crossover point default project type to Hampel filtered median — thanks @jonner
- [#6379](https://github.com/actualbudget/actual/pull/6379) This PR address the bug of toggling running balance on mobile not updating the view immediately (required navigating to another screen and back). — thanks @Tundesjaiyesmi
- [#6383](https://github.com/actualbudget/actual/pull/6383) Fix bugs with different Live date ranges on report header — thanks @sjones512
- [#6393](https://github.com/actualbudget/actual/pull/6393) Hide the "Merge and edit rule" button when "Automatically rename these payees in the future" is unchecked (no rule will be created). — thanks @plsdev89
- [#6416](https://github.com/actualbudget/actual/pull/6416) Fixed the issue of duplicate keyboard shortcuts for date and add transaction by changing the date hotkey to `E` — thanks @Tundesjaiyesmi
- [#6418](https://github.com/actualbudget/actual/pull/6418) Fix data table custom report group row coloring when scrolling horizontally — thanks @KyeongJooni
- [#6425](https://github.com/actualbudget/actual/pull/6425) Rename "Nest egg" to "Life Savings" in crossover report graph — thanks @jonner
- [#6427](https://github.com/actualbudget/actual/pull/6427) Rules: allow adding a 'date' action — thanks @MatissJanis
- [#6437](https://github.com/actualbudget/actual/pull/6437) Fix schedule upcoming length years off-by-1 calculation — thanks
- [#6445](https://github.com/actualbudget/actual/pull/6445) Fix dynamic font size calculation in formula reports — thanks @matt-fidd
- [#6469](https://github.com/actualbudget/actual/pull/6469) Fix date handling of Live date modes on crossover card report — thanks @sjones512
- [#6488](https://github.com/actualbudget/actual/pull/6488) Fix mobile cover overspending amount not updating correctly when selecting categories — thanks @Faizanq
- [#6491](https://github.com/actualbudget/actual/pull/6491) Fix crash by ensuring proper filter value conversion between single and multi-value modes. — thanks @Copilot

#### Maintenance

- [#6120](https://github.com/actualbudget/actual/pull/6120) Agents.md: add missing information — thanks @MatissJanis
- [#6142](https://github.com/actualbudget/actual/pull/6142) Update validate-user.js to validate-user.ts. — thanks @accountingnerd
- [#6179](https://github.com/actualbudget/actual/pull/6179) Remove usage of file extensions in sync-server — thanks @MatissJanis
- [#6259](https://github.com/actualbudget/actual/pull/6259) Move prettier and eslint to `oxc` — thanks @MatissJanis
- [#6280](https://github.com/actualbudget/actual/pull/6280) Bump express to 5.2.1 — thanks @matt-fidd
- [#6295](https://github.com/actualbudget/actual/pull/6295) Upgrade `jws` dependency from 4.0.0 to 4.0.1 — thanks @MatissJanis
- [#6299](https://github.com/actualbudget/actual/pull/6299) Fix no-unused-vars lint violations — thanks @MatissJanis
- [#6300](https://github.com/actualbudget/actual/pull/6300) Fix various lint issues — thanks @MatissJanis
- [#6301](https://github.com/actualbudget/actual/pull/6301) Fix more lint issues — thanks @MatissJanis
- [#6307](https://github.com/actualbudget/actual/pull/6307) Automate the release to the Flathub store — thanks @MikesGlitch
- [#6312](https://github.com/actualbudget/actual/pull/6312) Port react rules from eslint to oxlint — thanks @MatissJanis
- [#6321](https://github.com/actualbudget/actual/pull/6321) Supply additional icon sizes to Mac desktop app for more tailored rendering — thanks @MikesGlitch
- [#6348](https://github.com/actualbudget/actual/pull/6348) Apply ESLint ignore rules to Oxfmt to prevent false positives when running 'npm lint' — thanks @jgranick
- [#6349](https://github.com/actualbudget/actual/pull/6349) Change to personal access token on vrt update workflow to trigger ci — thanks @MatissJanis
- [#6356](https://github.com/actualbudget/actual/pull/6356) Use personal access token for update-vrt workflow — thanks @MatissJanis
- [#6361](https://github.com/actualbudget/actual/pull/6361) Automatically add core team as reviewers to the Flathub Release PR — thanks @MikesGlitch
- [#6363](https://github.com/actualbudget/actual/pull/6363) Another approach at triggering ci jobs after update-vrt workflow — thanks @MatissJanis
- [#6364](https://github.com/actualbudget/actual/pull/6364) Preventing Github UI Workflows when unrelated files change — thanks @MikesGlitch
- [#6376](https://github.com/actualbudget/actual/pull/6376) Add Flathub badge to release notes for easier access to application installation. — thanks @MikesGlitch
- [#6380](https://github.com/actualbudget/actual/pull/6380) Trigger VRT update workflow only if '/update-vrt' comment is added — thanks @MatissJanis
- [#6386](https://github.com/actualbudget/actual/pull/6386) Workflow and config added for docs site move to Github Pages — thanks @MikesGlitch
- [#6388](https://github.com/actualbudget/actual/pull/6388) Run e2e tests against a local build instead of netlify — thanks @MatissJanis
- [#6398](https://github.com/actualbudget/actual/pull/6398) lint: move some more rules to oxlint/oxfmt and upgrade linter versions — thanks @MatissJanis
- [#6399](https://github.com/actualbudget/actual/pull/6399) Lint: run formatter against the docs package — thanks @MatissJanis
- [#6400](https://github.com/actualbudget/actual/pull/6400) lint: enable linter in docs and fix issues — thanks @MatissJanis
- [#6420](https://github.com/actualbudget/actual/pull/6420) CI: fix vrt update workflow not working on PRs coming from forks — thanks @MatissJanis
- [#6421](https://github.com/actualbudget/actual/pull/6421) ci: fix vrt-generate and apply workflows — thanks @MatissJanis
- [#6428](https://github.com/actualbudget/actual/pull/6428) lint: remove usage of eslint-plugin-import — thanks @MatissJanis
- [#6429](https://github.com/actualbudget/actual/pull/6429) Prevent downloading translations for all vrt workflows — thanks @MikesGlitch
- [#6439](https://github.com/actualbudget/actual/pull/6439) ci: improve vrt-update UX — thanks @MatissJanis
- [#6443](https://github.com/actualbudget/actual/pull/6443) Simplify linting configuration by migrating from ESLint to Oxlint with updated rules. — thanks @MatissJanis
- [#6444](https://github.com/actualbudget/actual/pull/6444) lint: remove deprecated eslint rules — thanks @MatissJanis
- [#6449](https://github.com/actualbudget/actual/pull/6449) lint: move more native eslint rules to oxlint — thanks @MatissJanis
- [#6450](https://github.com/actualbudget/actual/pull/6450) lint: patch typescript lint issues — thanks @MatissJanis
- [#6451](https://github.com/actualbudget/actual/pull/6451) lint: move jsx-a11y rules over to oxlint — thanks @MatissJanis
- [#6454](https://github.com/actualbudget/actual/pull/6454) lint: move actual/typography from enforcing curly braces to disallowing these — thanks @MatissJanis
- [#6455](https://github.com/actualbudget/actual/pull/6455) Improve api unit test stability for local runs — thanks @MatissJanis
- [#6456](https://github.com/actualbudget/actual/pull/6456) lint: fix eslint/default-case rule violations — thanks @MatissJanis
- [#6457](https://github.com/actualbudget/actual/pull/6457) lint: fix most eslint/no-empty-function violations — thanks @MatissJanis
- [#6460](https://github.com/actualbudget/actual/pull/6460) Bring back i18n extraction ci job — thanks @MatissJanis
- [#6461](https://github.com/actualbudget/actual/pull/6461) Disable CodeRabbit issue enrichment — thanks @jfdoming
- [#6462](https://github.com/actualbudget/actual/pull/6462) lint: move actual eslint rules to oxlint and some eslint — thanks @MatissJanis
- [#6463](https://github.com/actualbudget/actual/pull/6463) Add a name to the local ESLint plugin. — thanks @connorshea
- [#6464](https://github.com/actualbudget/actual/pull/6464) lint: add react/jsx-boolean-value lint rule — thanks @MatissJanis
- [#6465](https://github.com/actualbudget/actual/pull/6465) lint: clean up unnecessary config and disables — thanks @MatissJanis
- [#6489](https://github.com/actualbudget/actual/pull/6489) test: improve help-menu e2e test stability — thanks @MatissJanis
- [#6492](https://github.com/actualbudget/actual/pull/6492) Fix release notes formatting by adjusting newlines to prevent extra whitespace in API payload. — thanks @MatissJanis
- [#6505](https://github.com/actualbudget/actual/pull/6505) Add configuration to use built-in test explorer in VS Code — thanks @jfdoming

## 25.12.0

Release date: 2025-12-03

This release contains the following notable improvements, along with numerous fixes:

- Experimental: Crossover report for tracking progress towards financial independence.
- Experimental: Add force reload button to settings to force update the budget client.
- Add ability to quickly create single instance schedules from the account ledger.
- Add running balance on mobile account view.
- Add CTRL/CMD+Enter keyboard command for entering only a single new transaction on desktop.

**Docker Tag: 25.12.0**

#### Features

- [#5554](https://github.com/actualbudget/actual/pull/5554) Add a Crossover Report for tracking progress towards financial independence. — thanks @sjones512
- [#5955](https://github.com/actualbudget/actual/pull/5955) Adds currency support to templates and goals — thanks @misu-dev
- [#6050](https://github.com/actualbudget/actual/pull/6050) Allow prefilling input fields on mobile new transaction page via HTTP GET parameters — thanks @diktomat
- [#6065](https://github.com/actualbudget/actual/pull/6065) Add prompt to convert future transactions to single time schedules — thanks @matt-fidd
- [#6195](https://github.com/actualbudget/actual/pull/6195) Adds Malaysian Ringgit (MYR) currency — thanks @voidranjer

#### Enhancements

- [#5513](https://github.com/actualbudget/actual/pull/5513) Add back mobile running balance functionality — thanks @youngcw & @joel-jeremy
- [#5874](https://github.com/actualbudget/actual/pull/5874) Mobile payees: add edit payee functionality — thanks @MatissJanis
- [#5879](https://github.com/actualbudget/actual/pull/5879) Add support for trimming footer lines in CSV imports — thanks @StephenBrown2
- [#5984](https://github.com/actualbudget/actual/pull/5984) Make bank sync account linking modal mobile responsive — thanks @matt-fidd
- [#5988](https://github.com/actualbudget/actual/pull/5988) Allow entering amount when covering overspent/overbudgeted — thanks @joel-jeremy
- [#6037](https://github.com/actualbudget/actual/pull/6037) Add CTRL/CMD + Enter as keyboard shortcut to only add single transaction — thanks @matt-fidd
- [#6045](https://github.com/actualbudget/actual/pull/6045) Add tilde(~) separator to CSV parser — thanks @ishanjain28
- [#6054](https://github.com/actualbudget/actual/pull/6054) Auto-select country in GoCardless bank sync based on browser timezone and locale — thanks @henricook
- [#6084](https://github.com/actualbudget/actual/pull/6084) Add support for GTQ and DKK currencies — thanks @Charlisim
- [#6090](https://github.com/actualbudget/actual/pull/6090) Add "Force reload app" button to Advanced settings section to clear cached app version and load a fresh one — thanks @MatissJanis
- [#6092](https://github.com/actualbudget/actual/pull/6092) Custom reports now include hidden categories and uncategorized transactions by default — thanks @MatissJanis
- [#6110](https://github.com/actualbudget/actual/pull/6110) Allow categories to be added via a plus button in the group header — thanks @NikxDa
- [#6115](https://github.com/actualbudget/actual/pull/6115) Add COP (Colombian Peso) to Currencies — thanks @brasilikum
- [#6173](https://github.com/actualbudget/actual/pull/6173) Adds IDR currency — thanks @misu-dev
- [#6178](https://github.com/actualbudget/actual/pull/6178) Improve schedule edit form responsitivity for mobile support (soon) — thanks @MatissJanis
- [#6204](https://github.com/actualbudget/actual/pull/6204) Enhance the PWA icon to be in line with desktop — thanks @MikesGlitch
- [#6220](https://github.com/actualbudget/actual/pull/6220) Changes and clarifies wording of "Done reconciling" button to "Lock transactions" when _All reconciled!_ or "Exit reconciliation if leaving unbalanced. — thanks @Juulz & @matt-fidd
- [#6252](https://github.com/actualbudget/actual/pull/6252) Add Belarusian Ruble currency — thanks @gopstr

#### Bugfix

- [#5811](https://github.com/actualbudget/actual/pull/5811) Fix automations not saving on modal close — thanks @jfdoming
- [#5946](https://github.com/actualbudget/actual/pull/5946) Removes dollar symbol from template string examples. — thanks @stefanedwards
- [#6000](https://github.com/actualbudget/actual/pull/6000) Prevent duplicate filters from being applied — thanks @parapsychic
- [#6025](https://github.com/actualbudget/actual/pull/6025) Fix scheduled transfers not linking when payee account is imported first — thanks @MatissJanis
- [#6042](https://github.com/actualbudget/actual/pull/6042) Include the current week in Net Worth report when viewing by Weekly interval. — thanks @Jayant-Jeet
- [#6046](https://github.com/actualbudget/actual/pull/6046) Prevent notes input field from clearing when action.op is changed — thanks @ishanjain28
- [#6061](https://github.com/actualbudget/actual/pull/6061) fix: openId.issuer config not loading from env vars — thanks @lwschan
- [#6067](https://github.com/actualbudget/actual/pull/6067) Fix mac desktop app hotkeys — thanks @MikesGlitch
- [#6077](https://github.com/actualbudget/actual/pull/6077) Fix failing import of removed Stack component — thanks @matt-fidd
- [#6079](https://github.com/actualbudget/actual/pull/6079) Fix GitHub workflows in the compare sizes action — thanks @matt-fidd
- [#6082](https://github.com/actualbudget/actual/pull/6082) Prefer the incoming transaction's cleared status when importing from file/bank sync — thanks @Brostash
- [#6086](https://github.com/actualbudget/actual/pull/6086) Fix style issues after Stack migration — thanks @jfdoming
- [#6094](https://github.com/actualbudget/actual/pull/6094) Disabled fontSizeChanged to prevent undo stack exceeding limit after dashboard reset — thanks @pyfisssh
- [#6098](https://github.com/actualbudget/actual/pull/6098) Fix mobile layout to ensure full-width rendering for BankSyncCheckboxOptions component. — thanks @MatissJanis
- [#6100](https://github.com/actualbudget/actual/pull/6100) Prevent the settings page from overflowing horizontally on mobile — thanks @MatissJanis
- [#6119](https://github.com/actualbudget/actual/pull/6119) ForceReload: change web update logic from .reload() to .applyAppUpdate() — thanks @MatissJanis
- [#6130](https://github.com/actualbudget/actual/pull/6130) Fix OpenID token expiration to correctly use seconds from config — thanks @dnitros
- [#6145](https://github.com/actualbudget/actual/pull/6145) On iOS 26 Safari, `<input type="date">` could render taller than expected. This has been fixed by disabling native appearance to enforce consistent box-sizing. — thanks @pyfisssh
- [#6162](https://github.com/actualbudget/actual/pull/6162) Force reload: update logic for service worker data refresh — thanks @MatissJanis
- [#6169](https://github.com/actualbudget/actual/pull/6169) Fix rare schedules page crash — thanks @matt-fidd
- [#6175](https://github.com/actualbudget/actual/pull/6175) Fix rule page crashing when many actions added — thanks @MatissJanis
- [#6194](https://github.com/actualbudget/actual/pull/6194) Prevent reports from rerendering when re-entering the viewport — thanks @matt-fidd
- [#6198](https://github.com/actualbudget/actual/pull/6198) Fixes the balance rule action templating variable for uncategorised transactions — thanks @sys044
- [#6200](https://github.com/actualbudget/actual/pull/6200) Change merge keyboard shortcut to "G" to prevent confusion with amount shortcut — thanks @matt-fidd
- [#6227](https://github.com/actualbudget/actual/pull/6227) Fix typechecker - update mismatched type — thanks @MatissJanis
- [#6241](https://github.com/actualbudget/actual/pull/6241) Fix mobile running balance on accounts with many transactions — thanks @youngcw
- [#6261](https://github.com/actualbudget/actual/pull/6261) Add left margin to separator between "Average" and "Filter" buttons in Spending report. — thanks @Juulz
- [#6269](https://github.com/actualbudget/actual/pull/6269) Fix split transaction button on desktop — thanks @matt-fidd

#### Maintenance

- [#5795](https://github.com/actualbudget/actual/pull/5795) Re-implement useDisplayPayee to use context to minimize SQL queries — thanks @joel-jeremy
- [#5961](https://github.com/actualbudget/actual/pull/5961) Convert BudgetCategories component to TypeScript. — thanks @MatissJanis
- [#5976](https://github.com/actualbudget/actual/pull/5976) Convert GenericInput component to TypeScript with generic types — thanks @MatissJanis
- [#5997](https://github.com/actualbudget/actual/pull/5997) TypeScript: ported BudgetTable component to TS — thanks @MatissJanis
- [#5998](https://github.com/actualbudget/actual/pull/5998) TypeScript: moving TransactionEdit component to TS — thanks @MatissJanis
- [#6014](https://github.com/actualbudget/actual/pull/6014) Bump GitHub action versions — thanks @matt-fidd
- [#6022](https://github.com/actualbudget/actual/pull/6022) Update types for budget table components + new hooks to reduce prop drilling — thanks @joel-jeremy
- [#6026](https://github.com/actualbudget/actual/pull/6026) TypeScript: make component-library strict ts compliant (almost) — thanks @MatissJanis
- [#6029](https://github.com/actualbudget/actual/pull/6029) Merge documentation into the main repository — thanks @matt-fidd
- [#6039](https://github.com/actualbudget/actual/pull/6039) Refactored all `Stack` component usages to `SpaceBetween` component across the codebase for better consistency and simplified API. — thanks @MatissJanis
- [#6060](https://github.com/actualbudget/actual/pull/6060) Upgrade vitest to v4 — thanks @matt-fidd
- [#6076](https://github.com/actualbudget/actual/pull/6076) Add 512x512 image to binary icons file for Linux and Mac Icons — thanks @MikesGlitch
- [#6085](https://github.com/actualbudget/actual/pull/6085) Remove unneeded property from Flathub app info description — thanks @MikesGlitch
- [#6091](https://github.com/actualbudget/actual/pull/6091) TypeScript: refactor FiltersMenu to TS — thanks @MatissJanis
- [#6095](https://github.com/actualbudget/actual/pull/6095) Initial cleanup following the docs repository merge — thanks @matt-fidd
- [#6101](https://github.com/actualbudget/actual/pull/6101) Update bundle size stats and comparison to run in one workflow and summarize in a single PR comment. — thanks @MatissJanis
- [#6109](https://github.com/actualbudget/actual/pull/6109) API: add missing TypeScript types — thanks @MatissJanis
- [#6114](https://github.com/actualbudget/actual/pull/6114) Fix broken GitHub Action version resolutions — thanks @matt-fidd
- [#6121](https://github.com/actualbudget/actual/pull/6121) TypeScript: make vite config files strict TS compliant — thanks @MatissJanis
- [#6122](https://github.com/actualbudget/actual/pull/6122) Remove release note check for documentation changes — thanks @matt-fidd
- [#6125](https://github.com/actualbudget/actual/pull/6125) Fix error in feature request workflow — thanks @matt-fidd
- [#6126](https://github.com/actualbudget/actual/pull/6126) Fix VRT workflow artifact download — thanks @matt-fidd
- [#6127](https://github.com/actualbudget/actual/pull/6127) Amend the contributor points calculation logic to handle the docs merge — thanks @matt-fidd
- [#6138](https://github.com/actualbudget/actual/pull/6138) Change terminology used in points counting script — thanks @matt-fidd
- [#6148](https://github.com/actualbudget/actual/pull/6148) Update feedback link for experimental crossover report — thanks @tabedzki
- [#6150](https://github.com/actualbudget/actual/pull/6150) Extract schedules form into a separate component — thanks @MatissJanis
- [#6152](https://github.com/actualbudget/actual/pull/6152) Fix bundle stats comment - broken markdown in some places — thanks @MatissJanis
- [#6159](https://github.com/actualbudget/actual/pull/6159) Bump various dependencies — thanks @matt-fidd
- [#6174](https://github.com/actualbudget/actual/pull/6174) Bump js-yaml from 3.14.1 to 3.14.2 — thanks @MatissJanis
- [#6193](https://github.com/actualbudget/actual/pull/6193) Fix flaky charts VRT tests — thanks @matt-fidd
- [#6208](https://github.com/actualbudget/actual/pull/6208) Stabilize VRT tests for cashflow report — thanks @MatissJanis
- [#6216](https://github.com/actualbudget/actual/pull/6216) Exclude test files from build artifacts in TypeScript configuration for two packages. — thanks @MatissJanis
- [#6217](https://github.com/actualbudget/actual/pull/6217) Revert changes to Merkle test, restoring previous key ordering and helper function usage. — thanks @MatissJanis
- [#6230](https://github.com/actualbudget/actual/pull/6230) Remove automated PR maintainer assignment workflow and script for comments and reviews. — thanks @MatissJanis
- [#6231](https://github.com/actualbudget/actual/pull/6231) Updating the release notes workflow to not run when docs related config have changed — thanks @MikesGlitch
- [#6242](https://github.com/actualbudget/actual/pull/6242) Add a workflow for building a nightly signed desktop app — thanks @MikesGlitch
- [#6246](https://github.com/actualbudget/actual/pull/6246) Nightly & PR builds now provide individual desktop app installers for smaller, faster downloads. — thanks @MikesGlitch
- [#6260](https://github.com/actualbudget/actual/pull/6260) Bump `node-forge` to 1.3.2 — thanks @matt-fidd

## 25.11.0

Release date: 2025-11-03

This release contains the following notable improvements, along with numerous fixes:

- Add a mobile view for the bank sync settings page
- Add a new `delete` rule action
- Experimental feature: expand the currencies available and where they are displayed
- Experimental feature: formula card and rule/report formulas

_Note:_ We are dropping support for Node versions older than 22 in this release. If you are using one of these versions of Node you will need to upgrade to at least Node 22.

**Docker tag: 25.11.0**

#### Features

- [#4603](https://github.com/actualbudget/actual/pull/4603) Add `delete transaction` rule action — thanks @lelemm, @youngcw, & @matt-fidd
- [#5639](https://github.com/actualbudget/actual/pull/5639) Adds currency display to the rules — thanks @misu-dev
- [#5641](https://github.com/actualbudget/actual/pull/5641) Add option to 'trim intervals' to remove empty start/end intervals on custom reports — thanks @MikesGlitch
- [#5848](https://github.com/actualbudget/actual/pull/5848) Add LKR and CRC currencies — thanks @hasathcharu
- [#5907](https://github.com/actualbudget/actual/pull/5907) Adds currency display to the schedules — thanks @misu-dev
- [#5939](https://github.com/actualbudget/actual/pull/5939) Add a Formula card and Formula for rules for enhanced report generation and rules. — thanks @lelemm
- [#5954](https://github.com/actualbudget/actual/pull/5954) Changing the desktop app inner executable from desktop-electron to actual — thanks @MikesGlitch
- [#5978](https://github.com/actualbudget/actual/pull/5978) Add bank sync settings to mobile — thanks @matt-fidd

#### Enhancements

- [#5784](https://github.com/actualbudget/actual/pull/5784) Introduce a Workbox-based service worker for enhanced plugin support and caching functionality. — thanks @lelemm
- [#5785](https://github.com/actualbudget/actual/pull/5785) Introduce system-wide feature flag system for managing frontend plugins. — thanks @lelemm
- [#5747](https://github.com/actualbudget/actual/pull/5747) Align amount conversion utilities between api and loot-core — thanks @StephenBrown2
- [#5797](https://github.com/actualbudget/actual/pull/5797) Set initial number formats based on currency selection — thanks @StephenBrown2
- [#5808](https://github.com/actualbudget/actual/pull/5808) show full decimals while editing regardless of hide decimals setting — thanks @csenel
- [#5824](https://github.com/actualbudget/actual/pull/5824) Mobile payees - swipe to delete — thanks @MatissJanis
- [#5838](https://github.com/actualbudget/actual/pull/5838) Add average per year calculation to the summary report — thanks @matt-fidd
- [#5847](https://github.com/actualbudget/actual/pull/5847) Hide desktop app menu by default & move menu items to app for consistency with Web. — thanks @MikesGlitch
- [#5850](https://github.com/actualbudget/actual/pull/5850) Use remark plugin to support GitHub-flavoured markdown in the Text widget in reports — thanks @gdufay
- [#5869](https://github.com/actualbudget/actual/pull/5869) Added Argentinian Peso currency symbol — thanks @rast110e5
- [#5871](https://github.com/actualbudget/actual/pull/5871) Add swipe-to-delete functionality for mobile rules with undo support in the UI. — thanks @MatissJanis
- [#5876](https://github.com/actualbudget/actual/pull/5876) Added support for Uzbek Soum (UZS). — thanks @Ilyos Khurozov
- [#5899](https://github.com/actualbudget/actual/pull/5899) Mobile rules: add virtualizer to the list for improved performance — thanks @MatissJanis
- [#5904](https://github.com/actualbudget/actual/pull/5904) Mobile payees: add list virtualization — thanks @MatissJanis
- [#5906](https://github.com/actualbudget/actual/pull/5906) Mobile rules: add undo notifications — thanks @MatissJanis
- [#5914](https://github.com/actualbudget/actual/pull/5914) fix Cetelem bank transactions: Sign of transaction amount needs to be flipped for Cetelem Black credit cards — thanks @andreparames
- [#5921](https://github.com/actualbudget/actual/pull/5921) Mobile transactions: add virtualizer to the list for improved performance — thanks @MatissJanis
- [#5924](https://github.com/actualbudget/actual/pull/5924) Dashboard: Update default dashboard layout with more comprehensive widgets — thanks @MatissJanis
- [#5925](https://github.com/actualbudget/actual/pull/5925) Enables access to the account balance within rule templates. — thanks @StephenBrown2
- [#5941](https://github.com/actualbudget/actual/pull/5941) Desktop: align onboarding form element sizes — thanks @MatissJanis
- [#5943](https://github.com/actualbudget/actual/pull/5943) Improve file decryption modal design and update button labels for better user clarity. — thanks @MatissJanis
- [#5947](https://github.com/actualbudget/actual/pull/5947) Add support for arm64 AppImage — thanks @MikesGlitch
- [#5948](https://github.com/actualbudget/actual/pull/5948) Remove sensitive data logging from sync-server — thanks @MatissJanis
- [#5958](https://github.com/actualbudget/actual/pull/5958) Adjust account panel borders for a cohesive appearance by modifying item border styling. — thanks @MatissJanis
- [#5965](https://github.com/actualbudget/actual/pull/5965) Update desktop app icons with the new styles — thanks @MikesGlitch
- [#6033](https://github.com/actualbudget/actual/pull/6033) Update the Flathub store page description and screenshots — thanks @MikesGlitch
- [#6043](https://github.com/actualbudget/actual/pull/6043) Updates the Windows store appx icons to the new style — thanks @MikesGlitch

#### Bugfix

- [#5807](https://github.com/actualbudget/actual/pull/5807) fix losing transaction amount decimals on update while "hide decimal places" setting is active — thanks @csenel
- [#5815](https://github.com/actualbudget/actual/pull/5815) Show empty data points on line graph reports — thanks @matt-fidd
- [#5842](https://github.com/actualbudget/actual/pull/5842) Mobile Payees - add loading indicator to rules count label — thanks @MatissJanis
- [#5870](https://github.com/actualbudget/actual/pull/5870) Run schedule rules regardless of posted date — thanks @matt-fidd
- [#5878](https://github.com/actualbudget/actual/pull/5878) Fix service worker issues in development mode by improving directory handling and symlink creation. — thanks @lelemm
- [#5891](https://github.com/actualbudget/actual/pull/5891) Fix the Authentik external help URL for OIDC — thanks @claudiospizzi
- [#5896](https://github.com/actualbudget/actual/pull/5896) Fix api failing to import helper functions from loot-core — thanks @matt-fidd
- [#5900](https://github.com/actualbudget/actual/pull/5900) Fix overlapping header texts on mobile — thanks @qunm00
- [#5901](https://github.com/actualbudget/actual/pull/5901) Fix hotkey warning in browser console — thanks @matt-fidd
- [#5911](https://github.com/actualbudget/actual/pull/5911) Adds functionality to maintain sort order when duplicating a split transaction and generate new valid sort order for duplicate transactions. — thanks @guizaa
- [#5918](https://github.com/actualbudget/actual/pull/5918) Fix fallback sorting of files by ID — thanks @db-src
- [#5926](https://github.com/actualbudget/actual/pull/5926) Do not allow clicking 'delete from all devices' if server is offline — thanks @MatissJanis
- [#5928](https://github.com/actualbudget/actual/pull/5928) Fix service worker to generate a new hash with every build for better caching. — thanks @lelemm
- [#5940](https://github.com/actualbudget/actual/pull/5940) Budget selection page: do not show refresh button for non-server users — thanks @MatissJanis
- [#5963](https://github.com/actualbudget/actual/pull/5963) Fix notification display for updating the service worker in the application. — thanks @lelemm
- [#5967](https://github.com/actualbudget/actual/pull/5967) Fix GoCardless institutions with special continuous access EUA behavior — thanks @matt-fidd
- [#5970](https://github.com/actualbudget/actual/pull/5970) Fix budget crash when transactions have dates before year 2000 — thanks @MatissJanis
- [#5980](https://github.com/actualbudget/actual/pull/5980) Fix slow performance in import csv modal — thanks @matt-fidd
- [#5981](https://github.com/actualbudget/actual/pull/5981) Fix report date dropdowns not including current period — thanks @matt-fidd
- [#5987](https://github.com/actualbudget/actual/pull/5987) Fix InitialFocus not working on some fields — thanks @joel-jeremy
- [#5994](https://github.com/actualbudget/actual/pull/5994) Transaction table: add space between searchbar and loading icon — thanks @MatissJanis
- [#6005](https://github.com/actualbudget/actual/pull/6005) Custom reports - persist "show_uncategorized" in DB — thanks @MatissJanis
- [#6007](https://github.com/actualbudget/actual/pull/6007) Fix inconsistent widths of bank sync field mapping selects on mobile — thanks @matt-fidd
- [#6010](https://github.com/actualbudget/actual/pull/6010) Fix sync server file download when files are in .config directory on linux — thanks @MikesGlitch
- [#6020](https://github.com/actualbudget/actual/pull/6020) Allows selection of Quicken (QFX) files for import on safari mobile — thanks @dbequeaith
- [#6058](https://github.com/actualbudget/actual/pull/6058) Fix high CPU usage when using experimental formula report — thanks @matt-fidd

#### Maintenance

- [#5804](https://github.com/actualbudget/actual/pull/5804) Mobile rules - refactor to use react-aria GridList — thanks @MatissJanis
- [#5812](https://github.com/actualbudget/actual/pull/5812) Add more translations to enhance multilingual support across the application. — thanks @lelemm
- [#5818](https://github.com/actualbudget/actual/pull/5818) Bump dependencies in eslint-plugin-actual package — thanks @matt-fidd
- [#5819](https://github.com/actualbudget/actual/pull/5819) Bump dependencies in sync-server package — thanks @matt-fidd
- [#5827](https://github.com/actualbudget/actual/pull/5827) Expand eslint untranslated string rule — thanks @matt-fidd
- [#5837](https://github.com/actualbudget/actual/pull/5837) Refactor rules framework — thanks @matt-fidd
- [#5843](https://github.com/actualbudget/actual/pull/5843) Add retries into the initialisation of the desktop app backend for a better dev-experience — thanks @MikesGlitch
- [#5853](https://github.com/actualbudget/actual/pull/5853) Fix React compiler behaviour in dev mode — thanks @jfdoming
- [#5857](https://github.com/actualbudget/actual/pull/5857) Upgrade electron builder in prep for Liquid Glass icons — thanks @MikesGlitch
- [#5858](https://github.com/actualbudget/actual/pull/5858) Bump non-react dependencies in desktop-client — thanks @matt-fidd
- [#5864](https://github.com/actualbudget/actual/pull/5864) Bump various build dependencies — thanks @matt-fidd
- [#5865](https://github.com/actualbudget/actual/pull/5865) Bump react dependencies — thanks @matt-fidd
- [#5873](https://github.com/actualbudget/actual/pull/5873) Update link to documentation in docker-compose.yml — thanks @acolombo11
- [#5885](https://github.com/actualbudget/actual/pull/5885) Bump yarn to 4.10.3 — thanks @matt-fidd
- [#5886](https://github.com/actualbudget/actual/pull/5886) Bump various dependencies — thanks @matt-fidd
- [#5888](https://github.com/actualbudget/actual/pull/5888) Bump loot-core dependencies — thanks @matt-fidd
- [#5897](https://github.com/actualbudget/actual/pull/5897) Trigger edge Docker image builds on every push to master branch instead of using cron job — thanks @MatissJanis
- [#5903](https://github.com/actualbudget/actual/pull/5903) Upgrade recharts to v3 — thanks @matt-fidd
- [#5905](https://github.com/actualbudget/actual/pull/5905) Add end-to-end tests for the mobile Payees page, verifying UI and interactions. — thanks @MatissJanis
- [#5912](https://github.com/actualbudget/actual/pull/5912) Allow size-compare action to run immediately after artifact upload — thanks @jfdoming
- [#5935](https://github.com/actualbudget/actual/pull/5935) Update Flathub platform and sdk — thanks @MikesGlitch
- [#5936](https://github.com/actualbudget/actual/pull/5936) Upgrade Electron to 38.3.0 — thanks @matt-fidd
- [#5937](https://github.com/actualbudget/actual/pull/5937) Drop support for Node.js v20 — thanks @matt-fidd
- [#5942](https://github.com/actualbudget/actual/pull/5942) Add AGENTS.md file for Cursor, Windsurf, Claud, etc. - AI agents — thanks @MatissJanis
- [#5952](https://github.com/actualbudget/actual/pull/5952) Refactor VRT workflow into two stages for improved testing and patch validation. — thanks @MatissJanis
- [#5964](https://github.com/actualbudget/actual/pull/5964) Refactor test execution to use `lage` task runner for improved monorepo test orchestration with parallel execution, smart caching, and better CI performance. — thanks @MatissJanis
- [#5966](https://github.com/actualbudget/actual/pull/5966) Update mobile e2e tests to improve test reliability. — thanks @MatissJanis
- [#5971](https://github.com/actualbudget/actual/pull/5971) Update react compiler to v1 — thanks @joel-jeremy
- [#5982](https://github.com/actualbudget/actual/pull/5982) Bump vite version — thanks @matt-fidd
- [#5983](https://github.com/actualbudget/actual/pull/5983) Bump various dependencies — thanks @matt-fidd
- [#5989](https://github.com/actualbudget/actual/pull/5989) Bump Alpine docker image to 3.22 which also bumps node to 22.16.0 — thanks @albus522
- [#6049](https://github.com/actualbudget/actual/pull/6049) Remove `isGlobal` preference functionality from the preferences and synced preferences system. — thanks @MatissJanis
- [#6052](https://github.com/actualbudget/actual/pull/6052) Remove the plugins service worker until next release — thanks @MikesGlitch

## 25.10.0

Release date: 2025-10-02

This release contains the following improvements, along with numerous fixes:

- Add a mobile view for the payees page
- Add API endpoints for interaction with schedules
- Expand the range of display currencies available
- Introduce a graph to show balance over time on account pages

**Docker tag: 25.10.0**

#### Features

- [#5037](https://github.com/actualbudget/actual/pull/5037) Adds net worth graph for each account page. — thanks @passabilities
- [#5584](https://github.com/actualbudget/actual/pull/5584) Introduction of APIs to handle Schedule + a bit more. Refer to updated API documentation PR2811 on documentation. — thanks @karimkodera
- [#5624](https://github.com/actualbudget/actual/pull/5624) Add tools to migrate/un-migrate to/from UI automations — thanks @jfdoming
- [#5653](https://github.com/actualbudget/actual/pull/5653) Add BRL, JMD, RSD, RUB, THB and UAH currencies — thanks @misu-dev
- [#5725](https://github.com/actualbudget/actual/pull/5725) Add a setting to disable update notifications — thanks @MikesGlitch
- [#5758](https://github.com/actualbudget/actual/pull/5758) Add 'dryRun' option to importTransactions API. — thanks @amrawadk
- [#5767](https://github.com/actualbudget/actual/pull/5767) Create a mobile payees list page with search and filtering capabilities. — thanks @MatissJanis
- [#5780](https://github.com/actualbudget/actual/pull/5780) Add Express-based CORS proxy with rate limiting, logging, and GitHub token authentication support. — thanks @lelemm

#### Enhancements

- [#5562](https://github.com/actualbudget/actual/pull/5562) Implement react compiler to take advantage of some performance improvements — thanks @joel-jeremy
- [#5610](https://github.com/actualbudget/actual/pull/5610) Re-design mobile accounts page to better match the transactions and budget tables/list + add all accounts page — thanks @joel-jeremy
- [#5649](https://github.com/actualbudget/actual/pull/5649) Add error boundary for modal windows — thanks @MatissJanis
- [#5676](https://github.com/actualbudget/actual/pull/5676) Add NO_COLOR standard environment flag to sync-server logging (https://no-color.org/). — thanks @michaelsanford
- [#5688](https://github.com/actualbudget/actual/pull/5688) Add Romanian and Moldovan Leu currencies — thanks @biolan
- [#5698](https://github.com/actualbudget/actual/pull/5698) Added support for Egyptian Pound (EGP) and Saudi Riyal (SAR) currencies. — thanks @xshalan
- [#5711](https://github.com/actualbudget/actual/pull/5711) Add bank sync option to only import account balance — thanks @youngcw
- [#5733](https://github.com/actualbudget/actual/pull/5733) Mobile: open recurring schedule picker in modal — thanks @MatissJanis
- [#5741](https://github.com/actualbudget/actual/pull/5741) Add BPER Italy bank parser (BPER_RETAIL_BPMOIT22) — thanks @dirk-apers
- [#5744](https://github.com/actualbudget/actual/pull/5744) Dynamically update currency display options — thanks @StephenBrown2
- [#5753](https://github.com/actualbudget/actual/pull/5753) Extend report end date to the latest transaction date — thanks @csenel
- [#5762](https://github.com/actualbudget/actual/pull/5762) Add quiet mode to API — thanks @matt-fidd
- [#5766](https://github.com/actualbudget/actual/pull/5766) Mobile rules page - set min width for value editor — thanks @MatissJanis
- [#5775](https://github.com/actualbudget/actual/pull/5775) Add limit type template for use in future template GUI — thanks @youngcw
- [#5776](https://github.com/actualbudget/actual/pull/5776) Mobile payees - clicking takes to appropriate pages — thanks @MatissJanis
- [#5783](https://github.com/actualbudget/actual/pull/5783) Add data-1p-ignore attribute to transaction amount inputs to prevent 1Password autofill. — thanks @MatissJanis

#### Bugfix

- [#5414](https://github.com/actualbudget/actual/pull/5414) Improved the handling of schedules that have the same payee, amount, account, and date when posted by the schedule automatically or manually via the previews. — thanks @Triscal
- [#5572](https://github.com/actualbudget/actual/pull/5572) Remove auto-scrolling behavior when editing split transactions on mobile — thanks @e13h
- [#5622](https://github.com/actualbudget/actual/pull/5622) Fix range calculator on the MonthPicker component — thanks @itsbekas
- [#5696](https://github.com/actualbudget/actual/pull/5696) Fix issue where marking existing transactions as transfer switches the date and notes of the two transactions — thanks @Nalin-Gupta
- [#5706](https://github.com/actualbudget/actual/pull/5706) Fixes detailedAccounts that might me null or undefined with some Italian Banks (Widiba, Poste, Intesa) — thanks @mauroartizzu
- [#5734](https://github.com/actualbudget/actual/pull/5734) Change account menu popover width to minWidth to accommodate different text lengths when switching languages — thanks @jgeneaguilar
- [#5735](https://github.com/actualbudget/actual/pull/5735) Exclude hidden categories from "Copy last month's budget" when copying whole month — thanks @mgibson-scottlogic
- [#5736](https://github.com/actualbudget/actual/pull/5736) Force the display of the 'Schedules transaction' badge on a single line — thanks @milanalexandre
- [#5738](https://github.com/actualbudget/actual/pull/5738) Fixes Spending Card crash — thanks @misu-dev
- [#5752](https://github.com/actualbudget/actual/pull/5752) Fix scrolling inside modals on iOS 26 — thanks @matt-fidd
- [#5759](https://github.com/actualbudget/actual/pull/5759) Fix timestamp error when shutting down API with no budget loaded — thanks @matt-fidd
- [#5760](https://github.com/actualbudget/actual/pull/5760) Improve cleanup when opening multiple budgets through the API — thanks @matt-fidd
- [#5761](https://github.com/actualbudget/actual/pull/5761) Optimise the way payee information is fetched. — thanks @thromer
- [#5765](https://github.com/actualbudget/actual/pull/5765) Translations of category labels in the TransactionEdit component (mobile) — thanks @milanalexandre
- [#5777](https://github.com/actualbudget/actual/pull/5777) Translated '(No payee)' for a scheduled transaction — thanks @milanalexandre
- [#5779](https://github.com/actualbudget/actual/pull/5779) Ensure file upload size limits are respected when syncing files — thanks @matt-fidd
- [#5782](https://github.com/actualbudget/actual/pull/5782) Fix token expiration parsing to accept numeric strings and validate special string formats. — thanks @MatissJanis
- [#5790](https://github.com/actualbudget/actual/pull/5790) Fix live report time ranges — thanks @matt-fidd
- [#5791](https://github.com/actualbudget/actual/pull/5791) Fix deprecation warning in count-points script — thanks @matt-fidd
- [#5803](https://github.com/actualbudget/actual/pull/5803) Mobile payees - add missing padding around searchbar — thanks @MatissJanis
- [#5810](https://github.com/actualbudget/actual/pull/5810) Skip the schedule service if the database is not loaded — thanks @matt-fidd
- [#5816](https://github.com/actualbudget/actual/pull/5816) Prevent the account balance graph from showing on small screen sizes — thanks @matt-fidd
- [#5817](https://github.com/actualbudget/actual/pull/5817) Fix highlighting bug when hovering over the payee dropdown — thanks @matt-fidd
- [#5821](https://github.com/actualbudget/actual/pull/5821) Ensure account balance graphs update when transactions are added or changed — thanks @matt-fidd
- [#5822](https://github.com/actualbudget/actual/pull/5822) Fix account sync status indicators when using SimpleFIN — thanks @matt-fidd
- [#5823](https://github.com/actualbudget/actual/pull/5823) Fix crash when switching reports — thanks @matt-fidd
- [#5831](https://github.com/actualbudget/actual/pull/5831) Allow decimals numbers to be typed into amount filter — thanks @matt-fidd
- [#5835](https://github.com/actualbudget/actual/pull/5835) Fix template limit checker incorrectly claiming there are multiple limits — thanks @youngcw

#### Maintenance

- [#5648](https://github.com/actualbudget/actual/pull/5648) Add issue types for bug reports and feature requests in GitHub issue templates. — thanks @MatissJanis
- [#5662](https://github.com/actualbudget/actual/pull/5662) Fix version bump logic to work if the month has rolled over — thanks @jfdoming
- [#5684](https://github.com/actualbudget/actual/pull/5684) Remove usage of a raw variable in Account component — thanks @joel-jeremy
- [#5685](https://github.com/actualbudget/actual/pull/5685) Remove usage of a raw variable in AccountAutocomplete component — thanks @joel-jeremy
- [#5686](https://github.com/actualbudget/actual/pull/5686) Remove usage of a raw variable in CategoryAutocomplete component — thanks @joel-jeremy
- [#5687](https://github.com/actualbudget/actual/pull/5687) Remove usage of a raw variable in PayeeAutocomplete component — thanks @joel-jeremy
- [#5690](https://github.com/actualbudget/actual/pull/5690) Optimize usage of useScrollListener and useTransactionsSearch — thanks @joel-jeremy
- [#5695](https://github.com/actualbudget/actual/pull/5695) Fix local dockerfile build memory allocation — thanks @MikesGlitch
- [#5707](https://github.com/actualbudget/actual/pull/5707) Bump vite from 6.3.5 to 6.3.6 — thanks @matt-fidd
- [#5713](https://github.com/actualbudget/actual/pull/5713) Update Electron to the latest stable version — thanks @MikesGlitch
- [#5714](https://github.com/actualbudget/actual/pull/5714) Remove `BANKS_WITH_LIMITED_HISTORY` override array for GoCardless — thanks @matt-fidd
- [#5718](https://github.com/actualbudget/actual/pull/5718) Remove usage of raw variables in renders — thanks @joel-jeremy
- [#5750](https://github.com/actualbudget/actual/pull/5750) Optimize scroll provider and replace usage of debounce package with lodash's debounce — thanks @joel-jeremy
- [#5770](https://github.com/actualbudget/actual/pull/5770) TypeScript: move ImportTransactionsModal to ts — thanks @MatissJanis
- [#5788](https://github.com/actualbudget/actual/pull/5788) Downgrade Ubuntu image in electron build runner for more compatibility with older distros — thanks @MikesGlitch
- [#5802](https://github.com/actualbudget/actual/pull/5802) Mobile payee list - moved to react-aria GridList to improve performance — thanks @MatissJanis

## 25.9.0

Release date: 2025-09-03

This release contains the following improvements, along with numerous fixes:

- Add a mobile view for the rules page
- Show experimental budget currency on reports page
- Release experimental Pluggy.ai bank connector

**Docker tag: 25.9.0**

#### Features

- [#5283](https://github.com/actualbudget/actual/pull/5283) Add currency display to reports — thanks @misu-dev
- [#5390](https://github.com/actualbudget/actual/pull/5390) Add mobile rules page for viewing and managing rules on mobile devices. — thanks @MatissJanis
- [#5532](https://github.com/actualbudget/actual/pull/5532) Add backend logic to support automations UI — thanks @jfdoming
- [#5533](https://github.com/actualbudget/actual/pull/5533) Connect automations UI to backend — thanks @jfdoming
- [#5556](https://github.com/actualbudget/actual/pull/5556) Add ability to delete rules with a new confirmation modal in mobile rule editing. — thanks @MatissJanis
- [#5628](https://github.com/actualbudget/actual/pull/5628) Release pluggy bank-sync integration — thanks @MatissJanis

#### Enhancements

- [#5383](https://github.com/actualbudget/actual/pull/5383) Add transaction information to notes on Stadtsparkasse München GoCardless transaction parsing. — thanks @cybersardinha & @Nebukadneza
- [#5419](https://github.com/actualbudget/actual/pull/5419) Add 'Prior year to date' time range — thanks @pogman-code
- [#5452](https://github.com/actualbudget/actual/pull/5452) Add toggle feature to show/hide balance history graph in sidebar account tooltip. — thanks @MatissJanis
- [#5456](https://github.com/actualbudget/actual/pull/5456) Add Qatari Riyal currency symbol — thanks @matt-fidd
- [#5458](https://github.com/actualbudget/actual/pull/5458) Add tooltip for detailed last sync time on bank sync page — thanks @matt-fidd
- [#5461](https://github.com/actualbudget/actual/pull/5461) Import category notes from nYNAB — thanks @matt-fidd
- [#5472](https://github.com/actualbudget/actual/pull/5472) Add Polish Złoty currency — thanks @dgliwka
- [#5475](https://github.com/actualbudget/actual/pull/5475) Enhance tooltip component with configurable close delay for improved user experience. — thanks @MatissJanis
- [#5477](https://github.com/actualbudget/actual/pull/5477) Add SEK and TRY as currencies — thanks @csenel
- [#5479](https://github.com/actualbudget/actual/pull/5479) Added the Swedish bank with limited history Länsförsäkringar. — thanks @AlexKalopsia
- [#5482](https://github.com/actualbudget/actual/pull/5482) Display schedule name in upcoming transaction notes. — thanks @passabilities
- [#5483](https://github.com/actualbudget/actual/pull/5483) Add Indian Rupee (INR) currency — thanks @emilgeo
- [#5507](https://github.com/actualbudget/actual/pull/5507) Add Philippine Peso currency — thanks @joel-jeremy
- [#5516](https://github.com/actualbudget/actual/pull/5516) Extract mobile rules editing to a dedicated page, enhancing user navigation and experience. — thanks @MatissJanis
- [#5521](https://github.com/actualbudget/actual/pull/5521) Show the absolute date of reconciliation (e.g. "08/08/2025") in addition to the relative date (e.g. "3 days ago") — thanks @j-maas
- [#5528](https://github.com/actualbudget/actual/pull/5528) Fix incorrect mathematical equation calculations in the reconcile window (Bug #5527) — thanks @junyuanz1
- [#5543](https://github.com/actualbudget/actual/pull/5543) Convert EditRuleModal to TypeScript, enhancing type safety and updating save function behavior. — thanks @MatissJanis
- [#5574](https://github.com/actualbudget/actual/pull/5574) Better readability of tags — thanks @pogman-code
- [#5604](https://github.com/actualbudget/actual/pull/5604) Enable Make Transfer menu for child transactions — thanks @joel-jeremy
- [#5605](https://github.com/actualbudget/actual/pull/5605) [Mobile] Show uncategorized/overspending totals on budget banners — thanks @joel-jeremy
- [#5607](https://github.com/actualbudget/actual/pull/5607) Mobile friendly DateSelect component — thanks @MatissJanis

#### Bugfix

- [#5072](https://github.com/actualbudget/actual/pull/5072) [Mobile] Fix preview transactions not loading in multi-account views and uncategorized splits not loading. — thanks @joel-jeremy
- [#5126](https://github.com/actualbudget/actual/pull/5126) Enhances the mobile budget table's responsiveness by implementing AutoTextSize for better text scaling and adjusting the responsive breakpoint to provide a better user experience on smaller screens. — thanks @chaitanyya
- [#5396](https://github.com/actualbudget/actual/pull/5396) add missing translations for UI texts (Show, Hide, Delete, Unsaved report) — thanks @milanalexandre
- [#5406](https://github.com/actualbudget/actual/pull/5406) In the schedule date selection, move add specific days onto the next row and dynamically increased the width of the numbered input. — thanks @ShayanAraghi
- [#5411](https://github.com/actualbudget/actual/pull/5411) Add status label translations for 'Schedules' and others — thanks @milanalexandre
- [#5415](https://github.com/actualbudget/actual/pull/5415) Fix transaction hooks and improve transactions loading experience in mobile — thanks @joel-jeremy
- [#5418](https://github.com/actualbudget/actual/pull/5418) Truncate multiple payee names with ellipsis to prevent layout overflow in the payee column. — thanks @ShayanAraghi
- [#5421](https://github.com/actualbudget/actual/pull/5421) add translation support for rule stages — thanks @milanalexandre
- [#5429](https://github.com/actualbudget/actual/pull/5429) Fix the responsiveness of the mobile navigation and accommodate longer strings / translations — thanks @Serializator
- [#5438](https://github.com/actualbudget/actual/pull/5438) Allow filter based on transfer payee from closed account — thanks @Serializator
- [#5457](https://github.com/actualbudget/actual/pull/5457) Fix tag colors when using the light theme as system default — thanks @matt-fidd
- [#5460](https://github.com/actualbudget/actual/pull/5460) Make payee fall back to default if the custom mapped field is missing — thanks @matt-fidd
- [#5462](https://github.com/actualbudget/actual/pull/5462) Prevent closing an account into itself — thanks @matt-fidd
- [#5464](https://github.com/actualbudget/actual/pull/5464) Remove the automatic space added by bulk prepend/append to notes to make behaviour consistent with the rule action — thanks @matt-fidd
- [#5471](https://github.com/actualbudget/actual/pull/5471) Adds translations to the "new transaction" page on mobile devices — thanks @milanalexandre
- [#5485](https://github.com/actualbudget/actual/pull/5485) Display name of old payee correctly when merging — thanks @r1ch
- [#5486](https://github.com/actualbudget/actual/pull/5486) Add missing translations in "Reports" && "Rule" — thanks @milanalexandre
- [#5489](https://github.com/actualbudget/actual/pull/5489) Fixes #4036 https://github.com/actualbudget/actual/issues/4036 — thanks @emilgeo
- [#5495](https://github.com/actualbudget/actual/pull/5495) Fix live report date mode not supporting a 2 month window — thanks @matt-fidd
- [#5496](https://github.com/actualbudget/actual/pull/5496) Hide hold for next month option when "to budget" is negative — thanks @matt-fidd
- [#5514](https://github.com/actualbudget/actual/pull/5514) Adds translations to the "rules" page — thanks @milanalexandre
- [#5519](https://github.com/actualbudget/actual/pull/5519) Add fix for unfocusing the date disabling all other buttons — thanks @ShayanAraghi
- [#5520](https://github.com/actualbudget/actual/pull/5520) Fixes negative numbers shown in the summary report — thanks @misu-dev
- [#5523](https://github.com/actualbudget/actual/pull/5523) Display name of old payee correctly when merging — thanks @r1ch
- [#5526](https://github.com/actualbudget/actual/pull/5526) Fixes a bug where sometimes hidden categories get selected in the transaction table — thanks @misu-dev
- [#5529](https://github.com/actualbudget/actual/pull/5529) Fix the display of 'link schedules' condition — thanks @MatissJanis
- [#5541](https://github.com/actualbudget/actual/pull/5541) Fix SpendingCard crash — thanks @milanalexandre
- [#5549](https://github.com/actualbudget/actual/pull/5549) Translate closing account — thanks @milanalexandre
- [#5565](https://github.com/actualbudget/actual/pull/5565) Translate import transactions (modal) — thanks @milanalexandre
- [#5573](https://github.com/actualbudget/actual/pull/5573) Fix rendering loop in calendar report card — thanks @matt-fidd
- [#5579](https://github.com/actualbudget/actual/pull/5579) Prevent unnecessary calls to DB if same redux action is already pending — thanks @joel-jeremy
- [#5580](https://github.com/actualbudget/actual/pull/5580) Only show schedule name in notes for upcoming transactions — thanks @matt-fidd
- [#5587](https://github.com/actualbudget/actual/pull/5587) mobile rules - change default new rule stage to be "default" instead of "pre" — thanks @MatissJanis
- [#5589](https://github.com/actualbudget/actual/pull/5589) Hide transfer transactions from the uncategorized transactions view in the mobile app. — thanks @joel-jeremy
- [#5594](https://github.com/actualbudget/actual/pull/5594) Fix by template not calculating properly under some stacked template conditions — thanks @youngcw
- [#5600](https://github.com/actualbudget/actual/pull/5600) Add missing conditional for describing schedules in rules page — thanks @MatissJanis
- [#5601](https://github.com/actualbudget/actual/pull/5601) Improve responsiveness of set-split-amount field on mobile — thanks @MatissJanis
- [#5608](https://github.com/actualbudget/actual/pull/5608) Fixes a crash when filtering by amount — thanks @misu-dev
- [#5623](https://github.com/actualbudget/actual/pull/5623) Fix sync server failing to start on arm64 macs — thanks @MikesGlitch
- [#5631](https://github.com/actualbudget/actual/pull/5631) Fix docker health check script — thanks @matt-fidd
- [#5634](https://github.com/actualbudget/actual/pull/5634) Adjust the size of the SplitTransactionError modal dynamically — thanks @milanalexandre
- [#5643](https://github.com/actualbudget/actual/pull/5643) Support webRoot being in a hidden folder (e.g. .cache) — thanks @gediminasel
- [#5659](https://github.com/actualbudget/actual/pull/5659) Fix income modal balance not showing — thanks @jfdoming

#### Maintenance

- [#5379](https://github.com/actualbudget/actual/pull/5379) Migrate loot-core build system from Webpack to Vite — thanks @MikesGlitch
- [#5398](https://github.com/actualbudget/actual/pull/5398) Use null as tag color by default (fallback to theme color) and stricter tag validation — thanks @pogman-code
- [#5404](https://github.com/actualbudget/actual/pull/5404) Allow running the GitHub Actions workflow for building the Docker edge image on forks when using the workflow dispatch — thanks @Jackenmen
- [#5480](https://github.com/actualbudget/actual/pull/5480) Merge automatic package versioning GitHub workflows — thanks @matt-fidd
- [#5497](https://github.com/actualbudget/actual/pull/5497) Bump dependencies in sync-server package — thanks @matt-fidd
- [#5518](https://github.com/actualbudget/actual/pull/5518) Make rule editor component reusable outside a modal window — thanks @MatissJanis
- [#5544](https://github.com/actualbudget/actual/pull/5544) Add CODEOWNERS file to assign ownership for specific directories in the repository. — thanks @MatissJanis
- [#5566](https://github.com/actualbudget/actual/pull/5566) Remove unused package - reselect — thanks @MikesGlitch
- [#5567](https://github.com/actualbudget/actual/pull/5567) Remove unused packages - sourcemap and process — thanks @MikesGlitch
- [#5576](https://github.com/actualbudget/actual/pull/5576) Fix AutoTextSize warnings — thanks @joel-jeremy
- [#5581](https://github.com/actualbudget/actual/pull/5581) Move account states from queriesSlice to accountsSlice — thanks @joel-jeremy
- [#5591](https://github.com/actualbudget/actual/pull/5591) Added Command bar VRT's — thanks @MikesGlitch
- [#5592](https://github.com/actualbudget/actual/pull/5592) [Redux] Move payee states from queriesSlice to payeesSlice — thanks @joel-jeremy
- [#5593](https://github.com/actualbudget/actual/pull/5593) [Redux] Move category states from queriesSlice to budgetSlice — thanks @joel-jeremy
- [#5597](https://github.com/actualbudget/actual/pull/5597) [Redux] Move tags states from queriesSlice to tagsSlice — thanks @joel-jeremy
- [#5598](https://github.com/actualbudget/actual/pull/5598) [Redux] Rename queriesSlice to transactionsSlice — thanks @joel-jeremy

## 25.8.0

Release date: 2025-08-02

This release contains the following improvements:

- Add a dedicated page for managing transaction tags
- New experimental feature to display currency in some areas of the app
- Upgraded keyboard shortcut help menu

**Docker tag: 25.8.0**

#### Features

- [#5032](https://github.com/actualbudget/actual/pull/5032) Add user defined tag colors — thanks @pogman-code
- [#5167](https://github.com/actualbudget/actual/pull/5167) Introduce an experimental feature to display currency symbols in the app — thanks @misu-dev
- [#5352](https://github.com/actualbudget/actual/pull/5352) Only show sidebar tooltip on desktop — thanks @passabilities

#### Enhancements

- [#5104](https://github.com/actualbudget/actual/pull/5104) Add colors to ReportTable "Totals" row — thanks @pogman-code
- [#5279](https://github.com/actualbudget/actual/pull/5279) Run rules on transactions created by a transfer (only applying to the fields notes and cleared). — thanks @Rapha149
- [#5282](https://github.com/actualbudget/actual/pull/5282) Add interval picker for net worth report — thanks @SaiPratyush
- [#5286](https://github.com/actualbudget/actual/pull/5286) Add Discord link to the help menu for improved user discoverability and support. — thanks @MikesGlitch
- [#5288](https://github.com/actualbudget/actual/pull/5288) Round all template amounts when hide decimals is set — thanks @youngcw
- [#5290](https://github.com/actualbudget/actual/pull/5290) Add notes to the scheduled transactions table — thanks @spezzino
- [#5293](https://github.com/actualbudget/actual/pull/5293) Adds a button to mobile CategoryGroupMenu that allows users to apply all budget templates in this group — thanks @Dreptschar
- [#5295](https://github.com/actualbudget/actual/pull/5295) Extend the week template to be a periodic template supporting days, weeks, months, years — thanks @youngcw
- [#5301](https://github.com/actualbudget/actual/pull/5301) Make remainder templates respect up to limits — thanks @youngcw
- [#5307](https://github.com/actualbudget/actual/pull/5307) Reword button and title of the overspending banner when in tracking budget — thanks @youngcw
- [#5309](https://github.com/actualbudget/actual/pull/5309) Added Bank of Valletta to list of limited history banks. — thanks @girogio
- [#5316](https://github.com/actualbudget/actual/pull/5316) Fix templates in tracking budget when using priorities, and templated income. — thanks @youngcw
- [#5330](https://github.com/actualbudget/actual/pull/5330) Add keyboard shortcuts for duplicating transaction, editing date, and editing amount — thanks @jat255
- [#5334](https://github.com/actualbudget/actual/pull/5334) Add shortcut for showing the command palette to the keyboard shortcuts modal — thanks @MikesGlitch
- [#5340](https://github.com/actualbudget/actual/pull/5340) Enhanced Keyboard Shortcuts modal to be searchable — thanks @MikesGlitch
- [#5348](https://github.com/actualbudget/actual/pull/5348) Add aggregated account views (On Budget, Off Budget, All Accounts) to Command Bar — thanks @elijaholmos
- [#5353](https://github.com/actualbudget/actual/pull/5353) Adding DD-MM-YYYY as a date format option for displaying. — thanks @martijnhielema
- [#5355](https://github.com/actualbudget/actual/pull/5355) Display account balances in Command Bar — thanks @elijaholmos
- [#5359](https://github.com/actualbudget/actual/pull/5359) Add options to post schedule today or the next scheduled date — thanks @matt-fidd
- [#5362](https://github.com/actualbudget/actual/pull/5362) Disable sidebar tooltip on touchscreen device. Related to #5352 — thanks @passabilities
- [#5368](https://github.com/actualbudget/actual/pull/5368) Add button to find existing tag from transactions notes — thanks @pogman-code
- [#5386](https://github.com/actualbudget/actual/pull/5386) Consolidate `has tags` filter — thanks @pogman-code

#### Bugfix

- [#5207](https://github.com/actualbudget/actual/pull/5207) Hide running balance when adding a new transaction — thanks @matt-fidd
- [#5211](https://github.com/actualbudget/actual/pull/5211) Fix a few typos mentioned on Weblate — thanks @jfdoming
- [#5239](https://github.com/actualbudget/actual/pull/5239) Fixed the functions to set budget targets based on past averages to correctly ignore hidden categories. Further work is required to handle hidden category groups, including potentially creating new views or migrations to expose relevant information to the target setting functions. — thanks @lougeorge
- [#5247](https://github.com/actualbudget/actual/pull/5247) Fix issue that importTransactions() options (defaultCleared) was not used — thanks @ngoc-minh-do
- [#5259](https://github.com/actualbudget/actual/pull/5259) Fix rule templating on date causing crash — thanks @pogman-code
- [#5263](https://github.com/actualbudget/actual/pull/5263) Fix bug where "has tag(s)" filter created empty tag when using Enter key — thanks @seabeeberry
- [#5269](https://github.com/actualbudget/actual/pull/5269) Apply context menu actions to all selected transactions and payees — thanks @tostasmistas
- [#5281](https://github.com/actualbudget/actual/pull/5281) Hide balance graph values when privacy mode is activated — thanks @seabeeberry
- [#5303](https://github.com/actualbudget/actual/pull/5303) Fix server-started message invoking too early, causing desktop app server configuration flakiness. — thanks @MikesGlitch
- [#5305](https://github.com/actualbudget/actual/pull/5305) Fix overspent categories banner including hidden categories in the tracking budget — thanks @youngcw
- [#5319](https://github.com/actualbudget/actual/pull/5319) Allow templates for daily interval schedules that are longer than 1 month to budget in intermediary months — thanks @youngcw
- [#5326](https://github.com/actualbudget/actual/pull/5326) fixes saving correct account notes when opening another account — thanks @passabilities
- [#5335](https://github.com/actualbudget/actual/pull/5335) Fix pseudo-element quotes in ColorPicker — thanks @pogman-code
- [#5344](https://github.com/actualbudget/actual/pull/5344) Fix Boursorama GoCardless wrong payee for multiline transactions — thanks @Aerion
- [#5356](https://github.com/actualbudget/actual/pull/5356) Fix datepicker month input validation to allow mm/yyyy — thanks @matt-fidd
- [#5358](https://github.com/actualbudget/actual/pull/5358) Fix payee and transaction context menus when no items selected — thanks @matt-fidd
- [#5360](https://github.com/actualbudget/actual/pull/5360) Fix crash when using bulk amount update — thanks @matt-fidd
- [#5364](https://github.com/actualbudget/actual/pull/5364) Applied color-variable to resizable handle to adapt to color theme automatically — thanks @seabeeberry
- [#5373](https://github.com/actualbudget/actual/pull/5373) On initial click for reconcile selection of value — thanks @UnderKoen
- [#5377](https://github.com/actualbudget/actual/pull/5377) Local cleanup groups will only use money from inside the group itself. — thanks @kleinweby
- [#5380](https://github.com/actualbudget/actual/pull/5380) Fix template priority sorting that was broken by the remainder change — thanks @youngcw
- [#5387](https://github.com/actualbudget/actual/pull/5387) Fix tags not syncing properly — thanks @youngcw & @pogman-code
- [#5405](https://github.com/actualbudget/actual/pull/5405) Remove mobile running balance feature to improve performance for large accounts. — thanks @youngcw
- [#5409](https://github.com/actualbudget/actual/pull/5409) Do not search tags in deleted transactions — thanks @pogman-code
- [#5423](https://github.com/actualbudget/actual/pull/5423) Fix crash when the enter key is used to submit an empty date to the date picker — thanks @Serializator
- [#5430](https://github.com/actualbudget/actual/pull/5430) Clear active edit on mobile when clicking out of notes field — thanks @ShayanAraghi
- [#5434](https://github.com/actualbudget/actual/pull/5434) Fix auto hold not working on newly created categories — thanks @youngcw
- [#5446](https://github.com/actualbudget/actual/pull/5446) Fix reconcile input being hidden when empty — thanks @matt-fidd

#### Maintenance

- [#5059](https://github.com/actualbudget/actual/pull/5059) Convert `SelectLinkedAccountsModal` to TypeScript — thanks @jfdoming
- [#5169](https://github.com/actualbudget/actual/pull/5169) Update contributor points calculation logic. — thanks @MatissJanis
- [#5208](https://github.com/actualbudget/actual/pull/5208) Move remaining .d.ts files to .ts — thanks @jfdoming
- [#5212](https://github.com/actualbudget/actual/pull/5212) Introduce linting rules to improve translation consistency and coverage — thanks @matt-fidd
- [#5361](https://github.com/actualbudget/actual/pull/5361) Remove unused dependency express-response-size — thanks @matt-fidd
- [#5365](https://github.com/actualbudget/actual/pull/5365) Bump form-data to 4.0.4 — thanks @matt-fidd
- [#5371](https://github.com/actualbudget/actual/pull/5371) Added tests for Help menu — thanks @MikesGlitch
- [#5392](https://github.com/actualbudget/actual/pull/5392) Fix contributor point calculation in July — thanks @MatissJanis
- [#5393](https://github.com/actualbudget/actual/pull/5393) Fix contributor points calculation to prevent runtime errors from undefined tier objects. — thanks @MatissJanis

## 25.7.1

Release date: 2025-07-02

This release contains the following improvements:

- Fix the amount input in the rules and schedules page not allowing decimals

**Docker tag: 25.7.1**

#### Bugfix

- [#5270](https://github.com/actualbudget/actual/pull/5270) Fix adding decimals to desktop amount inputs — thanks @youngcw

## 25.7.0

Release date: 2025-07-01

This release has many notable improvements. Some highlights:

- Select income categories to automatically hold for next month
- Show bank-sync balances when reconciling accounts
- Open a command bar with Ctrl-K (Cmd-K on Mac)

As of this release we are also now publishing **nightly** versions of all the NPM packages, giving more consistency for anyone testing features before they are released.

**Docker tag: 25.7.0**

#### Features

- [#4778](https://github.com/actualbudget/actual/pull/4778) Add ability to automatically hold funds in income categories for future months — thanks @youngcw
- [#4799](https://github.com/actualbudget/actual/pull/4799) Show last synced account balance while reconciling — thanks @koonweee & @Spencer-Sawyer
- [#5076](https://github.com/actualbudget/actual/pull/5076) Add command bar for quick keyboard navigation — thanks @elijaholmos
- [#5085](https://github.com/actualbudget/actual/pull/5085) Show account balance historical change in side nav hover tooltip — thanks @MatissJanis
- [#5142](https://github.com/actualbudget/actual/pull/5142) Release context menus feature — thanks @youngcw
- [#5185](https://github.com/actualbudget/actual/pull/5185) Add `reset-password` command to the CLI Tool — thanks @MikesGlitch

#### Enhancements

- [#5087](https://github.com/actualbudget/actual/pull/5087) Add LCL to the list of banks with limited history — thanks @thiswillbeyourgithub
- [#5107](https://github.com/actualbudget/actual/pull/5107) Guide the user to the docs on the desktop app configure server screen — thanks @MikesGlitch
- [#5146](https://github.com/actualbudget/actual/pull/5146) Update version notification message for Pikapods instances — thanks @MatissJanis
- [#5150](https://github.com/actualbudget/actual/pull/5150) Use fallback linking parameters if initial GoCardless linking process fails — thanks @matt-fidd
- [#5183](https://github.com/actualbudget/actual/pull/5183) Add Belfius and KBC Brussels to banks with limited history — thanks @wachkyri
- [#5187](https://github.com/actualbudget/actual/pull/5187) Add `BNP_BE_GEBABEBB` to european banks with limited transaction history. — thanks @tnielens
- [#5202](https://github.com/actualbudget/actual/pull/5202) Improve Boursobank GoCardless transaction parsing — thanks @Aerion
- [#5229](https://github.com/actualbudget/actual/pull/5229) Speed up balance history graph — thanks @youngcw
- [#5244](https://github.com/actualbudget/actual/pull/5244) Added a GoCardless bank parser for Raiffeisen Bank Austria. — thanks @19790

#### Bugfix

- [#5086](https://github.com/actualbudget/actual/pull/5086) Include split transactions in select-all actions when all of their children should be selected. — thanks @VVill-ga
- [#5101](https://github.com/actualbudget/actual/pull/5101) Trim EndToEndID from transactions for the Danish Danske Bank branch in addition to the Norwegian branch — thanks @AlbertSPedersen
- [#5112](https://github.com/actualbudget/actual/pull/5112) Fix applying templates to groups — thanks @youngcw
- [#5115](https://github.com/actualbudget/actual/pull/5115) Fix account properties being overriden with empty values from metadata — thanks @rjackson
- [#5120](https://github.com/actualbudget/actual/pull/5120) Fix applying goal templates — thanks @youngcw
- [#5121](https://github.com/actualbudget/actual/pull/5121) Fixed UI issue where bottom buttons were hidden by the iOS Home Indicator. — thanks @danishjoseph
- [#5124](https://github.com/actualbudget/actual/pull/5124) Refactor account synchronization logic in accountsSlice and improve syncAndDownload handling — thanks @MatissJanis
- [#5129](https://github.com/actualbudget/actual/pull/5129) Fix net worth graph colors when using multiple graphs that are positive/negative — thanks @OlivierKamers
- [#5133](https://github.com/actualbudget/actual/pull/5133) Add missing 'enabled' in translated text — thanks @OlivierKamers
- [#5135](https://github.com/actualbudget/actual/pull/5135) Fix preview transactions not showing on multi-account views — thanks @matt-fidd
- [#5144](https://github.com/actualbudget/actual/pull/5144) Nightly npm packages publish only on schedule — thanks @MikesGlitch
- [#5165](https://github.com/actualbudget/actual/pull/5165) Display notifications below the modals. — thanks @MatissJanis
- [#5166](https://github.com/actualbudget/actual/pull/5166) Fix bottom nav-bar overlaying content when scrolling down — thanks @MatissJanis
- [#5179](https://github.com/actualbudget/actual/pull/5179) Fix transaction list on mobile to occupy full height even if there are not many transactions. — thanks @MatissJanis
- [#5189](https://github.com/actualbudget/actual/pull/5189) Fix parsing of schedule names containing square brackets conflicting with increase/decrease modifiers — thanks @MattFaz
- [#5193](https://github.com/actualbudget/actual/pull/5193) Fix wrong payeeName used for KBC Brussels — thanks @wachkyri
- [#5200](https://github.com/actualbudget/actual/pull/5200) Elevate permissions for GitHub Actions to enable release note generation and commenting functionality. — thanks @lelemm
- [#5203](https://github.com/actualbudget/actual/pull/5203) Improve compatibility with OFX/QFX files — thanks @matt-fidd
- [#5220](https://github.com/actualbudget/actual/pull/5220) Reapply thousand separators before passing input to appendDecimals — thanks @intagaming
- [#5226](https://github.com/actualbudget/actual/pull/5226) Fix YNAB4 split transaction import — thanks @youngcw
- [#5241](https://github.com/actualbudget/actual/pull/5241) Update the 'Use last synced total' button of the reconcile modal to use the default button theme — thanks @mauschil
- [#5245](https://github.com/actualbudget/actual/pull/5245) Synchronize `amount` state with external values in HoldBufferModal and TransferModal components. — thanks @MatissJanis
- [#5246](https://github.com/actualbudget/actual/pull/5246) Fix broken links to multi-user config management. — thanks @jeevan-shikaram
- [#5251](https://github.com/actualbudget/actual/pull/5251) Fix tracking budget income budget fields missing in mobile view. — thanks @MatissJanis
- [#5253](https://github.com/actualbudget/actual/pull/5253) Fix switching budget type requiring hard reload to take effect. — thanks @MatissJanis

#### Maintenance

- [#4720](https://github.com/actualbudget/actual/pull/4720) Added TypeScript types for transaction imports — thanks @baruchiro
- [#4952](https://github.com/actualbudget/actual/pull/4952) Add tests for the docker image build and the sync-server cli. — thanks @rgoldfinger
- [#5007](https://github.com/actualbudget/actual/pull/5007) Move spreadsheet bindings to spreadsheets feature folder and move hooks from `src/components/spreadsheets` to `src/hooks` — thanks @joel-jeremy
- [#5047](https://github.com/actualbudget/actual/pull/5047) Added a Git Workflow to publish nightly NPM packages every night — thanks @MikesGlitch & @matt-fidd
- [#5048](https://github.com/actualbudget/actual/pull/5048) Upgrade `uuid` from 9.0.1 -> 11.1.0 — thanks @matt-fidd
- [#5060](https://github.com/actualbudget/actual/pull/5060) Move more .d.ts files to .ts — thanks @jfdoming
- [#5081](https://github.com/actualbudget/actual/pull/5081) Patch `no-restricted-imports` eslint rule — thanks @MatissJanis
- [#5084](https://github.com/actualbudget/actual/pull/5084) Bump `tar-fs` from 2.1.2 to 2.1.3 — thanks @matt-fidd
- [#5109](https://github.com/actualbudget/actual/pull/5109) Auto-close issues with 'needs info' labels after 7 days — thanks @MatissJanis
- [#5110](https://github.com/actualbudget/actual/pull/5110) Improve 'needs info' issue stale management — thanks @MatissJanis
- [#5111](https://github.com/actualbudget/actual/pull/5111) Add missing dependency array to useEffect in SaveReportChoose — thanks @MatissJanis
- [#5118](https://github.com/actualbudget/actual/pull/5118) Create unit test for CategorySelector and Change components. — thanks @MatissJanis
- [#5123](https://github.com/actualbudget/actual/pull/5123) Fix nightly testing step of docker edge build — thanks @MikesGlitch
- [#5127](https://github.com/actualbudget/actual/pull/5127) Replace `snapshot-diff` with `jest-diff` and remove `jest` dependency — thanks @OlivierKamers
- [#5134](https://github.com/actualbudget/actual/pull/5134) Fix PR number in release-note-generator — thanks @OlivierKamers
- [#5147](https://github.com/actualbudget/actual/pull/5147) Add GitHub workflow for counting monthly contributor points — thanks @MatissJanis
- [#5157](https://github.com/actualbudget/actual/pull/5157) Add GitHub Actions workflow for automatic code formatting — thanks @MatissJanis
- [#5172](https://github.com/actualbudget/actual/pull/5172) Upgrade `react-router` to v7. — thanks @MatissJanis
- [#5180](https://github.com/actualbudget/actual/pull/5180) Updated auto-comment posted on new feature requests - removed references to lodash. — thanks @MatissJanis
- [#5181](https://github.com/actualbudget/actual/pull/5181) Cleaned up some configuration files. — thanks @MatissJanis
- [#5182](https://github.com/actualbudget/actual/pull/5182) Automate release notes generation for pull requests using GitHub Actions and OpenAI API. — thanks @lelemm
- [#5195](https://github.com/actualbudget/actual/pull/5195) Bump `vitest` from 3.1.4 -> 3.2.4 — thanks @matt-fidd
- [#5196](https://github.com/actualbudget/actual/pull/5196) Bump `react-i18next` from 14.1.3 -> 15.5.3 — thanks @matt-fidd
- [#5197](https://github.com/actualbudget/actual/pull/5197) Remove `body-parser` dependency — thanks @matt-fidd
- [#5198](https://github.com/actualbudget/actual/pull/5198) Bump csv packages to new major versions — thanks @matt-fidd
- [#5204](https://github.com/actualbudget/actual/pull/5204) Move more .d.ts files to .ts — thanks @jfdoming
- [#5206](https://github.com/actualbudget/actual/pull/5206) Mark titlebar strings for translation — thanks @matt-fidd
- [#5209](https://github.com/actualbudget/actual/pull/5209) Mark more files for translation — thanks @matt-fidd
- [#5213](https://github.com/actualbudget/actual/pull/5213) Prevent forks from running nightly Github workflows — thanks @MikesGlitch

## 25.6.1

Release date: 2025-06-04

This release contains the following improvements:

- Ensures the server version is accurately displayed when deploying using Docker
- Fixes a rare crash when selecting dates
- Upgrades the Docker image to use Node.js version 20

**Docker tag: 25.6.1**

#### Bugfix

- [#5093](https://github.com/actualbudget/actual/pull/5093) Fix server version display on docker images — thanks @MikesGlitch
- [#5095](https://github.com/actualbudget/actual/pull/5095) Fix crash when datepicker deselected with no date set — thanks @matt-fidd

#### Maintenance

- [#5091](https://github.com/actualbudget/actual/pull/5091) Update Dockerfiles to use Node.js 20 — thanks @matt-fidd

## 25.6.0

Release date: 2025-06-03

This release includes the ability to **run the sync server from within the desktop app**. This should make it much simpler to get access to features such as bank sync.

Other notable improvements:

- Upcoming/missed/due schedules in a category template are now shown on the desktop budget table
- Numerous fixes for bugs and visual glitches

**Docker tag: 25.6.0**

#### Features

- [#4810](https://github.com/actualbudget/actual/pull/4810) Add modal for creating budget automations — thanks @jfdoming
- [#4870](https://github.com/actualbudget/actual/pull/4870) Desktop app Sync Server server configuration screen — thanks @MikesGlitch

#### Enhancements

- [#4815](https://github.com/actualbudget/actual/pull/4815) Add upcoming/missed/due schedules indicator on budget table (based on category schedule templates) — thanks @joel-jeremy
- [#4869](https://github.com/actualbudget/actual/pull/4869) Flip transaction amounts for most of SEB Kort AB affiliated cards (Strawberry/Nordic choice, Eurocard, Globecard, Opel, SAAB, SAS, SJ Prio, Circle K, Wallet, Ingo and Scandic) — thanks @vincegio
- [#4872](https://github.com/actualbudget/actual/pull/4872) Changed 'Close file' wording to 'Switch file' to prevent confusion about possibly it shutting down the account — thanks @JaredTweed
- [#4887](https://github.com/actualbudget/actual/pull/4887) Converted sync-server to run with typescript — thanks @rgoldfinger
- [#4933](https://github.com/actualbudget/actual/pull/4933) Use the latest release tag instead of the latest tag for version checks — thanks @jfdoming
- [#4958](https://github.com/actualbudget/actual/pull/4958) Add BoursoBank GoCardless Integration — thanks @Aerion
- [#4970](https://github.com/actualbudget/actual/pull/4970) Add Abanca to banks with limited history — thanks @sergiomola
- [#4986](https://github.com/actualbudget/actual/pull/4986) Add types to budget template files and some cleanup — thanks @joel-jeremy
- [#4987](https://github.com/actualbudget/actual/pull/4987) Add option to calculate running balances in useTransactions hook — thanks @joel-jeremy
- [#4994](https://github.com/actualbudget/actual/pull/4994) Add runningBalances to usePreviewTransactions and an option to set the starting balance to start running balance calculation from — thanks @joel-jeremy
- [#5031](https://github.com/actualbudget/actual/pull/5031) Enable GoCardless account selection if supported by the target institution — thanks @lorenzenv
- [#5038](https://github.com/actualbudget/actual/pull/5038) Added information that sync error are caused by a rate limit if that's the case. — thanks @SteinTokvam
- [#5052](https://github.com/actualbudget/actual/pull/5052) Add `GLS Gemeinschaftsbank` to banks with limited history — thanks @NormenKD

#### Bugfix

- [#4766](https://github.com/actualbudget/actual/pull/4766) Add functional tests for the payee page — thanks @alvaro-crespo
- [#4889](https://github.com/actualbudget/actual/pull/4889) Add a functionality to split transactions repair tool to remove categories from parent transactions and prevent adding/update parent transactions with categories — thanks @joel-jeremy
- [#4908](https://github.com/actualbudget/actual/pull/4908) Fixed undefined reference in utils titleFirst function — thanks @alecbakholdin
- [#4910](https://github.com/actualbudget/actual/pull/4910) Fixed issue with setting date and notes while creating transaction on mobile — thanks @alecbakholdin
- [#4911](https://github.com/actualbudget/actual/pull/4911) Fixed bug with OFX with leading/trailing whitespace — thanks @alecbakholdin
- [#4912](https://github.com/actualbudget/actual/pull/4912) Fix autofocus of `Button` elements when enclosed in the `InitialFocus` component — thanks @sambobbarnes
- [#4914](https://github.com/actualbudget/actual/pull/4914) Fixed issue with account and notes not clearing when launching action from PWA — thanks @alecbakholdin
- [#4917](https://github.com/actualbudget/actual/pull/4917) Fixed graphical error in display on month in top right corner of monthly spending — thanks @alecbakholdin
- [#4921](https://github.com/actualbudget/actual/pull/4921) Made default string for transaction editing respect localization of commas and periods — thanks @alecbakholdin
- [#4922](https://github.com/actualbudget/actual/pull/4922) Improved visibility for reconciliation popover — thanks @alecbakholdin
- [#4923](https://github.com/actualbudget/actual/pull/4923) Made dark scrollbar wider for the account sidebar. — thanks @alecbakholdin
- [#4935](https://github.com/actualbudget/actual/pull/4935) Fix viewing pie/donut charts on mobile — thanks @ohNoBigO
- [#4940](https://github.com/actualbudget/actual/pull/4940) [Mobile] Show transactions upon clicking income categories — thanks @joel-jeremy
- [#4949](https://github.com/actualbudget/actual/pull/4949) Fix Dashboard Widgets Not Ordered on Mobile — thanks @Johnn27
- [#4953](https://github.com/actualbudget/actual/pull/4953) Fix server migrations directory reference — thanks @MikesGlitch
- [#4954](https://github.com/actualbudget/actual/pull/4954) Ensure sync server uses absolute directories so users can configure relative paths for user-files — thanks @MikesGlitch
- [#4957](https://github.com/actualbudget/actual/pull/4957) Fix cli tool version after server typescript update — thanks @MikesGlitch
- [#4968](https://github.com/actualbudget/actual/pull/4968) Ensuring new sync-server build process copies over sql files — thanks @MikesGlitch
- [#4980](https://github.com/actualbudget/actual/pull/4980) Increase OpenID request timeout — thanks @matt-fidd
- [#4998](https://github.com/actualbudget/actual/pull/4998) [Mobile] Fix category transactions screen not showing child transactions — thanks @joel-jeremy
- [#5002](https://github.com/actualbudget/actual/pull/5002) Fixed QIF import skipping transactions when empty lines present — thanks @alecbakholdin
- [#5036](https://github.com/actualbudget/actual/pull/5036) Fix category schedule indicators not showing up in budget page — thanks @joel-jeremy
- [#5045](https://github.com/actualbudget/actual/pull/5045) Fix "delete x users" translation string — thanks @matt-fidd
- [#5050](https://github.com/actualbudget/actual/pull/5050) Restrict Electron-embedded sync server to bind only to configured hostname. — thanks @ShreyasKallingal
- [#5051](https://github.com/actualbudget/actual/pull/5051) 🐛 Fix goals tooltip obstructing cover spending context menu — thanks @johnn27
- [#5069](https://github.com/actualbudget/actual/pull/5069) Fixes a bug where the category expansion state was not saved when its value was 0 — thanks @misu-dev
- [#5073](https://github.com/actualbudget/actual/pull/5073) Add `ING_PL_INGBPLPW` to banks with limited history — thanks @marcin-honang
- [#5080](https://github.com/actualbudget/actual/pull/5080) Show loading indicator in mobile transaction list if schedules are not yet loaded — thanks @MatissJanis

#### Maintenance

- [#4787](https://github.com/actualbudget/actual/pull/4787) Rename AQL module's runQuery function to aqlQuery to disambiguate with DB module runQuery function — thanks @joel-jeremy
- [#4789](https://github.com/actualbudget/actual/pull/4789) Use @hooks path alias for cleaner imports — thanks @joel-jeremy
- [#4817](https://github.com/actualbudget/actual/pull/4817) Move loot-core/client/app code over to desktop-client package — thanks @joel-jeremy
- [#4818](https://github.com/actualbudget/actual/pull/4818) Move loot-core/client/budgets code over to desktop-client package — thanks @joel-jeremy
- [#4819](https://github.com/actualbudget/actual/pull/4819) Move loot-core/client/modals code over to desktop-client package — thanks @joel-jeremy
- [#4820](https://github.com/actualbudget/actual/pull/4820) Move loot-core/client/notifications code over to desktop-client package — thanks @joel-jeremy
- [#4821](https://github.com/actualbudget/actual/pull/4821) Move loot-core/client/prefs code over to desktop-client package. — thanks @joel-jeremy
- [#4822](https://github.com/actualbudget/actual/pull/4822) Move loot-core/client/queries code over to desktop-client package — thanks @joel-jeremy
- [#4823](https://github.com/actualbudget/actual/pull/4823) Move loot-core/client/users code over to desktop-client package — thanks @joel-jeremy
- [#4827](https://github.com/actualbudget/actual/pull/4827) Move loot-core/client/store and loot-core/client/redux to desktop-client package — thanks @joel-jeremy
- [#4828](https://github.com/actualbudget/actual/pull/4828) Move loot-core/client/data-hooks over to desktop-client package — thanks @joel-jeremy
- [#4830](https://github.com/actualbudget/actual/pull/4830) [Final PR] Move remaining loot-core/client files to desktop-client feature folders — thanks @joel-jeremy
- [#4864](https://github.com/actualbudget/actual/pull/4864) Stabilize electron build directory paths — thanks @jfdoming
- [#4879](https://github.com/actualbudget/actual/pull/4879) Update budgetType preference from rollover/report to be envelope/tracking — thanks @joel-jeremy
- [#4882](https://github.com/actualbudget/actual/pull/4882) Add tests to goal template processor functions — thanks @youngcw
- [#4897](https://github.com/actualbudget/actual/pull/4897) Replace Actuator dependency with our own implementation to ensure the Server version displays properly in all scenarios — thanks @MikesGlitch
- [#4903](https://github.com/actualbudget/actual/pull/4903) Promoting OpenId as default feature — thanks @lelemm
- [#4930](https://github.com/actualbudget/actual/pull/4930) Beginning of transition of Transactions table to TS — thanks @alecbakholdin
- [#4932](https://github.com/actualbudget/actual/pull/4932) Automatically generate GitHub release text — thanks @jfdoming
- [#4942](https://github.com/actualbudget/actual/pull/4942) Fix lint error accidentally pushed to master — thanks @joel-jeremy
- [#4943](https://github.com/actualbudget/actual/pull/4943) Deduplicate vite versions — thanks @jfdoming
- [#4955](https://github.com/actualbudget/actual/pull/4955) Update @actual-app/components/input to be based on react-aria-components Input component. — thanks @joel-jeremy
- [#4956](https://github.com/actualbudget/actual/pull/4956) Use cx in Button className merging — thanks @joel-jeremy
- [#4960](https://github.com/actualbudget/actual/pull/4960) Use @desktop-client alias in all of desktop-client package — thanks @joel-jeremy
- [#4978](https://github.com/actualbudget/actual/pull/4978) Change minimum version of Node.js to version 20 — thanks @matt-fidd
- [#4992](https://github.com/actualbudget/actual/pull/4992) Update react-spring to version 10.0.0 — thanks @eldemarkki
- [#4995](https://github.com/actualbudget/actual/pull/4995) Fix prefsSlice import — thanks @joel-jeremy
- [#5008](https://github.com/actualbudget/actual/pull/5008) Make InitialFocus component generic — thanks @joel-jeremy
- [#5011](https://github.com/actualbudget/actual/pull/5011) Add a package.json engine version for Yarn — thanks @rgoldfinger
- [#5014](https://github.com/actualbudget/actual/pull/5014) Bump `yarn` version from `v4.7.0` to `v4.9.1`. — thanks @matt-fidd
- [#5015](https://github.com/actualbudget/actual/pull/5015) Bump dependency patch versions — thanks @matt-fidd
- [#5017](https://github.com/actualbudget/actual/pull/5017) Remove ip dependency — thanks @matt-fidd
- [#5018](https://github.com/actualbudget/actual/pull/5018) bump jq dependency — thanks @matt-fidd
- [#5019](https://github.com/actualbudget/actual/pull/5019) Bump adm-zip to 0.5.16 — thanks @matt-fidd
- [#5024](https://github.com/actualbudget/actual/pull/5024) Fix loot-core peer dependency warnings — thanks @matt-fidd
- [#5025](https://github.com/actualbudget/actual/pull/5025) Upgrade low risk dependencies to their newest minor version — thanks @matt-fidd
- [#5027](https://github.com/actualbudget/actual/pull/5027) Upgrade react dependencies to their newest minor version — thanks @matt-fidd
- [#5028](https://github.com/actualbudget/actual/pull/5028) Upgrade babel/webpack dependencies to their newest minor version — thanks @matt-fidd
- [#5029](https://github.com/actualbudget/actual/pull/5029) Upgrade electron dependencies to their newest minor version — thanks @matt-fidd
- [#5034](https://github.com/actualbudget/actual/pull/5034) Automatically upload to MS store on release — thanks @jfdoming
- [#5041](https://github.com/actualbudget/actual/pull/5041) Upgrade date-fns from v2.30.0 -> v4.1.0 — thanks @matt-fidd
- [#5042](https://github.com/actualbudget/actual/pull/5042) Upgrade express from 4.21.2 -> 5.1.0 — thanks @matt-fidd
- [#5070](https://github.com/actualbudget/actual/pull/5070) Added 'needs triage' label to all new bug issues — thanks @MatissJanis
- [#5075](https://github.com/actualbudget/actual/pull/5075) Bump formidable from 2.1.2 to 2.1.5 — thanks @matt-fidd

## 25.5.0

Release date: 2025-05-03

This release has many notable improvements. Some highlights:

- Download custom reports as an image
- Merge different transactions into a single transaction
- Run Actual outside of a Docker container without building from source—for more information, please check out the [docs](https://actualbudget.org/docs/install/cli-tool)
- Use Cloudflare Access tunnels to connect to an Actual instance (newly fixed)

**Docker tag: 25.5.0**

#### Features

- [#4219](https://github.com/actualbudget/actual/pull/4219) Add functionality to download custom reports as an image. — thanks @ADRROE
- [#4593](https://github.com/actualbudget/actual/pull/4593) Add option to control whether notes are imported during transaction imports — thanks @iaewing
- [#4739](https://github.com/actualbudget/actual/pull/4739) added ability to merge transactions — thanks @alecbakholdin
- [#4798](https://github.com/actualbudget/actual/pull/4798) Add new sync-server CLI tool to allow users to run the server with one command — thanks @MikesGlitch
- [#4807](https://github.com/actualbudget/actual/pull/4807) Adds a feature to resize the category names in the budget table. — thanks @misu-dev

#### Enhancements

- [#4421](https://github.com/actualbudget/actual/pull/4421) Added `ACTUAL_USER_CREATION_MODE=login` enviroment variable to create users on login — thanks @lelemm
- [#4446](https://github.com/actualbudget/actual/pull/4446) OpenID first login changed to confirm password — thanks @lelemm
- [#4484](https://github.com/actualbudget/actual/pull/4484) [Mobile] Drag and drop to reorder expense categories in budget page (only supports for Chromium-based browsers for now) — thanks @joel-jeremy
- [#4567](https://github.com/actualbudget/actual/pull/4567) Don't include hidden categories or groups in totals in tracking budget. — thanks @psybers, @lelemm, & @youngcw
- [#4584](https://github.com/actualbudget/actual/pull/4584) Show closed accounts on mobile Accounts page. — thanks @alcroito
- [#4599](https://github.com/actualbudget/actual/pull/4599) [Mobile] Drag and drop to reorder expense category groups in budget page (only supports for Chromium-based browsers for now). — thanks @joel-jeremy
- [#4692](https://github.com/actualbudget/actual/pull/4692) Add previous/next month buttons to the MonthPicker — thanks @misu-dev
- [#4714](https://github.com/actualbudget/actual/pull/4714) You can now unlink accounts from bank sync settings — thanks @Triscal
- [#4743](https://github.com/actualbudget/actual/pull/4743) Add KBCBE (`KBC_KREDBEBB`) to banks with limited history — thanks @bddvlpr
- [#4770](https://github.com/actualbudget/actual/pull/4770) Missing translations [rules and to budget] — thanks @lelemm
- [#4847](https://github.com/actualbudget/actual/pull/4847) Allowing the UI to call internal sync server commands when running in the Desktop app — thanks @MikesGlitch
- [#4857](https://github.com/actualbudget/actual/pull/4857) Flip transaction amounts for Strawberry credit cards — thanks @vincegio

#### Bugfix

- [#4715](https://github.com/actualbudget/actual/pull/4715) Reworked import to accept all amount options at the same time to fix UI lockout when using In/Out mode with existing split columns. — thanks @Gmanicus
- [#4719](https://github.com/actualbudget/actual/pull/4719) Fixed issue where early-posted scheduled transactions used the scheduled future date instead of today's date. — thanks @Bhautik2902
- [#4724](https://github.com/actualbudget/actual/pull/4724) Persist filters in Custom Report on interval or date range change — thanks @tostasmistas
- [#4733](https://github.com/actualbudget/actual/pull/4733) Fixed issue where sidebar wouldn't persist pinning preference on page reload — thanks @alecbakholdin
- [#4735](https://github.com/actualbudget/actual/pull/4735) Got rid of unnecessary warning when developing Actual — thanks @alecbakholdin
- [#4749](https://github.com/actualbudget/actual/pull/4749) Fix template goals not being removed in certain conditions — thanks @youngcw
- [#4756](https://github.com/actualbudget/actual/pull/4756) Gocardless bank sync: improved error handling for initial account linking. — thanks @MatissJanis
- [#4769](https://github.com/actualbudget/actual/pull/4769) Fixed issue with close account flow not properly validating transfer or category — thanks @alecbakholdin
- [#4774](https://github.com/actualbudget/actual/pull/4774) [Mobile] Fix income categories not changing colors based on active month — thanks @joel-jeremy
- [#4780](https://github.com/actualbudget/actual/pull/4780) Add support for longer running SimpleFIN transaction requests — thanks @matt-fidd
- [#4812](https://github.com/actualbudget/actual/pull/4812) Fix crash on transactions table with new transaction popup open — thanks @jfdoming
- [#4825](https://github.com/actualbudget/actual/pull/4825) Fix CLI issue where `ACTUAL_DATA_DIR` env variable was not being respected when no config is present — thanks @MikesGlitch
- [#4836](https://github.com/actualbudget/actual/pull/4836) Fix for returnUrl in OpenID auth — thanks @lelemm
- [#4837](https://github.com/actualbudget/actual/pull/4837) Fixed saving falsy values in saveGlobalPrefs — thanks @alecbakholdin
- [#4838](https://github.com/actualbudget/actual/pull/4838) Fix HTML bug in ofx2json logic — thanks @jfdoming
- [#4844](https://github.com/actualbudget/actual/pull/4844) Reload on all redirects to handle Cloudflare Access expiration. — thanks @rgoldfinger
- [#4845](https://github.com/actualbudget/actual/pull/4845) Escape Payee for Commerzbank RegExp — thanks @misu-dev
- [#4853](https://github.com/actualbudget/actual/pull/4853) Fix load backup modal giving a blank screen when opened in the desktop app — thanks @MikesGlitch
- [#4860](https://github.com/actualbudget/actual/pull/4860) Fix some desktop app menu links — thanks @MikesGlitch
- [#4875](https://github.com/actualbudget/actual/pull/4875) [Mobile] Fix overspent banner showing previously active month's overspent categories. — thanks @joel-jeremy
- [#4880](https://github.com/actualbudget/actual/pull/4880) [Mobile] Fix hidden category groups not being hidden — thanks @joel-jeremy
- [#4881](https://github.com/actualbudget/actual/pull/4881) Fix running balance on split schedule previews — thanks @youngcw
- [#4902](https://github.com/actualbudget/actual/pull/4902) Fix OpenID first login using config.json or ENV vars — thanks @lelemm

#### Maintenance

- [#4544](https://github.com/actualbudget/actual/pull/4544) Use AQL query to query category groups in loot-core server handlers and add a new `categories` query option for `category_groups` table to include/exclude querying of associated categories i.e. `q('category_groups').options({ categories: 'all' }).select('*')` — thanks @joel-jeremy
- [#4547](https://github.com/actualbudget/actual/pull/4547) Extract budget file related server handlers from main.ts to server/budgetfiles/app.ts — thanks @joel-jeremy
- [#4660](https://github.com/actualbudget/actual/pull/4660) Extract auth related server handlers from main.ts to server/auth/app.ts — thanks @joel-jeremy
- [#4662](https://github.com/actualbudget/actual/pull/4662) Extract encryption related server handlers from main.ts to server/encryption/app.ts — thanks @joel-jeremy
- [#4672](https://github.com/actualbudget/actual/pull/4672) Converted IndexedDB files to strict TypeScript. — thanks @MatissJanis
- [#4674](https://github.com/actualbudget/actual/pull/4674) Added initial Playwright tests for Electron — thanks @MikesGlitch
- [#4700](https://github.com/actualbudget/actual/pull/4700) Upgrade to React v19 — thanks @MatissJanis
- [#4710](https://github.com/actualbudget/actual/pull/4710) improving typechecker and lint local performance — thanks @MatissJanis
- [#4740](https://github.com/actualbudget/actual/pull/4740) Fix bump versions script behaviour — thanks @jfdoming
- [#4752](https://github.com/actualbudget/actual/pull/4752) Added Electron Playwright test fixture — thanks @MikesGlitch
- [#4757](https://github.com/actualbudget/actual/pull/4757) add eslint auto-fixer to lint-staged — thanks @MatissJanis
- [#4767](https://github.com/actualbudget/actual/pull/4767) Fix loot core resolution for electron in dev mode — thanks @MikesGlitch
- [#4768](https://github.com/actualbudget/actual/pull/4768) Remove ngrok from electron. In future we'll move to a plugin. — thanks @MikesGlitch
- [#4816](https://github.com/actualbudget/actual/pull/4816) Move loot-core/client codes over to desktop-client package — thanks @joel-jeremy
- [#4824](https://github.com/actualbudget/actual/pull/4824) Slow improvements to Account.tsx (1/many) — thanks @jfdoming
- [#4832](https://github.com/actualbudget/actual/pull/4832) Bump http-proxy-middleware from 3.0.3 to 3.0.5 — thanks @jfdoming
- [#4833](https://github.com/actualbudget/actual/pull/4833) Bump vite from 5.4.8 to 5.4.18 — thanks @jfdoming
- [#4834](https://github.com/actualbudget/actual/pull/4834) Bump nanoid from 3.3.7 to 3.3.11 — thanks @jfdoming
- [#4840](https://github.com/actualbudget/actual/pull/4840) Move sync-server to vitest — thanks @jfdoming
- [#4851](https://github.com/actualbudget/actual/pull/4851) Move crdt to vitest — thanks @jfdoming
- [#4856](https://github.com/actualbudget/actual/pull/4856) Move api/desktop-client/eslint-plugin-actual to the newest vitest — thanks @jfdoming
- [#4859](https://github.com/actualbudget/actual/pull/4859) Move loot-core to vitest — thanks @jfdoming
- [#4862](https://github.com/actualbudget/actual/pull/4862) Move some .d.ts files to .ts — thanks @jfdoming

## 25.4.0

Release date: 2025-04-03

The release has the following notable improvements:

- Experimental support for bank syncing in Brazil using Pluggy.ai
- Banners to highlight overspending on mobile
- Translation support for dates and datepickers
- Experimental support for embedding the sync server in the Electron desktop apps. For more info check out [the PR](https://github.com/actualbudget/actual/pull/4526#issue-2892519042)

**Docker tag: 25.4.0**

#### Features

- [#4049](https://github.com/actualbudget/actual/pull/4049) Add Pluggy.ai bank sync for Brazilian Banks — thanks @lelemm
- [#4459](https://github.com/actualbudget/actual/pull/4459) Add "last reconciled" timestamp to accounts — thanks @tostasmistas
- [#4526](https://github.com/actualbudget/actual/pull/4526) Experimental: Embedding the sync server into the desktop app — thanks @MikesGlitch

#### Enhancements

- [#4211](https://github.com/actualbudget/actual/pull/4211) Translate dates to the selected language. — thanks @lelemm
- [#4302](https://github.com/actualbudget/actual/pull/4302) Improve summary report monthly average calculation — thanks @matt-fidd
- [#4416](https://github.com/actualbudget/actual/pull/4416) Add INDUSTRIEL_CMCIFRPAXXX, QONTO_QNTOFRP1 to BANKS_WITH_LIMITED_HISTORY constant. — thanks @Th3Heavy
- [#4428](https://github.com/actualbudget/actual/pull/4428) OPENID Environment variables will now be used on server startup — thanks @lelemm
- [#4471](https://github.com/actualbudget/actual/pull/4471) [Mobile] Add support for searching child transactions — thanks @joel-jeremy
- [#4474](https://github.com/actualbudget/actual/pull/4474) align the month picker year labels with the month text — thanks @tim-smart
- [#4476](https://github.com/actualbudget/actual/pull/4476) [Mobile] Drag and drop to reorder accounts (only supports for Chromium-based browsers for now) — thanks @joel-jeremy
- [#4482](https://github.com/actualbudget/actual/pull/4482) [Mobile] Drag and drop to income categories in budget page (only supports for Chromium-based browsers for now) — thanks @joel-jeremy
- [#4511](https://github.com/actualbudget/actual/pull/4511) Allow marking transactions as Transfers on mobile/small screen devices — thanks @rugulous & @tempiz
- [#4523](https://github.com/actualbudget/actual/pull/4523) Show the last bank sync in plain language instead of timestamp — thanks @matt-fidd
- [#4536](https://github.com/actualbudget/actual/pull/4536) Mobile transaction edit button will display "Add New Split" when there are no empty splits. — thanks @tempiz
- [#4540](https://github.com/actualbudget/actual/pull/4540) Memoize external accounts for bank sync modal — thanks @lelemm
- [#4546](https://github.com/actualbudget/actual/pull/4546) Display goal & target info on mobile. — thanks @tempiz
- [#4595](https://github.com/actualbudget/actual/pull/4595) Added Czech bank called AirBank to banks, who has only 90 days of history. — thanks @sebekmartin
- [#4600](https://github.com/actualbudget/actual/pull/4600) Enable collapsing and expanding split transactions with searches or filters — thanks @tostasmistas
- [#4606](https://github.com/actualbudget/actual/pull/4606) Swipe left/right to dismiss notifications. — thanks @joel-jeremy
- [#4620](https://github.com/actualbudget/actual/pull/4620) Remove height transition animation from modals when adjusting to viewport height for smoother experience. — thanks @joel-jeremy
- [#4621](https://github.com/actualbudget/actual/pull/4621) [Mobile] Click on income category balance to show transactions — thanks @joel-jeremy
- [#4635](https://github.com/actualbudget/actual/pull/4635) More translations for rules and fields — thanks @lelemm
- [#4643](https://github.com/actualbudget/actual/pull/4643) Add budget table banners to alert users of recommended budget actions e.g. when there is available funds to be budgeted, when user has overbudgeted, when there are overspent categories, when there are uncategorized transactions (reworked). — thanks @joel-jeremy
- [#4644](https://github.com/actualbudget/actual/pull/4644) Added ability to configure whether deleted transactions are reimported on bank sync — thanks @alecbakholdin
- [#4646](https://github.com/actualbudget/actual/pull/4646) Added institution column to link account modal account name — thanks @alecbakholdin
- [#4664](https://github.com/actualbudget/actual/pull/4664) Added release note generator — thanks @alecbakholdin

#### Bugfix

- [#4267](https://github.com/actualbudget/actual/pull/4267) Add "payee is nothing" condition to rule if there is no payee set in a schedule — thanks @matt-fidd
- [#4464](https://github.com/actualbudget/actual/pull/4464) Update transaction repair tool to remove erroneous transaction errors — thanks @jfdoming
- [#4486](https://github.com/actualbudget/actual/pull/4486) Better processing of stacked By templates — thanks @youngcw
- [#4493](https://github.com/actualbudget/actual/pull/4493) Fixed transaction dates for bank sync with mbank_retail_brexplpw — thanks @szymon-romanko
- [#4499](https://github.com/actualbudget/actual/pull/4499) Fixed error modal not showing when using non-secure context — thanks @MikesGlitch
- [#4506](https://github.com/actualbudget/actual/pull/4506) Fixed typo — thanks @johnlucas
- [#4507](https://github.com/actualbudget/actual/pull/4507) Allow desktop app to move budget files even when cleanup tasks fail — thanks @MikesGlitch
- [#4515](https://github.com/actualbudget/actual/pull/4515) Increase timeout for SimpleFIN batch sync and add debug logging — thanks @matt-fidd
- [#4519](https://github.com/actualbudget/actual/pull/4519) Fix filtering of transfer transactions — thanks @tostasmistas
- [#4522](https://github.com/actualbudget/actual/pull/4522) Make custom report filter navbar responsive. — thanks @MatissJanis
- [#4529](https://github.com/actualbudget/actual/pull/4529) Fix on typed select (pluggy.ai). — thanks @lelemm
- [#4530](https://github.com/actualbudget/actual/pull/4530) Fix for OpenId new variable `ACTUAL_OPENID_DISCOVERY_URL` — thanks @lelemm
- [#4533](https://github.com/actualbudget/actual/pull/4533) Fix for variable `ACTUAL_OPENID_ENFORCE`. OpenID was not being enforced at some conditions. — thanks @lelemm
- [#4534](https://github.com/actualbudget/actual/pull/4534) Fix production builds missing `convict` and `pluggy-sdk` — thanks @lelemm
- [#4535](https://github.com/actualbudget/actual/pull/4535) Fix config for default data directory — thanks @lelemm
- [#4537](https://github.com/actualbudget/actual/pull/4537) Fix for ACTUAL_PORT and PORT vars — thanks @lelemm
- [#4585](https://github.com/actualbudget/actual/pull/4585) Fixed typo — thanks @JSkinnerUK
- [#4586](https://github.com/actualbudget/actual/pull/4586) Fix rules page table calculating incorrect row heights. — thanks @MatissJanis
- [#4596](https://github.com/actualbudget/actual/pull/4596) Fix switching to remote budget files on mobile — thanks @JSkinnerUK
- [#4604](https://github.com/actualbudget/actual/pull/4604) Align action buttons in modal for confirming transaction edit — thanks @tostasmistas
- [#4623](https://github.com/actualbudget/actual/pull/4623) Fixed issue with rules that create split transactions in the account view — thanks @alec-bakholdin
- [#4625](https://github.com/actualbudget/actual/pull/4625) Fix nested button error in budget file selection page — thanks @joel-jeremy
- [#4626](https://github.com/actualbudget/actual/pull/4626) Fix for iss parameter missing from openid response — thanks @saahiljaffer
- [#4627](https://github.com/actualbudget/actual/pull/4627) Fixed error with scheduleIsRecurring and null/undefined condition — thanks @alecbakholdin
- [#4628](https://github.com/actualbudget/actual/pull/4628) Fixed Pluggy.ai credit card transactions inverted — thanks @lelemm
- [#4629](https://github.com/actualbudget/actual/pull/4629) Fixed bug in displaying upcoming tag in schedule view when using current month — thanks @alecbakholdin
- [#4645](https://github.com/actualbudget/actual/pull/4645) Fix autocomplete unexpectedly closing when an item is clicked on embedded setting — thanks @joel-jeremy
- [#4651](https://github.com/actualbudget/actual/pull/4651) Mobile: fix focusing on budget amount in iOS. — thanks @MatissJanis
- [#4652](https://github.com/actualbudget/actual/pull/4652) Reports: fix "any" condition not initially saving for custom reports. — thanks @MatissJanis
- [#4665](https://github.com/actualbudget/actual/pull/4665) Allowing service worker to cache files up to 5mb — thanks @MikesGlitch
- [#4667](https://github.com/actualbudget/actual/pull/4667) Fixed bug where GoCardless doesn't work for SelectLinkedAccounts due to different institution structure — thanks @alecbakholdin
- [#4668](https://github.com/actualbudget/actual/pull/4668) Remove loot-core exports to fix Electron — thanks @MikesGlitch
- [#4670](https://github.com/actualbudget/actual/pull/4670) Fix error on budget file selection page when using server — thanks @joel-jeremy
- [#4675](https://github.com/actualbudget/actual/pull/4675) Fixed category renaming — thanks @alecbakholdin
- [#4677](https://github.com/actualbudget/actual/pull/4677) Fix sync-server.Dockerfile not building client correctly — thanks @MikesGlitch
- [#4680](https://github.com/actualbudget/actual/pull/4680) Show hidden overspent categories — thanks @joel-jeremy
- [#4683](https://github.com/actualbudget/actual/pull/4683) Fix filtering in Reports dashboard for cash flow widget — thanks @tostasmistas
- [#4686](https://github.com/actualbudget/actual/pull/4686) Fixed bug where saving rules with templates would fail — thanks @alecbakholdin
- [#4688](https://github.com/actualbudget/actual/pull/4688) Fix for objects in config file — thanks @lelemm
- [#4689](https://github.com/actualbudget/actual/pull/4689) Fixed an issue in the bank sync API where errors weren't being properly collected during bank sync, which led to non-batch syncs to always fail. — thanks @mariolamacchia
- [#4697](https://github.com/actualbudget/actual/pull/4697) 🐛 Fix `Make Transfer` closing the Popover when clicked — thanks @lelemm
- [#4712](https://github.com/actualbudget/actual/pull/4712) Fix pluggy.ai foreigner currency transaction — thanks @lelemm
- [#4716](https://github.com/actualbudget/actual/pull/4716) Fix menu not closing when menu item is clicked — thanks @MatissJanis
- [#4729](https://github.com/actualbudget/actual/pull/4729) Fix alignment of balance menu options — thanks @matt-fidd

#### Maintenance

- [#4114](https://github.com/actualbudget/actual/pull/4114) Phase 2 - Redux Toolkit Migration - budgets slice — thanks @joel-jeremy
- [#4119](https://github.com/actualbudget/actual/pull/4119) Phase 2 - Redux Toolkit Migration - modals slice — thanks @joel-jeremy
- [#4126](https://github.com/actualbudget/actual/pull/4126) Phase 2 - Redux Toolkit Migration - notifications slice — thanks @joel-jeremy
- [#4127](https://github.com/actualbudget/actual/pull/4127) Phase 2 - Redux Toolkit Migration - preferences slice — thanks @joel-jeremy
- [#4128](https://github.com/actualbudget/actual/pull/4128) Phase 2 - Redux Toolkit Migration - users slice — thanks @joel-jeremy
- [#4248](https://github.com/actualbudget/actual/pull/4248) [TypeScript] Make `db.first` generic to make it easy to type DB query results. — thanks @joel-jeremy
- [#4249](https://github.com/actualbudget/actual/pull/4249) [TypeScript] Make `db.firstSync` generic to make it easy to type DB query results. — thanks @joel-jeremy
- [#4278](https://github.com/actualbudget/actual/pull/4278) Fix react-hooks/exhaustive-deps error on useSheetValue.ts — thanks @joel-jeremy
- [#4440](https://github.com/actualbudget/actual/pull/4440) Refactoring Sync Server's configuration file and Environmental Variables — thanks @lelemm
- [#4442](https://github.com/actualbudget/actual/pull/4442) Extract budget category related server handlers from main.ts to server/budget/app.ts — thanks @joel-jeremy
- [#4443](https://github.com/actualbudget/actual/pull/4443) Extract payees related server handlers from main.ts to server/payees/app.ts — thanks @joel-jeremy
- [#4485](https://github.com/actualbudget/actual/pull/4485) Prevent subsequent builds from failing when fetching translations — thanks @matt-fidd
- [#4508](https://github.com/actualbudget/actual/pull/4508) Ignore fly.toml on the actualbudget/actual repo — thanks @mahmoudhossam
- [#4524](https://github.com/actualbudget/actual/pull/4524) [TypeScript] More specific types on budget table components — thanks @joel-jeremy
- [#4532](https://github.com/actualbudget/actual/pull/4532) Disable mangling on build — thanks @matt-fidd
- [#4542](https://github.com/actualbudget/actual/pull/4542) [TypeScript] Make `db.all` generic to make it easy to type DB query — thanks @joel-jeremy
- [#4554](https://github.com/actualbudget/actual/pull/4554) Moving icon files to `@actual-app/components` package so they could be eventually re-used in plugins. — thanks @MatissJanis
- [#4555](https://github.com/actualbudget/actual/pull/4555) Removing usages of `MenuButton`. — thanks @MatissJanis
- [#4556](https://github.com/actualbudget/actual/pull/4556) Moving `Select` component to `@actual-app/components` package. — thanks @MatissJanis
- [#4557](https://github.com/actualbudget/actual/pull/4557) Removing `focused` prop (that does nothing) from common `Input` component. — thanks @MatissJanis
- [#4559](https://github.com/actualbudget/actual/pull/4559) Update mobile forms `TapField` to replace the usage of the deprecated `Button` component with the new `Button` component from the component library. — thanks @joel-jeremy
- [#4560](https://github.com/actualbudget/actual/pull/4560) Replace usage of deprecated Button in TransactionEdit with new Button component — thanks @joel-jeremy
- [#4561](https://github.com/actualbudget/actual/pull/4561) Replace usage of deprecated Button in Autocomplete with new Button component — thanks @joel-jeremy
- [#4563](https://github.com/actualbudget/actual/pull/4563) Moving `Input` component to the component library. — thanks @MatissJanis
- [#4564](https://github.com/actualbudget/actual/pull/4564) Delete no longer used deprecated Button component — thanks @joel-jeremy
- [#4566](https://github.com/actualbudget/actual/pull/4566) Removing `InputWithContent` generic component - including some of its functionality in the consumers. — thanks @MatissJanis
- [#4568](https://github.com/actualbudget/actual/pull/4568) Moving `useResponsive` hook to the component library and simplifying its logic. — thanks @MatissJanis
- [#4569](https://github.com/actualbudget/actual/pull/4569) Adding workspace reference to the sync-server for the web client — thanks @MikesGlitch & @lelemm
- [#4572](https://github.com/actualbudget/actual/pull/4572) Upgrade React Aria packages and address deprecated Section component warnings — thanks @joel-jeremy
- [#4578](https://github.com/actualbudget/actual/pull/4578) Renamed `SimpleTable` component to `InfiniteScrollWrapper` and cleaned up the logic (removed unused code, etc.). — thanks @MatissJanis
- [#4591](https://github.com/actualbudget/actual/pull/4591) Updated all deprecated import paths to the new location. — thanks @MatissJanis
- [#4592](https://github.com/actualbudget/actual/pull/4592) Moved `loot-core` path resolutions from TS to yarn workspaces. — thanks @MatissJanis
- [#4605](https://github.com/actualbudget/actual/pull/4605) Align dependency versions in sync-server package; remove lint & typechecker from server (use the global job for that). — thanks @MatissJanis
- [#4609](https://github.com/actualbudget/actual/pull/4609) Removed loot-core imports from using the `src` path; updated all data model imports to use barrel file. — thanks @MatissJanis
- [#4610](https://github.com/actualbudget/actual/pull/4610) Simplify some loot-core logic - unify electron/web/api versions. — thanks @MatissJanis
- [#4613](https://github.com/actualbudget/actual/pull/4613) Solve peer dependency issues reported upon installation. — thanks @MatissJanis
- [#4632](https://github.com/actualbudget/actual/pull/4632) Remove `.testing.ts` file extensions - use mocks instead. — thanks @MatissJanis
- [#4640](https://github.com/actualbudget/actual/pull/4640) API: do not bundle test files in the package output. — thanks @MatissJanis
- [#4641](https://github.com/actualbudget/actual/pull/4641) Bump `yarn` version from `v4.3.1` to `v4.7.0`. — thanks @MatissJanis
- [#4647](https://github.com/actualbudget/actual/pull/4647) Simplify Modals component by destructuring modal.options instead of one by one. This would remove the need to modify Modals component to pass in new option whenever a new one is added. — thanks @joel-jeremy
- [#4649](https://github.com/actualbudget/actual/pull/4649) Extract spreadsheet related server handlers from main.ts to server/spreadsheet/app.ts — thanks @joel-jeremy
- [#4650](https://github.com/actualbudget/actual/pull/4650) Update server handlers to use the implementation function type instead of duplicating the function arguments/return types — thanks @joel-jeremy
- [#4654](https://github.com/actualbudget/actual/pull/4654) Bump axios from 1.7.9 to 1.8.3 — thanks @matt-fidd
- [#4656](https://github.com/actualbudget/actual/pull/4656) Bump various dependencies — thanks @matt-fidd
- [#4661](https://github.com/actualbudget/actual/pull/4661) Extract sync related server handlers from main.ts to server/sync/app.ts — thanks @joel-jeremy
- [#4717](https://github.com/actualbudget/actual/pull/4717) Bump tar-fs to 2.1.2 — thanks @matt-fidd

## 25.3.1

Release date: 2025-03-03

The primary intent of this release is to patch regressions in amount parsing in certain scenarios.

**Docker tag: 25.3.1**

#### Bugfix

- [#4489](https://github.com/actualbudget/actual/pull/4489) Fix negative amount parsing — thanks @matt-fidd
- [#4503](https://github.com/actualbudget/actual/pull/4503) Fix number input on mobile with hidden decimals — thanks @jfdoming

## 25.3.0

Release date: 2025-03-01

The release has the following notable improvements:

- New UI for managing bank sync
- Support for some additional languages
- Lots of bugfixes and maintenance work

:::warning

Starting this release, the `actual-server` repository will no longer be updated. If you use a local install, please review [these docs](https://actualbudget.org/docs/actual-server-repo-move) for how to migrate.

:::

:::info

Starting next release, we plan on deprecating the `@actual-app/web` NPM package. This should not impact any standard deployment methods, but if you have a use-case for this package, please [create an issue](https://github.com/actualbudget/actual/issues/new/choose) so we know about it!

:::

**Docker tag: 25.3.0**

#### Features

- [#4253](https://github.com/actualbudget/actual/pull/4253) Add a UI for bank sync settings — thanks @matt-fidd
- [#4308](https://github.com/actualbudget/actual/pull/4308) Foundations for the budget automations UI — thanks @jfdoming

#### Enhancements

- [#4213](https://github.com/actualbudget/actual/pull/4213) useDisplayPayee hook to unify payee names in mobile and desktop. — thanks @joel-jeremy
- [#4257](https://github.com/actualbudget/actual/pull/4257) Add percentage adjustments to schedule templates — thanks @MattFaz
- [#4294](https://github.com/actualbudget/actual/pull/4294) Properly handle nynab hidden categories/groups on import — thanks @youngcw
- [#4372](https://github.com/actualbudget/actual/pull/4372) Sync server development mode with react fast refresh — thanks @lelemm
- [#4380](https://github.com/actualbudget/actual/pull/4380) Add button to go to current month in budget view on mobile — thanks @adastx
- [#4388](https://github.com/actualbudget/actual/pull/4388) Add BANK_MILLENNIUM_BIGBPLPW, BNP_PL_PPABPLPK, MBANK_RETAIL_BREXPLPW to `BANKS_WITH_LIMITED_HISTORY` constant. — thanks @michalgolab
- [#4403](https://github.com/actualbudget/actual/pull/4403) Update bank sync mapping data for existing transactions on sync — thanks @matt-fidd
- [#4408](https://github.com/actualbudget/actual/pull/4408) Extending translations for components: Account, SidebarCategory, TotalsList, MobileNavTabs, AccountTransactions (Mobile), Accounts (Mobile), BudgetTable (Mobile), TransactionEdit (Mobile), TransactionList (Mobile), TransactionListItem (Mobile), CategoryMenuModal, CreateLocalAccountModal, ImportModal, ReportSideBar, CustomReport, Spending, Export, TransactionsTable — thanks @lelemm
- [#4415](https://github.com/actualbudget/actual/pull/4415) Start the application with the browser's default language — thanks @lelemm
- [#4423](https://github.com/actualbudget/actual/pull/4423) Added `ACTUAL_OPENID_ENFORCE=true` enviroment variable to enforce only OpenID auth. — thanks @lelemm
- [#4427](https://github.com/actualbudget/actual/pull/4427) Automatically adjust height of modals to fit the visible viewport when the keyboard is open on mobile — thanks @andrew--r
- [#4448](https://github.com/actualbudget/actual/pull/4448) [Mobile] Change budget table colors when on non-current month — thanks @joel-jeremy
- [#4452](https://github.com/actualbudget/actual/pull/4452) Sort upcoming schedules by date then amount so deposits come before payments — thanks @matt-fidd

#### Bugfix

- [#4224](https://github.com/actualbudget/actual/pull/4224) Fix deleting rules considering the applied filters — thanks @harrydigos
- [#4241](https://github.com/actualbudget/actual/pull/4241) Fix GoCardless transaction ID to fallback to it's own generated ID on sync — thanks @NullScope
- [#4293](https://github.com/actualbudget/actual/pull/4293) Fix nynab importer failing on duplicate categories — thanks @youngcw
- [#4300](https://github.com/actualbudget/actual/pull/4300) Fix tracking budget income templates — thanks @youngcw
- [#4322](https://github.com/actualbudget/actual/pull/4322) Fix hard crash when closing cloud budget on Electron — thanks @MikesGlitch
- [#4336](https://github.com/actualbudget/actual/pull/4336) Fix calendar interaction when editing reports dashboard — thanks @ChickenSaysBak
- [#4353](https://github.com/actualbudget/actual/pull/4353) Correct link to translation setup for local install — thanks @jfdoming
- [#4354](https://github.com/actualbudget/actual/pull/4354) Ensure SimpleFIN transactions are sorted by date — thanks @matt-fidd
- [#4356](https://github.com/actualbudget/actual/pull/4356) Rule action templating now works with helpers with no arguments — thanks @UnderKoen
- [#4360](https://github.com/actualbudget/actual/pull/4360) Fix "category is (nothing)" filter crashing the spending analysis report widget. — thanks @MatissJanis
- [#4375](https://github.com/actualbudget/actual/pull/4375) Prevent the app getting stuck on the "Initializing the connection to the local database..." screen — thanks @MikesGlitch
- [#4382](https://github.com/actualbudget/actual/pull/4382) Ignore CSV inOutMode during OFX imports — thanks @langelgjm
- [#4383](https://github.com/actualbudget/actual/pull/4383) Ensure decimal separator is recognized independently of the configured number format. — thanks @AntoineTA
- [#4384](https://github.com/actualbudget/actual/pull/4384) Provides a default fallback `payeeName` value ('undefined') for the CBC bank in case the `payeeName` is missing. — thanks @MMichotte
- [#4397](https://github.com/actualbudget/actual/pull/4397) Fix for User directory page that was calling the api every frame — thanks @lelemm
- [#4413](https://github.com/actualbudget/actual/pull/4413) Fix crash during bank sync when the payee is not found — thanks @matt-fidd
- [#4417](https://github.com/actualbudget/actual/pull/4417) Fix `On budget` / `Off budget` underline with translated languages — thanks @lelemm
- [#4439](https://github.com/actualbudget/actual/pull/4439) Fix the default language init for electron — thanks @lelemm
- [#4453](https://github.com/actualbudget/actual/pull/4453) Change i18n errors to info — thanks @matt-fidd
- [#4458](https://github.com/actualbudget/actual/pull/4458) Fix row spacing on bank sync page — thanks @matt-fidd
- [#4461](https://github.com/actualbudget/actual/pull/4461) Fixed bug where partially erasing search string would not reset search and result in incorrect search results. — thanks @alecbakholdin
- [#4462](https://github.com/actualbudget/actual/pull/4462) Fixed bug where navigating to payees page by clicking "manage payees" with an empty payee from a transaction would result in a crash. — thanks @alecbakholdin
- [#4463](https://github.com/actualbudget/actual/pull/4463) Add missing space in translation for bank sync — thanks @jfdoming
- [#4465](https://github.com/actualbudget/actual/pull/4465) Fix crash when deleting child transactions from an errored split — thanks @jfdoming
- [#4468](https://github.com/actualbudget/actual/pull/4468) Remove warning on cleanup templates if budget is already "clean" — thanks @youngcw
- [#4469](https://github.com/actualbudget/actual/pull/4469) Fix category group deletion on mobile — thanks @matt-fidd
- [#4472](https://github.com/actualbudget/actual/pull/4472) Add last bank sync tracking back in — thanks @matt-fidd
- [#566](https://github.com/actualbudget/actual/pull/566) Fix ESM bug on Windows when loading gocardless banks — thanks @MikesGlitch

#### Maintenance

- [#4145](https://github.com/actualbudget/actual/pull/4145) Fix types of `send` function — thanks @jfdoming
- [#4169](https://github.com/actualbudget/actual/pull/4169) Introduce `@actual-app/components` - package with reusable components. — thanks @MatissJanis
- [#4214](https://github.com/actualbudget/actual/pull/4214) Make `loot-core` compatible with `exactOptionalPropertyTypes` — thanks @jfdoming
- [#4218](https://github.com/actualbudget/actual/pull/4218) Convert playwright page models to TypeScript. — thanks @joel-jeremy
- [#4221](https://github.com/actualbudget/actual/pull/4221) Move transactions related server handlers from main.ts to server/transactions/app.ts — thanks @joel-jeremy
- [#4227](https://github.com/actualbudget/actual/pull/4227) Move accounts related server handlers from main.ts to server/accounts/app.ts — thanks @joel-jeremy
- [#4247](https://github.com/actualbudget/actual/pull/4247) [TypeScript] Make `runQuery` generic to make it easy to type DB query results. — thanks @joel-jeremy
- [#4258](https://github.com/actualbudget/actual/pull/4258) Fix react-hooks/exhaustive-deps error on useSelected.tsx — thanks @joel-jeremy
- [#4259](https://github.com/actualbudget/actual/pull/4259) Fix react-hooks/exhaustive-deps error on useProperFocus.tsx — thanks @joel-jeremy
- [#4260](https://github.com/actualbudget/actual/pull/4260) Fix react-hooks/exhaustive-deps error on usePayees.ts — thanks @joel-jeremy
- [#4261](https://github.com/actualbudget/actual/pull/4261) Fix react-hooks/exhaustive-deps error on useCategories.ts — thanks @joel-jeremy
- [#4262](https://github.com/actualbudget/actual/pull/4262) Fix react-hooks/exhaustive-deps error on useAccounts.ts — thanks @joel-jeremy
- [#4268](https://github.com/actualbudget/actual/pull/4268) Fix react-hooks/exhaustive-deps error on TransactionsTable.jsx — thanks @joel-jeremy
- [#4272](https://github.com/actualbudget/actual/pull/4272) Fix react-hooks/exhaustive-deps error on TransactionList.jsx — thanks @joel-jeremy
- [#4273](https://github.com/actualbudget/actual/pull/4273) Fix react-hooks/exhaustive-deps error on Titlebar.tsx — thanks @joel-jeremy
- [#4274](https://github.com/actualbudget/actual/pull/4274) Fix react-hooks/exhaustive-deps error on table.tsx — thanks @joel-jeremy
- [#4306](https://github.com/actualbudget/actual/pull/4306) Add an action to automatically generate release PRs — thanks @jfdoming
- [#4334](https://github.com/actualbudget/actual/pull/4334) Moving the sync-server from the actual-server repository into the actual repository — thanks @MikesGlitch
- [#4343](https://github.com/actualbudget/actual/pull/4343) Rename migrations to realign with the convention — thanks @matt-fidd
- [#4346](https://github.com/actualbudget/actual/pull/4346) Move more reusable components to `@actual-app/components`. — thanks @MatissJanis
- [#4347](https://github.com/actualbudget/actual/pull/4347) Disallow importing `@actual-app/web` in `loot-core` - circular dependencies. — thanks @MatissJanis
- [#4348](https://github.com/actualbudget/actual/pull/4348) Making Server related github actions run only when server files change — thanks @MikesGlitch
- [#4349](https://github.com/actualbudget/actual/pull/4349) Replace `loot-core/src/*` imports with `loot-core/*` — thanks @MatissJanis
- [#4350](https://github.com/actualbudget/actual/pull/4350) API: remove deprecated exports of methods. — thanks @MatissJanis
- [#4352](https://github.com/actualbudget/actual/pull/4352) Updating the workflows to ignore directories properly — thanks @MikesGlitch
- [#4358](https://github.com/actualbudget/actual/pull/4358) Updating some common component imports to the new component-lib path. — thanks @MatissJanis
- [#4363](https://github.com/actualbudget/actual/pull/4363) Bring server in line with actual linting rules — thanks @matt-fidd
- [#4369](https://github.com/actualbudget/actual/pull/4369) Adding typescript type for the global-store.json setting file — thanks @MikesGlitch
- [#4370](https://github.com/actualbudget/actual/pull/4370) Update package name of sync server to be consistent with the rest of the workspace — thanks @MikesGlitch
- [#4385](https://github.com/actualbudget/actual/pull/4385) Remove deprecated components in favour of components from @actual-app library — thanks @AlbertoCortina
- [#4400](https://github.com/actualbudget/actual/pull/4400) Fix new proxy middleware importing in production when only required in developement — thanks @MikesGlitch
- [#4407](https://github.com/actualbudget/actual/pull/4407) Improving Electron logging to send logs created before startup to dev tools — thanks @MikesGlitch
- [#4409](https://github.com/actualbudget/actual/pull/4409) [TypeScript] Add types for SpreadsheetProvider — thanks @joel-jeremy
- [#4410](https://github.com/actualbudget/actual/pull/4410) Bump vitest to 1.6.1 — thanks @matt-fidd
- [#4411](https://github.com/actualbudget/actual/pull/4411) Bump express version — thanks @matt-fidd
- [#4420](https://github.com/actualbudget/actual/pull/4420) Extract preferences related server handlers from main.ts to server/preferences/app.ts — thanks @joel-jeremy
- [#4430](https://github.com/actualbudget/actual/pull/4430) Prevent GitHub docker workflow from running on pushes to forks — thanks @matt-fidd
- [#4483](https://github.com/actualbudget/actual/pull/4483) Publishing the docker images to the actual repo packages area in github — thanks @MikesGlitch
- [#557](https://github.com/actualbudget/actual/pull/557) Dynamically load GoCardless handlers — thanks @matt-fidd
- [#560](https://github.com/actualbudget/actual/pull/560) Updating readme regarding the consolidation of the Actual-Server and Actual repos — thanks @MikesGlitch

## 25.2.1

Release date: 2025-02-06

The primary intent of this release is to patch regressions that prevented the reports page from loading when the selected language was not English, and the desktop apps from working.

### Actual

#### Bugfix

- [#4303](https://github.com/actualbudget/actual/pull/4303) Fix crashes on reports page with translations enabled — thanks @jfdoming
- [#4312](https://github.com/actualbudget/actual/pull/4312) Fix broken Weblate URL in settings if the language option has never been set — thanks @matt-fidd
- [#4317](https://github.com/actualbudget/actual/pull/4317) Fix Electron language support — thanks @MikesGlitch

## 25.2.0

Release date: 2025-02-05

The release has the following notable improvements:

- Upcoming schedule length officially released as first-party feature
- Ability to switch the interface language, with experimental support for the `nl`, `pt-BR`, `uk`, and `en-GB` locales
- Ability to disable category learning
- Combined account view on mobile

**Docker tag: 25.2.0**

### Actual

#### Features

- [#4112](https://github.com/actualbudget/actual/pull/4112) Add language setting — thanks @jfdoming
- [#4141](https://github.com/actualbudget/actual/pull/4141) Add sorting options to custom reports — thanks @matt-fidd
- [#4173](https://github.com/actualbudget/actual/pull/4173) Release schedule upcoming length adjustment — thanks @matt-fidd
- [#4206](https://github.com/actualbudget/actual/pull/4206) Add option for custom upcoming length — thanks @SamBobBarnes

#### Enhancements

- [#3734](https://github.com/actualbudget/actual/pull/3734) Add navigation to combined-accounts transactions lists from the accounts page on mobile. — thanks @GabeKlavans
- [#3805](https://github.com/actualbudget/actual/pull/3805) Enables rule activation from the account view via dropdown menu or by pressing 'R' — thanks @esseti
- [#4019](https://github.com/actualbudget/actual/pull/4019) Add "Year to date" and "Last year" to reports header. — thanks @rodriguestiago0
- [#4032](https://github.com/actualbudget/actual/pull/4032) Allow note prefixes in budget templates. — thanks @UnderKoen
- [#4072](https://github.com/actualbudget/actual/pull/4072) Sort bar chart data — thanks @matt-fidd
- [#4081](https://github.com/actualbudget/actual/pull/4081) Added ability to control category learning per payee and globally — thanks @NullScope
- [#4089](https://github.com/actualbudget/actual/pull/4089) Include translations in builds — thanks @jfdoming
- [#4096](https://github.com/actualbudget/actual/pull/4096) Add Copy last 6/12 months to budget menu. — thanks @psybers
- [#4097](https://github.com/actualbudget/actual/pull/4097) Do not show undo/redo notifications on desktop. — thanks @psybers
- [#4129](https://github.com/actualbudget/actual/pull/4129) Add ability to provide default cleared status in the API and skip updating the cleared status on subsequent imports. — thanks @NikxDa
- [#4159](https://github.com/actualbudget/actual/pull/4159) Display transaction notes on mobile, fixes #1764 — thanks @DarkWolfSLV
- [#4164](https://github.com/actualbudget/actual/pull/4164) Move upcoming schedule length setting — thanks @matt-fidd
- [#4166](https://github.com/actualbudget/actual/pull/4166) Show all occurrences of upcoming schedules within the upcoming period — thanks @matt-fidd
- [#4168](https://github.com/actualbudget/actual/pull/4168) Improve one month schedule upcoming length and introduce current month option — thanks @matt-fidd
- [#4180](https://github.com/actualbudget/actual/pull/4180) Add option to complete non-recurring schedules from transaction menu — thanks @matt-fidd
- [#4181](https://github.com/actualbudget/actual/pull/4181) [Mobile] Show undo notification when updating category budget. — thanks @joel-jeremy
- [#4216](https://github.com/actualbudget/actual/pull/4216) Extend "fix splits" to also fix transfers that have categories and should not. — thanks @youngcw & @UnderKoen
- [#4243](https://github.com/actualbudget/actual/pull/4243) Add new helpers to rule action templating — thanks @UnderKoen
- [#4276](https://github.com/actualbudget/actual/pull/4276) Show sorting of reports on the dashboard — thanks @UnderKoen

#### Bugfix

- [#3998](https://github.com/actualbudget/actual/pull/3998) Usage of notes is (nothing) on new transactions — thanks @UnderKoen
- [#4033](https://github.com/actualbudget/actual/pull/4033) Change net bar graph to show actual net values — thanks @UnderKoen
- [#4051](https://github.com/actualbudget/actual/pull/4051) Fixing report crash when filters have an "any" clause selected and all conditions are deleted. — thanks @douugdev
- [#4075](https://github.com/actualbudget/actual/pull/4075) Fix to ensure that the toolbar's server status updates correctly during synchronization — thanks @p-payet
- [#4099](https://github.com/actualbudget/actual/pull/4099) Fix resulting wrong name when creating a new payee in rule with the condition set to "one of" — thanks @sveselinovic
- [#4120](https://github.com/actualbudget/actual/pull/4120) Fixed stacked templates with priorities — thanks @youngcw
- [#4130](https://github.com/actualbudget/actual/pull/4130) Fix translations missing from preview deploys — thanks @jfdoming
- [#4149](https://github.com/actualbudget/actual/pull/4149) Fix string upload if new changes are present — thanks @jfdoming
- [#4151](https://github.com/actualbudget/actual/pull/4151) Remove code injection in /update-vrt workflow — thanks @UnderKoen
- [#4161](https://github.com/actualbudget/actual/pull/4161) Fix payees autocomplete not reflecting new name of a renamed account (under the Transfer To/From section) — thanks @joel-jeremy
- [#4162](https://github.com/actualbudget/actual/pull/4162) Fix inconsistent legend coloring in custom reports — thanks @matt-fidd
- [#4167](https://github.com/actualbudget/actual/pull/4167) Improve translation string punctuation in reports — thanks @jfdoming
- [#4171](https://github.com/actualbudget/actual/pull/4171) Fix schedule actions not applying and schedules paid today not showing — thanks @matt-fidd
- [#4175](https://github.com/actualbudget/actual/pull/4175) Add a missing space between the category name and "is" in the category deletion popup. — thanks @sampellino
- [#4182](https://github.com/actualbudget/actual/pull/4182) Fix amount input requiring two clicks on safari mobile — thanks @MatissJanis
- [#4185](https://github.com/actualbudget/actual/pull/4185) Fix i18n language fallback for regional languages — thanks @jfdoming
- [#4186](https://github.com/actualbudget/actual/pull/4186) Fix various split transaction edits not working — thanks @jfdoming
- [#4188](https://github.com/actualbudget/actual/pull/4188) Fix paid schedules showing as upcoming in the account — thanks @matt-fidd
- [#4190](https://github.com/actualbudget/actual/pull/4190) Fix rounding of split rules — thanks @jfdoming
- [#4194](https://github.com/actualbudget/actual/pull/4194) Fix Spending Report category filters when comparing to Budgeted — thanks @CertifiKate
- [#4195](https://github.com/actualbudget/actual/pull/4195) Fix schedule bug crashing API — thanks @matt-fidd
- [#4196](https://github.com/actualbudget/actual/pull/4196) Fix app hanging when schedule moved before weekend — thanks @matt-fidd
- [#4199](https://github.com/actualbudget/actual/pull/4199) Fix upcomingLength type mismatch in getStatus — thanks @SamBobBarnes
- [#4200](https://github.com/actualbudget/actual/pull/4200) Fix FocusableAmountInput's onUpdate to only fire when amount was updated — thanks @joel-jeremy
- [#4222](https://github.com/actualbudget/actual/pull/4222) Fix notifications when applying to a single category — thanks @youngcw
- [#4225](https://github.com/actualbudget/actual/pull/4225) Fix persistent split error popover — thanks @matt-fidd
- [#4246](https://github.com/actualbudget/actual/pull/4246) Hide to budget tooltip when menu is open — thanks @UnderKoen
- [#4255](https://github.com/actualbudget/actual/pull/4255) Allow child transactions to have different transfer payees — thanks @jfdoming
- [#4256](https://github.com/actualbudget/actual/pull/4256) Fix first occurrence of some schedules moved after the weekend not showing in preview — thanks @matt-fidd
- [#4265](https://github.com/actualbudget/actual/pull/4265) Fix schedule templates sometimes budgeting wrong amounts — thanks @youngcw
- [#4266](https://github.com/actualbudget/actual/pull/4266) Make password login page more mobile responsive — thanks @matt-fidd

#### Maintenance

- [#3583](https://github.com/actualbudget/actual/pull/3583) Mobile budget menu modal e2e tests — thanks @joel-jeremy
- [#3964](https://github.com/actualbudget/actual/pull/3964) TypeScript: move ScheduleDetails to tsx. — thanks @MatissJanis
- [#3993](https://github.com/actualbudget/actual/pull/3993) Migrate to ESLint v9 — thanks @matt-fidd
- [#4000](https://github.com/actualbudget/actual/pull/4000) Phase 1 - Migrate to modern redux toolkit APIs — thanks @joel-jeremy
- [#4012](https://github.com/actualbudget/actual/pull/4012) Phase 2 - Redux Toolkit Migration - accounts slice — thanks @joel-jeremy
- [#4016](https://github.com/actualbudget/actual/pull/4016) Phase 2 - Redux Toolkit Migration - queries slice — thanks @joel-jeremy
- [#4018](https://github.com/actualbudget/actual/pull/4018) Phase 2 - Redux Toolkit Migration - app slice — thanks @joel-jeremy
- [#4041](https://github.com/actualbudget/actual/pull/4041) Improve translation strings and update some wording — thanks @matt-fidd
- [#4047](https://github.com/actualbudget/actual/pull/4047) TypeScript: Refactor Accounts/Balances to tsx and Remove ts-strict-ignore from Accounts/Account — thanks @tlesicka
- [#4061](https://github.com/actualbudget/actual/pull/4061) Refactoring the mobile TransactionListWithBalance component into typescript — thanks @leoltl
- [#4063](https://github.com/actualbudget/actual/pull/4063) Refactoring the mobile TransactionList component to typescript — thanks @leoltl
- [#4083](https://github.com/actualbudget/actual/pull/4083) Remove unused `report` prop from `Link` component. — thanks @MatissJanis
- [#4085](https://github.com/actualbudget/actual/pull/4085) Remove unused `permission` prop from `Button` component. — thanks @MatissJanis
- [#4086](https://github.com/actualbudget/actual/pull/4086) Refactor `theme` variable to be statically defined. — thanks @MatisJanis
- [#4105](https://github.com/actualbudget/actual/pull/4105) Mark releases as draft by default — thanks @jfdoming
- [#4108](https://github.com/actualbudget/actual/pull/4108) TypeScript: ported transactions-table tests to TS. — thanks @MatissJanis
- [#4110](https://github.com/actualbudget/actual/pull/4110) Add types to loot-core server events. — thanks @joel-jeremy
- [#4123](https://github.com/actualbudget/actual/pull/4123) Add eslint rule for useDispatch and useSelector — thanks @joel-jeremy
- [#4124](https://github.com/actualbudget/actual/pull/4124) [Address suppressed ESLint errors] Fix exhaustive deps errors in App.tsx — thanks @joel-jeremy
- [#4144](https://github.com/actualbudget/actual/pull/4144) Update issue template with translation issue type — thanks @jfdoming
- [#4146](https://github.com/actualbudget/actual/pull/4146) Fix `send` types in a number of places (1/2) — thanks @jfdoming
- [#4147](https://github.com/actualbudget/actual/pull/4147) Fix `send` types in a number of places (2/2) — thanks @jfdoming
- [#4148](https://github.com/actualbudget/actual/pull/4148) Exclude untranslated languages from builds — thanks @jfdoming
- [#4154](https://github.com/actualbudget/actual/pull/4154) Improve translation strings and update some wording — thanks @matt-fidd
- [#4155](https://github.com/actualbudget/actual/pull/4155) Add types to loot-core app — thanks @joel-jeremy
- [#4160](https://github.com/actualbudget/actual/pull/4160) Updating linting rules and disabling yarn TransparentWorkspaces in prep for merging actual-server into actual repository — thanks @MikesGlitch
- [#4163](https://github.com/actualbudget/actual/pull/4163) Change TS `moduleResolution` to `bundler` and patch `CSSProperties` imports. — thanks @MatissJanis
- [#4179](https://github.com/actualbudget/actual/pull/4179) Remove unnecessary dispatch calls that are already being handled by shared-listeners.ts — thanks @joel-jeremy
- [#4183](https://github.com/actualbudget/actual/pull/4183) Do not check if active version is outdated for preview builds. — thanks @MatissJanis
- [#4184](https://github.com/actualbudget/actual/pull/4184) Patch lint issues in master branch. — thanks @MatissJanis
- [#4187](https://github.com/actualbudget/actual/pull/4187) Ensure 'GitHub' name is used correctly across the project, following the official style. — thanks @xthiago
- [#4189](https://github.com/actualbudget/actual/pull/4189) Make `Account.tsx` compatible with `exactOptionalPropertyTypes` — thanks @jfdoming
- [#4191](https://github.com/actualbudget/actual/pull/4191) Use `'cimode'` as default language in tests — thanks @jfdoming
- [#4207](https://github.com/actualbudget/actual/pull/4207) Add type to the amount utils to clarify the difference between amount, integer amount, and currency. — thanks @joel-jeremy
- [#4208](https://github.com/actualbudget/actual/pull/4208) [Typescript] Update validateBudgetName and uniqueBudgetName return types — thanks @joel-jeremy
- [#4217](https://github.com/actualbudget/actual/pull/4217) Convert playwright tests to TypeScript. — thanks @joel-jeremy
- [#4232](https://github.com/actualbudget/actual/pull/4232) Keep all English translations regardless of translated percentage — thanks @matt-fidd

### Actual Server

#### Features

- [#550](https://github.com/actualbudget/actual-server/pull/550) Add support for `ABANCA_CORP_CAGLPTPL` payee name — thanks @sergiofmreis

#### Enhancements

- [#531](https://github.com/actualbudget/actual-server/pull/531) Add GoCardless formatter for `SSK_DUSSELDORF_DUSSDEDDXXX` Stadtsparkasse Düsseldorf (Germany) — thanks @DennaGherlyn
- [#534](https://github.com/actualbudget/actual-server/pull/534) Make Google Pay transactions work for `ABNAMRO_ABNANL2A` — thanks @UnderKoen
- [#537](https://github.com/actualbudget/actual-server/pull/537) Add GoCardless integration for `COMMERZBANK_COBADEFF` — thanks @nsulzer
- [#539](https://github.com/actualbudget/actual-server/pull/539) Add GoCardless formatter for `BANK_OF_IRELAND_B365_BOFIIE2D` Bank of Ireland. — thanks @MatissJanis
- [#542](https://github.com/actualbudget/actual-server/pull/542) Add GoCardless formatter for LHV Estonia (`LHV_LHVBEE22`). — thanks @lnagel
- [#546](https://github.com/actualbudget/actual-server/pull/546) Add health check section to the existing `docker-compose.yml` file. — thanks @Knocks83
- [#547](https://github.com/actualbudget/actual-server/pull/547) Add "Caixa Geral De Depositos" PT to banks with limited history — thanks @ihhha
- [#551](https://github.com/actualbudget/actual-server/pull/551) Use the maximum access validity time provided by GoCardless — thanks @matt-fidd
- [#553](https://github.com/actualbudget/actual-server/pull/553) Remove non-booked transactions from import of `SSK_DUSSELDORF_DUSSDEDDXXX` due to placeholder text in the payee and notes field — thanks @DennaGherlyn
- [#554](https://github.com/actualbudget/actual-server/pull/554) Add handler for `DIREKT_HELADEF1822` — thanks @matt-fidd

#### Bugfix

- [#499](https://github.com/actualbudget/actual-server/pull/499) Fix the auth proxy trust by ensuring the proxy is in the trust — thanks @twk3
- [#533](https://github.com/actualbudget/actual-server/pull/533) Fixed issue when no payee name is given for KBC transaction — thanks @robxgd
- [#535](https://github.com/actualbudget/actual-server/pull/535) Add corner case transaction for ING Bank Romania — thanks @spideraxal

#### Maintenance

- [#538](https://github.com/actualbudget/actual-server/pull/538) Fix WARN: FromAsCasing: 'as' and 'FROM' keywords' casing do not match in Dockerfiles — thanks @lnagel
- [#541](https://github.com/actualbudget/actual-server/pull/541) Standardize GoCardless bank handlers — thanks @matt-fidd

## 25.1.0

Release date: 2025-01-07

The release has the following notable improvements:

- New calendar report card type
- Ability to duplicate budgets
- Experimental support for multiple users via OpenID Connect

### Actual

#### Features

- [#3828](https://github.com/actualbudget/actual/pull/3828) Added Calendar report — thanks @lelemm
- [#3847](https://github.com/actualbudget/actual/pull/3847) Added ability to duplicate budgets. — thanks @tlesicka
- [#3878](https://github.com/actualbudget/actual/pull/3878) Add support for authentication using OpenID Connect. — thanks @apilat & @lelemm

#### Enhancements

- [#3703](https://github.com/actualbudget/actual/pull/3703) Add button to go to current month in budget view — thanks @UnderKoen
- [#3775](https://github.com/actualbudget/actual/pull/3775) Position context menus on the to budget page to the cursor, and make popovers non selectable. — thanks @UnderKoen
- [#3776](https://github.com/actualbudget/actual/pull/3776) Add context menus to custom reports dashboard — thanks @UnderKoen
- [#3777](https://github.com/actualbudget/actual/pull/3777) Add context menu's on the sidebar account names and the budget name at the top left. — thanks @UnderKoen
- [#3855](https://github.com/actualbudget/actual/pull/3855) Dashboards: sort pie-chart according to balances; add more spacing for labels. — thanks @MatissJanis
- [#3891](https://github.com/actualbudget/actual/pull/3891) Filter accounts when on budget or off budget — thanks @lelemm
- [#3895](https://github.com/actualbudget/actual/pull/3895) Add more logging for GoCardless rate limit information — thanks @matt-fidd
- [#3900](https://github.com/actualbudget/actual/pull/3900) Add loading indicator when loading more transactions in mobile transaction list. — thanks @joel-jeremy
- [#3970](https://github.com/actualbudget/actual/pull/3970) Extend fix splits tool to report splits with mismatched amounts — thanks @matt-fidd
- [#4028](https://github.com/actualbudget/actual/pull/4028) Allow negatives in budget templates. — thanks @UnderKoen

#### Bugfix

- [#3880](https://github.com/actualbudget/actual/pull/3880) Fix bug where menu option icon disappearing completely on certain screen sizes. — thanks @ericji1326
- [#3906](https://github.com/actualbudget/actual/pull/3906) Fix bug where category labels are not scaling correctly on small screens — thanks @annechoww
- [#3941](https://github.com/actualbudget/actual/pull/3941) Fix UI issue with bank sync being stuck if no data from server. — thanks @psybers
- [#3942](https://github.com/actualbudget/actual/pull/3942) Fix misaligned gocardless credential popover. — thanks @MatissJanis
- [#3943](https://github.com/actualbudget/actual/pull/3943) Fix rule creation throwing error for "notes contains (nothing)" condition. — thanks @MatissJanis
- [#3944](https://github.com/actualbudget/actual/pull/3944) Fix tracking budget docs link in settings. — thanks @adamhl8
- [#3958](https://github.com/actualbudget/actual/pull/3958) Prevent schedules with null amounts from crashing the app — thanks @matt-fidd
- [#3962](https://github.com/actualbudget/actual/pull/3962) Fix iOS mobile navigation tabs disappearing on bouncing top and appearing on bouncing bottom. — thanks @mbaeuerle
- [#3985](https://github.com/actualbudget/actual/pull/3985) Fix space missing on create local account copy — thanks @talkintomato
- [#4009](https://github.com/actualbudget/actual/pull/4009) Fix incorrect bolding of synced accounts in the sidebar — thanks @matt-fidd
- [#4010](https://github.com/actualbudget/actual/pull/4010) Fix goal templates not applying in tracking budget — thanks @youngcw
- [#4038](https://github.com/actualbudget/actual/pull/4038) Fix loading of number format preferences at app startup — thanks @jfdoming
- [#4056](https://github.com/actualbudget/actual/pull/4056) Fix payee cell overflowing when it contains an icon — thanks @matt-fidd
- [#4066](https://github.com/actualbudget/actual/pull/4066) Fix spend template not repeating — thanks @youngcw
- [#4068](https://github.com/actualbudget/actual/pull/4068) Fix mobile hold for next month using negative amount by default — thanks @matt-fidd
- [#4070](https://github.com/actualbudget/actual/pull/4070) Fix regression in hover effect for icons — thanks @jfdoming
- [#4073](https://github.com/actualbudget/actual/pull/4073) Fix calendar report day background color in development theme — thanks @matt-fidd
- [#4077](https://github.com/actualbudget/actual/pull/4077) Fix schedule split template amounts — thanks @jfdoming

#### Maintenance

- [#3879](https://github.com/actualbudget/actual/pull/3879) Optimize useSheetValue hook — thanks @joel-jeremy
- [#3893](https://github.com/actualbudget/actual/pull/3893) Use useTranslation hook instead of directly importing t function from i18next — thanks @joel-jeremy
- [#3899](https://github.com/actualbudget/actual/pull/3899) Convert BudgetTable.jsx to TypeScript — thanks @joel-jeremy
- [#3903](https://github.com/actualbudget/actual/pull/3903) Use consistent terms for on budget accounts i.e. `For budget`/`Budgeted` --> `On budget`. — thanks @joel-jeremy
- [#3911](https://github.com/actualbudget/actual/pull/3911) Remove usage of useActions hook — thanks @joel-jeremy
- [#3945](https://github.com/actualbudget/actual/pull/3945) Migrate useSplitsExpanded to TypeScript — thanks @dkhalife
- [#3959](https://github.com/actualbudget/actual/pull/3959) Migrate CategoryTransactions to TypeScript — thanks @dkhalife
- [#3987](https://github.com/actualbudget/actual/pull/3987) Upgrade better-sqlite3 to v11.7 — thanks @matt-fidd
- [#4002](https://github.com/actualbudget/actual/pull/4002) Upload translations after changes are merged — thanks @jfdoming
- [#4042](https://github.com/actualbudget/actual/pull/4042) Add electron build files to eslint ignore list — thanks @matt-fidd

### Actual Server

#### Enhancements

- [#506](https://github.com/actualbudget/actual-server/pull/506) Add GoCardless integration for ENTERCARD_SWEDNOKK — thanks @kyrias
- [#509](https://github.com/actualbudget/actual-server/pull/509) Add more logging for GoCardless rate limit information — thanks @matt-fidd
- [#510](https://github.com/actualbudget/actual-server/pull/510) GoCardless: `ISYBANK_ITBBITMM` should prefer valueDate over bookingDate — thanks @matt-fidd
- [#512](https://github.com/actualbudget/actual-server/pull/512) Enhances Hype Bank transaction info parsing — thanks @guglicap
- [#513](https://github.com/actualbudget/actual-server/pull/513) Add GoCardless integration for ABNAMRO_ABNANL2A — thanks @nsulzer
- [#526](https://github.com/actualbudget/actual-server/pull/526) Better invalid password message when disabling openid — thanks @lelemm
- [#527](https://github.com/actualbudget/actual-server/pull/527) Commands to enable/disable OpenID from console. Also, enabling to login with oauth2 (for github). — thanks @lelemm
- [#528](https://github.com/actualbudget/actual-server/pull/528) Add Deutsche Kreditbank AG (DKB) (DKB_BYLADEM1) to the 90-days sync limited list — thanks @zenminimalist

#### Bugfix

- [#523](https://github.com/actualbudget/actual-server/pull/523) Fixed OpenID authentication bug for Electron — thanks @lelemm

#### Maintenance

- [#518](https://github.com/actualbudget/actual-server/pull/518) Add support for "FORTUNEO_FTNOFRP1XXX" to BANKS_WITH_LIMITED_HISTORY — thanks @Sthaagg
- [#524](https://github.com/actualbudget/actual-server/pull/524) Support for Node v22+, by upgrading the better-sqlite3 dependency. — thanks @FliegendeWurst

## 24.12.0

Release date: 2024-12-06

The release has the following notable improvements:

- Dashboards (also called Reports) officially released as first-party feature (for details see: https://actualbudget.org/docs/tour/reports)
- Tracking budget officially released as first-party feature (for details see https://actualbudget.org/docs/getting-started/tracking-budget)
- New summary report card type
- Batch sync for SimpleFin accounts

### Actual

#### Features

- [#3792](https://github.com/actualbudget/actual/pull/3792) Add a summary card to report dashboard — thanks @lelemm
- [#3833](https://github.com/actualbudget/actual/pull/3833) Release tracking budget feature. — thanks @MatissJanis
- [#3856](https://github.com/actualbudget/actual/pull/3856) Dashboards: release as first party feature. — thanks @MatissJanis

#### Enhancements

- [#3381](https://github.com/actualbudget/actual/pull/3381) Context menu's for transactions, budget, schedules, payees and rules pages — thanks @UnderKoen
- [#3581](https://github.com/actualbudget/actual/pull/3581) Enable all SimpleFin accounts to be synced with a single request — thanks @matt-fidd
- [#3593](https://github.com/actualbudget/actual/pull/3593) Refactored Sidebar components. Budget rename input box is now responsive. — thanks @tlesicka
- [#3666](https://github.com/actualbudget/actual/pull/3666) Adds a Button to Group Menu that allows users to apply all Budget Templates in this Group — thanks @Dreptschar
- [#3670](https://github.com/actualbudget/actual/pull/3670) Support translations in packages/desktop-client/src/components/payees/PayeeMenu.tsx. — thanks @glorenzen
- [#3693](https://github.com/actualbudget/actual/pull/3693) Auto-reload on app updates if possible, and show a notification if not possible — thanks @jfdoming
- [#3752](https://github.com/actualbudget/actual/pull/3752) Enhance app with i18n translations — thanks @awaisalee
- [#3821](https://github.com/actualbudget/actual/pull/3821) Implement SimpleFin batch sync in the API — thanks @matt-fidd
- [#3827](https://github.com/actualbudget/actual/pull/3827) Enhance app with i18n translations — thanks @awaisalee
- [#3832](https://github.com/actualbudget/actual/pull/3832) Enhance app with i18n translations — thanks @awaisalee
- [#3872](https://github.com/actualbudget/actual/pull/3872) Allow report table columns to grow to fit available space — thanks @matt-fidd
- [#3902](https://github.com/actualbudget/actual/pull/3902) Filter 'has flag(s)' must be visible just for notes — thanks @lelemm

#### Bugfix

- [#3402](https://github.com/actualbudget/actual/pull/3402) Fix wrong scheduled transfer payment direction on PWA — thanks @joel-jeremy
- [#3571](https://github.com/actualbudget/actual/pull/3571) Fixes focus ring getting "stuck" on last column of /accounts/budgeted screen when creating a new transaction. — thanks @The-Firexx
- [#3669](https://github.com/actualbudget/actual/pull/3669) Fix category filters when the value is '(nothing)' — thanks @qedi-r
- [#3686](https://github.com/actualbudget/actual/pull/3686) Fixes #3682 - Fix $ne filters incorrectly excluding null values — thanks @joel-rich
- [#3729](https://github.com/actualbudget/actual/pull/3729) Fix mobile/desktop views not change when window is resized (e.g. from portrait to landscape and vice versa) — thanks @joel-jeremy
- [#3731](https://github.com/actualbudget/actual/pull/3731) Fix mobile navigation tabs scrolling when scrolling anywhere in the app e.g. scrolling through category/group notes in mobile budget view. — thanks @joel-jeremy
- [#3732](https://github.com/actualbudget/actual/pull/3732) Fix #2932: Schedule reset amount to ten (10) when amount is zero (0). — thanks @lelemm
- [#3745](https://github.com/actualbudget/actual/pull/3745) Dashboards: save cash-flow balance setting with the widget. — thanks @MatissJanis
- [#3748](https://github.com/actualbudget/actual/pull/3748) Keep the order of imported transactions when syncing from server. — thanks @UnderKoen
- [#3753](https://github.com/actualbudget/actual/pull/3753) Fixed overflowing text on transaction records when imported payee has an extra long name — thanks @JahJoey
- [#3793](https://github.com/actualbudget/actual/pull/3793) Handle unexpected response from GoCardless when getting banks. — thanks @thraizz
- [#3794](https://github.com/actualbudget/actual/pull/3794) Fixes typescript and runtime error from useResponsive update. — thanks @tlesicka
- [#3815](https://github.com/actualbudget/actual/pull/3815) Allow server URLs to contain pathnames. — thanks @joshyrobot
- [#3817](https://github.com/actualbudget/actual/pull/3817) Fix template goals after recent rewrite — thanks @youngcw
- [#3823](https://github.com/actualbudget/actual/pull/3823) Fix Iphone 13 error when attempting to view budget. — thanks @MikesGlitch
- [#3825](https://github.com/actualbudget/actual/pull/3825) Fix back button behavior after adding a new transaction on mobile — thanks @JukeboxRhino
- [#3829](https://github.com/actualbudget/actual/pull/3829) Fix template limits — thanks @youngcw
- [#3837](https://github.com/actualbudget/actual/pull/3837) Fix validation issue for invalid server URLs in /config-server page — thanks @shb9019
- [#3873](https://github.com/actualbudget/actual/pull/3873) Fix preview transactions not showing in all accounts and aggregated accounts (budgeted/offbudget) — thanks @joel-jeremy
- [#3882](https://github.com/actualbudget/actual/pull/3882) Fix performance regression around accounts and budget pages — thanks @MikesGlitch
- [#3905](https://github.com/actualbudget/actual/pull/3905) Fix mobile transaction edit page's back button behavior — thanks @joel-jeremy
- [#3920](https://github.com/actualbudget/actual/pull/3920) Fix flickering when saving a transaction when there are transactions scheduled — thanks @MikesGlitch
- [#3932](https://github.com/actualbudget/actual/pull/3932) Fix a navigation bug and a crash from the account pages — thanks @jfdoming

#### Maintenance

- [#3548](https://github.com/actualbudget/actual/pull/3548) Support translations in various files. — thanks @a-gradina
- [#3685](https://github.com/actualbudget/actual/pull/3685) Create a new useTransactions hook to simplify loading of transactions. — thanks @joel-jeremy
- [#3744](https://github.com/actualbudget/actual/pull/3744) Custom reports: moving from session storage and local state for inner report pages to using unique URL identifiers for each custom report page. — thanks @MatissJanis
- [#3754](https://github.com/actualbudget/actual/pull/3754) Reorganize goal template code — thanks @youngcw
- [#3757](https://github.com/actualbudget/actual/pull/3757) Migrate AccountSyncCheck.jsx file to typescript — thanks @joel-jeremy
- [#3761](https://github.com/actualbudget/actual/pull/3761) Migrate mobile Transaction component to TypeScript (TransactionListItem.tsx) + cleanup — thanks @joel-jeremy
- [#3764](https://github.com/actualbudget/actual/pull/3764) Add `/update-vrt` as a command for PR's. — thanks @UnderKoen
- [#3782](https://github.com/actualbudget/actual/pull/3782) Removing node-fetch from the Desktop app and updating self signed certificate implementation — thanks @MikesGlitch
- [#3785](https://github.com/actualbudget/actual/pull/3785) Dashboards: add migration that will remove faulty 'blank' widgets. — thanks @MatissJanis
- [#3801](https://github.com/actualbudget/actual/pull/3801) Update build folder structure to allow separation of web and electron builds — thanks @MikesGlitch
- [#3830](https://github.com/actualbudget/actual/pull/3830) Fix broken translations in worker files — thanks @MikesGlitch
- [#3841](https://github.com/actualbudget/actual/pull/3841) Fix translations parameter formatting issues — thanks @MikesGlitch
- [#3859](https://github.com/actualbudget/actual/pull/3859) Strict TS typing for useResizeObserver.ts — thanks @joel-jeremy
- [#3860](https://github.com/actualbudget/actual/pull/3860) Convert ManagementApp to tsx — thanks @joel-jeremy
- [#3862](https://github.com/actualbudget/actual/pull/3862) Convert mobile Accounts.jsx to Typescript. — thanks @joel-jeremy
- [#3864](https://github.com/actualbudget/actual/pull/3864) Use strict typing in useSheetValue and fix bug where query is not being updated when the query object changed — thanks @joel-jeremy
- [#3865](https://github.com/actualbudget/actual/pull/3865) Convert EditFieldModal.jsx to tsx — thanks @joel-jeremy
- [#3866](https://github.com/actualbudget/actual/pull/3866) Convert MergeUnusedPayeesModal.jsx to tsx — thanks @joel-jeremy
- [#3867](https://github.com/actualbudget/actual/pull/3867) Convert ManagePayees page components to Typescript — thanks @joel-jeremy
- [#3868](https://github.com/actualbudget/actual/pull/3868) Convert PostsOfflineNotification.jsx to Typescript — thanks @joel-jeremy
- [#3870](https://github.com/actualbudget/actual/pull/3870) Convert SimpleTransactionsTable.jsx to tsx — thanks @joel-jeremy
- [#3871](https://github.com/actualbudget/actual/pull/3871) Summary Report: Update font size implementation to be simpler — thanks @MikesGlitch
- [#3904](https://github.com/actualbudget/actual/pull/3904) Use useNavigate instead of accessing window.\_\_navigate — thanks @joel-jeremy

### Actual Server

#### Features

- [#498](https://github.com/actualbudget/actual-server/pull/498) Add support for authentication using OpenID Connect. — thanks @apilat & @lelemm

#### Enhancements

- [#484](https://github.com/actualbudget/actual-server/pull/484) Add support for `1822-DIREKT-HELADEF1822` transaction information — thanks @matt-fidd
- [#485](https://github.com/actualbudget/actual-server/pull/485) Check if SimpleFIN accessKey is in the correct format. — thanks @psybers
- [#490](https://github.com/actualbudget/actual-server/pull/490) Add support for "SWEDBANK_HABALV22" transaction date — thanks @dmednis
- [#493](https://github.com/actualbudget/actual-server/pull/493) GoCardless: `ING_PL_INGBPLPW` should prefer valueDate over bookingDate — thanks @matt-fidd
- [#497](https://github.com/actualbudget/actual-server/pull/497) Improve support for "SWEDBANK_HABALV22" transaction date & enrich creditor name for pending transactions — thanks @dmednis

#### Bugfix

- [#494](https://github.com/actualbudget/actual-server/pull/494) Prefer using the SimpleFin pending flag to set cleared status — thanks @matt-fidd
- [#504](https://github.com/actualbudget/actual-server/pull/504) Fix bug in batch SimpleFIN startDate logic — thanks @matt-fidd
- [#507](https://github.com/actualbudget/actual-server/pull/507) Fixed bug where the openid migration was removing access for users — thanks @lelemm
- [#511](https://github.com/actualbudget/actual-server/pull/511) Fixed Hype Bank sync — thanks @guglicap
- [#514](https://github.com/actualbudget/actual-server/pull/514) Fix gocardless bank "Hanseatic Bank" — thanks @Froghut

#### Maintenance

- [#479](https://github.com/actualbudget/actual-server/pull/479) Updates the docker images base version and set node_env env variable to production — thanks @rare-magma

## 24.11.0

Release date: 2024-11-03

The release has the following notable improvements:

- Optimizations to some SimpleFIN API calls
- Experimental support for setting the upcoming schedule duration
- Many improvements to the experimental dashboards feature
- Experimental templating support in rules

### Actual

#### Enhancements

- [#3305](https://github.com/actualbudget/actual/pull/3305) Add rule action templating for set actions using handlebars syntax. — thanks @UnderKoen
- [#3310](https://github.com/actualbudget/actual/pull/3310) Add option to set how far out the upcoming scheduled transactions are shown in the account view. — thanks @SamBobBarnes
- [#3543](https://github.com/actualbudget/actual/pull/3543) Save in/out mode settings between CSV imports — thanks @matt-fidd
- [#3549](https://github.com/actualbudget/actual/pull/3549) [Mobile] Allow updating existing transaction's account — thanks @joel-jeremy
- [#3554](https://github.com/actualbudget/actual/pull/3554) Update Sidebar to only scroll accounts. All buttons stay fixed in position. — thanks @tlesicka
- [#3584](https://github.com/actualbudget/actual/pull/3584) Moving file settings to the management page and enabling budget file relocation — thanks @MikesGlitch
- [#3587](https://github.com/actualbudget/actual/pull/3587) Dashboards: ability to quick-edit widget names from inner report pages. — thanks @MatissJanis
- [#3588](https://github.com/actualbudget/actual/pull/3588) Dashboards: make "add widgets" button always visible. — thanks @MatissJanis
- [#3600](https://github.com/actualbudget/actual/pull/3600) Add a guidance modal for when migrations are out of sync — thanks @MikesGlitch
- [#3615](https://github.com/actualbudget/actual/pull/3615) Show the "import transactions" button even if accounts have bank-sync enabled. — thanks @MatissJanis
- [#3617](https://github.com/actualbudget/actual/pull/3617) Add goal template to copy budget from X months prior — thanks @youngcw
- [#3619](https://github.com/actualbudget/actual/pull/3619) Add action rule templating for `payee_name` — thanks @UnderKoen
- [#3622](https://github.com/actualbudget/actual/pull/3622) Use a toggle on mobile transaction's Cleared flag. — thanks @joel-jeremy
- [#3623](https://github.com/actualbudget/actual/pull/3623) Support translations in packages/desktop-client/src/components/payees/ManagePayees.tsx. — thanks @glorenzen
- [#3636](https://github.com/actualbudget/actual/pull/3636) Reports: responsibility UI polishing. — thanks @MatissJanis
- [#3639](https://github.com/actualbudget/actual/pull/3639) Add info text to Upcoming Length control. — thanks @SamBobBarnes
- [#3648](https://github.com/actualbudget/actual/pull/3648) Move help-related items under a single menu — thanks @jfdoming
- [#3659](https://github.com/actualbudget/actual/pull/3659) Support translations in desktop-client/components/common/search — thanks @Dreptschar
- [#3684](https://github.com/actualbudget/actual/pull/3684) Add Reconcile button on account page — thanks @attyluccio
- [#3691](https://github.com/actualbudget/actual/pull/3691) Add goal template reference guide to help menu — thanks @deathblade666
- [#3697](https://github.com/actualbudget/actual/pull/3697) Supporting the use of an ngrok tunnel when used to tunnel into actual-sync server — thanks @MikesGlitch
- [#3699](https://github.com/actualbudget/actual/pull/3699) Update Electron help menu to reflect new in-app menu — thanks @jfdoming
- [#3722](https://github.com/actualbudget/actual/pull/3722) Translation support for desktop-client/src/components/reports/reports/CustomReport.tsx — thanks @AhmedElbohoty

#### Bugfix

- [#3343](https://github.com/actualbudget/actual/pull/3343) Fix slow scrolling in mobile modals — thanks @tim-smart
- [#3511](https://github.com/actualbudget/actual/pull/3511) Fix yearly schedule templates not behaving correctly when budgeting ahead of the transaction date — thanks @JukeboxRhino
- [#3527](https://github.com/actualbudget/actual/pull/3527) Updates UI to disallow non-unique account names. — thanks @qedi-r
- [#3572](https://github.com/actualbudget/actual/pull/3572) Fix "category is nothing" rules not matching — thanks @davidmartos96
- [#3598](https://github.com/actualbudget/actual/pull/3598) Fixes First day of the week option not being used correctly in the calendar when entering a new transaction — thanks @attyluccio
- [#3602](https://github.com/actualbudget/actual/pull/3602) Ensure budgeted amounts are positive for mobile budget view — thanks @tim-smart
- [#3603](https://github.com/actualbudget/actual/pull/3603) Fixes inaccurate running balance when hiding reconciled transactions — thanks @wysinder
- [#3605](https://github.com/actualbudget/actual/pull/3605) Fixes CSV import when CSV contains only 3 columns — thanks @UnderKoen
- [#3607](https://github.com/actualbudget/actual/pull/3607) Fixes Rule Conditions Removal — thanks @attyluccio
- [#3609](https://github.com/actualbudget/actual/pull/3609) Don't consider payees used in rules as orphaned — thanks @matt-fidd
- [#3613](https://github.com/actualbudget/actual/pull/3613) Make import button reflect accurate number of transactions to be added — thanks @matt-fidd
- [#3624](https://github.com/actualbudget/actual/pull/3624) Fix rules for scheduled transactions incorrectly showing a split error when the all splits are "fixed-amount". — thanks @Sjones512
- [#3625](https://github.com/actualbudget/actual/pull/3625) Run rules on "Reconciliation balance adjustment" transactions — thanks @UnderKoen
- [#3626](https://github.com/actualbudget/actual/pull/3626) Fix importing of non custom reports widgets on the (experimental) reports page. — thanks @UnderKoen
- [#3632](https://github.com/actualbudget/actual/pull/3632) Fix escaping in action rules templating — thanks @UnderKoen
- [#3633](https://github.com/actualbudget/actual/pull/3633) Fix 'show uncategorized' and 'show off budget' for custom reports — thanks @UnderKoen
- [#3641](https://github.com/actualbudget/actual/pull/3641) Fix visual glitches with scheduled split transactions — thanks @jfdoming
- [#3674](https://github.com/actualbudget/actual/pull/3674) Fixes 1Password credit card autocomplete showing on the transactions table — thanks @greggroth
- [#3676](https://github.com/actualbudget/actual/pull/3676) Allow 4 decimal places in file import. — thanks @youngcw
- [#3679](https://github.com/actualbudget/actual/pull/3679) Fix incorrect cumulative totals for Days 28+ on the Spending Report — thanks @joel-rich
- [#3695](https://github.com/actualbudget/actual/pull/3695) Fix broken budget copy in tracking budget — thanks @youngcw
- [#3704](https://github.com/actualbudget/actual/pull/3704) Fix not being able to change Payee by rules — thanks @UnderKoen
- [#3705](https://github.com/actualbudget/actual/pull/3705) Fix category being set on off-budget accounts — thanks @UnderKoen
- [#3717](https://github.com/actualbudget/actual/pull/3717) Fix race condition during downloading budget. — thanks @MikesGlitch
- [#3720](https://github.com/actualbudget/actual/pull/3720) Revert initial bank-sync operation status indicator change. — thanks @MatissJanis
- [#3721](https://github.com/actualbudget/actual/pull/3721) Fix template notifications not showing — thanks @youngcw
- [#3723](https://github.com/actualbudget/actual/pull/3723) Fix issue with Monthly Spending report not properly averaging previous three months — thanks @joel-rich
- [#3725](https://github.com/actualbudget/actual/pull/3725) fix Tag filtering crashing app when tag has regex special character — thanks @joel-rich
- [#3728](https://github.com/actualbudget/actual/pull/3728) Fix Distribute button calculates splits one at a time. — thanks @lelemm
- [#3735](https://github.com/actualbudget/actual/pull/3735) Fix parse date in DateRange element which is causing the cards to display the wrong dates. — thanks @carkom
- [#3736](https://github.com/actualbudget/actual/pull/3736) Add extra error handling for when an incorrect server URL has been setup — thanks @MikesGlitch
- [#3739](https://github.com/actualbudget/actual/pull/3739) Fix "Name" field being in wrong colour in Schedules page — thanks @aappaapp
- [#3749](https://github.com/actualbudget/actual/pull/3749) Fix usage of date functions in action rule templating. — thanks @UnderKoen
- [#3768](https://github.com/actualbudget/actual/pull/3768) Fix bugs on payee management page — thanks @jfdoming

#### Maintenance

- [#3365](https://github.com/actualbudget/actual/pull/3365) Add more strict types to `account/rules.ts` — thanks @UnderKoen
- [#3444](https://github.com/actualbudget/actual/pull/3444) Support translations in various files. — thanks @a-gradina
- [#3471](https://github.com/actualbudget/actual/pull/3471) Replace glamor CSS-in-JS library with @emotion/css. — thanks @joel-jeremy
- [#3499](https://github.com/actualbudget/actual/pull/3499) E2E tests for CSV import dialog — thanks @UnderKoen
- [#3506](https://github.com/actualbudget/actual/pull/3506) e2e: Add some mobile visual regression tests — thanks @joel-jeremy
- [#3507](https://github.com/actualbudget/actual/pull/3507) TypeScript: migrated `ManagePayees` and `LoadBackupModal`. — thanks @MatissJanis
- [#3552](https://github.com/actualbudget/actual/pull/3552) Split `ImportTransactionsModal` file in multiple smaller component files. — thanks @MatissJanis
- [#3553](https://github.com/actualbudget/actual/pull/3553) Reducing Desktop app package size — thanks @MikesGlitch
- [#3570](https://github.com/actualbudget/actual/pull/3570) TypeScript: migrate smaller ImportTransactionsModal components to TS. — thanks @MatissJanis
- [#3576](https://github.com/actualbudget/actual/pull/3576) TypeScript: migrate `NetWorth` component to TS. — thanks @MatissJanis
- [#3577](https://github.com/actualbudget/actual/pull/3577) Upgrade some github actions. — thanks @MatissJanis
- [#3580](https://github.com/actualbudget/actual/pull/3580) Remove electron-is-dev dependency from the Desktop App — thanks @MikesGlitch
- [#3594](https://github.com/actualbudget/actual/pull/3594) Fix regression in size comparison workflow — thanks @matt-fidd
- [#3599](https://github.com/actualbudget/actual/pull/3599) Add reload functionality into the desktop app and remove old logging package — thanks @MikesGlitch
- [#3601](https://github.com/actualbudget/actual/pull/3601) Remove package.tgz file from the repository — thanks @tim-smart
- [#3611](https://github.com/actualbudget/actual/pull/3611) Removing feature flag from spending reports. — thanks @carkom
- [#3640](https://github.com/actualbudget/actual/pull/3640) TypeScript: migrated account header to TS. — thanks @MatissJanis
- [#3645](https://github.com/actualbudget/actual/pull/3645) Bump `yargs` to newer version — thanks @jfdoming
- [#3651](https://github.com/actualbudget/actual/pull/3651) Add feature flag for upcoming length adjustment setting. — thanks @SamBobBarnes
- [#3718](https://github.com/actualbudget/actual/pull/3718) SyncedPrefs: remove no longer necessary migration. — thanks @MatissJanis
- [#3756](https://github.com/actualbudget/actual/pull/3756) Remove unneeded node test file — thanks @MikesGlitch

### Actual Server

#### Enhancements

- [#470](https://github.com/actualbudget/actual-server/pull/470) Sort bank transactions by more fields. So when there is a bookingDateTime it also sorts by the time. — thanks @UnderKoen
- [#473](https://github.com/actualbudget/actual-server/pull/473) Add "N26" to list of banks with limited history — thanks @alcroito
- [#480](https://github.com/actualbudget/actual-server/pull/480) Allow data directory to be overridden by env variable — thanks @MikesGlitch
- [#481](https://github.com/actualbudget/actual-server/pull/481) Add "Fineco" bank (IT, UK) to list of banks with limited history — thanks @ftruzzi
- [#482](https://github.com/actualbudget/actual-server/pull/482) Don't pull transactions from SimpleFIN when asking for the list of accounts. — thanks @psybers
- [#483](https://github.com/actualbudget/actual-server/pull/483) SimpleFIN: when syncing a single account, only pull transactions for that account. — thanks @psybers
- [#486](https://github.com/actualbudget/actual-server/pull/486) Change `access_valid_for_days` from "180" to "179" for institution "EASYBANK_BAWAATWW" — thanks @clutwo

#### Bugfix

- [#474](https://github.com/actualbudget/actual-server/pull/474) Fixes Sabadell Bank regression, by including the date field during normalization — thanks @davidmartos96
- [#487](https://github.com/actualbudget/actual-server/pull/487) Fix migrations not running properly on inital setup — thanks @MikesGlitch

#### Maintenance

- [#432](https://github.com/actualbudget/actual-server/pull/432) Integrate FileService for app-sync.js — thanks @tcrasset
- [#478](https://github.com/actualbudget/actual-server/pull/478) Set correct log level for bank integration messages — thanks @rare-magma

## 24.10.1

Release date: 2024-10-08

The primary intent of this release is to patch a performance regression in user preferences that can cause faulty views displayed in accounts or for goal templates.

### Actual

#### Enhancements

- [#3573](https://github.com/actualbudget/actual/pull/3573) [Mobile] Update Budget to Budgeted to match the column name in mobile budget table — thanks @joel-jeremy

#### Bugfix

- [#3544](https://github.com/actualbudget/actual/pull/3544) SyncedPrefs: preload in redux state and fetch from there; improved performance. — thanks @MatissJanis
- [#3566](https://github.com/actualbudget/actual/pull/3566) Reports: fix old reports page having empty blocks. — thanks @MatissJanis
- [#3574](https://github.com/actualbudget/actual/pull/3574) [Mobile] Fix budget list on mobile auto selecting a budget file under the Switch budget file menu — thanks @joel-jeremy

## 24.10.0

Release date: 2024-10-03

The release has the following notable improvements:

- SimpleFIN officially released as first-party feature
- Color themes: ability to set "system default" color theme
- Mobile: button to view uncategorized transactions
- Privacy mode: instead of blurring use an unintelligible font
- Experimental dashboards: ability to save cash-flow, net-worth and spending report filters and date-ranges.

Important notice about the `@actual-app/api` package: starting from this release the versioning strategy of the API package will align with the web & server: `{year}.{month}.{patch-version}`.

### Actual

#### Features

- [#3325](https://github.com/actualbudget/actual/pull/3325) Add setting to set preferred dark theme for "System default" mode — thanks @tim-smart
- [#3326](https://github.com/actualbudget/actual/pull/3326) Add an uncategorized transaction button to the mobile app. — thanks @tim-smart
- [#3459](https://github.com/actualbudget/actual/pull/3459) SimpleFIN is officially released as a first-party feature of Actual. — thanks @MatissJanis

#### Enhancements

- [#3085](https://github.com/actualbudget/actual/pull/3085) Show undo notifications when applying goal templates / budget actions in mobile. — thanks @joel-jeremy
- [#3119](https://github.com/actualbudget/actual/pull/3119) Auto notes in month notes when reassigning budgets. — thanks @joel-jeremy
- [#3288](https://github.com/actualbudget/actual/pull/3288) Dashboards: text widget support. — thanks @Matissjanis
- [#3298](https://github.com/actualbudget/actual/pull/3298) Implement greater visibility and accessibility on popover menus and tooltips. — thanks @VoltaicGRiD & @psybers
- [#3313](https://github.com/actualbudget/actual/pull/3313) Support translations in desktop-client/components/schedules. — thanks @psybers
- [#3332](https://github.com/actualbudget/actual/pull/3332) Set html theme-color meta tag to match the webmanifest theme_color. — thanks @tim-smart
- [#3344](https://github.com/actualbudget/actual/pull/3344) Adjust mobile header link style — thanks @tim-smart
- [#3364](https://github.com/actualbudget/actual/pull/3364) Dashboards: ability to save filters & time-range on net-worth widgets. — thanks @MatissJanis & @carkom
- [#3377](https://github.com/actualbudget/actual/pull/3377) Privacy mode: instead of blurring, use an illegible font (#3376) — thanks @olets
- [#3380](https://github.com/actualbudget/actual/pull/3380) Fixing spending report header so that any month can be compared to any other month. Also adds budget as an optional comparison. — thanks @carkom
- [#3400](https://github.com/actualbudget/actual/pull/3400) Update splash background to match theming — thanks @jfdoming
- [#3411](https://github.com/actualbudget/actual/pull/3411) Undoable auto transfer notes + auto notes for cover — thanks @joel-jeremy
- [#3417](https://github.com/actualbudget/actual/pull/3417) Dashboards: ability to save filters & time-range on cash-flow widgets. — thanks @MatissJanis
- [#3432](https://github.com/actualbudget/actual/pull/3432) Dashboards: ability to save filters & time-range on spending widgets. — thanks @MatissJanis
- [#3451](https://github.com/actualbudget/actual/pull/3451) Fixing display issues in spending report and adding a legend. — thanks @carkom

#### Bugfix

- [#3286](https://github.com/actualbudget/actual/pull/3286) Forcibly reload app when API request is redirected. This fixes issue #2793 — thanks @TimQuelch
- [#3356](https://github.com/actualbudget/actual/pull/3356) Fix incorrect hook usage in #3277 — thanks @matt-fidd
- [#3374](https://github.com/actualbudget/actual/pull/3374) Mobile - Fix budget cells being triggered when pulling down to refresh on budget table. — thanks @joel-jeremy
- [#3379](https://github.com/actualbudget/actual/pull/3379) Fix report header validateStart bug. — thanks @carkom
- [#3389](https://github.com/actualbudget/actual/pull/3389) Prevent keyboard shortcuts modal launching when entering shortcut into editable field. — thanks @MikesGlitch
- [#3399](https://github.com/actualbudget/actual/pull/3399) Fix regression in case sensitivity for `is`/`matches` operator — thanks @jfdoming
- [#3412](https://github.com/actualbudget/actual/pull/3412) Sort suggested payee popup section by favorite status first, then alphabetically. — thanks @qedi-r
- [#3441](https://github.com/actualbudget/actual/pull/3441) Fix account filters being overridden. — thanks @MatisJanis
- [#3453](https://github.com/actualbudget/actual/pull/3453) Fix react-aria-components Button hover styles — thanks @joel-jeremy
- [#3456](https://github.com/actualbudget/actual/pull/3456) Fix csv import deduplication #3416 — thanks @UnderKoen
- [#3460](https://github.com/actualbudget/actual/pull/3460) SyncedPrefs: fix import prefs not reading correctly. — thanks @MatisJanis
- [#3462](https://github.com/actualbudget/actual/pull/3462) Fix save report forms submit handler so that it doesn't trigger a reload of an entire page on submit. — thanks @joel-jeremy
- [#3463](https://github.com/actualbudget/actual/pull/3463) Mobile - Do not allow renaming category or group to an empty name. — thanks @joel-jeremy
- [#3469](https://github.com/actualbudget/actual/pull/3469) Reports - deleting custom reports should remove the widget from the dashboard. — thanks @MatissJanis
- [#3472](https://github.com/actualbudget/actual/pull/3472) Fix privacy filters not activating — thanks @joel-jeremy
- [#3478](https://github.com/actualbudget/actual/pull/3478) CSV import - fix checkboxes not working. — thanks @MatissJanis
- [#3480](https://github.com/actualbudget/actual/pull/3480) Fix 'matches' operator incorrectly matching empty strings. — thanks @qedi-r
- [#3484](https://github.com/actualbudget/actual/pull/3484) Custom reports - fix opening table reports crashing the page. — thanks @MatissJanis
- [#3487](https://github.com/actualbudget/actual/pull/3487) Fix modals not opening on mobile budget view — thanks @tim-smart
- [#3491](https://github.com/actualbudget/actual/pull/3491) Fix mobile page header button styles. — thanks @joel-jeremy
- [#3492](https://github.com/actualbudget/actual/pull/3492) Fix mobile balance modal not properly coloring balance. — thanks @joel-jeremy
- [#3495](https://github.com/actualbudget/actual/pull/3495) Removes whitespace from both ends of the category name — thanks @junyuanz1
- [#3501](https://github.com/actualbudget/actual/pull/3501) Fix typo in README for Actual Budget Github homepage — thanks @Jonathan-Fang
- [#3509](https://github.com/actualbudget/actual/pull/3509) Fix desktop popover showing in mobile To Budget options. — thanks @qedi-r
- [#3510](https://github.com/actualbudget/actual/pull/3510) Fix templates and syntax check running on deleted categories — thanks @youngcw
- [#3515](https://github.com/actualbudget/actual/pull/3515) Fix GoCardless linking (account selection window not appearing) — thanks @EtaoinWu
- [#3535](https://github.com/actualbudget/actual/pull/3535) Fix balance carryover arrow on Firefox — thanks @MikesGlitch
- [#3539](https://github.com/actualbudget/actual/pull/3539) Fix error when creating a rule from an existing transaction — thanks @matt-fidd
- [#3540](https://github.com/actualbudget/actual/pull/3540) BankSync: fix showing sync status after linking and close all modal stack. — thanks @MatissJanis
- [#3541](https://github.com/actualbudget/actual/pull/3541) Fix import crashing if the QFX file is malformed. — thanks @MatissJanis

#### Maintenance

- [#3163](https://github.com/actualbudget/actual/pull/3163) Use new react-aria-components in common and mobile components. — thanks @joel-jeremy
- [#3277](https://github.com/actualbudget/actual/pull/3277) Support translations in desktop-client/components/accounts. — thanks @matt-fidd
- [#3311](https://github.com/actualbudget/actual/pull/3311) TypeScript: migrate Account component. — thanks @MatissJanis
- [#3352](https://github.com/actualbudget/actual/pull/3352) Support translations in Translation support for desktop-client/src/components/budget/BalanceWithCarryover.tsx — thanks @nmathey
- [#3355](https://github.com/actualbudget/actual/pull/3355) TypeScript: migrate Reconcile file. — thanks @MatissJanis
- [#3361](https://github.com/actualbudget/actual/pull/3361) TypeScript: RSchedule types fixed — thanks @UnderKoen
- [#3363](https://github.com/actualbudget/actual/pull/3363) Support translations in desktop-client/components/budget. — thanks @agradina
- [#3367](https://github.com/actualbudget/actual/pull/3367) Support translations in Translation support for desktop-client/src/components/budget/BudgetTotals.tsx — thanks @nmathey
- [#3391](https://github.com/actualbudget/actual/pull/3391) Refine Menu/Select types to allow broader types for the value/name attribute — thanks @jfdoming
- [#3393](https://github.com/actualbudget/actual/pull/3393) Prevent sidebar from saving to metadata.json unnecessarily — thanks @MikesGlitch
- [#3394](https://github.com/actualbudget/actual/pull/3394) Remove unneeded Payee typeahead console log — thanks @MikesGlitch
- [#3395](https://github.com/actualbudget/actual/pull/3395) SyncedPrefs: refactor pref values from explicit types to `string`. — thanks @MatissJanis
- [#3396](https://github.com/actualbudget/actual/pull/3396) Convert `RecurringSchedulePicker.jsx` -> `RecurringSchedulePicker.tsx` — thanks @jfdoming
- [#3397](https://github.com/actualbudget/actual/pull/3397) SyncedPrefs: refactor usages of number formatter away from redux. — thanks @MatissJanis
- [#3398](https://github.com/actualbudget/actual/pull/3398) Prevent sync from saving to metadata.json unnecessarily — thanks @MikesGlitch
- [#3401](https://github.com/actualbudget/actual/pull/3401) Use react-aria-components' Button in filters. — thanks @joel-jeremy
- [#3406](https://github.com/actualbudget/actual/pull/3406) Adding retries into filesystem calls to mitigate locking issues caused by virus scanners. — thanks @MikesGlitch
- [#3408](https://github.com/actualbudget/actual/pull/3408) SyncedPrefs: refactor `ImportTransactions` usage of prefs to use a common hook. — thanks @MatissJanis
- [#3410](https://github.com/actualbudget/actual/pull/3410) SyncedPrefs: move `budgetType` back to metadata prefs. — thanks @MatissJanis
- [#3413](https://github.com/actualbudget/actual/pull/3413) Complete migration of all modals to react-aria-components Modal component. — thanks @joel-jeremy
- [#3423](https://github.com/actualbudget/actual/pull/3423) SyncedPrefs: move synced-preferences from metadata.json to the database. — thanks @MatissJanis
- [#3426](https://github.com/actualbudget/actual/pull/3426) Support translations in desktop-client/components/budget. — thanks @a-gradina
- [#3427](https://github.com/actualbudget/actual/pull/3427) SyncedPrefs: move budget type to synced preferences. — thanks @MatissJanis
- [#3430](https://github.com/actualbudget/actual/pull/3430) Support translations for component files — thanks @a-gradina
- [#3431](https://github.com/actualbudget/actual/pull/3431) Restart server silently when adding self signed cert and add some logs — thanks @MikesGlitch
- [#3443](https://github.com/actualbudget/actual/pull/3443) Reduce size of desktop packages — thanks @MikesGlitch
- [#3448](https://github.com/actualbudget/actual/pull/3448) Reduce budget table re-renders — thanks @joel-jeremy
- [#3450](https://github.com/actualbudget/actual/pull/3450) Cleanup react-aria packages and dedupe packages. — thanks @joel-jeremy
- [#3452](https://github.com/actualbudget/actual/pull/3452) Update synced account balance in db if available — thanks @matt-fidd
- [#3458](https://github.com/actualbudget/actual/pull/3458) SyncedPrefs: separate out MetadataPrefs and LocalPrefs in different storage locations. — thanks @MatissJanis
- [#3468](https://github.com/actualbudget/actual/pull/3468) Remove old updater logic — thanks @MikesGlitch
- [#3475](https://github.com/actualbudget/actual/pull/3475) Replacing the deprecated Electron file handler protocol with the new version — thanks @MikesGlitch
- [#3483](https://github.com/actualbudget/actual/pull/3483) File/variable renames: rollover budget -> envelope budget; report budget -> tracking budget. — thanks @MatissJanis
- [#3493](https://github.com/actualbudget/actual/pull/3493) Custom reports: added e2e tests to improve stability. — thanks @MatissJanis
- [#3497](https://github.com/actualbudget/actual/pull/3497) Fix running `yarn vrt:docker` on windows with git bash — thanks @UnderKoen
- [#3498](https://github.com/actualbudget/actual/pull/3498) e2e: improve rules test stability. — thanks @MatissJanis
- [#3503](https://github.com/actualbudget/actual/pull/3503) e2e: improve onboarding test stability. — thanks @MatissJanis
- [#3512](https://github.com/actualbudget/actual/pull/3512) e2e: improve rules test stability. — thanks @MatissJanis
- [#3513](https://github.com/actualbudget/actual/pull/3513) e2e: improve settings test stability. — thanks @MatissJanis
- [#3514](https://github.com/actualbudget/actual/pull/3514) Add category goal info to the budget prewarm list for faster loading of indicator colors. — thanks @youngcw
- [#3521](https://github.com/actualbudget/actual/pull/3521) Cleanup: Set theme-color at App level instead of per page — thanks @joel-jeremy
- [#3523](https://github.com/actualbudget/actual/pull/3523) e2e stability: wait for data-theme to switch before taking a screenshot — thanks @joel-jeremy
- [#3525](https://github.com/actualbudget/actual/pull/3525) Expose underlying exception source when a module fails to load. — thanks @qedi-r
- [#3526](https://github.com/actualbudget/actual/pull/3526) Fix electron build workflow for ubuntu-latest — thanks @matt-fidd
- [#3530](https://github.com/actualbudget/actual/pull/3530) [e2e] Fix the flaky "navigates back to start page by clicking on "no server" in an empty budget file test" from onboarding.test.js — thanks @joel-jeremy

### Actual Server

#### Enhancements

- [#384](https://github.com/actualbudget/actual-server/pull/384) Sync multiple accounts in a single SimpleFIN API call. — thanks @psybers
- [#449](https://github.com/actualbudget/actual-server/pull/449) Add "Banco ActivoBank" (PT) to list of banks with limited history — thanks @mtrocadomoreira
- [#452](https://github.com/actualbudget/actual-server/pull/452) added REVOLUT_REVOLT21 & VUB_BANKA_SUBASKBX to banks with limited history — thanks @molnart
- [#454](https://github.com/actualbudget/actual-server/pull/454) Add integration of Rheinhessen Sparkasse (`SPK_WORMS_ALZEY_RIED_MALADE51WOR`) to the GoCardless app — thanks @DirgoSalga
- [#455](https://github.com/actualbudget/actual-server/pull/455) Add support for `ABANCA_CAGLPTPL` payee name — thanks @matt-fidd
- [#459](https://github.com/actualbudget/actual-server/pull/459) Add support for Bizum transactions in Revolut — thanks @hostyn

#### Bugfix

- [#445](https://github.com/actualbudget/actual-server/pull/445) Fix BancSabadell payee name based on the transaction amount — thanks @davidmartos96
- [#448](https://github.com/actualbudget/actual-server/pull/448) Fix pending purchases amount sign and payee name for National Bank of Greece import — thanks @mezger6
- [#451](https://github.com/actualbudget/actual-server/pull/451) Fix wrong payeeName used for CBC_CREGBEBB — thanks @MMichotte

#### Maintenance

- [#465](https://github.com/actualbudget/actual-server/pull/465) Fix typo in GoCardless Error type — thanks @matt-fidd
- [#471](https://github.com/actualbudget/actual-server/pull/471) Update feature request link in github issues. — thanks @MatissJanis

## 24.9.0

Release date: 2024-09-03

The release has the following notable improvements:

- mobile: long-press transactions to reveal more actions
- transactions table: show imported payee on hover of payee column
- filtering: ability to filter by "has tags" conditions
- budgets: highlight current month
- imports: ability to skip heading lines
- experimental: custom report homepage (dashboards)

### Actual

#### Features

- [#2892](https://github.com/actualbudget/actual/pull/2892) Long press transactions in mobile account view to reveal action bar with more actions. — thanks @joel-jeremy
- [#3231](https://github.com/actualbudget/actual/pull/3231) Customizable dashboard for reports page - drag-able and resizable widgets. — thanks @MatissJanis
- [#3234](https://github.com/actualbudget/actual/pull/3234) Added an optional configuration value to skip one or more heading lines (added by some banks, like ING) during the CSV transactions import. — thanks @Horizon0156
- [#3271](https://github.com/actualbudget/actual/pull/3271) Update README to add Weblate project, a crowdsourced translation tool. — thanks @julianwachholz

#### Enhancements

- [#2923](https://github.com/actualbudget/actual/pull/2923) Show split transactions in schedule previews. — thanks @jfdoming
- [#3018](https://github.com/actualbudget/actual/pull/3018) Add imported payee tooltip to transaction tables — thanks @matt-fidd
- [#3036](https://github.com/actualbudget/actual/pull/3036) Introduce i18n framework to prepare for translations. — thanks @julianwachholz
- [#3111](https://github.com/actualbudget/actual/pull/3111) Highlight current month in budgets. — thanks @psybers
- [#3122](https://github.com/actualbudget/actual/pull/3122) Shorten hidden category names imported from YNAB4. — thanks @alcroito
- [#3140](https://github.com/actualbudget/actual/pull/3140) Add `reset-hold` and `hold-for-next-month` methods to the API — thanks @rodriguestiago0
- [#3181](https://github.com/actualbudget/actual/pull/3181) Update option name of experimental Monthly Spending Report — thanks @TimQuelch
- [#3188](https://github.com/actualbudget/actual/pull/3188) Filter by account when linking schedules and add shortcut "S" to link schedule. — thanks @psybers
- [#3203](https://github.com/actualbudget/actual/pull/3203) Identify Payee and Notes fields by name if they exist in CSV import — thanks @spalmurray
- [#3215](https://github.com/actualbudget/actual/pull/3215) Add rule actions to prepend/append to transaction notes. — thanks @psybers
- [#3246](https://github.com/actualbudget/actual/pull/3246) Allow escaping tags with double ##. — thanks @psybers
- [#3270](https://github.com/actualbudget/actual/pull/3270) Support translations in desktop-client/components/filters. — thanks @psybers
- [#3275](https://github.com/actualbudget/actual/pull/3275) Support translations in desktop-client/components/autocomplete. — thanks @psybers
- [#3280](https://github.com/actualbudget/actual/pull/3280) Support translations in desktop-client/components/budget/report. — thanks @psybers
- [#3283](https://github.com/actualbudget/actual/pull/3283) Added feedback links besides the experimental feature flags. — thanks @MatissJanis
- [#3284](https://github.com/actualbudget/actual/pull/3284) Dashboards: ability to rename all the widgets. — thanks @Matissjanis
- [#3290](https://github.com/actualbudget/actual/pull/3290) Add new 'has tag(s)' filter to filter note tags. — thanks @lelemm
- [#3299](https://github.com/actualbudget/actual/pull/3299) Support translations in desktop-client/components/reports/graphs. — thanks @psybers
- [#3302](https://github.com/actualbudget/actual/pull/3302) Support translations in desktop-client/components/sidebar. — thanks @psybers

#### Bugfix

- [#2970](https://github.com/actualbudget/actual/pull/2970) Fix false positives for duplicate filters error when saving a new filter. — thanks @scivarolo
- [#2974](https://github.com/actualbudget/actual/pull/2974) Fix: Automatically focus inputs, or the primary button, in modals. — thanks @psybers
- [#2991](https://github.com/actualbudget/actual/pull/2991) Prevent transaction deduplication for imported transactions — thanks @ttlgeek, @strazto, & @pmoon00
- [#3044](https://github.com/actualbudget/actual/pull/3044) Fix decimal comma parsing for OFX files — thanks @youngcw & @wdpk
- [#3115](https://github.com/actualbudget/actual/pull/3115) Hide the target category from the cover overspending category list — thanks @matt-fidd
- [#3205](https://github.com/actualbudget/actual/pull/3205) Fix typo in error message — thanks @matt-fidd
- [#3206](https://github.com/actualbudget/actual/pull/3206) Fix mobile account status indicators cutting off. — thanks @psybers
- [#3209](https://github.com/actualbudget/actual/pull/3209) Adjusting UI so that spending report works on mobile. — thanks @carkom
- [#3212](https://github.com/actualbudget/actual/pull/3212) Fix GoCardless "Linking back account" integration in Desktop app. — thanks @MikesGlitch
- [#3220](https://github.com/actualbudget/actual/pull/3220) Fix electron builds throwing "We had an unknown problem opening file" — thanks @MikesGlitch
- [#3232](https://github.com/actualbudget/actual/pull/3232) Fix import transaction issue introduced by strict id checking feature — thanks @pmoon00
- [#3237](https://github.com/actualbudget/actual/pull/3237) Fix crash when visiting later months — thanks @jfdoming
- [#3239](https://github.com/actualbudget/actual/pull/3239) Fix transfer category in temporary transactions — thanks @jfdoming
- [#3241](https://github.com/actualbudget/actual/pull/3241) Fixed category appearing in last slot when you drag it to the second-to-last slot — thanks @JL102
- [#3242](https://github.com/actualbudget/actual/pull/3242) Fixed translation keys being shown verbatim without interpolation — thanks @julianwachholz
- [#3250](https://github.com/actualbudget/actual/pull/3250) Fix Export on Mac desktop app — thanks @MikesGlitch
- [#3251](https://github.com/actualbudget/actual/pull/3251) Fix issue with importing transactions failing on new accounts (issue #3211). — thanks @eireksten
- [#3257](https://github.com/actualbudget/actual/pull/3257) Fix regression in button color for spending graph. — thanks @carkom
- [#3258](https://github.com/actualbudget/actual/pull/3258) Show category for on-to-off-budget transfers — thanks @jfdoming
- [#3278](https://github.com/actualbudget/actual/pull/3278) Filter fix when alternating all `<->` any — thanks @lelemm
- [#3287](https://github.com/actualbudget/actual/pull/3287) Apply regular expression conditions to imported transactions. — thanks @psybers & @jameshurst
- [#3295](https://github.com/actualbudget/actual/pull/3295) Fix incorrect month on spending card — thanks @Crazypkr1099
- [#3318](https://github.com/actualbudget/actual/pull/3318) Fix display of deleted payees in suggested payee list — thanks @qedi-r
- [#3323](https://github.com/actualbudget/actual/pull/3323) Dashboards: add back spending report if dashboards are not enabled — thanks @MatissJanis
- [#3324](https://github.com/actualbudget/actual/pull/3324) Fix "s" hotkey breaking in transaction table. — thanks @MatissJanis
- [#3333](https://github.com/actualbudget/actual/pull/3333) Fix toggleSpentColumn being called on every render on mobile — thanks @tim-smart
- [#3337](https://github.com/actualbudget/actual/pull/3337) Fix schedules modal closing when selecting transactions to link. — thanks @MatissJanis
- [#3338](https://github.com/actualbudget/actual/pull/3338) Fix reconciliation closing on `enter` click. — thanks @MatissJanis
- [#3340](https://github.com/actualbudget/actual/pull/3340) Fix long payee names overflowing in transaction table. — thanks @MatissJanis
- [#3342](https://github.com/actualbudget/actual/pull/3342) Prevent tooltips showing on budget notes when using touch devices — thanks @MikesGlitch

#### Maintenance

- [#2984](https://github.com/actualbudget/actual/pull/2984) Use new react-aria-components based Button on sidebar, notifications, transactions, recurring schedule picker, etc. — thanks @joel-jeremy
- [#3093](https://github.com/actualbudget/actual/pull/3093) Support type-checking on spreadsheet fields (part 1) — thanks @jfdoming
- [#3095](https://github.com/actualbudget/actual/pull/3095) Support type-checking on spreadsheet fields (part 2) — thanks @jfdoming
- [#3097](https://github.com/actualbudget/actual/pull/3097) Support type-checking on spreadsheet fields (part 3) — thanks @jfdoming
- [#3114](https://github.com/actualbudget/actual/pull/3114) Disable typography linter in tests — thanks @jfdoming
- [#3156](https://github.com/actualbudget/actual/pull/3156) Use new react-aria-components based Button on desktop and mobile budget pages. — thanks @joel-jeremy
- [#3159](https://github.com/actualbudget/actual/pull/3159) Use new react-aria-components based Button on reports page. — thanks @joel-jeremy
- [#3166](https://github.com/actualbudget/actual/pull/3166) Tweaking the UI of spending report to make it more consistent with other reports. — thanks @carkom
- [#3178](https://github.com/actualbudget/actual/pull/3178) Custom reports: unify `selectedCategories` and `conditions` data source. — thanks @MatissJanis
- [#3180](https://github.com/actualbudget/actual/pull/3180) TypeScript: make category and rule entities stricter. — thanks @MatissJanis
- [#3183](https://github.com/actualbudget/actual/pull/3183) Add unit tests for the existing goal template types. — thanks @ACWalker
- [#3185](https://github.com/actualbudget/actual/pull/3185) Package Electron app as Appx for use in the Windows Store. — thanks @MikesGlitch
- [#3186](https://github.com/actualbudget/actual/pull/3186) Improve VRT test stability. — thanks @MatissJanis
- [#3198](https://github.com/actualbudget/actual/pull/3198) Reports: improve `useReports` data fetching hook to return the loading state. — thanks @MatissJanis
- [#3200](https://github.com/actualbudget/actual/pull/3200) Reports: add `showTooltip` prop for controlling tooltip visibility. — thanks @MatissJanis
- [#3219](https://github.com/actualbudget/actual/pull/3219) Making Server logs visible in devtools on Electron — thanks @MikesGlitch
- [#3221](https://github.com/actualbudget/actual/pull/3221) Extract, refactor and test note handling logic from `goaltemplates.ts` file. — thanks @ACWalker
- [#3236](https://github.com/actualbudget/actual/pull/3236) Separate `LocalPrefs` interface out into `LocalPrefs` (eventually using local storage), `SyncedPrefs` (eventually using the cross-device database) and `MetadataPrefs` (eventually using the `metadata.json` file). — thanks @Matissjanis
- [#3238](https://github.com/actualbudget/actual/pull/3238) Remove some `any` types from the API — thanks @jfdoming
- [#3262](https://github.com/actualbudget/actual/pull/3262) Cleanup `iterableTopologicalSort` feature flag. — thanks @Matissjanis
- [#3279](https://github.com/actualbudget/actual/pull/3279) Optimise GoCardless sync to reduce API usage by removing balance information when unneeded — thanks @matt-fidd
- [#3285](https://github.com/actualbudget/actual/pull/3285) TypeScript: migrate report cards to TS. — thanks @Matissjanis
- [#3289](https://github.com/actualbudget/actual/pull/3289) Upgrade `TypeScript`, `eslint` and `prettier`. — thanks @MatissJanis
- [#3296](https://github.com/actualbudget/actual/pull/3296) Better debug logs for bank sync errors. — thanks @psybers
- [#3300](https://github.com/actualbudget/actual/pull/3300) Sign the Mac desktop app to resolve damaged file errors — thanks @MikesGlitch
- [#3308](https://github.com/actualbudget/actual/pull/3308) Support servers with self signed certificates in the Desktop app — thanks @MikesGlitch

### Actual Server

#### Enhancements

- [#358](https://github.com/actualbudget/actual-server/pull/358) Add GoCardless support for Berliner Sparkasse (Germany) — thanks @Peccadilloz
- [#418](https://github.com/actualbudget/actual-server/pull/418) Add SANTANDER_BSCHESMM to banks with limited history — thanks @sarfios20 & @DanielHaggstrom
- [#441](https://github.com/actualbudget/actual-server/pull/441) Added Nordea Personal DK (NORDEA_NDEADKKK) to BANKS_WITH_LIMITED_HISTORY — thanks @hsk-dk

#### Bugfix

- [#409](https://github.com/actualbudget/actual-server/pull/409) Fix crash when SimpleFIN JSON data is bad. — thanks @psybers & @iffy
- [#410](https://github.com/actualbudget/actual-server/pull/410) Stop server crashing when SimpleFIN is down. — thanks @psybers
- [#412](https://github.com/actualbudget/actual-server/pull/412) Show better error if SimpleFIN account cant be found. — thanks @psybers
- [#413](https://github.com/actualbudget/actual-server/pull/413) Return early from SimpleFIN /transactions if the account needs attention — thanks @jpetso
- [#427](https://github.com/actualbudget/actual-server/pull/427) Fix payee name selection based on the transaction amount — thanks @matt-fidd
- [#428](https://github.com/actualbudget/actual-server/pull/428) Fallback creditorName to remittanceInformationUnstructured in BANKINTER_BKBKESMM — thanks @hostyn
- [#429](https://github.com/actualbudget/actual-server/pull/429) Prevent account fallback if name is defined in formatPayeeName — thanks @hostyn
- [#439](https://github.com/actualbudget/actual-server/pull/439) Fix GoCardless error handling — thanks @matt-fidd
- [#442](https://github.com/actualbudget/actual-server/pull/442) Fix wrong payeeName used for KBC_KREDBEBB — thanks @ArnaudWeyts

#### Maintenance

- [#421](https://github.com/actualbudget/actual-server/pull/421) Improve testing utils and add delete-user-file test — thanks @tcrasset
- [#422](https://github.com/actualbudget/actual-server/pull/422) Refactor user validation into middleware — thanks @tcrasset
- [#423](https://github.com/actualbudget/actual-server/pull/423) Add integration tests for the /sync endpoint — thanks @tcrasset
- [#425](https://github.com/actualbudget/actual-server/pull/425) Add integration tests for remaining app-sync.js endpoints — thanks @tcrasset
- [#430](https://github.com/actualbudget/actual-server/pull/430) CI workflow for pinging PRs that have been in the "WIP" state for a week without an update. — thanks @MatissJanis & @matt-fidd
- [#434](https://github.com/actualbudget/actual-server/pull/434) Add logging middleware — thanks @tcrasset
- [#435](https://github.com/actualbudget/actual-server/pull/435) Optimise GoCardless sync to reduce API usage by removing accountMetadata call — thanks @matt-fidd
- [#436](https://github.com/actualbudget/actual-server/pull/436) Optimise GoCardless sync to reduce API usage by removing balance information — thanks @matt-fidd

## 24.8.0

Release date: 2024-08-03

The release has the following notable improvements:

- ability to favorite payees
- most used and favorite payees appear at the top of the payee autocomplete results
- resizable side navigation
- experimental goal templates: long term goal template support
- experimental spending report: adding last month as an option for the primary graph

### Actual

#### Features

- [#2930](https://github.com/actualbudget/actual/pull/2930) Add getAccountBalance() API. — thanks @psybers
- [#2993](https://github.com/actualbudget/actual/pull/2993) Adds ability to resize sidebar. — thanks @YusefOuda
- [#3033](https://github.com/actualbudget/actual/pull/3033) Add help modal for keyboard shortcuts. — thanks @psybers

#### Enhancements

- [#2717](https://github.com/actualbudget/actual/pull/2717) Explicitly ask when reconciling transactions on manual import — thanks @Wizmaster
- [#2814](https://github.com/actualbudget/actual/pull/2814) Shows favourite and up to the top 5 most frequently used payees in the payee dropdown menu in a section at the top. — thanks @qedi-r
- [#2834](https://github.com/actualbudget/actual/pull/2834) Reapply rules to split transactions when the parent changes — thanks @jfdoming
- [#2928](https://github.com/actualbudget/actual/pull/2928) API: add getBudgets() method to list all local/remote budgets. — thanks @psybers
- [#2980](https://github.com/actualbudget/actual/pull/2980) Add PWA shortcut actions — thanks @julianwachholz
- [#2982](https://github.com/actualbudget/actual/pull/2982) Add apostrophe-dot (Swiss) number format — thanks @julianwachholz
- [#3012](https://github.com/actualbudget/actual/pull/3012) Add long term goal type template — thanks @youngcw
- [#3017](https://github.com/actualbudget/actual/pull/3017) Moved budget type toggle to the settings page — thanks @MatissJanis
- [#3022](https://github.com/actualbudget/actual/pull/3022) Expose bank sync account data ('account_id' and 'official_name') in AQL. — thanks @psybers
- [#3028](https://github.com/actualbudget/actual/pull/3028) Add `mergePayees` method to the API — thanks @matt-fidd
- [#3029](https://github.com/actualbudget/actual/pull/3029) Perform bank sync in same order as accounts shown in sidebar. — thanks @psybers
- [#3032](https://github.com/actualbudget/actual/pull/3032) Dim hidden income category rows. — thanks @psybers
- [#3045](https://github.com/actualbudget/actual/pull/3045) Enhanced Autocomplete sorting, Payees tab filter, and Schedules tab filter for languages with accents / diacritics. — thanks @nullscope
- [#3049](https://github.com/actualbudget/actual/pull/3049) Include more information in payee of split parent — thanks @jfdoming
- [#3056](https://github.com/actualbudget/actual/pull/3056) Add payee auto capitalization when creating on mobile — thanks @JukeboxRhino
- [#3061](https://github.com/actualbudget/actual/pull/3061) Add additional keyboard hotkeys. — thanks @psybers
- [#3100](https://github.com/actualbudget/actual/pull/3100) Added Keyboard Shortcuts Reference to the Electron Help menu — thanks @MikesGlitch
- [#3112](https://github.com/actualbudget/actual/pull/3112) Add a save button to Spending report so you can keep filter settings between sessions — thanks @carkom
- [#3117](https://github.com/actualbudget/actual/pull/3117) Adding a "+1" to custom reports to indicate that the current month toggle is on. — thanks @carkom
- [#3123](https://github.com/actualbudget/actual/pull/3123) Add a goal information tooltip to the balance on the budget table — thanks @matt-fidd
- [#3132](https://github.com/actualbudget/actual/pull/3132) In spending report - adding last month as an option for the primary graph — thanks @carkom

#### Bugfix

- [#2818](https://github.com/actualbudget/actual/pull/2818) Fix Net Worth amounts being clipped when over 5 characters — thanks @sreetamdas
- [#2832](https://github.com/actualbudget/actual/pull/2832) Fix number format preference not being used for graphs — thanks @sreetamdas
- [#2898](https://github.com/actualbudget/actual/pull/2898) Bank sync: fix account with new transactions highlight disappearing if multiple consecutive accounts are synced. — thanks @MatissJanis
- [#2903](https://github.com/actualbudget/actual/pull/2903) Use Unicode-aware database queries for filtering and searching. — thanks @dymanoid
- [#2924](https://github.com/actualbudget/actual/pull/2924) Disable interactivity on preview status icons — thanks @jfdoming
- [#2943](https://github.com/actualbudget/actual/pull/2943) Fix the carryover arrow display for mobile and desktop views. — thanks @dymanoid
- [#2956](https://github.com/actualbudget/actual/pull/2956) Fix: Warning modal was not showing a second time. — thanks @psybers
- [#2960](https://github.com/actualbudget/actual/pull/2960) Fix time display of backup on Electrons "Load Backup" modal — thanks @MikesGlitch
- [#2968](https://github.com/actualbudget/actual/pull/2968) Fix: editing transactions on mobile not going back. — thanks @psybers
- [#2973](https://github.com/actualbudget/actual/pull/2973) Fix exporting split transactions to CSV by including top-line transactions and noting the split. — thanks @wdpk
- [#2981](https://github.com/actualbudget/actual/pull/2981) Fix number parsing with and remove unsupported "space-dot" format — thanks @julianwachholz
- [#2983](https://github.com/actualbudget/actual/pull/2983) Removed broken update functionality and "About" screen for Electron app — thanks @MikesGlitch
- [#2990](https://github.com/actualbudget/actual/pull/2990) Assign schedule to both transactions if schedule is a transfer — thanks @joel-jeremy
- [#3001](https://github.com/actualbudget/actual/pull/3001) Moves "Rename" to first item in Category + Category Group menus. Adds debounce to sidebar animation. — thanks @YusefOuda
- [#3007](https://github.com/actualbudget/actual/pull/3007) Fix alignment of reports — thanks @JukeboxRhino
- [#3008](https://github.com/actualbudget/actual/pull/3008) Fix cover modal title. — thanks @joel-jeremy
- [#3009](https://github.com/actualbudget/actual/pull/3009) Fix datepicker closing when trying to edit a date filter — thanks @MatissJanis
- [#3011](https://github.com/actualbudget/actual/pull/3011) Fix apply template resetting the goals on already set categories — thanks @youngcw
- [#3019](https://github.com/actualbudget/actual/pull/3019) Fix payee creation for long names on narrow screens — thanks @JukeboxRhino
- [#3037](https://github.com/actualbudget/actual/pull/3037) Fix the position of the separator in the operator menu when editing a rule — thanks @ctozlowski
- [#3046](https://github.com/actualbudget/actual/pull/3046) Fixes the alignment of notifications in mobile view — thanks @YusefOuda
- [#3062](https://github.com/actualbudget/actual/pull/3062) Increase the font-weight of the mobile category label to match the value totals — thanks @JukeboxRhino
- [#3073](https://github.com/actualbudget/actual/pull/3073) Fix rules in mobile transaction entry — thanks @joel-jeremy
- [#3080](https://github.com/actualbudget/actual/pull/3080) Update running balances width to display large numbers. — thanks @psybers
- [#3082](https://github.com/actualbudget/actual/pull/3082) Fix running balances thick header. — thanks @psybers
- [#3084](https://github.com/actualbudget/actual/pull/3084) Fix "?" crashing on budget selection page. — thanks @psybers
- [#3086](https://github.com/actualbudget/actual/pull/3086) Fix crash on CAMT.053 imports with missing ValDt — thanks @simonschmidt
- [#3092](https://github.com/actualbudget/actual/pull/3092) Correctly dismiss pop-over when using the copy last month's budget feature — thanks @sleepyfran
- [#3113](https://github.com/actualbudget/actual/pull/3113) Updated Fly.io link in README to point to correct section of documentation. — thanks @reecerunnells
- [#3127](https://github.com/actualbudget/actual/pull/3127) Fix issue with schema in updateReports function that was using insert instead of update — thanks @carkom
- [#3131](https://github.com/actualbudget/actual/pull/3131) Fix menus auto closed when clicked element on top of the menu — thanks @joel-jeremy
- [#3133](https://github.com/actualbudget/actual/pull/3133) Fix the Data Dir Location picker not showing on the Settings page when running in Electron. — thanks @MikesGlitch
- [#3135](https://github.com/actualbudget/actual/pull/3135) Fixes spending card that doesn't show the correct difference number. — thanks @carkom
- [#3142](https://github.com/actualbudget/actual/pull/3142) Add missing `:hover` cursor to the new `Button` component. — thanks @MatissJanis
- [#3143](https://github.com/actualbudget/actual/pull/3143) Add missing underline to links. — thanks @MatissJanis
- [#3146](https://github.com/actualbudget/actual/pull/3146) Fix Button2 isDisabled prop. — thanks @joel-jeremy
- [#3147](https://github.com/actualbudget/actual/pull/3147) Add backdrop for Modal2 component. — thanks @joel-jeremy
- [#3149](https://github.com/actualbudget/actual/pull/3149) Fix missing error handling in rules modal. — thanks @MatissJanis
- [#3151](https://github.com/actualbudget/actual/pull/3151) Fix plain-text SimpleFin link in error message. — thanks @MatissJanis
- [#3153](https://github.com/actualbudget/actual/pull/3153) Fix the "Enter" shortcut not saving on "Cover Overspending" popup — thanks @MikesGlitch
- [#3158](https://github.com/actualbudget/actual/pull/3158) Fix local playwright html reporter config. — thanks @joel-jeremy
- [#3160](https://github.com/actualbudget/actual/pull/3160) Remove focus outline from modals. — thanks @MatissJanis
- [#3161](https://github.com/actualbudget/actual/pull/3161) Allow modal content to be vertically scrollable. — thanks @MatissJanis & @MikesGlitch
- [#3168](https://github.com/actualbudget/actual/pull/3168) Fix input fields overflowing while adding split transactions — thanks @wnklmnn
- [#3169](https://github.com/actualbudget/actual/pull/3169) Fix budget type toggle not working the first time — thanks @YusefOuda

#### Maintenance

- [#2721](https://github.com/actualbudget/actual/pull/2721) Move bank sync payee name normalization from actual to actual-server — thanks @matt-fidd
- [#2828](https://github.com/actualbudget/actual/pull/2828) Migrating native `Tooltip` component to react-aria Tooltip/Popover (vol.10) — thanks @MatissJanis
- [#2880](https://github.com/actualbudget/actual/pull/2880) Refactoring desktop-electron package to use typescript — thanks @MikesGlitch
- [#2904](https://github.com/actualbudget/actual/pull/2904) Use react-aria-components's Button as base of the builtin Button component. — thanks @joel-jeremy
- [#2905](https://github.com/actualbudget/actual/pull/2905) Refactor `Select` component to stop using `@reach/listbox` dependency. — thanks @MatissJanis
- [#2913](https://github.com/actualbudget/actual/pull/2913) Use new react-aria-components based Button on settings and rules page. — thanks @joel-jeremy
- [#2914](https://github.com/actualbudget/actual/pull/2914) Use new react-aria-components based Button on accounts and payees page. — thanks @joel-jeremy
- [#2916](https://github.com/actualbudget/actual/pull/2916) Use new react-aria-components based Button on management components. — thanks @joel-jeremy
- [#2918](https://github.com/actualbudget/actual/pull/2918) Use new react-aria-components based Button on modals. — thanks @joel-jeremy
- [#2942](https://github.com/actualbudget/actual/pull/2942) Remove the broken Trafico pull request review triggers. — thanks @twk3
- [#2946](https://github.com/actualbudget/actual/pull/2946) Port finance modals to react-aria-components Modal. — thanks @joel-jeremy
- [#2978](https://github.com/actualbudget/actual/pull/2978) Update Electron menu to use typescript — thanks @MikesGlitch
- [#2995](https://github.com/actualbudget/actual/pull/2995) Update Electron server file to use typescript — thanks @MikesGlitch
- [#3000](https://github.com/actualbudget/actual/pull/3000) Cleanup desktop app filenames to prep for download page — thanks @youngcw
- [#3014](https://github.com/actualbudget/actual/pull/3014) Remove unused files from Electron app — thanks @MikesGlitch
- [#3015](https://github.com/actualbudget/actual/pull/3015) Improve Electron Mac build to target "Universal" for better performance on Apple Silicon — thanks @MikesGlitch
- [#3023](https://github.com/actualbudget/actual/pull/3023) Remove Trafico workflow in favour of our new GitHub bot — thanks @twk3
- [#3026](https://github.com/actualbudget/actual/pull/3026) Migrate BudgetList to Typescript — thanks @tcrasset
- [#3027](https://github.com/actualbudget/actual/pull/3027) Updated Electron window-state file to use typescript — thanks @MikesGlitch
- [#3058](https://github.com/actualbudget/actual/pull/3058) Add pre-commit hook for improved dev-x. — thanks @MatissJanis
- [#3066](https://github.com/actualbudget/actual/pull/3066) Updated security.js and preload.js to Typescript and fixed Theme not setting correctly when set via dev console — thanks @MikesGlitch
- [#3101](https://github.com/actualbudget/actual/pull/3101) Update README with starting fresh and migration guides. — thanks @joel-jeremy
- [#3104](https://github.com/actualbudget/actual/pull/3104) Delete unused user preferences. — thanks @MatissJanis
- [#3105](https://github.com/actualbudget/actual/pull/3105) Upgrade yarn to v4.3.1 — thanks @MatissJanis
- [#3106](https://github.com/actualbudget/actual/pull/3106) Add repository activity image to README and update some information in the README — thanks @MatissJanis
- [#3107](https://github.com/actualbudget/actual/pull/3107) CI workflow for pinging PRs that have been in the "WIP" state for a week without an update. — thanks @MatissJanis
- [#3144](https://github.com/actualbudget/actual/pull/3144) Unit tests: improve the reliability of unique ids. — thanks @MatissJanis

### Actual Server

#### Enhancements

- [#389](https://github.com/actualbudget/actual-server/pull/389) Add Fortuneo GoCardless Integration — thanks @tcrasset
- [#396](https://github.com/actualbudget/actual-server/pull/396) Add easybank GoCardless Integration — thanks @neuos
- [#401](https://github.com/actualbudget/actual-server/pull/401) Added GoCardless Integration for ING (Romania) — thanks @spideraxal

#### Bugfix

- [#385](https://github.com/actualbudget/actual-server/pull/385) Update URL to log into SimpleFIN. — thanks @psybers & @iffy
- [#388](https://github.com/actualbudget/actual-server/pull/388) Remove obsolete "version" from docker compose statement to prevent WARN message to end user. — thanks @wdpk
- [#391](https://github.com/actualbudget/actual-server/pull/391) Add SEB Card Accounts to bank adapter to flip payment and deposit when importing — thanks @craigmdennis
- [#397](https://github.com/actualbudget/actual-server/pull/397) Fix SimpleFIN blank payee introduced in #353 — thanks @duplaja
- [#405](https://github.com/actualbudget/actual-server/pull/405) Modified GoCardless Integration for ING (Romania) so that the `notes` field will be updated once a transaction gets booked. — thanks @spideraxal
- [#406](https://github.com/actualbudget/actual-server/pull/406) Fix date calculation in Nationwide bank handler — thanks @matt-fidd
- [#407](https://github.com/actualbudget/actual-server/pull/407) Fix mBank Retail (Poland) Integration issue. Changed accessValidForDays from 180 to 179. — thanks @vrozaksen

#### Maintenance

- [#353](https://github.com/actualbudget/actual-server/pull/353) Move bank sync payee name normalization from actual to actual-server — thanks @matt-fidd
- [#386](https://github.com/actualbudget/actual-server/pull/386) Prettify GoCardless Integration documentation — thanks @tcrasset
- [#390](https://github.com/actualbudget/actual-server/pull/390) Remove the Trafico GitHub workflow — thanks @twk3
- [#400](https://github.com/actualbudget/actual-server/pull/400) Fix `verify` script which runs `yarn lint` and `yarn types` — thanks @djm2k
- [#402](https://github.com/actualbudget/actual-server/pull/402) Obfuscate password when login the login header — thanks @rodriguestiago0
- [#403](https://github.com/actualbudget/actual-server/pull/403) Upgrade yarn to v4.3.1 — thanks @MatissJanis

## 24.7.0

Release date: 2024-07-02

The release has the following notable improvements:

- Custom reports are officially released
- Splits in rules are officially released
- Tags support for transactions (use `#tags` in notes)
- Transactions: allow merging/un-merging multiple transactions
- Show account notes in sidebar (on hover)

### Actual

#### Features

- [#2554](https://github.com/actualbudget/actual/pull/2554) Removing custom reports from feature flag "experimental" state. — thanks @carkom
- [#2670](https://github.com/actualbudget/actual/pull/2670) Format notes that starts with # as clickable tags. — thanks @joel-jeremy
- [#2789](https://github.com/actualbudget/actual/pull/2789) Release 'Splits in rules' feature — thanks @jfdoming
- [#2805](https://github.com/actualbudget/actual/pull/2805) Make multiple transactions as a split transaction or separate a split transaction into multiple individual ones. — thanks @joel-jeremy
- [#2806](https://github.com/actualbudget/actual/pull/2806) Add Year Spending Comparison Feature — thanks @Crazypkr1099

#### Enhancements

- [#2566](https://github.com/actualbudget/actual/pull/2566) Use `AmountInput` on rules page to get formatting/sign toggle button — thanks @jfdoming
- [#2642](https://github.com/actualbudget/actual/pull/2642) Mobile budget page revamp. — thanks @joel-jeremy
- [#2684](https://github.com/actualbudget/actual/pull/2684) Option to add/remove current interval to "live" ranges — thanks @carkom
- [#2796](https://github.com/actualbudget/actual/pull/2796) Show account notes in tooltip on sidebar. — thanks @psybers
- [#2821](https://github.com/actualbudget/actual/pull/2821) Auto create two child transactions on mobile instead of one when splitting a transactions. — thanks @joel-jeremy
- [#2831](https://github.com/actualbudget/actual/pull/2831) Add loading indicator on mobile transactions list. — thanks @joel-jeremy
- [#2837](https://github.com/actualbudget/actual/pull/2837) Use AmountInput on mobile balance transfer and hold buffer modals to allow auto insertion of decimals in their amounts. — thanks @joel-jeremy
- [#2842](https://github.com/actualbudget/actual/pull/2842) Enhanced autocomplete for languages with accents like Portuguese. Matches search queries regardless of accents. — thanks @lelemm
- [#2847](https://github.com/actualbudget/actual/pull/2847) Add underline to budgeting category — thanks @Crazypkr
- [#2850](https://github.com/actualbudget/actual/pull/2850) Cover over-budgeted action + make balance movement menus only appear on relevant conditions e.g. transfer to another category menu only when there is a leftover balance. — thanks @joel-jeremy
- [#2861](https://github.com/actualbudget/actual/pull/2861) Add autocomplete to include categories underneath the prioritized subcategory — thanks @Crazypkr
- [#2870](https://github.com/actualbudget/actual/pull/2870) Allow resetting SimpleFIN secrets and unify how bank sync secrets are reset. — thanks @psybers
- [#2871](https://github.com/actualbudget/actual/pull/2871) Custom reports - rework "net" numbers to work more intuitively and allow for greater customization — thanks @carkom
- [#2891](https://github.com/actualbudget/actual/pull/2891) Timeout SimpleFIN sync calls after 60 seconds. — thanks @psybers
- [#2896](https://github.com/actualbudget/actual/pull/2896) Respect the user-defined account sort order in all autocomplete lists. — thanks @dymanoid
- [#2899](https://github.com/actualbudget/actual/pull/2899) Bank Sync: update bank-sync button label to "Bank Sync" to improve discoverability for new users — thanks @MatissJanis

#### Bugfix

- [#2785](https://github.com/actualbudget/actual/pull/2785) Hardens "showActivity" elements of custom reports, switched to "inflow/outflow" filters. Fixes issue with weekly show activity clicks not filtering dates correctly. — thanks @carkom
- [#2790](https://github.com/actualbudget/actual/pull/2790) Fix CSV import not matching category is (nothing) rules — thanks @matt-fidd
- [#2799](https://github.com/actualbudget/actual/pull/2799) Fix amount parsing with 6-9 decimal places — thanks @sreetamdas
- [#2812](https://github.com/actualbudget/actual/pull/2812) Fix amounts over 1 million cutting off. — thanks @psybers
- [#2817](https://github.com/actualbudget/actual/pull/2817) Fixes nYNAB import issue where you couldn't import a category group called 'Income' — thanks @Marethyu1
- [#2825](https://github.com/actualbudget/actual/pull/2825) Enable compress to avoid minified scripts from throwing SyntaxError in safari16 — thanks @chinalichen
- [#2836](https://github.com/actualbudget/actual/pull/2836) Fix null bank_id for SimpleFIN caused when no org domain is sent. — thanks @duplaja
- [#2838](https://github.com/actualbudget/actual/pull/2838) Don't show account tooltips during VRT. — thanks @psybers
- [#2840](https://github.com/actualbudget/actual/pull/2840) Filters off budget items out of the spending report. — thanks @carkom
- [#2848](https://github.com/actualbudget/actual/pull/2848) Remove recursion from topological sort to prevent stack overflow — thanks @lelemm
- [#2862](https://github.com/actualbudget/actual/pull/2862) For Report Budget, income categories were incorrectly showing as negative when using 'Set budgets to 3 month average'. — thanks @lelemm
- [#2863](https://github.com/actualbudget/actual/pull/2863) Remove negative margins from `<ScheduleLink>` so it does not exceed container — thanks @aaimio
- [#2864](https://github.com/actualbudget/actual/pull/2864) Fix an issue where selected scheduled transactions did not have a correct background colour — thanks @aaimio
- [#2866](https://github.com/actualbudget/actual/pull/2866) Fix: Account names in side nav squashed — thanks @lelemm
- [#2867](https://github.com/actualbudget/actual/pull/2867) Fix: column titles incorrect when resizing window — thanks @lelemm
- [#2875](https://github.com/actualbudget/actual/pull/2875) Fix mobile budgeted and spent column auto sizing on smaller screens. — thanks @joel-jeremy
- [#2878](https://github.com/actualbudget/actual/pull/2878) Fixes a regression that broke the menus for the individual custom report cards. — thanks @carkom
- [#2881](https://github.com/actualbudget/actual/pull/2881) Fix console error due to ; in style paddingBottom. — thanks @Crazypkr1099
- [#2887](https://github.com/actualbudget/actual/pull/2887) Fix budget tooltip showing on hover if the panel is not collapsed (the tooltip should show only if panel is collapsed). — thanks @MatissJanis
- [#2890](https://github.com/actualbudget/actual/pull/2890) Revert scheduled transaction date filter causing weekly scheduled transactions stuck as Paid. — thanks @joel-jeremy
- [#2925](https://github.com/actualbudget/actual/pull/2925) Fixes "Export data" not saving the file in Electron app on Linux — thanks @MikesGlitch
- [#2927](https://github.com/actualbudget/actual/pull/2927) Fix wording of split rule. — thanks @psybers
- [#2929](https://github.com/actualbudget/actual/pull/2929) Fixes regex filtering on the desktop app — thanks @MikesGlitch
- [#2940](https://github.com/actualbudget/actual/pull/2940) Fix mobile budget coloring to show template colors — thanks @youngcw
- [#2941](https://github.com/actualbudget/actual/pull/2941) Fix: Transaction table constantly resizing — thanks @lelemm

#### Maintenance

- [#2771](https://github.com/actualbudget/actual/pull/2771) Migrating native `Tooltip` component to react-aria Tooltip/Popover (vol.6) — thanks @MatissJanis
- [#2822](https://github.com/actualbudget/actual/pull/2822) Migrating native `Tooltip` component to react-aria Tooltip/Popover (vol.8) — thanks @MatissJanis
- [#2826](https://github.com/actualbudget/actual/pull/2826) Migrating native `Tooltip` component to react-aria Tooltip/Popover (vol.9) — thanks @MatissJanis
- [#2853](https://github.com/actualbudget/actual/pull/2853) api: release 6.8.1 — thanks @MatissJanis
- [#2895](https://github.com/actualbudget/actual/pull/2895) Switch to using a Trafico GitHub action to restore review management. — thanks @twk3

### Actual Server

#### Enhancements

- [#359](https://github.com/actualbudget/actual-server/pull/359) Get creditorName and debtorName from remittanceInformationStructured for ABANCA_CAGLESMM — thanks @daca11
- [#360](https://github.com/actualbudget/actual-server/pull/360) Add bank handler for VIRGIN_NRNBGB22 (Virgin Money) for more accurate payees — thanks @matt-fidd
- [#372](https://github.com/actualbudget/actual-server/pull/372) Add bank handler for NATIONWIDE_NAIAGB21 (Nationwide) for more accurate dates and to fix duplicate transaction issues — thanks @matt-fidd
- [#375](https://github.com/actualbudget/actual-server/pull/375) Properly handle errors for SimpleFIN. — thanks @psybers

#### Bugfix

- [#370](https://github.com/actualbudget/actual-server/pull/370) Fix failing GoCardless syncs with a bnp-be-gebabebb account. — thanks @vojeroen

#### Maintenance

- [#362](https://github.com/actualbudget/actual-server/pull/362) Refactor GoCardless bank code to avoid duplication. — thanks @psybers
- [#366](https://github.com/actualbudget/actual-server/pull/366) Ignore coverage folder in the coverage report. — thanks @psybers
- [#367](https://github.com/actualbudget/actual-server/pull/367) Add GoCardless banks to the bank factory test suite. — thanks @psybers
- [#376](https://github.com/actualbudget/actual-server/pull/376) Add Github action for stale PRs. — thanks @MatissJanis
- [#378](https://github.com/actualbudget/actual-server/pull/378) Security: upgrade dependency tree to solve CVE-2023-42282. — thanks @MatissJanis
- [#380](https://github.com/actualbudget/actual-server/pull/380) Switch to using a Trafico GitHub action to restore review management. — thanks @twk3

## 24.6.0

Release date: 2024-06-03

The release has the following notable improvements:

- API: ability to run 3rd party bank-sync (GoCardless, SimpleFin) programmatically
- API: methods for working with rules
- Add option to authenticate with HTTP header - `X-ACTUAL-PASSWORD`
- Add option to import CAMT.053 based XML files
- (Experimental) monthly spending report - please report feedback [here](https://github.com/actualbudget/actual/issues/2820)

### Actual

#### Features

- [#2622](https://github.com/actualbudget/actual/pull/2622) Add a new monthly spending report to track MTD spending compared to previous months. — thanks @carkom
- [#2683](https://github.com/actualbudget/actual/pull/2683) API: ability to run 3rd party bank-sync (GoCardless, SimpleFin) programmatically using `@actual-app/api`. — thanks @MatissJanis
- [#2706](https://github.com/actualbudget/actual/pull/2706) Add option to import CAMT.053 based XML files — thanks @bfritscher

#### Enhancements

- [#2362](https://github.com/actualbudget/actual/pull/2362) Add option to authenticate with HTTP header `X-ACTUAL-PASSWORD` — thanks @joewashear007
- [#2507](https://github.com/actualbudget/actual/pull/2507) Quickly switch to another budget file from the mobile budget page. — thanks @joel-jeremy
- [#2568](https://github.com/actualbudget/actual/pull/2568) Add API for working with rules. — thanks @psybers
- [#2652](https://github.com/actualbudget/actual/pull/2652) Template only the relevant amount in a split-schedule category — thanks @jfdoming
- [#2664](https://github.com/actualbudget/actual/pull/2664) Add schedule name and date to mobile scheduled transaction modal. — thanks @joel-jeremy
- [#2672](https://github.com/actualbudget/actual/pull/2672) Comma and period decimal separator can both be used for number format not using those as thousand separator. — thanks @Wizmaster
- [#2677](https://github.com/actualbudget/actual/pull/2677) Fixing small visual issues with custom reports. — thanks @carkom
- [#2696](https://github.com/actualbudget/actual/pull/2696) Custom Reports - show transactions when table cell is clicked. — thanks @carkom
- [#2700](https://github.com/actualbudget/actual/pull/2700) Fetch cloud file and file info in parallel to speed downloads up — thanks @joel-jeremy
- [#2713](https://github.com/actualbudget/actual/pull/2713) Use budget name as export file name. — thanks @joel-jeremy
- [#2714](https://github.com/actualbudget/actual/pull/2714) revise modal margin — thanks @uniqueeest
- [#2719](https://github.com/actualbudget/actual/pull/2719) Alphabetize the filter list in the dropdown — thanks @dangrous
- [#2730](https://github.com/actualbudget/actual/pull/2730) Smoother budget load/download loading text — thanks @joel-jeremy
- [#2733](https://github.com/actualbudget/actual/pull/2733) Add page headers to various report pages + refactor Page component — thanks @joel-jeremy
- [#2746](https://github.com/actualbudget/actual/pull/2746) Auto insert decimals to mobile split transaction amounts. — thanks @joel-jeremy
- [#2753](https://github.com/actualbudget/actual/pull/2753) Require account in mobile transaction entry + confirm transaction delete. — thanks @joel-jeremy
- [#2786](https://github.com/actualbudget/actual/pull/2786) Match on `amount` when creating a rule from a transaction — thanks @jfdoming
- [#2795](https://github.com/actualbudget/actual/pull/2795) Sort accounts and show their balance in the bank sync modal. — thanks @psybers
- [#2797](https://github.com/actualbudget/actual/pull/2797) Make picking budget months easier to see. — thanks @psybers

#### Bugfix

- [#2643](https://github.com/actualbudget/actual/pull/2643) Fix amount filter to include both incoming and outgoing amounts. — thanks @mirdaki
- [#2648](https://github.com/actualbudget/actual/pull/2648) Don't update transaction date when importing manually — thanks @Wizmaster
- [#2698](https://github.com/actualbudget/actual/pull/2698) Fix API remote-server sync for budget files that are e2e encrypted. — thanks @MatissJanis
- [#2712](https://github.com/actualbudget/actual/pull/2712) Fix preview transactions not detecting schedule as paid when a child transaction is linked. — thanks @joel-jeremy
- [#2725](https://github.com/actualbudget/actual/pull/2725) Do not show loading indicator in net worth report if the budget file is empty — thanks @MatissJanis
- [#2745](https://github.com/actualbudget/actual/pull/2745) Fixes a NaN error in spending report. — thanks @carkom
- [#2754](https://github.com/actualbudget/actual/pull/2754) Do not remember last entered category in mobile transaction entry. — thanks @joel-jeremy
- [#2765](https://github.com/actualbudget/actual/pull/2765) Do not use underlines for emphasis. — thanks @psybers
- [#2768](https://github.com/actualbudget/actual/pull/2768) Creating a callback for the table totals to fix a bug that created duplicate columns while rendering. — thanks @carkom
- [#2769](https://github.com/actualbudget/actual/pull/2769) Updating date range element to catch any incorrectly formatted dates. Current state crashes app when dates are invalid. — thanks @carkom
- [#2773](https://github.com/actualbudget/actual/pull/2773) Fix notes icon changing size/position with long category or group names. — thanks @jpelgrom
- [#2774](https://github.com/actualbudget/actual/pull/2774) Move the rollover arrow into view. — thanks @Tigatok
- [#2775](https://github.com/actualbudget/actual/pull/2775) Adds income on left and expense on right always. Hide bar if value is 0. — thanks @Tigatok
- [#2777](https://github.com/actualbudget/actual/pull/2777) On the accounts page - filter balance only adds up transactions that are showing. If your filter has more than one page it won't be added to the balance unless you scroll to the bottom and reveal all transactions. This fixes that. — thanks @carkom
- [#2788](https://github.com/actualbudget/actual/pull/2788) Allow creating a new off-budget account in bank sync modal. — thanks @psybers
- [#2803](https://github.com/actualbudget/actual/pull/2803) Revert amount filter change — thanks @youngcw
- [#2809](https://github.com/actualbudget/actual/pull/2809) Fixes a crashing bug that happens when the current day of the month is greater than 28. — thanks @carkom

#### Maintenance

- [#2559](https://github.com/actualbudget/actual/pull/2559) API: Publish TypeScript types in the package. — thanks @turt2live
- [#2631](https://github.com/actualbudget/actual/pull/2631) Migrating native `Tooltip` component to react-aria Tooltip/Popover (vol.3) — thanks @MatissJanis
- [#2676](https://github.com/actualbudget/actual/pull/2676) Fix some type errors found by the API packaging — thanks @twk3
- [#2707](https://github.com/actualbudget/actual/pull/2707) Custom reports: convert final jsx files to typescript. — thanks @carkom
- [#2715](https://github.com/actualbudget/actual/pull/2715) Desktop: remove code signing for Mac version — thanks @MatissJanis
- [#2716](https://github.com/actualbudget/actual/pull/2716) Create types for the external versions of entities meant for the API` — thanks @twk3
- [#2724](https://github.com/actualbudget/actual/pull/2724) Migrating native `Tooltip` component to react-aria Tooltip/Popover (vol.4) — thanks @MatissJanis
- [#2726](https://github.com/actualbudget/actual/pull/2726) Making files in custom reports to comply with TS strict - stage #1. — thanks @carkom
- [#2727](https://github.com/actualbudget/actual/pull/2727) Making files in custom reports to comply with TS strict - stage #2 — thanks @carkom
- [#2728](https://github.com/actualbudget/actual/pull/2728) Making files in custom reports to comply with TS strict - stage #3. — thanks @carkom
- [#2729](https://github.com/actualbudget/actual/pull/2729) Change filters icon. This is for consistency throughout the app. — thanks @carkom
- [#2738](https://github.com/actualbudget/actual/pull/2738) Include crdt as a dependency in the API to include its types — thanks @twk3
- [#2750](https://github.com/actualbudget/actual/pull/2750) Add Github workflow to publish release to demo.actualbudget.org. — thanks @shall0pass
- [#2762](https://github.com/actualbudget/actual/pull/2762) Add run-vrt script to run VRT inside docker via yarn. — thanks @joel-jeremy
- [#2763](https://github.com/actualbudget/actual/pull/2763) Update Electron to the latest version (31.0.6) — thanks @MikesGlitch
- [#2766](https://github.com/actualbudget/actual/pull/2766) Migrating recurring schedule `Tooltip` component to react-aria Tooltip/Popover (vol.5) — thanks @MatissJanis
- [#2778](https://github.com/actualbudget/actual/pull/2778) Migrating native `Tooltip` component to react-aria Tooltip/Popover (vol.7) — thanks @MatissJanis

### Actual Server

#### Enhancements

- [#312](https://github.com/actualbudget/actual-server/pull/312) Add option to authenticate with HTTP header from Auth Proxy. — thanks @joewashear007
- [#346](https://github.com/actualbudget/actual-server/pull/346) Add GoCardless support for Sparkasse Karlsruhe (Germany) — thanks @Nebukadneza
- [#349](https://github.com/actualbudget/actual-server/pull/349) Ensure payee names don't contain transactional information when pulling in transactions from BNP bank with GoCardless. — thanks @vojeroen
- [#350](https://github.com/actualbudget/actual-server/pull/350) Extended bank adapter for SEB to support SEB_KORT_AB_NO_SKHSFI21 — thanks @jakoblover
- [#355](https://github.com/actualbudget/actual-server/pull/355) Add BANKS_WITH_LIMITED_HISTORY constant and Implement BANKINTER_BKBKESMM Bank Adapter — thanks @hostyn

#### Maintenance

- [#357](https://github.com/actualbudget/actual-server/pull/357) Update better-sqlite3 to 9.6.0 — thanks @MikesGlitch

## 24.5.0

Release date: 2024-05-03

The release has the following notable improvements:

- Ability to show/hide reconciled transactions
- Ability to prepend/append notes when bulk editing transactions
- Show remaining balance in the category autocomplete
- OFX, CSV import: ability to disable transaction de-duplication logic
- Mobile: account management functionality
- Mobile: clicking on category allows to see transactions list for the clicked category
- Desktop app release
- (Experimental) custom report improvements - please report your feedback [here](https://github.com/actualbudget/actual/issues/1918)

### Actual

Version: v24.5.0

#### Features

- [#2468](https://github.com/actualbudget/actual/pull/2468) Add options to prepend or append text to a transaction note using the bulk edit dialog. — thanks @shall0pass
- [#2531](https://github.com/actualbudget/actual/pull/2531) Drill down category transactions by clicking on spent amount in mobile budget page. — thanks @joel-jeremy
- [#2542](https://github.com/actualbudget/actual/pull/2542) Adding menu item to show/hide reconciled transactions in the account view. — thanks @davidkus
- [#2551](https://github.com/actualbudget/actual/pull/2551) Display category balances in category autocomplete. — thanks @joel-jeremy & @MatissJanis
- [#2560](https://github.com/actualbudget/actual/pull/2560) Show sync indicator in account header. — thanks @psybers
- [#2564](https://github.com/actualbudget/actual/pull/2564) Add options to disable reconciliation when importing OFX files. — thanks @keriati
- [#2585](https://github.com/actualbudget/actual/pull/2585) Add checkbox to disable reconciliation when importing CSV files. — thanks @keriati
- [#2610](https://github.com/actualbudget/actual/pull/2610) Add month notes and budget/template action menus for mobile. — thanks @joel-jeremy
- [#2611](https://github.com/actualbudget/actual/pull/2611) Collapsible budget groups in mobile. — thanks @joel-jeremy

#### Enhancements

- [#2466](https://github.com/actualbudget/actual/pull/2466) Enable "yearly" interval to custom reports. Also sets-up groundwork for adding weekly/daily in the near future — thanks @carkom
- [#2472](https://github.com/actualbudget/actual/pull/2472) Add more modals in mobile for account, scheduled transactions, budget summary, and balance actions. — thanks @joel-jeremy
- [#2480](https://github.com/actualbudget/actual/pull/2480) Add category groups to end of month cleanup templates. — thanks @shall0pass
- [#2483](https://github.com/actualbudget/actual/pull/2483) Add daily and weekly to custom reports interval list. — thanks @carkom
- [#2491](https://github.com/actualbudget/actual/pull/2491) Add + button to add a group on mobile budget page and a budget related menu. — thanks @joel-jeremy
- [#2501](https://github.com/actualbudget/actual/pull/2501) Mobile budget menu modal to set budget amounts. — thanks @joel-jeremy
- [#2506](https://github.com/actualbudget/actual/pull/2506) Add line chart option for displaying budget amounts over time — thanks @qedi-r
- [#2518](https://github.com/actualbudget/actual/pull/2518) Bump GoCardless access validity from 30 to 90 days. — thanks @kyrias
- [#2521](https://github.com/actualbudget/actual/pull/2521) A simple delete confirmation for custom reports. — thanks @carkom
- [#2522](https://github.com/actualbudget/actual/pull/2522) Custom reports so transactions activity on accounts page for graphs when clicked. — thanks @carkom
- [#2523](https://github.com/actualbudget/actual/pull/2523) Using any math operator on an input will begin a calculation starting with the existing value. — thanks @JazzyJosh
- [#2536](https://github.com/actualbudget/actual/pull/2536) When adding a mobile view transaction, format the edit field according to the currency and add an automatic/fixed position decimal when applicable. — thanks @ilar
- [#2544](https://github.com/actualbudget/actual/pull/2544) Change default theme from light to the system's default theme — thanks @adam-rozen
- [#2569](https://github.com/actualbudget/actual/pull/2569) Support creating rules from split transactions on the accounts page — thanks @jfdoming
- [#2582](https://github.com/actualbudget/actual/pull/2582) Dim categories in the budget view if hidden by their category group. — thanks @psybers
- [#2583](https://github.com/actualbudget/actual/pull/2583) Enables the ability to show transactions when donut graph is clicked. — thanks @carkom
- [#2598](https://github.com/actualbudget/actual/pull/2598) Update balance menu modal title and add balance amount in the modal. — thanks @joel-jeremy
- [#2601](https://github.com/actualbudget/actual/pull/2601) Improved fatal-error handling in case backend failed loading: show error message. — thanks @MatissJanis
- [#2606](https://github.com/actualbudget/actual/pull/2606) Enables the ability to show transactions when StackedBarGraph is clicked. — thanks @carkom
- [#2607](https://github.com/actualbudget/actual/pull/2607) Use decimal input mode for transfer and hold buffer modal inputs. — thanks @joel-jeremy
- [#2608](https://github.com/actualbudget/actual/pull/2608) Allow posting/skipping scheduled transactions in mobile view. — thanks @joel-jeremy
- [#2612](https://github.com/actualbudget/actual/pull/2612) Fixing some of the sessionStorage issues plus adding filters to sessionStorage. — thanks @carkom
- [#2613](https://github.com/actualbudget/actual/pull/2613) Honor the budget.startMonth pref to open the last month the user was working on before closing the app. — thanks @joel-jeremy
- [#2617](https://github.com/actualbudget/actual/pull/2617) Include flatpak in the electron build list — thanks @youngcw
- [#2624](https://github.com/actualbudget/actual/pull/2624) Add mobile reports page. — thanks @carkom
- [#2627](https://github.com/actualbudget/actual/pull/2627) Mobile - make labels sentence case and update budget and balance modals with Budget and Balance labels respectively. — thanks @joel-jeremy
- [#2628](https://github.com/actualbudget/actual/pull/2628) Add negative/positive colors to mobile transaction amount input — thanks @joel-jeremy
- [#2632](https://github.com/actualbudget/actual/pull/2632) Add desktop apps to the release assets — thanks @youngcw
- [#2636](https://github.com/actualbudget/actual/pull/2636) Enables the ability to show transactions when LineGraph is clicked. Also adds missing formatting to lineGraph. — thanks @carkom
- [#2637](https://github.com/actualbudget/actual/pull/2637) Fixing typescript issues with firstDayOfWeek. Also fixes bug with TableGraph report card. — thanks @carkom
- [#2639](https://github.com/actualbudget/actual/pull/2639) Added app-loading stage description texts; also added exponential backoff in case a lazy-loaded module fails loading — thanks @MatissJanis
- [#2651](https://github.com/actualbudget/actual/pull/2651) Make the 'Apply to all' section (formerly known as 'Before split') of rule splits more intuitive — thanks @jfdoming
- [#2653](https://github.com/actualbudget/actual/pull/2653) Ignore transactions with empty date & amount — thanks @kyangk
- [#2657](https://github.com/actualbudget/actual/pull/2657) Add custom error message if lazy-loading a module fails. — thanks @MatissJanis
- [#2665](https://github.com/actualbudget/actual/pull/2665) Add amount colors to mobile accounts and transaction list. — thanks @joel-jeremy
- [#2667](https://github.com/actualbudget/actual/pull/2667) Check schedule name when using the check templates function — thanks @youngcw
- [#2671](https://github.com/actualbudget/actual/pull/2671) Hide theme selector from the top of the page - it is now only available in the settings page. — thanks @MatissJanis
- [#2688](https://github.com/actualbudget/actual/pull/2688) Goals: Add template to budget X months average spending. Matches the function of the existing budget page button. — thanks @youngcw
- [#2689](https://github.com/actualbudget/actual/pull/2689) Goals: Enable decimals for percentage templates. — thanks @shall0pass

#### Bugfix

- [#2502](https://github.com/actualbudget/actual/pull/2502) Fix reconciling split translations from nYNAB import creates orphan transfers — thanks @Wizmaster
- [#2535](https://github.com/actualbudget/actual/pull/2535) Goal templates: Allow budgeting to a full category balance when using 'up to' and a negative category rollover balance. — thanks @shall0pass
- [#2538](https://github.com/actualbudget/actual/pull/2538) Improve contrast in Payee autocomplete's "Create payee" and Category autocomplete's "Split transaction" buttons — thanks @Jenna59
- [#2543](https://github.com/actualbudget/actual/pull/2543) When importing reconciled split transaction, the resulting sub-transactions is also marked as reconciled. — thanks @davidkus
- [#2553](https://github.com/actualbudget/actual/pull/2553) This fixes a regression that broke toggle menu items. — thanks @carkom
- [#2556](https://github.com/actualbudget/actual/pull/2556) Custom Reports: Fix bug where month endDate is saving as a non-date variable. — thanks @carkom
- [#2557](https://github.com/actualbudget/actual/pull/2557) Fixes live date range not updating with new month (interval). — thanks @carkom
- [#2570](https://github.com/actualbudget/actual/pull/2570) Mobile: Remove menu item for income category group, which resulted in crash. — thanks @shall0pass
- [#2572](https://github.com/actualbudget/actual/pull/2572) Close modal after transferring / covering balance in mobile budget page — thanks @joel-jeremy
- [#2573](https://github.com/actualbudget/actual/pull/2573) Fix mobile report budget bug where you can't click on an income category's budgeted input. — thanks @joel-jeremy
- [#2577](https://github.com/actualbudget/actual/pull/2577) Use desktop colors for mobile autocomplete modals. — thanks @joel-jeremy
- [#2580](https://github.com/actualbudget/actual/pull/2580) Fix "Load backup" functionality in Electron - no longer throwing fatal error — thanks @mikesglitch
- [#2581](https://github.com/actualbudget/actual/pull/2581) Do not allow hiding the income category group. — thanks @psybers
- [#2588](https://github.com/actualbudget/actual/pull/2588) Allow 5 decimal places in csv files without matching on 3 or 4 — thanks @youngcw
- [#2589](https://github.com/actualbudget/actual/pull/2589) Force transaction cleared checkboxes to show on reconcile view — thanks @matt-fidd
- [#2594](https://github.com/actualbudget/actual/pull/2594) Hide Y axis values of net worth graph when privacy mode is enabled. — thanks @ttlgeek
- [#2597](https://github.com/actualbudget/actual/pull/2597) Stop cash flow card labels from getting cutting off if bar height is too low — thanks @ttlgeek
- [#2599](https://github.com/actualbudget/actual/pull/2599) Fix account notes not retrieving correctly in mobile. — thanks @joel-jeremy
- [#2614](https://github.com/actualbudget/actual/pull/2614) Fix notes tooltip content going out of bounds. — thanks @MatissJanis
- [#2633](https://github.com/actualbudget/actual/pull/2633) Fix encryption modals for mobile. — thanks @joel-jeremy
- [#2635](https://github.com/actualbudget/actual/pull/2635) Add To Be Budgeted category to cover and transfer modal — thanks @joel-jeremy
- [#2638](https://github.com/actualbudget/actual/pull/2638) Fix low contrast accent colors in dark and midnight themes — thanks @matt-fidd
- [#2641](https://github.com/actualbudget/actual/pull/2641) Make /login show descriptive error when an incorrect password is submitted — thanks @mattfidd
- [#2649](https://github.com/actualbudget/actual/pull/2649) Do not show "delete remote file" option for local budget files. — thanks @MatissJanis
- [#2650](https://github.com/actualbudget/actual/pull/2650) Fix scroll bars always showing on tooltips — thanks @youngcw
- [#2663](https://github.com/actualbudget/actual/pull/2663) Fix app loading screen not showing when opening a budget file. — thanks @joel-jeremy
- [#2690](https://github.com/actualbudget/actual/pull/2690) Fix mobile notes modal not retrieving correct notes — thanks @joel-jeremy
- [#2692](https://github.com/actualbudget/actual/pull/2692) Fix budget list / management app flashing on page init. — thanks @joel-jeremy

#### Maintenance

- [#2493](https://github.com/actualbudget/actual/pull/2493) Refactor `Tooltip` component for notes button - use react-aria component. — thanks @MatissJanis
- [#2509](https://github.com/actualbudget/actual/pull/2509) Uninstall react-merge-refs package and replace mergeRefs with useMergedRefs hook. — thanks @joel-jeremy
- [#2511](https://github.com/actualbudget/actual/pull/2511) Split menu components to separate files for reusability. — thanks @joel-jeremy
- [#2534](https://github.com/actualbudget/actual/pull/2534) Removing code duplication in bank-sync logic — thanks @MatissJanis
- [#2548](https://github.com/actualbudget/actual/pull/2548) Update the github issues template — thanks @MatissJanis
- [#2555](https://github.com/actualbudget/actual/pull/2555) Update TransactionEdit component onEdit function to use serialized transactions. — thanks @joel-jeremy
- [#2558](https://github.com/actualbudget/actual/pull/2558) Consolidates AnchorLink, ButtonLink and LinkButton to use existing props (Link and Button - with type). — thanks @carkom
- [#2567](https://github.com/actualbudget/actual/pull/2567) Improve API output types. — thanks @twk3
- [#2571](https://github.com/actualbudget/actual/pull/2571) Use consistent padding in modals — thanks @joel-jeremy
- [#2586](https://github.com/actualbudget/actual/pull/2586) Remove left behind editableTitle prop. — thanks @joel-jeremy
- [#2593](https://github.com/actualbudget/actual/pull/2593) Migrating native `Tooltip` component to react-aria Tooltip/Popover (vol.2) — thanks @MatissJanis
- [#2604](https://github.com/actualbudget/actual/pull/2604) Adds integration test for experimental split rules functionality — thanks @marethyu1
- [#2609](https://github.com/actualbudget/actual/pull/2609) Add key prop to all modals. — thanks @joel-jeremy
- [#2616](https://github.com/actualbudget/actual/pull/2616) Delete old Plaid integration that is no longer working. — thanks @MatissJanis
- [#2619](https://github.com/actualbudget/actual/pull/2619) Add midnight theme VRT screenshots. — thanks @joel-jeremy
- [#2620](https://github.com/actualbudget/actual/pull/2620) Rename electron master workflow to be different than the electron pr workflow — thanks @youngcw
- [#2623](https://github.com/actualbudget/actual/pull/2623) Organize .gitignore and remove duplicated lines — thanks @adam-rozen
- [#2634](https://github.com/actualbudget/actual/pull/2634) Fix slow VRT test - reduced number of iterations to speed up test — thanks @joel-jeremy
- [#2658](https://github.com/actualbudget/actual/pull/2658) Fix electron builds on OSX — thanks @twk3
- [#2659](https://github.com/actualbudget/actual/pull/2659) Some slight adjustments to tidy up the code and make it work better. Some TS updates as well. — thanks @carkom

### Actual Server

Version: v24.5.0

#### Enhancements

- [#333](https://github.com/actualbudget/actual-server/pull/333) Add ACTUAL_PORT environment variable to docker-compose.yml — thanks @psybers
- [#334](https://github.com/actualbudget/actual-server/pull/334) Add support for setting the access validity time per GoCardless bank integration and get the max historical days from the API — thanks @kyrias

#### Bugfix

- [#341](https://github.com/actualbudget/actual-server/pull/341) Make running app.js cwd agnostic and extend config options to allow changing dataDir — thanks @matt-fidd
- [#342](https://github.com/actualbudget/actual-server/pull/342) Make /admin/login return a descriptive error when no password is provided — thanks @matt-fidd
- [#345](https://github.com/actualbudget/actual-server/pull/345) Add backup date field for GoCardless transactions with bank BNP_BE_GEBABEBB — thanks @matt-fidd

#### Maintenance

- [#343](https://github.com/actualbudget/actual-server/pull/343) Refactor to add strict type comparisons and remove unnecessary else blocks — thanks @matt-fidd

## 24.4.0

Release date: 2024-04-02

The release has the following notable improvements:

- Stability improvements and various edge-case bug fixes
- (Experimental) custom report improvements - please report your feedback [here](https://github.com/actualbudget/actual/issues/1918)

### Actual

Version: v24.4.0

#### Features

- [#2398](https://github.com/actualbudget/actual/pull/2398) Add option to make a transfer from two selected transactions. — thanks @twk3

#### Enhancements

- [#2408](https://github.com/actualbudget/actual/pull/2408) Updating the way the "budget" page links to the "accounts" page when clicking on the "spent" column items to use the filters functionality — thanks @carkom
- [#2410](https://github.com/actualbudget/actual/pull/2410) Create a list where disabled items can be easily managed for custom reports. — thanks @carkom
- [#2416](https://github.com/actualbudget/actual/pull/2416) Bank sync quality of life improvements: show "pending" status on accounts, progressively import new transactions instead of waiting for all account sync to finish before adding them to the ledger. — thanks @MatissJanis
- [#2429](https://github.com/actualbudget/actual/pull/2429) Hide hidden categories on the Category AutoComplete. Allow a prop for showing (with indication). — thanks @Shazib & @carkom
- [#2441](https://github.com/actualbudget/actual/pull/2441) Show a modal to confirm unlinking accounts. — thanks @psybers
- [#2446](https://github.com/actualbudget/actual/pull/2446) Provide "api/category-groups-get" API endpoint — thanks @psybers
- [#2476](https://github.com/actualbudget/actual/pull/2476) Show account sync indicators when viewing accounts on mobile. — thanks @psybers
- [#2505](https://github.com/actualbudget/actual/pull/2505) Change custom reports overview cards to use live data. Also, stops saving data query in saved report db table. — thanks @carkom
- [#2526](https://github.com/actualbudget/actual/pull/2526) Adding new icon to better match the area graph type — thanks @carkom

#### Bugfix

- [#2404](https://github.com/actualbudget/actual/pull/2404) [Goals] If no sinking funds are used, apply existing category balance to simple schedules to 'top off' the category. — thanks @shall0pass
- [#2409](https://github.com/actualbudget/actual/pull/2409) End of month cleanup - revert logic introduced in 2295. Ignore rollover categories. — thanks @shall0pass
- [#2419](https://github.com/actualbudget/actual/pull/2419) Implemented a "pill gesture" icon on navigation bar for better mobile UX — thanks @CampaniaGuy
- [#2421](https://github.com/actualbudget/actual/pull/2421) Fix OFX import amount when more than 2 decimal places are provided — thanks @keriati
- [#2422](https://github.com/actualbudget/actual/pull/2422) Fix colors for the budget name and category name in the accounts view on mobile. — thanks @shall0pass
- [#2434](https://github.com/actualbudget/actual/pull/2434) Fix flaky transfer e2e test. — thanks @twk3
- [#2447](https://github.com/actualbudget/actual/pull/2447) Show scheduled transactions when viewing "All accounts" — thanks @psybers
- [#2452](https://github.com/actualbudget/actual/pull/2452) Fix budget key tab navigation. — thanks @twk3
- [#2455](https://github.com/actualbudget/actual/pull/2455) Import reconciled transactions from ynab4 — thanks @youngcw
- [#2460](https://github.com/actualbudget/actual/pull/2460) Fix background color on bulk edit dialogs in Midnight theme. — thanks @shall0pass
- [#2461](https://github.com/actualbudget/actual/pull/2461) Fix midnight theme autocomplete hover color. — thanks @joel-jeremy
- [#2462](https://github.com/actualbudget/actual/pull/2462) Fix header column overlap when cleared is selected. — thanks @dangrous
- [#2464](https://github.com/actualbudget/actual/pull/2464) Fix csv/ofx import sometimes importing duplicate transactions — thanks @MatissJanis
- [#2474](https://github.com/actualbudget/actual/pull/2474) Import reconciled transactions from nYNAB — thanks @Wizmaster
- [#2475](https://github.com/actualbudget/actual/pull/2475) Fix error when viewing uncategorized transactions when there are upcoming scheduled transactions. — thanks @psybers
- [#2485](https://github.com/actualbudget/actual/pull/2485) Do not include off-budget transfers in the expenses calculation for cash-flow card (align it with the cash-flow reports page). — thanks @MatissJanis
- [#2487](https://github.com/actualbudget/actual/pull/2487) Fix mobile accounts page pull to refresh functionality — thanks @joel-jeremy
- [#2489](https://github.com/actualbudget/actual/pull/2489) Fix hotkeys sometimes stopping to work. — thanks @MatissJanis
- [#2492](https://github.com/actualbudget/actual/pull/2492) Error catch for reports overview page. — thanks @carkom
- [#2494](https://github.com/actualbudget/actual/pull/2494) Fix: disallow importing with invalid transaction amounts (that would result in the app crashing without a way to recover). — thanks @MatissJanis
- [#2504](https://github.com/actualbudget/actual/pull/2504) Fix mobile account transactions page not loading more transactions when reaching end of page. — thanks @joel-jeremy
- [#2528](https://github.com/actualbudget/actual/pull/2528) Fix custom report page cold-reload crash. — thanks @qedi-r
- [#2530](https://github.com/actualbudget/actual/pull/2530) Fix mobile autocomplete colors. — thanks @joel-jeremy

#### Maintenance

- [#2381](https://github.com/actualbudget/actual/pull/2381) Update Input onChangeValue and onUpdate prop naming for consistency. — thanks @joel-jeremy
- [#2388](https://github.com/actualbudget/actual/pull/2388) Update shared transaction module to strict typescript. — thanks @twk3
- [#2403](https://github.com/actualbudget/actual/pull/2403) Move some TypeScript files to strict mode — thanks @MatissJanis
- [#2417](https://github.com/actualbudget/actual/pull/2417) Delete experimental sankey feature - development abandoned. — thanks @MatissJanis
- [#2425](https://github.com/actualbudget/actual/pull/2425) Reorganize mobile components. — thanks @joel-jeremy
- [#2443](https://github.com/actualbudget/actual/pull/2443) Add WIP to new pull request titles — thanks @carkom & @twk3
- [#2453](https://github.com/actualbudget/actual/pull/2453) Enabled strict TypeScript in rollover budget components. — thanks @MatissJanis
- [#2459](https://github.com/actualbudget/actual/pull/2459) Convert BudgetTable component to a functional component. — thanks @joel-jeremy
- [#2479](https://github.com/actualbudget/actual/pull/2479) Changing custom reports variable naming from "months" to "interval" so it's less confusing when adding new intervals — thanks @carkom
- [#2481](https://github.com/actualbudget/actual/pull/2481) Convert most common components to strict TypeScript — thanks @MatissJanis
- [#2500](https://github.com/actualbudget/actual/pull/2500) Autocomplete changes related to mobile modals. — thanks @joel-jeremy
- [#2529](https://github.com/actualbudget/actual/pull/2529) Adding extra `console.log` lines to the bank-sync operation to improve troubleshooting — thanks @MatissJanis

### Actual Server

Version: v24.4.0

#### Features

- [#316](https://github.com/actualbudget/actual-server/pull/316) Add SEB Private Bank integration to GoCardless. Handle that SEB is sending the creditor name in additionalInfo. — thanks @myhrmans
- [#325](https://github.com/actualbudget/actual-server/pull/325) Add custom bank adapter for 'SEB Kort Bank AB' to properly sync credit card transactions. — thanks @walleb

## 24.3.0

Release date: 2024-03-03

The release has the following notable improvements:

- Transaction list sortable by cleared status
- Offline PWA support
- Creating schedules from existing transactions
- (Experimental) custom report saving - please report your feedback [here](https://github.com/actualbudget/actual/issues/1918)

### Actual

Version: v24.3.0

#### Features

- [#2059](https://github.com/actualbudget/actual/pull/2059) Support automatically splitting transactions with rules — thanks @jfdoming
- [#2222](https://github.com/actualbudget/actual/pull/2222) Add ability to create schedules from existing transactions — thanks @xentara1
- [#2262](https://github.com/actualbudget/actual/pull/2262) Don't allow duplicate category groups — thanks @dhruvramdev
- [#2344](https://github.com/actualbudget/actual/pull/2344) Remove category spending report which has been superseded by the custom reports feature. — thanks @kyrias
- [#2369](https://github.com/actualbudget/actual/pull/2369) Add offline support to PWA — thanks @jfdoming

#### Enhancements

- [#1994](https://github.com/actualbudget/actual/pull/1994) Make transaction list sortable by cleared status — thanks @jaarasys-henria
- [#2121](https://github.com/actualbudget/actual/pull/2121) Change the hover background color of the month picker range to match other buttons in the UI. — thanks @pprimor
- [#2257](https://github.com/actualbudget/actual/pull/2257) Expanding the menu for saving reports and adding hooks and logic. — thanks @carkom
- [#2285](https://github.com/actualbudget/actual/pull/2285) Web manifest additions — thanks @youngcw
- [#2300](https://github.com/actualbudget/actual/pull/2300) Change look back and look forward time range when fuzzy matching — thanks @yoyotogblo
- [#2302](https://github.com/actualbudget/actual/pull/2302) In custom reports: separating "show offbudget" filter to split out hidden categories from offbudget. — thanks @carkom
- [#2309](https://github.com/actualbudget/actual/pull/2309) Consider child transactions when fuzzy matching imported transactions. — thanks @joel-jeremy
- [#2312](https://github.com/actualbudget/actual/pull/2312) Theme: Add Midnight theme — thanks @shall0pass
- [#2322](https://github.com/actualbudget/actual/pull/2322) Added `show/hide balance` button to the cash flow report — thanks @MatissJanis
- [#2326](https://github.com/actualbudget/actual/pull/2326) Allow running DB queries against the local database outside of dev-mode. Read more in [AQL docs](https://actualbudget.org/docs/api/actual-ql/) — thanks @MatissJanis
- [#2335](https://github.com/actualbudget/actual/pull/2335) Allows for saving custom reports. Also changes reports dashboard to display saved reports. — thanks @carkom
- [#2346](https://github.com/actualbudget/actual/pull/2346) Dynamically changing graph margins for large budgets with Y axis max > 1,000,000. — thanks @carkom
- [#2350](https://github.com/actualbudget/actual/pull/2350) Creating an autocomplete for custom reports so they can be recalled without switching back to the dashboard. — thanks @carkom
- [#2358](https://github.com/actualbudget/actual/pull/2358) Allow to post transaction(s) from schedule(s) at any time. — thanks @radtriste
- [#2368](https://github.com/actualbudget/actual/pull/2368) Show rules with splits on rules overview page — thanks @jfdoming
- [#2386](https://github.com/actualbudget/actual/pull/2386) Enable dashboard card "rename" menu. Change default custom report card to just show a button. Adjust time filters. Fix category order. — thanks @carkom
- [#2389](https://github.com/actualbudget/actual/pull/2389) Adding an interval menu to custom reports — thanks @carkom

#### Bugfix

- [#2123](https://github.com/actualbudget/actual/pull/2123) Add Primary Button hover background colors for light and Dark theme — thanks @Ife-Ody
- [#2286](https://github.com/actualbudget/actual/pull/2286) Fix margin when editing account name on desktop — thanks @dhruvramdev
- [#2313](https://github.com/actualbudget/actual/pull/2313) Fix collapsed budget header colors — thanks @youngcw
- [#2317](https://github.com/actualbudget/actual/pull/2317) Fix variable name misspelling in Dark theme — thanks @shall0pass
- [#2325](https://github.com/actualbudget/actual/pull/2325) Re-open autocomplete dropdown on change — thanks @jfdoming
- [#2327](https://github.com/actualbudget/actual/pull/2327) Save budget/account name fields on blur — thanks @jfdoming
- [#2342](https://github.com/actualbudget/actual/pull/2342) Fix parse errors with OFX data with no transactions — thanks @twk3
- [#2352](https://github.com/actualbudget/actual/pull/2352) Fix overlapping mobile nav bar. — thanks @skymaiden
- [#2360](https://github.com/actualbudget/actual/pull/2360) Change default schedule amount so that the amount sign can be changed first and not be locked to "-" — thanks @youngcw
- [#2364](https://github.com/actualbudget/actual/pull/2364) Convert html special characters in OFX imports to plaintext. — thanks @twk3
- [#2383](https://github.com/actualbudget/actual/pull/2383) Fix ability to rename budget in the UI. — thanks @twk3
- [#2399](https://github.com/actualbudget/actual/pull/2399) Only match 2 decimal places when parsing amounts for file import — thanks @youngcw
- [#2401](https://github.com/actualbudget/actual/pull/2401) Fix bug in create schedule from transaction — thanks @youngcw
- [#2411](https://github.com/actualbudget/actual/pull/2411) Fix crash in the BarGraph for Net/Interval. — thanks @carkom

#### Maintenance

- [#2231](https://github.com/actualbudget/actual/pull/2231) Split out large file FiltersMenu.jsx into separate elements and converted them all to Typescript. — thanks @carkom
- [#2270](https://github.com/actualbudget/actual/pull/2270) Update desktop-client dependency versions. — thanks @joel-jeremy
- [#2274](https://github.com/actualbudget/actual/pull/2274) Updating and organizing code in preparation for saved custom reports menu. — thanks @carkom
- [#2280](https://github.com/actualbudget/actual/pull/2280) Update loot-core dependencies — thanks @joel-jeremy
- [#2283](https://github.com/actualbudget/actual/pull/2283) Update yarn to 4.0.2 — thanks @joel-jeremy
- [#2293](https://github.com/actualbudget/actual/pull/2293) Add hooks for frequently-made operations in the codebase. — thanks @joel-jeremy
- [#2295](https://github.com/actualbudget/actual/pull/2295) Monthly cleanup tool: Adjust behavior with category roll-over and allow partial fills — thanks @shall0pass
- [#2298](https://github.com/actualbudget/actual/pull/2298) Remove modals.d.ts file — thanks @joel-jeremy
- [#2304](https://github.com/actualbudget/actual/pull/2304) Don't launch browser in docker development. — thanks @twk3
- [#2316](https://github.com/actualbudget/actual/pull/2316) Enable passing HTTPS env variable flag to dev container for easy HTTPS enabling. — thanks @jaarasys-henria
- [#2319](https://github.com/actualbudget/actual/pull/2319) Upgrade deprecated github CI actions — thanks @MatissJanis
- [#2320](https://github.com/actualbudget/actual/pull/2320) Split out large file SavedFilters.jsx into separate elements and converted them all to Typescript. — thanks @carkom
- [#2328](https://github.com/actualbudget/actual/pull/2328) Removing unused old code paths — thanks @MatissJanis
- [#2334](https://github.com/actualbudget/actual/pull/2334) Define more of the returns types in api-handlers. — thanks @twk3
- [#2343](https://github.com/actualbudget/actual/pull/2343) Patching an incorrect TypeScript type definition used for `sendCatch` method return value. — thanks @MatissJanis
- [#2345](https://github.com/actualbudget/actual/pull/2345) Changing graph styles so that they can be used for cards on Reports Dashboard. Also updating Entities and create/update calls for saved reports. — thanks @carkom
- [#2349](https://github.com/actualbudget/actual/pull/2349) Organizing and splitting filters Autocomplete. Splitting out headers function that was duplicated in all autocomplete elements. — thanks @carkom
- [#2356](https://github.com/actualbudget/actual/pull/2356) Removed `victory` dependency in favor of `recharts` — thanks @MatissJanis
- [#2357](https://github.com/actualbudget/actual/pull/2357) eslint: re-enable some rules to enforce better code quality — thanks @MatissJanis
- [#2380](https://github.com/actualbudget/actual/pull/2380) Excludes folders in tsconfig to fix VS Code "Configure Excludes" warning. — thanks @joel-jeremy
- [#2385](https://github.com/actualbudget/actual/pull/2385) Midnight theme updates — thanks @shall0pass
- [#2394](https://github.com/actualbudget/actual/pull/2394) Midnight theme updates, round 2 — thanks @shall0pass

### Actual Server

Version: v24.3.0

#### Enhancements

- [#305](https://github.com/actualbudget/actual-server/pull/305) Add GoCardless integration for Andelskassen Fælleskassen — thanks @circle3451
- [#315](https://github.com/actualbudget/actual-server/pull/315) Add pending transaction import and handling, where supported, to SimpleFIN integration. — thanks @duplaja

#### Bugfix

- [#310](https://github.com/actualbudget/actual-server/pull/310) Switch from using deprecated GoCardless endpoints. — thanks @twk3
- [#311](https://github.com/actualbudget/actual-server/pull/311) Fix the redirect for GoCardless link so the page closes when complete. — thanks @twk3

#### Maintenance

- [#307](https://github.com/actualbudget/actual-server/pull/307) Upgrade deprecated github actions — thanks @MatissJanis

## 24.2.0

Release date: 2024-02-02

The release has the following notable improvements:

- Reconciled transaction improvements:
  - ability to filter by the status
  - ask for confirmation if editing date
  - allow un-reconciling by clicking on the lock icon
- Split transactions now have a "distribute" button that fills the remaining amount among the sub-transactions with no amount
- (Experimental) SimpleFIN bank-sync support for US banks - please report your feedback [here](https://github.com/actualbudget/actual/issues/2272)

### Actual

Version: v24.2.0

#### Features

- [#2151](https://github.com/actualbudget/actual/pull/2151) Add "Distribute" button to distribute remaining split amount across empty splits. — thanks @NikxDa

#### Enhancements

- [#2056](https://github.com/actualbudget/actual/pull/2056) Added cleared and uncleared Balances to Account Mobile View — thanks @HansiWursti
- [#2108](https://github.com/actualbudget/actual/pull/2108) Adding filter for reconciled transactions. — thanks @davidkus
- [#2124](https://github.com/actualbudget/actual/pull/2124) Enabling and formatting "viewLabels" button for custom reports page — thanks @carkom
- [#2134](https://github.com/actualbudget/actual/pull/2134) Ask for confirmation when editing date of a locked transaction — thanks @Jackenmen
- [#2138](https://github.com/actualbudget/actual/pull/2138) Add cleared column in csv export — thanks @kstockk
- [#2163](https://github.com/actualbudget/actual/pull/2163) Add ability to import categories from CSV — thanks @ScottFries, @blakegearin, & @carkom
- [#2174](https://github.com/actualbudget/actual/pull/2174) Hide "show ..." checkboxes within menu for custom reports page. Introduce toggle switches. — thanks @carkom
- [#2176](https://github.com/actualbudget/actual/pull/2176) Update sync.ts with additionalInformation as last resort fallback to prevent Payee being empty — thanks @rjwonder
- [#2188](https://github.com/actualbudget/actual/pull/2188) Add option to link an account with SimpleFIN for syncing transactions. — thanks @zachwhelchel, @duplaja, @lancepick, & @latetedemelon
- [#2202](https://github.com/actualbudget/actual/pull/2202) Fix site.webmanifest to make Actual install-able as a Chromium PWA — thanks @subnut
- [#2206](https://github.com/actualbudget/actual/pull/2206) Add crossorigin assignment to use credentials for PWA with authentication — thanks @shall0pass
- [#2245](https://github.com/actualbudget/actual/pull/2245) Adding compact identifier to all of the graphs and cleaning them up. Plus other staging bits for saving custom reports. — thanks @carkom
- [#2246](https://github.com/actualbudget/actual/pull/2246) Add schema and backend functionality for custom reports. This is to enable saving reports in a future PR. — thanks @carkom
- [#2252](https://github.com/actualbudget/actual/pull/2252) Allow un-reconcile (unlock) transactions by clicking on the lock icon — thanks @MatissJanis
- [#2282](https://github.com/actualbudget/actual/pull/2282) Cleanup utility: Update goal target after end of month cleanup tool is activated for 'source' categories — thanks @shall0pass
- [#2284](https://github.com/actualbudget/actual/pull/2284) Add Off Budget category label to mobile transactions page — thanks @joel-jeremy

#### Bugfix

- [#2132](https://github.com/actualbudget/actual/pull/2132) Fix net worth graph to show more detail in compact card view — thanks @jasonmichalski
- [#2144](https://github.com/actualbudget/actual/pull/2144) Fix when pressing Enter adds an extra split transaction when no split remains — thanks @jasonmichalski
- [#2191](https://github.com/actualbudget/actual/pull/2191) Allow case insensitive ynab5 import for special 'starting balance' payee — thanks @Marethyu1
- [#2195](https://github.com/actualbudget/actual/pull/2195) Add missing borders in report budget table — thanks @youngcw
- [#2196](https://github.com/actualbudget/actual/pull/2196) Improve report budget pie chart colors — thanks @youngcw
- [#2199](https://github.com/actualbudget/actual/pull/2199) rules: add 'no rules' message and always show the rules table (even if no rules exist) — thanks @MatissJanis
- [#2204](https://github.com/actualbudget/actual/pull/2204) Re implemented the mobile Account Error Page introduced in #2114 and reverted in #2186 — thanks @HansiWursti
- [#2207](https://github.com/actualbudget/actual/pull/2207) Fix multi-autocomplete in rules page causing crashes — thanks @MatissJanis
- [#2214](https://github.com/actualbudget/actual/pull/2214) Mobile - Disable Save Button while editing Transaction Fields - Fixes #2203 — thanks @HansiWursti
- [#2217](https://github.com/actualbudget/actual/pull/2217) vite hosting regression fix. adds hosting on network back onto vite. — thanks @carkom
- [#2233](https://github.com/actualbudget/actual/pull/2233) Restore ability to use console.log in vite — thanks @twk3
- [#2238](https://github.com/actualbudget/actual/pull/2238) GoCardless: fix sync not working if `additionalInformation` fallback field is null — thanks @MatissJanis
- [#2249](https://github.com/actualbudget/actual/pull/2249) Fixing a bug where custom reports table graph crashes due to a type mismatch error. — thanks @carkom
- [#2251](https://github.com/actualbudget/actual/pull/2251) Fix 'delete file' button always deleting the cloud file. — thanks @MatissJanis
- [#2261](https://github.com/actualbudget/actual/pull/2261) Fix color in schedule before/after weekend selection — thanks @youngcw
- [#2273](https://github.com/actualbudget/actual/pull/2273) Fix 'uncategorized transactions' flashing in the header on page load — thanks @MatissJanis
- [#2276](https://github.com/actualbudget/actual/pull/2276) Fix link for registering with GoCardless — thanks @edleeman17
- [#2277](https://github.com/actualbudget/actual/pull/2277) Fix a missing ref param warning for forwardRef — thanks @twk3
- [#2278](https://github.com/actualbudget/actual/pull/2278) Fix 'false' passed as title in import transactions modal — thanks @twk3
- [#2279](https://github.com/actualbudget/actual/pull/2279) Fix same account sort_order when creating a demo budget — thanks @youngcw
- [#2281](https://github.com/actualbudget/actual/pull/2281) Fix database entry when applying goal templates — thanks @shall0pass
- [#2308](https://github.com/actualbudget/actual/pull/2308) Fix GoCardless bank sync breaking after a flaky SimpleFin db migration. — thanks @MatissJanis

#### Maintenance

- [#2053](https://github.com/actualbudget/actual/pull/2053) Bundle loot-core types into the API — thanks @twk3
- [#2072](https://github.com/actualbudget/actual/pull/2072) Fixing TypeScript issues when enabling `strictFunctionTypes` (pt.5). — thanks @MatissJanis
- [#2081](https://github.com/actualbudget/actual/pull/2081) Refactored MobileBudget component to TypeScript — thanks @joel-jeremy
- [#2084](https://github.com/actualbudget/actual/pull/2084) Switch desktop-client to the Vite JS framework. — thanks @twk3
- [#2102](https://github.com/actualbudget/actual/pull/2102) Goals: Refactor schedules file into functions and improve the readability of the code. — thanks @shall0pass
- [#2115](https://github.com/actualbudget/actual/pull/2115) eslint: no default exports — thanks @joel-jeremy
- [#2116](https://github.com/actualbudget/actual/pull/2116) eslint: no default exports - part 2 — thanks @joel-jeremy
- [#2117](https://github.com/actualbudget/actual/pull/2117) eslint: no default exports - part 3 — thanks @joel-jeremy
- [#2118](https://github.com/actualbudget/actual/pull/2118) eslint: no default exports - part 4 — thanks @joel-jeremy
- [#2119](https://github.com/actualbudget/actual/pull/2119) eslint: no default exports - part 5 — thanks @joel-jeremy
- [#2120](https://github.com/actualbudget/actual/pull/2120) eslint: no default exports - part 6 — thanks @joel-jeremy
- [#2136](https://github.com/actualbudget/actual/pull/2136) TypeScript: Add proper types to runHandler — thanks @twk3
- [#2142](https://github.com/actualbudget/actual/pull/2142) Fixing TypeScript issues when enabling `strictFunctionTypes` (pt.4). — thanks @MatissJanis
- [#2153](https://github.com/actualbudget/actual/pull/2153) Reorganize tableGraph files for custom reports. — thanks @carkom
- [#2168](https://github.com/actualbudget/actual/pull/2168) Add api tests for payees and transactions — thanks @twk3
- [#2169](https://github.com/actualbudget/actual/pull/2169) eslint: no default exports - part 7 — thanks @joel-jeremy
- [#2170](https://github.com/actualbudget/actual/pull/2170) eslint: no default exports - part 8 — thanks @joel-jeremy
- [#2171](https://github.com/actualbudget/actual/pull/2171) eslint: no default exports - part 9 — thanks @joel-jeremy
- [#2172](https://github.com/actualbudget/actual/pull/2172) eslint: no default exports - part 10 — thanks @joel-jeremy
- [#2173](https://github.com/actualbudget/actual/pull/2173) eslint: no default exports - part 11 — thanks @joel-jeremy
- [#2181](https://github.com/actualbudget/actual/pull/2181) migration: rename `nordigen_*` secrets to `gocardless_*` — thanks @MatissJanis
- [#2182](https://github.com/actualbudget/actual/pull/2182) Electron-app app store (OSX) release — thanks @MatissJanis
- [#2184](https://github.com/actualbudget/actual/pull/2184) eslint: no default exports - part 12 — thanks @joel-jeremy
- [#2185](https://github.com/actualbudget/actual/pull/2185) eslint: no default exports - part 13 — thanks @joel-jeremy
- [#2186](https://github.com/actualbudget/actual/pull/2186) Revert to fix master: Add error Page for special accounts in Mobile — thanks @twk3
- [#2190](https://github.com/actualbudget/actual/pull/2190) electron: move back from WebSockets to IPC for internal communications. This should improve the stability of the desktop app. — thanks @MatissJanis
- [#2192](https://github.com/actualbudget/actual/pull/2192) Fix table graph rendering issue for custom reports. — thanks @carkom
- [#2208](https://github.com/actualbudget/actual/pull/2208) ESLint to enforce Actual's useNavigate hook — thanks @joel-jeremy
- [#2209](https://github.com/actualbudget/actual/pull/2209) electron: split the build script in 2x parts to fix it failing when no code signing cert is provided (PRs from forks). — thanks @MatissJanis
- [#2212](https://github.com/actualbudget/actual/pull/2212) TypeScript: fix some `strictNullChecks: true` issues — thanks @MatissJanis
- [#2215](https://github.com/actualbudget/actual/pull/2215) removing old OFX parser code in favor of the new one — thanks @MatissJanis
- [#2224](https://github.com/actualbudget/actual/pull/2224) Change the vite chunk filename hash to closely match our webpack syntax — thanks @twk3
- [#2228](https://github.com/actualbudget/actual/pull/2228) TypeScript: fix some `strictNullChecks: true` issues (pt.2) — thanks @MatissJanis
- [#2230](https://github.com/actualbudget/actual/pull/2230) typescript: enable strict mode in most files; disable it in files that still need to be fixed — thanks @MatissJanis
- [#2244](https://github.com/actualbudget/actual/pull/2244) Moving entities and updating existing for custom reports. Also creating a new entity for the custom report data. — thanks @carkom
- [#2247](https://github.com/actualbudget/actual/pull/2247) TypeScript: making some files comply with strict TS. — thanks @MatissJanis
- [#2250](https://github.com/actualbudget/actual/pull/2250) Updated Github issues template to direct bug reports to the support channel (Discord) — thanks @MatissJanis
- [#2253](https://github.com/actualbudget/actual/pull/2253) Upgrading prettier, fixing the issues and enabling it for jsx files too — thanks @MatissJanis
- [#2254](https://github.com/actualbudget/actual/pull/2254) Making custom reports code more compact and efficient. — thanks @carkom
- [#2255](https://github.com/actualbudget/actual/pull/2255) Code clean-up: removing unused variables — thanks @MatissJanis
- [#2256](https://github.com/actualbudget/actual/pull/2256) Code clean-up: removing unused variables (pt.2) — thanks @MatissJanis
- [#2258](https://github.com/actualbudget/actual/pull/2258) Adding compact elements to custom reports. — thanks @carkom
- [#2260](https://github.com/actualbudget/actual/pull/2260) Refactored cash flow report from `victory` to `recharts` — thanks @MatissJanis
- [#2263](https://github.com/actualbudget/actual/pull/2263) Use useSingleActiveEditForm hook in mobile budget table — thanks @joel-jeremy
- [#2268](https://github.com/actualbudget/actual/pull/2268) Update vite / swc / ts versions. — thanks @joel-jeremy
- [#2287](https://github.com/actualbudget/actual/pull/2287) Update VRT instructions — thanks @youngcw

### Actual Server

Version: v24.2.0

#### Enhancements

- [#294](https://github.com/actualbudget/actual-server/pull/294) Add GoCardless integration for ING (Germany). — thanks @t4cmyk
- [#296](https://github.com/actualbudget/actual-server/pull/296) Add option to link an account to SimpleFIN for syncing transactions. — thanks @zachwhelchel, @duplaja, @lancepick, & @latetedemelon
- [#297](https://github.com/actualbudget/actual-server/pull/297) Add GoCardless bank integration for Sparkasse Marburg-Biedenkopf (Germany). — thanks @visurel
- [#298](https://github.com/actualbudget/actual-server/pull/298) Add GoCardless integration for Lægernes Bank DK — thanks @Waseh

#### Maintenance

- [#284](https://github.com/actualbudget/actual-server/pull/284) Remove obsolete `fly.template.toml` — thanks @albertchae
- [#293](https://github.com/actualbudget/actual-server/pull/293) migration: rename `nordigen_*` secrets to `gocardless_*` — thanks @MatissJanis
- [#300](https://github.com/actualbudget/actual-server/pull/300) Optional non-root user for Docker — thanks @hkiang01
- [#302](https://github.com/actualbudget/actual-server/pull/302) Reduce docker build failures on 32bit platforms — thanks @twk3
- [#303](https://github.com/actualbudget/actual-server/pull/303) Fixed a broken link in the README! — thanks @BoKKeR

## 24.1.0

Release date: 2024-01-06

The release has the following notable improvements:

- Mobile split transactions
- Ability to set max occurrences (or end date) for schedules
- (Experimental) custom report enhancements (please report bugs/feedback [here](https://github.com/actualbudget/actual/issues/1918))

### Actual

Version: v24.1.0

#### Features

- [#1899](https://github.com/actualbudget/actual/pull/1899) Add end date/max occurrences field to schedules, useful for things like installments — thanks @jfdoming
- [#2068](https://github.com/actualbudget/actual/pull/2068) Mobile split transactions — thanks @joel-jeremy

#### Enhancements

- [#1906](https://github.com/actualbudget/actual/pull/1906) Add support for automatic theme switching based on system theme — thanks @spezzino
- [#1964](https://github.com/actualbudget/actual/pull/1964) Category and group menu/modal in the mobile budget page to manage categories/groups and their notes. — thanks @joel-jeremy
- [#1988](https://github.com/actualbudget/actual/pull/1988) Data loading performance improvements for custom reports — thanks @carkom
- [#2046](https://github.com/actualbudget/actual/pull/2046) Adding typescript to custom report files and small functional changes. — thanks @carkom
- [#2062](https://github.com/actualbudget/actual/pull/2062) Adds a property to the returned items in the API for category and categoryGroup to inform if it is hidden. — thanks @iOSLife
- [#2067](https://github.com/actualbudget/actual/pull/2067) Adding types for future typescript changes. — thanks @carkom
- [#2069](https://github.com/actualbudget/actual/pull/2069) Updating variable naming for custom reports page. — thanks @carkom
- [#2073](https://github.com/actualbudget/actual/pull/2073) Migrate tooltips.js to typescript — thanks @IzStriker
- [#2078](https://github.com/actualbudget/actual/pull/2078) Enable Legend for custom reports. — thanks @carkom
- [#2080](https://github.com/actualbudget/actual/pull/2080) Add live/static choice for date filters. — thanks @carkom
- [#2082](https://github.com/actualbudget/actual/pull/2082) Add left and right margin to modals. — thanks @joel-jeremy
- [#2094](https://github.com/actualbudget/actual/pull/2094) Custom reports: Convert the view options (legend/summary/labels) to global preferences that apply to all graphs. — thanks @carkom
- [#2098](https://github.com/actualbudget/actual/pull/2098) Changing the view and functions for donut graph in custom reports. — thanks @carkom

#### Bugfix

- [#2002](https://github.com/actualbudget/actual/pull/2002) Prevent deleted categories blocking creation of new categories with the same name. — thanks @kymckay
- [#2008](https://github.com/actualbudget/actual/pull/2008) Fix filter Amount formatting issue — thanks @vishnukaushik
- [#2031](https://github.com/actualbudget/actual/pull/2031) Fix bulk edit field modal in desktop — thanks @joel-jeremy
- [#2085](https://github.com/actualbudget/actual/pull/2085) Realign and fix header/totals row for table graph in custom reports — thanks @carkom
- [#2092](https://github.com/actualbudget/actual/pull/2092) Fix background color when pinning sidebar (Issue [#2089](https://github.com/actualbudget/actual/issues/2089)) — thanks @HansiWursti
- [#2093](https://github.com/actualbudget/actual/pull/2093) Fix missing divider bar issue [#1878](https://github.com/actualbudget/actual/issues/1878) — thanks @HansiWursti
- [#2096](https://github.com/actualbudget/actual/pull/2096) Fix category spending report (experimental) not loading [#1981](https://github.com/actualbudget/actual/issues/1981) — thanks @MatissJanis
- [#2099](https://github.com/actualbudget/actual/pull/2099) [Goals]: Fix over budget condition with using apply instead of overwrite — thanks @youngcw
- [#2100](https://github.com/actualbudget/actual/pull/2100) Goals: Don't run templates on non-hidden categories inside of hidden groups — thanks @youngcw
- [#2125](https://github.com/actualbudget/actual/pull/2125) Goals: Negate schedule amount to budget if income — thanks @mk-french
- [#2127](https://github.com/actualbudget/actual/pull/2127) Fix update transaction API bug — thanks @mk-french
- [#2140](https://github.com/actualbudget/actual/pull/2140) Fix imported transactions overriding reconciled (locked) transaction data — thanks @MatissJanis
- [#2141](https://github.com/actualbudget/actual/pull/2141) Fix filtering in rules page: apply the filter on the full data set instead of the limited (paginated) data set. — thanks @MatissJanis & @jasonmichalski
- [#2166](https://github.com/actualbudget/actual/pull/2166) Fix mobile transaction page amount input bug on iOS. — thanks @joel-jeremy

#### Maintenance

- [#1991](https://github.com/actualbudget/actual/pull/1991) Add some initial api tests for budgets and accounts — thanks @twk3
- [#1993](https://github.com/actualbudget/actual/pull/1993) Use Page component for mobile pages — thanks @joel-jeremy
- [#2004](https://github.com/actualbudget/actual/pull/2004) Convert BudgetTotals, GoCardlessLink, Import, WelcomeScreen components to Typescript. — thanks @MikesGlitch
- [#2005](https://github.com/actualbudget/actual/pull/2005) Maintenance: Update CashFlow.js to use typescript — thanks @lucasboebel
- [#2007](https://github.com/actualbudget/actual/pull/2007) Migrating the DateRange and UseReport files to typescript — thanks @ameekSinghUniversityAcc
- [#2009](https://github.com/actualbudget/actual/pull/2009) Migrating the util.js and chartTheme.js files to typescript — thanks @ghosetuhin
- [#2022](https://github.com/actualbudget/actual/pull/2022) Refactored `FixedSizeList` to TypeScript — thanks @MatissJanis
- [#2023](https://github.com/actualbudget/actual/pull/2023) Added more strict typings to `utils.ts` and some of its dependencies — thanks @MatissJanis
- [#2025](https://github.com/actualbudget/actual/pull/2025) Adding aria-labels to some buttons for greater accessibility — thanks @MikesGlitch
- [#2029](https://github.com/actualbudget/actual/pull/2029) Enable `react/no-children-prop` rule and fix the issues — thanks @MatissJanis
- [#2032](https://github.com/actualbudget/actual/pull/2032) Apply eslint prefer-const rule to loot-core server files. — thanks @joel-jeremy
- [#2033](https://github.com/actualbudget/actual/pull/2033) Apply ESLint prefer-const on components folder part 1 — thanks @joel-jeremy
- [#2034](https://github.com/actualbudget/actual/pull/2034) Apply ESLint prefer-const on components folder part 2 — thanks @joel-jeremy
- [#2036](https://github.com/actualbudget/actual/pull/2036) Add api tests for categories and category groups — thanks @twk3
- [#2048](https://github.com/actualbudget/actual/pull/2048) Fixes and updates to dark theme colors. — thanks @carkom
- [#2064](https://github.com/actualbudget/actual/pull/2064) Cleanup older unused version of react-router — thanks @twk3
- [#2065](https://github.com/actualbudget/actual/pull/2065) Fixing TypeScript issues when enabling `strictFunctionTypes`. — thanks @MatissJanis
- [#2066](https://github.com/actualbudget/actual/pull/2066) Fixing TypeScript issues when enabling `strictFunctionTypes` (pt.2). — thanks @MatissJanis
- [#2070](https://github.com/actualbudget/actual/pull/2070) Fixing TypeScript issues when enabling `strictFunctionTypes` (pt.3). — thanks @MatissJanis
- [#2074](https://github.com/actualbudget/actual/pull/2074) ci: add helpful bot comments if CI jobs fail. — thanks @MatissJanis
- [#2101](https://github.com/actualbudget/actual/pull/2101) Apply eslint filename extensions for jsx. — thanks @twk3
- [#2111](https://github.com/actualbudget/actual/pull/2111) eslint: disallow unnecessary curly braces — thanks @MatissJanis
- [#2112](https://github.com/actualbudget/actual/pull/2112) TypeScript: moving `DeleteFile` component to TS — thanks @MatissJanis
- [#2113](https://github.com/actualbudget/actual/pull/2113) Enable prefer-const ESLint rule project-wide — thanks @joel-jeremy

### Actual Server

Version: 24.1.0

#### Maintenance

- [#292](https://github.com/actualbudget/actual-server/pull/292) docs: updated the GoCardless integration instructions — thanks @MatissJanis

## 23.12.1

Release date: 2023-12-07

This release does not have any UI changes or feature improvements. It features only `actual-server` fix for Synology NAS users.

Bug report: https://github.com/actualbudget/actual/issues/2011

### Actual Server

Version: 23.12.1

#### Bugfix

- [#289](https://github.com/actualbudget/actual-server/pull/289) Store the migrations statestore in the datadir instead of the application root. — thanks @bjw-s

## 23.12.0

Release date: 2023-12-02

The release has the following notable improvements:

- Dark theme is complete and no longer an experimental feature
- Transactions are now locked after reconciling
- Mobile: account creation
- Mobile: pull-down-to-sync available in the budget page
- Mobile: swipe up in the footer menu to reveal more pages

We are also proud to announce two new experimental features:

- Custom reports (please report bugs/feedback [here](https://github.com/actualbudget/actual/issues/1918))
- Sankey report (please report bugs/feedback [here](https://github.com/actualbudget/actual/issues/1919))

### Actual

Version: 23.12.0

#### Features

- [#1739](https://github.com/actualbudget/actual/pull/1739) Added a Sankey chart report as an experimental feature. — thanks @shaankhosla
- [#1789](https://github.com/actualbudget/actual/pull/1789) Lock transactions after reconciliation. — thanks @zachwhelchel
- [#1791](https://github.com/actualbudget/actual/pull/1791) Create and implement a customizable charts page. Currently hidden under feature flag (experimental). To include ability to save charts and show tiles on Overview page (future PR) — thanks @carkom
- [#1925](https://github.com/actualbudget/actual/pull/1925) Dark theme is live!! — thanks @carkom

#### Enhancements

- [#1758](https://github.com/actualbudget/actual/pull/1758) Swipe up mobile navbar to reveal more menus. — thanks @joel-jeremy
- [#1780](https://github.com/actualbudget/actual/pull/1780) Goals: Add indicator of goal status. Add db entries for saving the goal, and for the template json. — thanks @shall0pass & @youngcw
- [#1788](https://github.com/actualbudget/actual/pull/1788) Added option to select in/out field during import. — thanks @Jessseee
- [#1798](https://github.com/actualbudget/actual/pull/1798) Consolidating and making more consistent the warning and upcoming colors. Also includes some dark mode fixes. — thanks @carkom
- [#1833](https://github.com/actualbudget/actual/pull/1833) Not allowed duplicated Category names in Category Groups — thanks @Shazib
- [#1853](https://github.com/actualbudget/actual/pull/1853) Mobile create account. — thanks @joel-jeremy
- [#1858](https://github.com/actualbudget/actual/pull/1858) Mobile budget pull down to sync. — thanks @joel-jeremy
- [#1862](https://github.com/actualbudget/actual/pull/1862) Allow month names and abbreviations in dates (e.g. "December 24 2020") when importing — thanks @jamescostian
- [#1874](https://github.com/actualbudget/actual/pull/1874) Standardizes mobile colors so that the mobile view feels much more unified. — thanks @carkom
- [#1876](https://github.com/actualbudget/actual/pull/1876) Support import of OFX transactions of type INVSTMTMSGSRSV1 — thanks @joel-jeremy
- [#1880](https://github.com/actualbudget/actual/pull/1880) Mobile report budget — thanks @joel-jeremy
- [#1887](https://github.com/actualbudget/actual/pull/1887) Updates dark theme sidebar color and clean up theme files. — thanks @carkom
- [#1900](https://github.com/actualbudget/actual/pull/1900) Larger mobile autocomplete component fonts and paddings. — thanks @joel-jeremy
- [#1944](https://github.com/actualbudget/actual/pull/1944) Create category rules during ynab imports — thanks @twk3
- [#1980](https://github.com/actualbudget/actual/pull/1980) Validates minimum node version to 18.12.0 for @actual-app/api npm package — thanks @Marethyu1

#### Bugfix

- [#1765](https://github.com/actualbudget/actual/pull/1765) Dark mode - darker tint for pageTextLink. — thanks @Evomatic
- [#1820](https://github.com/actualbudget/actual/pull/1820) Fix styling of transaction page on mobile. — thanks @KaiBelmo
- [#1836](https://github.com/actualbudget/actual/pull/1836) UPDATES NYNAB import to support importing transactions that contain sub transactions that are account transfers — thanks @Marethyu1
- [#1840](https://github.com/actualbudget/actual/pull/1840) Schedule creation modal notify user of weekend skip option — thanks @sethgillett
- [#1864](https://github.com/actualbudget/actual/pull/1864) Make Select All respect filters and splits — thanks @jamescostian
- [#1867](https://github.com/actualbudget/actual/pull/1867) Fix account filter for budgeted and offbudget accounts, fixes #1577 — thanks @sreetamdas
- [#1885](https://github.com/actualbudget/actual/pull/1885) Fix crash when hitting undo after applying a rule to some transactions — thanks @jfdoming
- [#1911](https://github.com/actualbudget/actual/pull/1911) Fixing duplicate color issue. — thanks @carkom
- [#1916](https://github.com/actualbudget/actual/pull/1916) Fix mobile accounts page padding regression. — thanks @joel-jeremy
- [#1917](https://github.com/actualbudget/actual/pull/1917) Goals: Fix infinite loop situation with Schedule keyword — thanks @shall0pass
- [#1921](https://github.com/actualbudget/actual/pull/1921) Experimental OFX parser: Support multiple months in OFX file — thanks @joel-jeremy
- [#1926](https://github.com/actualbudget/actual/pull/1926) Fix issue with electron builds being stuck on a blank screen. — thanks @Shazib
- [#1929](https://github.com/actualbudget/actual/pull/1929) Fix flickering scroll bar that may appear when interacting with the new transaction input amount. — thanks @miqh
- [#1930](https://github.com/actualbudget/actual/pull/1930) Bug fixes for custom reports. — thanks @carkom
- [#1933](https://github.com/actualbudget/actual/pull/1933) Fix switching budget from rollover budget to report budget and immediately back does not work — thanks @paulsukow
- [#1934](https://github.com/actualbudget/actual/pull/1934) Sets minimum node version to 18.12.0 for @actual-app/api npm package — thanks @Marethyu1
- [#1938](https://github.com/actualbudget/actual/pull/1938) Fix space-comma format for newer NodeJS versions (18.18, and 21.x), fixes #1937 — thanks @twk3
- [#1951](https://github.com/actualbudget/actual/pull/1951) Consistent button sizes in budget title bar — thanks @joel-jeremy
- [#1955](https://github.com/actualbudget/actual/pull/1955) "Transfer" and "Off Budget" categories in mobile transaction page — thanks @joel-jeremy
- [#1962](https://github.com/actualbudget/actual/pull/1962) Fix broken modals. Unlock transactions moved to another account. — thanks @zachwhelchel
- [#1965](https://github.com/actualbudget/actual/pull/1965) Fix mobile budget cell save issue — thanks @joel-jeremy
- [#1970](https://github.com/actualbudget/actual/pull/1970) Style: change GoCardless success button color — thanks @MatissJanis
- [#1975](https://github.com/actualbudget/actual/pull/1975) Bug fixes for cancel add category group. — thanks @williamk19
- [#1976](https://github.com/actualbudget/actual/pull/1976) Fix bug in rule transaction apply preventing amount overrides — thanks @jfdoming
- [#1984](https://github.com/actualbudget/actual/pull/1984) Goals: Fix Schedule over-budget condition — thanks @shall0pass
- [#1987](https://github.com/actualbudget/actual/pull/1987) Fix rule ranker in API. — thanks @carkom
- [#1992](https://github.com/actualbudget/actual/pull/1992) Fix locked amount sign in schedule editor — thanks @youngcw
- [#2000](https://github.com/actualbudget/actual/pull/2000) Goals: Fix priority sorting — thanks @youngcw

#### Maintenance

- [#1834](https://github.com/actualbudget/actual/pull/1834) Convert Titlebar, BudgetPageHeader, DynamicBudgetTable, Tooltips components to Typescript. — thanks @MikesGlitch
- [#1860](https://github.com/actualbudget/actual/pull/1860) Added dark mode VRT (screenshot) tests — thanks @MatissJanis
- [#1868](https://github.com/actualbudget/actual/pull/1868) Consolidating colors so they are more consistent across the app from one page to the next — thanks @carkom
- [#1871](https://github.com/actualbudget/actual/pull/1871) Consolidating colors so they are more consistent across the app from one page to the next. — thanks @carkom
- [#1875](https://github.com/actualbudget/actual/pull/1875) Removing the last of the static colors and replacing with theme colors. — thanks @carkom
- [#1879](https://github.com/actualbudget/actual/pull/1879) Convert BudgetSummaries, MonthPicker, SidebarCategory components to Typescript. — thanks @MikesGlitch
- [#1888](https://github.com/actualbudget/actual/pull/1888) Goals: Move goal target calculations to individual files. — thanks @shall0pass
- [#1893](https://github.com/actualbudget/actual/pull/1893) Enabled `react/no-unstable-nested-components` eslint rule. — thanks @MatissJanis
- [#1895](https://github.com/actualbudget/actual/pull/1895) Add budget tables to AQL schema — thanks @youngcw
- [#1897](https://github.com/actualbudget/actual/pull/1897) Convert ExpenseGroup, ExpenseCategory, IncomeCategory components to Typescript. — thanks @MikesGlitch
- [#1902](https://github.com/actualbudget/actual/pull/1902) Upgrade `yarn` to v4 and better-sqlite3 to v9.1.1. — thanks @MatissJanis
- [#1909](https://github.com/actualbudget/actual/pull/1909) Type hardening action operator in rules.tsx — thanks @Marethyu1
- [#1923](https://github.com/actualbudget/actual/pull/1923) Convert CloseAccount, AccountAutocomplete, SavedFilterAutocomplete, PayeeAutocomplete components to Typescript. — thanks @MikesGlitch
- [#1936](https://github.com/actualbudget/actual/pull/1936) Refactor AmountInput component to TypeScript. — thanks @kymckay
- [#1941](https://github.com/actualbudget/actual/pull/1941) Ported `GoCardless` file to TypeScript — thanks @MatissJanis
- [#1942](https://github.com/actualbudget/actual/pull/1942) Ported `global-events` to TypeScript — thanks @MatissJanis
- [#1946](https://github.com/actualbudget/actual/pull/1946) Refactor DiscoverSchedules component to tsx and enrich types for schedules discover endpoint. — thanks @muhsinkamil
- [#1948](https://github.com/actualbudget/actual/pull/1948) Refactor Payee table to TypeScript and harden generic `Table` component typing. — thanks @kymckay
- [#1949](https://github.com/actualbudget/actual/pull/1949) eslint: disallow using 'var': no-var rule — thanks @MatissJanis
- [#1950](https://github.com/actualbudget/actual/pull/1950) Split up large payee management components file. — thanks @kymckay
- [#1956](https://github.com/actualbudget/actual/pull/1956) ESLint prefer-const rule — thanks @joel-jeremy
- [#1958](https://github.com/actualbudget/actual/pull/1958) ESLint prefer-const rule — thanks @joel-jeremy
- [#1959](https://github.com/actualbudget/actual/pull/1959) Eslint: enable object-shorthand:properties eslint rule — thanks @MatissJanis
- [#1960](https://github.com/actualbudget/actual/pull/1960) Make screenshot comparisons more strict to improve reliability — thanks @MatissJanis
- [#1972](https://github.com/actualbudget/actual/pull/1972) Update ConfirmCategoryDelete, GoCardlessExternalMsg, ManageRulesModal to tsx — thanks @MikesGlitch

### Actual Server

Version: 23.12.0

#### Enhancements

- [#267](https://github.com/actualbudget/actual-server/pull/267) Ability to add and run database/fs migrations — thanks @MatissJanis
- [#282](https://github.com/actualbudget/actual-server/pull/282) Improved error handling of GoCardless issues — thanks @MatissJanis

#### Bugfix

- [#274](https://github.com/actualbudget/actual-server/pull/274) Add "docker.io/" registry prefix to docker compose image — thanks @Valloric
- [#275](https://github.com/actualbudget/actual-server/pull/275) Fix: add missing migrations folder for docker — thanks @MatissJanis
- [#278](https://github.com/actualbudget/actual-server/pull/278) Fix: GoCardless bank sync not working as expected after last migration PR merge — thanks @MatissJanis
- [#281](https://github.com/actualbudget/actual-server/pull/281) Fix: `ERR_UNSUPPORTED_ESM_URL_SCHEME` by upgrading node-migrate to v2.0.1 — thanks @MikesGlitch & @MatissJanis
- [#283](https://github.com/actualbudget/actual-server/pull/283) Fix: non-unique transactionId values for Belfius bank causing missing data. — thanks @Nudded
- [#285](https://github.com/actualbudget/actual-server/pull/285) Fix: add fixes for BNP Paribas Fortis and Hello Bank — thanks @feliciaan

#### Maintenance

- [#277](https://github.com/actualbudget/actual-server/pull/277) Upgrade `yarn` to v4 and `better-sqlite3` to v9.1.1 — thanks @MatissJanis

## 23.11.0

Release date: 2023-11-04

The release has the following notable improvements:

- Mobile: budget management - editing amounts, renaming names, etc.
- Mobile: hide navbar when scrolling down
- Web: sync when clicking "ctrl+s" or "cmd+s"
- Desktop app: stability improvements

### Actual

Version: 23.11.0

#### Enhancements

- [#1662](https://github.com/actualbudget/actual/pull/1662) Editable mobile budget cells — thanks @joel-jeremy & @dmlazaro
- [#1720](https://github.com/actualbudget/actual/pull/1720) Goals: speedup by only run the requested priority levels, skip others — thanks @youngcw
- [#1724](https://github.com/actualbudget/actual/pull/1724) Consolidate notice colors. — thanks @carkom
- [#1737](https://github.com/actualbudget/actual/pull/1737) Various mobile category and group functionalities. — thanks @joel-jeremy
- [#1740](https://github.com/actualbudget/actual/pull/1740) Update the NetWorth graph to use the Recharts library. — thanks @shaankhosla
- [#1745](https://github.com/actualbudget/actual/pull/1745) Hide mobile nav bar when scrolling — thanks @joel-jeremy & @MatissJanis
- [#1756](https://github.com/actualbudget/actual/pull/1756) Consolidating and making consistent error colors across all pages in the app. — thanks @carkom
- [#1759](https://github.com/actualbudget/actual/pull/1759) Allow linked child transactions. — thanks @joel-jeremy
- [#1770](https://github.com/actualbudget/actual/pull/1770) Sync on Ctrl+S — thanks @Compositr & @shaankhosla
- [#1781](https://github.com/actualbudget/actual/pull/1781) Inline mobile edits. — thanks @joel-jeremy
- [#1795](https://github.com/actualbudget/actual/pull/1795) Dark Theme: add theming to budget table where it was missing — thanks @youngcw
- [#1799](https://github.com/actualbudget/actual/pull/1799) Consolidating and making consistent page colors — thanks @carkom
- [#1800](https://github.com/actualbudget/actual/pull/1800) Fixes dark mode issues: server status color, and upcoming pill on schedules page — thanks @carkom
- [#1802](https://github.com/actualbudget/actual/pull/1802) Mobile balance cover/transfer/rollover overspending — thanks @joel-jeremy

#### Bugfix

- [#1694](https://github.com/actualbudget/actual/pull/1694) Desktop: reconnect to web-sockets if connection lost or server restarted — thanks @MatissJanis
- [#1750](https://github.com/actualbudget/actual/pull/1750) End of month cleanup - fixed condition that caused an error with null carryover value — thanks @shall0pass
- [#1751](https://github.com/actualbudget/actual/pull/1751) Prevent parent transaction being added to transfer account when splitting an existing transaction. — thanks @joel-jeremy
- [#1753](https://github.com/actualbudget/actual/pull/1753) Goals - Fix schedules 'in between' calculation — thanks @shall0pass
- [#1774](https://github.com/actualbudget/actual/pull/1774) Fix selecting delimiters in CSV options when uploading a CSV; it will apply to parsing. Also added a new delimiter '|'. — thanks @KaiBelmo
- [#1783](https://github.com/actualbudget/actual/pull/1783) Fix alignment of mobile budget header elements. — thanks @joel-jeremy
- [#1797](https://github.com/actualbudget/actual/pull/1797) Adjust casing of theme options for consistent presentation. — thanks @miqh
- [#1808](https://github.com/actualbudget/actual/pull/1808) Fix flaky mobile back button on account transactions. — thanks @joel-jeremy
- [#1819](https://github.com/actualbudget/actual/pull/1819) Fix styling on cash-flow graph. — thanks @shaankhosla
- [#1824](https://github.com/actualbudget/actual/pull/1824) Allow categorise transfer to off budget accounts on mobile — thanks @Kit-p
- [#1844](https://github.com/actualbudget/actual/pull/1844) Mobile: Fix mobile budget click handlers — thanks @joel-jeremy
- [#1855](https://github.com/actualbudget/actual/pull/1855) Fix: add missing top border for menu popover in budget page — thanks @MatissJanis
- [#1856](https://github.com/actualbudget/actual/pull/1856) Fix: bring back rollover arrows in budget page — thanks @MatissJanis

#### Maintenance

- [#1743](https://github.com/actualbudget/actual/pull/1743) refactor the following to tsx: IncomeGroup, IncomeHeader, MonthsContext, RenderMonths, SidebarGroup. — thanks @Jod929
- [#1755](https://github.com/actualbudget/actual/pull/1755) Convert CreateAccount and CreateEncryptionKey components to TypeScript. — thanks @MikesGlitch
- [#1768](https://github.com/actualbudget/actual/pull/1768) Convert BudgetSummary modal(mobile) and CreateLocalAccounts components to TypeScript. — thanks @MikesGlitch
- [#1776](https://github.com/actualbudget/actual/pull/1776) Convert DateSelect component to TypeScript and update category query type. — thanks @MikesGlitch
- [#1784](https://github.com/actualbudget/actual/pull/1784) Convert FixEncryptionKey, Loading, AnimatedLoading components to TypeScript and update get-payee query type. — thanks @MikesGlitch
- [#1785](https://github.com/actualbudget/actual/pull/1785) Update generated icons to typescript — thanks @MikesGlitch
- [#1814](https://github.com/actualbudget/actual/pull/1814) Added 2 new VRT tests for reports. — thanks @shaankhosla
- [#1823](https://github.com/actualbudget/actual/pull/1823) Convert Sort Utils, DisplayId, PlaidExternalMsg components to Typescript — thanks @MikesGlitch

### Actual Server

Version: 23.11.0

#### Maintenance

- [#260](https://github.com/actualbudget/actual-server/pull/260) Removing deprecated `jlongster/actual-server` — thanks @MatissJanis
- [#262](https://github.com/actualbudget/actual-server/pull/262) Add github issue templates — thanks @MatissJanis
- [#268](https://github.com/actualbudget/actual-server/pull/268) Upgrade `better-sqlite3` to v8.6.0 to align with the version used in frontend — thanks @MatissJanis

## 23.10.0

Release date: 2023-10-04

### Actual

Version: 23.10.0

#### Features

- [#1651](https://github.com/actualbudget/actual/pull/1651) Add spent column to mobile view — thanks @Crazypkr1099
- [#1663](https://github.com/actualbudget/actual/pull/1663) Mobile: pull down to trigger a bank-sync — thanks @MatissJanis

#### Enhancements

- [#1487](https://github.com/actualbudget/actual/pull/1487) Phase three of dark theme, to include schedules/payees/sidebar — thanks @biohzrddd & @carkom
- [#1503](https://github.com/actualbudget/actual/pull/1503) Phase four of dark theme, to include manager/modals — thanks @biohzrddd & @carkom
- [#1512](https://github.com/actualbudget/actual/pull/1512) Phase five of dark theme, to include Reports/settings — thanks @biohzrddd & @carkom
- [#1513](https://github.com/actualbudget/actual/pull/1513) Last phase of dark theme, to include budget and global files — thanks @biohzrddd & @carkom
- [#1587](https://github.com/actualbudget/actual/pull/1587) Support markdown in notes — thanks @OlegWock
- [#1592](https://github.com/actualbudget/actual/pull/1592) Make reports more responsive. — thanks @OlegWock
- [#1639](https://github.com/actualbudget/actual/pull/1639) Update `BUDGETED` labels in mobile accounts page to `FOR BUDGET` to be consistent with desktop labels. — thanks @joel-jeremy
- [#1648](https://github.com/actualbudget/actual/pull/1648) Fix mobile pages "back" behaviors. — thanks @joel-jeremy
- [#1709](https://github.com/actualbudget/actual/pull/1709) Enhance Y-Axis Scaling on Net Worth Graph — thanks @Crazypkr1099
- [#1723](https://github.com/actualbudget/actual/pull/1723) Changed the default number of months shown in the Cash Flow report from 30 to 5. — thanks @shaankhosla

#### Bugfix

- [#1634](https://github.com/actualbudget/actual/pull/1634) Fix pressing Enter on Encryption Key cancels entry instead of update the key — thanks @syukronrm
- [#1645](https://github.com/actualbudget/actual/pull/1645) Fix navigateToSchedule prop. — thanks @joel-jeremy
- [#1646](https://github.com/actualbudget/actual/pull/1646) Fix blur performance issue in Safari. — thanks @joel-jeremy
- [#1649](https://github.com/actualbudget/actual/pull/1649) Fix QFX import issues reported in v23.9.0. — thanks @joel-jeremy
- [#1654](https://github.com/actualbudget/actual/pull/1654) Don't show hidden groups on mobile — thanks @youngcw
- [#1656](https://github.com/actualbudget/actual/pull/1656) Don't show hidden income categories on mobile — thanks @youngcw
- [#1657](https://github.com/actualbudget/actual/pull/1657) Fix signup page not allowing to use domains without protocol — thanks @MatissJanis
- [#1665](https://github.com/actualbudget/actual/pull/1665) Mobile: fix sync button design — thanks @MatissJanis
- [#1669](https://github.com/actualbudget/actual/pull/1669) Mobile: fix schedule status label positioning — thanks @MatissJanis
- [#1678](https://github.com/actualbudget/actual/pull/1678) Fixes the reconciliation tooltip to use the cleared balance instead of the balance from all transactions — thanks @shaankhosla
- [#1679](https://github.com/actualbudget/actual/pull/1679) Mobile: Show true name of income group — thanks @youngcw
- [#1681](https://github.com/actualbudget/actual/pull/1681) Category autocomplete doesn't include unselectable category groups now — thanks @shaankhosla
- [#1687](https://github.com/actualbudget/actual/pull/1687) Fix a checkbox label sometimes appearing in multiple lines in the schedules modal — thanks @MatissJanis
- [#1698](https://github.com/actualbudget/actual/pull/1698) Mobile account transaction list: Restore sticky date section headers — thanks @trevdor
- [#1703](https://github.com/actualbudget/actual/pull/1703) fixing a darkTheme regression in sidebar account sync status — thanks @carkom
- [#1706](https://github.com/actualbudget/actual/pull/1706) Mobile: fix transaction list scrolling requiring a previous interaction before scroll happens — thanks @MatissJanis
- [#1708](https://github.com/actualbudget/actual/pull/1708) fixing filter transaction to show empty note instead of showing error "Value cannot be empty" — thanks @syukronrm
- [#1718](https://github.com/actualbudget/actual/pull/1718) Goals: fix bug in report budget templates, and add a speedup — thanks @youngcw
- [#1721](https://github.com/actualbudget/actual/pull/1721) Redirect back to budget page if non-existing pages accessed — thanks @MatissJanis
- [#1728](https://github.com/actualbudget/actual/pull/1728) Keep schedule name after completion or recreation — thanks @shaankhosla
- [#1729](https://github.com/actualbudget/actual/pull/1729) Fix bug that makes the schedule search bar shrink when there's many schedules. — thanks @shaankhosla
- [#1738](https://github.com/actualbudget/actual/pull/1738) Goals - Fixed an overbudgeting condition — thanks @shall0pass
- [#1752](https://github.com/actualbudget/actual/pull/1752) couple small regression fixes — thanks @carkom

#### Maintenance

- [#1542](https://github.com/actualbudget/actual/pull/1542) Remove usage of glamor CSSProperties — thanks @joel-jeremy
- [#1566](https://github.com/actualbudget/actual/pull/1566) Convert budget page component from class component to functional — thanks @MatissJanis
- [#1584](https://github.com/actualbudget/actual/pull/1584) Break apart budget/misc.js — thanks @joel-jeremy
- [#1597](https://github.com/actualbudget/actual/pull/1597) Use `useCategories` hook everywhere categories are accessed. — thanks @MatissJanis
- [#1599](https://github.com/actualbudget/actual/pull/1599) Convert eslint rules from "error" to "warn" to improve dev-experience; CI jobs treat warnings as errors, so we still have the same level of protection, but the local-dev experience is slightly improved — thanks @MatissJanis
- [#1600](https://github.com/actualbudget/actual/pull/1600) Experimental OFX parser meant to replace node-libofx — thanks @joel-jeremy
- [#1614](https://github.com/actualbudget/actual/pull/1614) Rename CategorySelect to CategoryAutocomplete — thanks @joel-jeremy
- [#1630](https://github.com/actualbudget/actual/pull/1630) Replace usage of format with useFormat hook — thanks @joel-jeremy
- [#1632](https://github.com/actualbudget/actual/pull/1632) Upgraded `absurd-sql` and removed `patch-package` dependency — thanks @MatissJanis
- [#1637](https://github.com/actualbudget/actual/pull/1637) Remove glamor ...css syntax. — thanks @joel-jeremy
- [#1641](https://github.com/actualbudget/actual/pull/1641) VRT: set a static version and unmask more regions for the tests — thanks @MatissJanis
- [#1643](https://github.com/actualbudget/actual/pull/1643) Upgraded `better-sqlite3` to 8.6.0 in order to fix electron-app data export crash — thanks @MatissJanis
- [#1644](https://github.com/actualbudget/actual/pull/1644) Refactor Schedules to tsx. — thanks @muhsinkamil
- [#1650](https://github.com/actualbudget/actual/pull/1650) Use swc-loader. — thanks @joel-jeremy
- [#1658](https://github.com/actualbudget/actual/pull/1658) Electron: improving operating system detection — thanks @MatissJanis
- [#1659](https://github.com/actualbudget/actual/pull/1659) Enable SWC sourceMaps. — thanks @joel-jeremy
- [#1660](https://github.com/actualbudget/actual/pull/1660) Migrate some components to TypeScript. — thanks @doggan
- [#1668](https://github.com/actualbudget/actual/pull/1668) Cleanup glamor style properties left behind as result of merge resolution. — thanks @joel-jeremy
- [#1670](https://github.com/actualbudget/actual/pull/1670) Refactor budget/IncomeHeader to tsx — thanks @Jod929
- [#1672](https://github.com/actualbudget/actual/pull/1672) Added mock schedules to the test budget to improve reliability and testing experience — thanks @MatissJanis
- [#1674](https://github.com/actualbudget/actual/pull/1674) Upgrade electron dependencies — thanks @MatissJanis
- [#1677](https://github.com/actualbudget/actual/pull/1677) Moving 'rules' server action handlers into a separate file — thanks @MatissJanis
- [#1680](https://github.com/actualbudget/actual/pull/1680) Typescript: hardening data entity types — thanks @MatissJanis
- [#1688](https://github.com/actualbudget/actual/pull/1688) Remove `privacyMode` feature flag as this feature is GA — thanks @MatissJanis
- [#1691](https://github.com/actualbudget/actual/pull/1691) Refactor SchedulesTable and its components to tsx. — thanks @muhsinkamil
- [#1692](https://github.com/actualbudget/actual/pull/1692) CI: do not cancel active Github jobs on master branch — thanks @MatissJanis
- [#1701](https://github.com/actualbudget/actual/pull/1701) Add a common component for AnchorLink and ButtonLink — thanks @th3c0d3br34ker
- [#1705](https://github.com/actualbudget/actual/pull/1705) Updating mobile icon to have no white border — thanks @MatissJanis
- [#1707](https://github.com/actualbudget/actual/pull/1707) Remove unnecessary react-error-overlay manual resolution — thanks @MatissJanis
- [#1722](https://github.com/actualbudget/actual/pull/1722) Refactor budget/BudgetMonthCountContext to tsx. — thanks @Jod929
- [#1725](https://github.com/actualbudget/actual/pull/1725) Add support for type 'link' in Button component. — thanks @th3c0d3br34ker
- [#1733](https://github.com/actualbudget/actual/pull/1733) Consolidate useMergedRefs hook and convert it to TypeScript. — thanks @MikesGlitch

### Actual Server

Version: 23.10.0

#### Features

- [#245](https://github.com/actualbudget/actual-server/pull/245) Make upload limits configurable via env vars to allow for larger files to be uploaded. — thanks @DistroByte

#### Enhancements

- [#257](https://github.com/actualbudget/actual-server/pull/257) Add GoCardless integration for Spar Nord DK — thanks @Aarup

#### Maintenance

- [#265](https://github.com/actualbudget/actual-server/pull/265) Make edge builds fetch master builds from correct repository. — thanks @kyrias

## 23.9.0

Release date: 2023-09-03

**Docker tag: 23.9.0**

### Actual

Version: 23.9.0

#### Features

- [#1340](https://github.com/actualbudget/actual/pull/1340) Add editing / adding transactions on mobile devices (via an initial port of the old React Native UI) — thanks @Cldfire
- [#1382](https://github.com/actualbudget/actual/pull/1382) Add category spending report — thanks @kyrias & @ovbm
- [#1623](https://github.com/actualbudget/actual/pull/1623) Releasing privacy mode as a supported feature — thanks @joel-jeremy & @MatissJanis

#### Enhancements

- [#1436](https://github.com/actualbudget/actual/pull/1436) Phase one of dark theme, to include filters/rules/transaction tables — thanks @biohzrddd & @carkom
- [#1455](https://github.com/actualbudget/actual/pull/1455) Show projected balance when creating a new transaction — thanks @joel-jeremy
- [#1468](https://github.com/actualbudget/actual/pull/1468) Improved error handling for export functionality — thanks @MatissJanis
- [#1480](https://github.com/actualbudget/actual/pull/1480) Update Accounts files with dark theme changes — thanks @biohzrddd & @carkom
- [#1482](https://github.com/actualbudget/actual/pull/1482) eslint rule for capturing colors/themes — thanks @carkom
- [#1484](https://github.com/actualbudget/actual/pull/1484) Fetch GoCardless transactions from the last 90 days or since first transaction — thanks @kyrias
- [#1491](https://github.com/actualbudget/actual/pull/1491) Add loading indicators to reports page — thanks @MatissJanis
- [#1493](https://github.com/actualbudget/actual/pull/1493) Stop setting `endDate` when fetching GoCardless transactions — thanks @kyrias
- [#1499](https://github.com/actualbudget/actual/pull/1499) Rely on date determined by server for GoCardless transactions — thanks @kyrias
- [#1505](https://github.com/actualbudget/actual/pull/1505) Allow schedules to skip weekends, and automatically reschedule to before or after the weekend — thanks @pole95
- [#1515](https://github.com/actualbudget/actual/pull/1515) Import category notes from YNAB4 exports — thanks @kyrias
- [#1545](https://github.com/actualbudget/actual/pull/1545) Mobile: add transaction creation button in the footer — thanks @MatissJanis
- [#1548](https://github.com/actualbudget/actual/pull/1548) Category spending: improving the visual style of the side-nav — thanks @MatissJanis
- [#1549](https://github.com/actualbudget/actual/pull/1549) Trigger a sync when the user returns to Actual in order to present fresh data — thanks @Cldfire
- [#1559](https://github.com/actualbudget/actual/pull/1559) Don't update transaction date when syncing from GoCardless — thanks @kyrias
- [#1573](https://github.com/actualbudget/actual/pull/1573) Show all payees by default for child transactions — thanks @kyrias
- [#1580](https://github.com/actualbudget/actual/pull/1580) Schedule page privacy filter — thanks @joel-jeremy
- [#1631](https://github.com/actualbudget/actual/pull/1631) Imports: ability to toggle on/off the fallback logic for payee field (OFX imports) — thanks @MatissJanis

#### Bugfix

- [#1402](https://github.com/actualbudget/actual/pull/1402) Fix bug where all Account Transaction rows would be re-rendered on hover of a single Transaction row — thanks @biohzrddd
- [#1465](https://github.com/actualbudget/actual/pull/1465) Fixed clearing split transactions when importing matched transactions — thanks @kstockk
- [#1481](https://github.com/actualbudget/actual/pull/1481) Goals: Ignore hidden categories when applying templates — thanks @shall0pass
- [#1486](https://github.com/actualbudget/actual/pull/1486) Fix mobile account view — thanks @Cldfire
- [#1494](https://github.com/actualbudget/actual/pull/1494) Fix transactions button background color — thanks @Cldfire
- [#1501](https://github.com/actualbudget/actual/pull/1501) Fix collapsed schedules table in Link Schedule modal — thanks @trevdor
- [#1508](https://github.com/actualbudget/actual/pull/1508) Show all available transaction icons - transfer & schedule — thanks @MatissJanis
- [#1518](https://github.com/actualbudget/actual/pull/1518) Fix incorrect cashflow balance — thanks @martinfrench92
- [#1526](https://github.com/actualbudget/actual/pull/1526) Show the correct payee of scheduled transactions on "For budget" account page — thanks @kyrias
- [#1529](https://github.com/actualbudget/actual/pull/1529) Fix nYNAB importer when fractional budget amounts are used — thanks @MatissJanis
- [#1530](https://github.com/actualbudget/actual/pull/1530) Fix light mode regressions introduced with experimental dark mode changes — thanks @MatissJanis
- [#1531](https://github.com/actualbudget/actual/pull/1531) Fix transaction table hover effects — thanks @MatissJanis
- [#1533](https://github.com/actualbudget/actual/pull/1533) Fix schedule colors in transaction table — thanks @MatissJanis
- [#1539](https://github.com/actualbudget/actual/pull/1539) Mobile: Don't show hidden categories — thanks @shall0pass
- [#1540](https://github.com/actualbudget/actual/pull/1540) Mobile: Show the correct To Budget amount on Budget Summary — thanks @shall0pass
- [#1541](https://github.com/actualbudget/actual/pull/1541) Fix more dark mode regressions - transaction table, csv import modal — thanks @MatissJanis
- [#1546](https://github.com/actualbudget/actual/pull/1546) Mobile: hide sync button when sync is not active — thanks @MatissJanis
- [#1547](https://github.com/actualbudget/actual/pull/1547) Reset reconciliation bar when switching accounts — thanks @MatissJanis
- [#1550](https://github.com/actualbudget/actual/pull/1550) Fixed expanding mobile header, aligned elements center — thanks @zigamacele
- [#1551](https://github.com/actualbudget/actual/pull/1551) Mobile: transaction entry screen should apply the same negative/positive logic to Amount whether or not it is focused for editing at the time Add Transaction is pressed — thanks @trevdor
- [#1552](https://github.com/actualbudget/actual/pull/1552) Unified fatal error design — thanks @zigamacele
- [#1563](https://github.com/actualbudget/actual/pull/1563) Fix Link Schedules modal list of schedules growing too long — thanks @trevdor
- [#1571](https://github.com/actualbudget/actual/pull/1571) Fix collapsed linked transactions table in Schedule editor modal — thanks @trevdor
- [#1579](https://github.com/actualbudget/actual/pull/1579) Goals: Fix percentage goals overwriting any previous goal values — thanks @youngcw
- [#1581](https://github.com/actualbudget/actual/pull/1581) Fix split transaction deposits parent transaction amount to off-budget account instead of the child transaction amount — thanks @joel-jeremy
- [#1583](https://github.com/actualbudget/actual/pull/1583) Fix to open transaction date picker when clicked while it's focused — thanks @joel-jeremy
- [#1604](https://github.com/actualbudget/actual/pull/1604) Mobile: fix regression of Accounts page theme — thanks @trevdor
- [#1607](https://github.com/actualbudget/actual/pull/1607) Mobile: Fix text color in account autocomplete dialog — thanks @shall0pass
- [#1613](https://github.com/actualbudget/actual/pull/1613) Close open modals when navigating to a different URL — thanks @joel-jeremy
- [#1622](https://github.com/actualbudget/actual/pull/1622) Fix filtering in transaction table not working — thanks @MatissJanis
- [#1625](https://github.com/actualbudget/actual/pull/1625) Mobile: Fix bug where tapping a date heading in an account transaction list scrolls the list to the top — thanks @trevdor

#### Maintenance

- [#1270](https://github.com/actualbudget/actual/pull/1270) Remove second modal implementation — thanks @j-f1
- [#1469](https://github.com/actualbudget/actual/pull/1469) add development theme to list of theme options — thanks @carkom & @biohzrddd
- [#1477](https://github.com/actualbudget/actual/pull/1477) Update product screenshot in README.md — thanks @adamkelly86
- [#1479](https://github.com/actualbudget/actual/pull/1479) Migrate hooks from native JS to TypeScript — thanks @MatissJanis
- [#1492](https://github.com/actualbudget/actual/pull/1492) Add `plugin:react/recommended` eslint config and fix some issues — thanks @MatissJanis
- [#1517](https://github.com/actualbudget/actual/pull/1517) Extract rules components into individual files — thanks @MatissJanis
- [#1521](https://github.com/actualbudget/actual/pull/1521) Add e2e tests for mobile views — thanks @MatissJanis
- [#1532](https://github.com/actualbudget/actual/pull/1532) Migration some components to typescript — thanks @joel-jeremy
- [#1535](https://github.com/actualbudget/actual/pull/1535) Port App to functional component — thanks @joel-jeremy
- [#1553](https://github.com/actualbudget/actual/pull/1553) Add visual regression tests — thanks @MatissJanis
- [#1565](https://github.com/actualbudget/actual/pull/1565) Refactor MonthCountSelector to tsx. — thanks @Jod929
- [#1590](https://github.com/actualbudget/actual/pull/1590) Improving e2e test stability by forcing a specific date — thanks @MatissJanis
- [#1591](https://github.com/actualbudget/actual/pull/1591) Mark inactive PRs as stale and auto-close after 30 days — thanks @MatissJanis
- [#1602](https://github.com/actualbudget/actual/pull/1602) Refactor MobileTable to tsx. — thanks @Jod929
- [#1605](https://github.com/actualbudget/actual/pull/1605) VRT: increasing strictness and adding datepicker test — thanks @MatissJanis

### Actual Server

Version: 23.9.0

#### Enhancements

- [#237](https://github.com/actualbudget/actual-server/pull/237) Add all integration for all Bank Norwegian branches to the GoCardless support — thanks @kyrias
- [#239](https://github.com/actualbudget/actual-server/pull/239) Add American Express AESUDEF1 GoCardless bank integration — thanks @kyrias
- [#241](https://github.com/actualbudget/actual-server/pull/241) Make `endDate` field optional when downloading GoCardless transactions — thanks @kyrias
- [#242](https://github.com/actualbudget/actual-server/pull/242) Add GoCardless integration for Fintro BE to use additional transaction information — thanks @CharlieMK
- [#243](https://github.com/actualbudget/actual-server/pull/243) Decide on transaction date during GoCardless transaction normalization — thanks @kyrias
- [#244](https://github.com/actualbudget/actual-server/pull/244) Add GoCardless integration for Danske Bank Private NO — thanks @LudvigHz
- [#248](https://github.com/actualbudget/actual-server/pull/248) Disable the Express "Powered By" HTTP header for enhanced security — thanks @dylmye

#### Bugfix

- [#249](https://github.com/actualbudget/actual-server/pull/249) Fix config file not being loaded from the project root by default — thanks @UnexomWid

## 23.8.1

Release date: 2023-08-07

**Docker tag: 23.8.1**

### Actual

Version: 23.8.1

#### Enhancements

- [#1446](https://github.com/actualbudget/actual/pull/1446) Sentence case in menus — thanks @joel-jeremy
- [#1447](https://github.com/actualbudget/actual/pull/1447) Reports privacy filter — thanks @joel-jeremy
- [#1451](https://github.com/actualbudget/actual/pull/1451) Add option on import transactions screen to mark the transactions as cleared/uncleared — thanks @kstockk

#### Bugfix

- [#1448](https://github.com/actualbudget/actual/pull/1448) Goals: Fix 'up to' calculation to include current month spending — thanks @shall0pass
- [#1450](https://github.com/actualbudget/actual/pull/1450) fix Eye.js to change color dynamically based on style element passed to it. — thanks @carkom
- [#1452](https://github.com/actualbudget/actual/pull/1452) Goals: Schedules allow filling for future months — thanks @shall0pass
- [#1456](https://github.com/actualbudget/actual/pull/1456) Fix the mobile footer color back to the previous version — thanks @aleetsaiya
- [#1458](https://github.com/actualbudget/actual/pull/1458) In some situations the text in the Select component will be too big, which will make the inner vertical scrollbar appear. This PR is to hide the vertical scrollbar. — thanks @aleetsaiya
- [#1460](https://github.com/actualbudget/actual/pull/1460) Fix transparent background on titlebar. — thanks @carkom
- [#1461](https://github.com/actualbudget/actual/pull/1461) crdt: making the package fully TypeScript strict — thanks @MatissJanis
- [#1462](https://github.com/actualbudget/actual/pull/1462) Fix import from nYNAB and error-handling of other importers — thanks @MatissJanis
- [#1463](https://github.com/actualbudget/actual/pull/1463) Fix creating a new schedule with the same name as a deleted schedule — thanks @MatissJanis
- [#1464](https://github.com/actualbudget/actual/pull/1464) Goals: Applying templates would zero non-templated categories — thanks @shall0pass
- [#1473](https://github.com/actualbudget/actual/pull/1473) Fix approximate schedule values showing in balance pill when selected — thanks @MatissJanis
- [#1473](https://github.com/actualbudget/actual/pull/1473) Fix approximate schedule values showing in balance pill when selected — thanks @MatissJanis

#### Maintenance

- [#1431](https://github.com/actualbudget/actual/pull/1431) Move big input component into Input.js, port some of the manager app to TS — thanks @j-f1
- [#1437](https://github.com/actualbudget/actual/pull/1437) `crdt`: make typings more strict — thanks @MatissJanis
- [#1438](https://github.com/actualbudget/actual/pull/1438) crdt: upgrade murmurhash dependency — thanks @MatissJanis
- [#1449](https://github.com/actualbudget/actual/pull/1449) Update link in README for release notes — thanks @shall0pass

### Actual Server

Version: 23.8.1

No changes from the previous version.

## 23.8.0

Release date: 2023-08-02

**Docker tag: 23.8.0**

### Actual

Version: 23.8.0

#### Features

- [#1272](https://github.com/actualbudget/actual/pull/1272) Privacy mode: ability to mask sensitive information — thanks @joel-jeremy
- [#1367](https://github.com/actualbudget/actual/pull/1367) Add an initial feature flag and infrastructure for building out dark and custom themes. — thanks @biohzrddd & @j-f1

#### Enhancements

- [#1232](https://github.com/actualbudget/actual/pull/1232) Added transaction sorting on the Account page. Uses current action as well as previous action to sort. Also adjusted the functionality and interactions of filters and searches with the sorting. — thanks @carkom
- [#1235](https://github.com/actualbudget/actual/pull/1235) Reworked the budget month picker — thanks @Miodec
- [#1237](https://github.com/actualbudget/actual/pull/1237) Remembering the currently selected month in user prefs — thanks @Miodec
- [#1240](https://github.com/actualbudget/actual/pull/1240) Avoid downloading code for the desktop UI on mobile and vice versa — thanks @j-f1
- [#1287](https://github.com/actualbudget/actual/pull/1287) Added a negate options to the filters that are string based fields. This was added to Accounts page filters as well as the rules modal. — thanks @carkom
- [#1329](https://github.com/actualbudget/actual/pull/1329) Goals: Enable goal templates in Report Budget — thanks @shall0pass
- [#1334](https://github.com/actualbudget/actual/pull/1334) Square off the bottom corners of the payee list on the "Payees" page — thanks @j-f1
- [#1335](https://github.com/actualbudget/actual/pull/1335) Hide the "Show unused payees" button unless it is relevant — thanks @j-f1
- [#1344](https://github.com/actualbudget/actual/pull/1344) Goals: Use setZero function within goal templates for speed improvement — thanks @shall0pass
- [#1350](https://github.com/actualbudget/actual/pull/1350) Add ability to apply budget prefill calculations to a single category. Includes Goal template support. — thanks @shall0pass & @kyrias
- [#1354](https://github.com/actualbudget/actual/pull/1354) Scheduled transactions for the month to show up in Account's running balance — thanks @joel-jeremy
- [#1371](https://github.com/actualbudget/actual/pull/1371) Improve clarity of informational message in "merge unused payees" modal — thanks @j-f1
- [#1372](https://github.com/actualbudget/actual/pull/1372) Add support for parsing TSV files using the existing CSV parser — thanks @j-f1
- [#1373](https://github.com/actualbudget/actual/pull/1373) Allow importing the first row of a CSV file that does not contain a header row — thanks @j-f1
- [#1391](https://github.com/actualbudget/actual/pull/1391) Begin porting some parts of the UI to look different in light mode — thanks @biohzrddd & @j-f1
- [#1396](https://github.com/actualbudget/actual/pull/1396) Improve error messaging when the API package fails to download a file — thanks @j-f1
- [#1403](https://github.com/actualbudget/actual/pull/1403) Goals: add "prev" flag to percent goal to use previous month income. — thanks @youngcw
- [#1408](https://github.com/actualbudget/actual/pull/1408) Improving Search Bar for all pages. — thanks @carkom
- [#1412](https://github.com/actualbudget/actual/pull/1412) Add Indian numbering format (lakh, crore) — thanks @sidvishnoi
- [#1429](https://github.com/actualbudget/actual/pull/1429) Include the schedule name when filtering schedules. — thanks @kyrias

#### Bugfix

- [#1288](https://github.com/actualbudget/actual/pull/1288) Goals: Improved calculation when 'remainder' keyword is used with other keywords in the same category. — thanks @shall0pass
- [#1311](https://github.com/actualbudget/actual/pull/1311) The cashflow report filters out transfers which makes the ending balance inaccurate (and variable depending on when the transfers land). I've added transfers into the report and split them out from the totals. — thanks @carkom
- [#1312](https://github.com/actualbudget/actual/pull/1312) Goals: Fix calculated fill when using multiple 'up to' statements in different priority levels — thanks @shall0pass
- [#1316](https://github.com/actualbudget/actual/pull/1316) Fix clicking enter will create empty transaction issue. — thanks @aleetsaiya
- [#1325](https://github.com/actualbudget/actual/pull/1325) Fix the CashFlow report crash because of the new CustomSelect — thanks @aleetsaiya
- [#1349](https://github.com/actualbudget/actual/pull/1349) Fix bug causing transaction import in Safari to be unreliable — thanks @Cldfire
- [#1351](https://github.com/actualbudget/actual/pull/1351) Fix a bug that user can transfer budget to the category (or group) which user want to delete — thanks @aleetsaiya
- [#1353](https://github.com/actualbudget/actual/pull/1353) Prevent the "This is a demo build of Actual" bar from shrinking on small screen sizes — thanks @j-f1
- [#1363](https://github.com/actualbudget/actual/pull/1363) Fixed spelling errors in the "Repair split transactions" section of the settings page. — thanks @migillett
- [#1366](https://github.com/actualbudget/actual/pull/1366) Fix React warning in the console — thanks @j-f1
- [#1380](https://github.com/actualbudget/actual/pull/1380) Correct the width of the cleared/uncleared column in the transaction list — thanks @j-f1
- [#1385](https://github.com/actualbudget/actual/pull/1385) Remove double scrollbar while the viewport is big enough and remove the horizontal scrollbar under the transaction table. — thanks @aleetsaiya
- [#1389](https://github.com/actualbudget/actual/pull/1389) Remove non-functional "is between" filter operator — thanks @j-f1
- [#1397](https://github.com/actualbudget/actual/pull/1397) Update the API's `node-fetch` dependency to fix a bug where connections could unexpectedly fail — thanks @j-f1
- [#1400](https://github.com/actualbudget/actual/pull/1400) Goals: Fix leftover $0.01 when using remainder goal — thanks @youngcw
- [#1406](https://github.com/actualbudget/actual/pull/1406) Fix missed lines from previous merge that broke sorting. — thanks @carkom
- [#1410](https://github.com/actualbudget/actual/pull/1410) Goals: Fix tracking of remaining funds when using priorities — thanks @youngcw
- [#1417](https://github.com/actualbudget/actual/pull/1417) Always show title bar to fix electron side-nav issues — thanks @MatissJanis
- [#1421](https://github.com/actualbudget/actual/pull/1421) Fix collapse/pin icon color in the side-nav — thanks @MatissJanis
- [#1423](https://github.com/actualbudget/actual/pull/1423) Fix number formatting setting not affecting side-nav — thanks @MatissJanis
- [#1433](https://github.com/actualbudget/actual/pull/1433) Fix incorrect state slice path used in top server status pill — thanks @MatissJanis
- [#1434](https://github.com/actualbudget/actual/pull/1434) `crdt`: export `Clock` as a type - fix a console warning — thanks @MatissJanis

#### Maintenance

- [#1186](https://github.com/actualbudget/actual/pull/1186) Improve TypeScript types in `loot-core` — thanks @TomAFrench
- [#1208](https://github.com/actualbudget/actual/pull/1208) Move YNAB4/5 import code into loot-core — thanks @j-f1
- [#1269](https://github.com/actualbudget/actual/pull/1269) Add TypeScript typings to most of the Redux-related functionality — thanks @j-f1
- [#1277](https://github.com/actualbudget/actual/pull/1277) Refactor some usages of `Select` component to `CustomSelect` — thanks @aleetsaiya
- [#1281](https://github.com/actualbudget/actual/pull/1281) Updated author information for Desktop (electron) App — thanks @Shazib
- [#1298](https://github.com/actualbudget/actual/pull/1298) Sort saved filters by alphabetical order — thanks @aleetsaiya
- [#1342](https://github.com/actualbudget/actual/pull/1342) Remove table navigator from rules page — thanks @aleetsaiya
- [#1343](https://github.com/actualbudget/actual/pull/1343) Remove legacy Select and NativeCategorySelect Component — thanks @aleetsaiya
- [#1348](https://github.com/actualbudget/actual/pull/1348) Rename `CustomSelect` component to `Select` — thanks @j-f1
- [#1355](https://github.com/actualbudget/actual/pull/1355) Add a couple of ESLint rules to increase code consistency — thanks @j-f1
- [#1359](https://github.com/actualbudget/actual/pull/1359) Port the modal infrastructure to TypeScript — thanks @j-f1
- [#1361](https://github.com/actualbudget/actual/pull/1361) Rename Nordigen to GoCardless — thanks @MatissJanis
- [#1362](https://github.com/actualbudget/actual/pull/1362) Fix onExpose is not a function error — thanks @joel-jeremy
- [#1368](https://github.com/actualbudget/actual/pull/1368) Update to the latest SVGR version & re-generate all icons — thanks @j-f1
- [#1374](https://github.com/actualbudget/actual/pull/1374) Update the text of the comment posted when closing feature requests — thanks @j-f1
- [#1378](https://github.com/actualbudget/actual/pull/1378) Fix the color of the newly added icons — thanks @j-f1
- [#1390](https://github.com/actualbudget/actual/pull/1390) Consistency improvements for `<AnimatedLoading>` — thanks @j-f1
- [#1395](https://github.com/actualbudget/actual/pull/1395) Refactor the button component a bit and enable dark mode for it — thanks @j-f1
- [#1404](https://github.com/actualbudget/actual/pull/1404) Improve TypeScript compatibility with Redux-related code — thanks @j-f1
- [#1405](https://github.com/actualbudget/actual/pull/1405) Port the settings-related code to TypeScript — thanks @j-f1
- [#1411](https://github.com/actualbudget/actual/pull/1411) Fix typo in `handle-feature-requests.js` — thanks @j-f1
- [#1413](https://github.com/actualbudget/actual/pull/1413) Moving `P` (`Paragraph`), `AnchorLink` and `useStableCallback` to a separate files — thanks @MatissJanis
- [#1418](https://github.com/actualbudget/actual/pull/1418) Moving away from barrel `common` imports to more specific per-component imports (part 1) — thanks @MatissJanis
- [#1419](https://github.com/actualbudget/actual/pull/1419) Moving away from barrel `common` imports to more specific per-component imports (part 2) — thanks @MatissJanis
- [#1420](https://github.com/actualbudget/actual/pull/1420) Moving away from barrel `common` imports to more specific per-component imports (part 3) — thanks @MatissJanis
- [#1422](https://github.com/actualbudget/actual/pull/1422) Moving away from barrel `common` imports to more specific per-component imports (part 4) — thanks @MatissJanis
- [#1430](https://github.com/actualbudget/actual/pull/1430) Remove no-op `applyFilter` call — thanks @j-f1
- [#1432](https://github.com/actualbudget/actual/pull/1432) Remove unused `budgetMonth` state slice usage — thanks @MatissJanis
- [#1435](https://github.com/actualbudget/actual/pull/1435) Update the GitHub action used to compare bundle sizes — thanks @j-f1

### Actual Server

Version: 23.8.0

#### Enhancements

- [#229](https://github.com/actualbudget/actual-server/pull/229) Upgrade `nordigen-node` to v1.2.6 — thanks @MatissJanis

#### Maintenance

- [#231](https://github.com/actualbudget/actual-server/pull/231) Rename Nordigen to GoCardless — thanks @MatissJanis
- [#235](https://github.com/actualbudget/actual-server/pull/235) Remove legacy env var/config file usage for nordigen secrets — thanks @MatissJanis

## 23.7.2

Release date: 2023-07-09

**Docker tag: 23.7.2**

### Actual

Version: 23.7.2

#### Bugfix

- [#1305](https://github.com/actualbudget/actual/pull/1305) Close the "add transaction" entry mode when switching between accounts — thanks @MatissJanis
- [#1306](https://github.com/actualbudget/actual/pull/1306) Revert category sorting on touch devices — thanks @MatissJanis
- [#1308](https://github.com/actualbudget/actual/pull/1308) Fix budget showing "--0.00" values sometimes — thanks @MatissJanis
- [#1309](https://github.com/actualbudget/actual/pull/1309) Handle upgrading from some recent `edge` versions to newer versions of Actual — thanks @j-f1
- [#1314](https://github.com/actualbudget/actual/pull/1314) Fix Custom Select unnecessary disabled scrollbar — thanks @aleetsaiya
- [#1317](https://github.com/actualbudget/actual/pull/1317) Fix sync: add back account type column — thanks @MatissJanis

#### Maintenance

- [#1297](https://github.com/actualbudget/actual/pull/1297) Fix a link will direct user to page not found. — thanks @aleetsaiya
- [#1302](https://github.com/actualbudget/actual/pull/1302) Improved error logs for `invalid-schema` issues — thanks @MatissJanis
- [#1307](https://github.com/actualbudget/actual/pull/1307) Improve CI check that catches backdated migrations — thanks @j-f1

### Actual Server

Version: 23.7.2

## 23.7.1

Release date: 2023-07-05

**Docker tag: 23.7.1**

### Actual

Version: 23.7.1

#### Bugfix

- [#1289](https://github.com/actualbudget/actual/pull/1289) Fix Nordigen sync issue; fix sorting of budget categories - thanks @MatissJanis
- [#1291](https://github.com/actualbudget/actual/pull/1291) Fix new budget files not syncing correctly - thanks @MatissJanis
- [#1294](https://github.com/actualbudget/actual/pull/1294) Fix month picker responsiveness in reports page and make the select boxes scrollable - thanks @MatissJanis & @aleetsaiya

### Actual Server

Version: 23.7.1

## 23.7.0

Release date: 2023-07-04

:::warning

Please **do not install this release**. It has multiple severe bugs. The fixes are available in v23.7.1

:::

**Docker tag: 23.7.0**

### Actual

Version: 23.7.0

#### Features

- [#1135](https://github.com/actualbudget/actual/pull/1135) Nordigen: release as a stable feature — thanks @MatissJanis

#### Enhancements

- [#948](https://github.com/actualbudget/actual/pull/948) Remove support for storing account types on the account (they didn't do anything in the budget) — thanks @j-f1
- [#1075](https://github.com/actualbudget/actual/pull/1075) Add a new `sync` method to the API, also sync before shutting down. — thanks @j-f1
- [#1101](https://github.com/actualbudget/actual/pull/1101) Goals: Add remainder option to budget all extra funds automatically. — thanks @youngcw
- [#1104](https://github.com/actualbudget/actual/pull/1104) Disable "Reset sync" button when sync is disabled — thanks @j-f1
- [#1108](https://github.com/actualbudget/actual/pull/1108) Add action in month drop down to check template lines for proper formatting — thanks @youncw
- [#1121](https://github.com/actualbudget/actual/pull/1121) Improve error reporting when using the API — thanks @j-f1
- [#1122](https://github.com/actualbudget/actual/pull/1122) Added ability to save/update/delete filters within accounts page. — thanks @carkom
- [#1137](https://github.com/actualbudget/actual/pull/1137) Nordigen: Update design of the "create account" flow — thanks @j-f1
- [#1141](https://github.com/actualbudget/actual/pull/1141) Make the behavior of the "Server" button in the top-right corner more consistent — thanks @j-f1
- [#1143](https://github.com/actualbudget/actual/pull/1143) Expand / collapse all categories — thanks @joel-jeremy
- [#1161](https://github.com/actualbudget/actual/pull/1161) Log more details when migrations are out of sync — thanks @j-f1
- [#1176](https://github.com/actualbudget/actual/pull/1176) Automatically set category when adding a transaction to the budget category transaction list — thanks @joel-jeremy
- [#1193](https://github.com/actualbudget/actual/pull/1193) Goals: Schedule keyword supports daily or weekly recurring schedules — thanks @shall0pass
- [#1228](https://github.com/actualbudget/actual/pull/1228) Show schedule page when clicking on the calendar icon/recurring icon and the account page when clicking on the arrow icon in transaction list's Payee column — thanks @joel-jeremy
- [#1254](https://github.com/actualbudget/actual/pull/1254) Goals: Add 'available funds' option to the percentage goal — thanks @youngcw
- [#1268](https://github.com/actualbudget/actual/pull/1268) OFX Import support using 'memo' entries as payee if 'name' is unavailable — thanks @Shazib

#### Bugfix

- [#984](https://github.com/actualbudget/actual/pull/984) Stop frontend from attempting to connect to an invalid server when no server is configured — thanks @j-f1
- [#1095](https://github.com/actualbudget/actual/pull/1095) Fixes an error when 'sink' and 'source' are in the same category. — thanks @shall0pass
- [#1099](https://github.com/actualbudget/actual/pull/1099) Fix reloading issues, external url handling, and tidy up menus in the electron app. — thanks @Shazib
- [#1105](https://github.com/actualbudget/actual/pull/1105) Fix error in console when `hideFraction` pref is missing — thanks @j-f1
- [#1107](https://github.com/actualbudget/actual/pull/1107) Corrected an issue where toggling the "Show unused payees"/"Show all payees" button would raise a compilation error. — thanks @SudoCerb
- [#1109](https://github.com/actualbudget/actual/pull/1109) Fix ID for newly added migration — thanks @j-f1
- [#1127](https://github.com/actualbudget/actual/pull/1127) Nordigen: do not perform status check if server is offline — thanks @MatissJanis
- [#1128](https://github.com/actualbudget/actual/pull/1128) Nordigen: fix first-time setup flow when started in the accounts page — thanks @MatissJanis
- [#1133](https://github.com/actualbudget/actual/pull/1133) Nordigen: fix bank-sync expiry functionality — thanks @MatissJanis
- [#1136](https://github.com/actualbudget/actual/pull/1136) Fix "find schedules" page crashing if interaction is made before loading data finishes — thanks @MatissJanis
- [#1139](https://github.com/actualbudget/actual/pull/1139) Remove redundant usage of 'export' keyword — thanks @Shazib
- [#1140](https://github.com/actualbudget/actual/pull/1140) Automatically remove a trailing slash from server URLs before saving them — thanks @j-f1
- [#1144](https://github.com/actualbudget/actual/pull/1144) Revert "Make number parsing agnostic to decimal and thousands separators" because it produced undesirable behavior — thanks @j-f1
- [#1170](https://github.com/actualbudget/actual/pull/1170) Fix "delete file" modal layout — thanks @j-f1
- [#1171](https://github.com/actualbudget/actual/pull/1171) Fix transaction list page being blank on mobile — thanks @j-f1
- [#1178](https://github.com/actualbudget/actual/pull/1178) A couple patches for the React Router 6 upgrade. — thanks @trevdor
- [#1182](https://github.com/actualbudget/actual/pull/1182) Fix navigating to the per-category per-month page — thanks @j-f1
- [#1204](https://github.com/actualbudget/actual/pull/1204) Fix drag and drop on touch devices — thanks @joel-jeremy
- [#1219](https://github.com/actualbudget/actual/pull/1219) Auto-close the local/nordigen picker modal after creating an account — thanks @j-f1
- [#1224](https://github.com/actualbudget/actual/pull/1224) Imports from YNAB4/nYNAB will now link transfer transactions correctly — thanks @j-f1
- [#1234](https://github.com/actualbudget/actual/pull/1234) Stop page from refreshing when undoing — thanks @j-f1
- [#1242](https://github.com/actualbudget/actual/pull/1242) Fixed exporting data from Desktop (Electron) app. — thanks @Shazib
- [#1247](https://github.com/actualbudget/actual/pull/1247) Mobile: reduce the height of account cards — thanks @MatissJanis
- [#1250](https://github.com/actualbudget/actual/pull/1250) Fix `link schedule` option in transaction table — thanks @MatissJanis
- [#1252](https://github.com/actualbudget/actual/pull/1252) Fix toggling of balances in all-accounts view — thanks @MatissJanis
- [#1260](https://github.com/actualbudget/actual/pull/1260) Fix transaction list scrolling behavior — thanks @j-f1
- [#1262](https://github.com/actualbudget/actual/pull/1262) Fix tables appearing to have a blank area in tall-but-narrow windows — thanks @j-f1
- [#1267](https://github.com/actualbudget/actual/pull/1267) Fix the "Change server" button being invisible on Netlify deploy previews — thanks @j-f1

#### Maintenance

- [#1066](https://github.com/actualbudget/actual/pull/1066) Upgrade to react-router v6 and adopt v6 routing conventions. — thanks @trevdor & @j-f1
- [#1073](https://github.com/actualbudget/actual/pull/1073) Add a clear error to the API when no budget is open, but you attempted to perform an action that requires a budget to be open. — thanks @j-f1
- [#1076](https://github.com/actualbudget/actual/pull/1076) Add types to `crdt` directory — thanks @TomAFrench
- [#1077](https://github.com/actualbudget/actual/pull/1077) Enforce proper types in server sync code — thanks @TomAFrench
- [#1082](https://github.com/actualbudget/actual/pull/1082) Goals: Use shared 'months' functions throughout goals — thanks @shall0pass
- [#1106](https://github.com/actualbudget/actual/pull/1106) Align `cross-env` versions in all packages; add it to `desktop-electron` — thanks @MatissJanis
- [#1111](https://github.com/actualbudget/actual/pull/1111) Remove new OFX parser in favor of the old. — thanks @Sinistersnare
- [#1114](https://github.com/actualbudget/actual/pull/1114) Stop mixing platform-specific code — thanks @j-f1
- [#1115](https://github.com/actualbudget/actual/pull/1115) Update `loot-core` to be built with webpack 5, matching the other packages. — thanks @j-f1
- [#1117](https://github.com/actualbudget/actual/pull/1117) Recommend that the frontend be developed on using Node 18, correct Electron target version — thanks @j-f1
- [#1118](https://github.com/actualbudget/actual/pull/1118) Partition GitHub Actions cache based on Node version — thanks @j-f1
- [#1129](https://github.com/actualbudget/actual/pull/1129) Update all links in the codebase to point to the new documentation site — thanks @j-f1
- [#1145](https://github.com/actualbudget/actual/pull/1145) Remove unused functions from source — thanks @Shazib
- [#1146](https://github.com/actualbudget/actual/pull/1146) Remove all legacy 'Tutorial' code — thanks @Shazib
- [#1147](https://github.com/actualbudget/actual/pull/1147) Remove redundant usage of 'export' keyword — thanks @Shazib
- [#1150](https://github.com/actualbudget/actual/pull/1150) Extracting CRDT functionality out to `@actual-app/crdt` package — thanks @MatissJanis
- [#1155](https://github.com/actualbudget/actual/pull/1155) Remove misleading 'we have been notified' error messages — thanks @MatissJanis
- [#1156](https://github.com/actualbudget/actual/pull/1156) Remove unused code for notifying about major new features when updating — thanks @j-f1
- [#1157](https://github.com/actualbudget/actual/pull/1157) Remove 'needs triage' github label — thanks @MatissJanis
- [#1158](https://github.com/actualbudget/actual/pull/1158) Remove unused/legacy code from codebase — thanks @Shazib
- [#1173](https://github.com/actualbudget/actual/pull/1173) Add additional linter rules for checking imports — thanks @Shazib
- [#1174](https://github.com/actualbudget/actual/pull/1174) Remove legacy tutorial code from loot-core. — thanks @Shazib
- [#1180](https://github.com/actualbudget/actual/pull/1180) Improve TypeScript types in `loot-core` — thanks @j-f1
- [#1183](https://github.com/actualbudget/actual/pull/1183) Fix automatic comment on completed feature requests — thanks @j-f1
- [#1184](https://github.com/actualbudget/actual/pull/1184) Consistently use `<ExternalLink />` — thanks @j-f1
- [#1187](https://github.com/actualbudget/actual/pull/1187) Clean up the public/ folder — thanks @j-f1
- [#1189](https://github.com/actualbudget/actual/pull/1189) Remove unused scripts and `IS_BETA` env var — thanks @MatissJanis
- [#1190](https://github.com/actualbudget/actual/pull/1190) Upgrade `@reach/listbox` dependency from v0.11.2 to v0.18.0 and remove monkeypatch — thanks @MatissJanis
- [#1192](https://github.com/actualbudget/actual/pull/1192) Upgrade `react-dnd` dependency from v10.0.2 to v16.0.1 and remove monkeypatch — thanks @MatissJanis
- [#1195](https://github.com/actualbudget/actual/pull/1195) Upgrade `hotkeys-js` and remove monkeypatch — thanks @MatissJanis
- [#1199](https://github.com/actualbudget/actual/pull/1199) Add `public/data` to `.eslintignore` in `desktop-client` — thanks @j-f1
- [#1200](https://github.com/actualbudget/actual/pull/1200) Remove unused dependencies from `desktop-client` — thanks @j-f1
- [#1202](https://github.com/actualbudget/actual/pull/1202) Run ESLint at the top level once, instead of once per sub-package. — thanks @j-f1
- [#1203](https://github.com/actualbudget/actual/pull/1203) Remove `pikaday` monkeypatch — thanks @MatissJanis
- [#1205](https://github.com/actualbudget/actual/pull/1205) Display bundle size changes in comments on opened PRs — thanks @j-f1
- [#1210](https://github.com/actualbudget/actual/pull/1210) Move the report pages to a separate Webpack chunk to reduce the size of the main bundle by 25%. — thanks @j-f1
- [#1212](https://github.com/actualbudget/actual/pull/1212) Remove usage of Formik — thanks @j-f1
- [#1213](https://github.com/actualbudget/actual/pull/1213) Bundle only the variable font version of the UI font — thanks @j-f1
- [#1214](https://github.com/actualbudget/actual/pull/1214) Fix the bundle size comparison workflow on fork PRs — thanks @j-f1
- [#1216](https://github.com/actualbudget/actual/pull/1216) Remove redundant UUID wrapper module, update `uuid` package to 9.x — thanks @j-f1
- [#1217](https://github.com/actualbudget/actual/pull/1217) Move the rest of the syncing protobuf code to the CRDT package — thanks @j-f1
- [#1221](https://github.com/actualbudget/actual/pull/1221) Clean up legacy build scripts — thanks @Shazib
- [#1222](https://github.com/actualbudget/actual/pull/1222) Tidy up github action scripts — thanks @Shazib
- [#1223](https://github.com/actualbudget/actual/pull/1223) Updated linter settings to resolve issues with import/no-unused-modules — thanks @Shazib
- [#1227](https://github.com/actualbudget/actual/pull/1227) Remove unused build scripts and simplify how we build version number — thanks @MatissJanis
- [#1229](https://github.com/actualbudget/actual/pull/1229) Added a Netlify banner for easy jumping back to the PR — thanks @MatissJanis
- [#1230](https://github.com/actualbudget/actual/pull/1230) Enable dev-server asset caching — thanks @MatissJanis
- [#1239](https://github.com/actualbudget/actual/pull/1239) Add Desktop (electron) option to bug reports. — thanks @Shazib
- [#1243](https://github.com/actualbudget/actual/pull/1243) Fix workflow that posts auto comments on implemented feature requests — thanks @j-f1
- [#1246](https://github.com/actualbudget/actual/pull/1246) Updated git settings to ensure unix line endings on `.tsx` files — thanks @Shazib
- [#1248](https://github.com/actualbudget/actual/pull/1248) Moving some components from `common.tsx` to separate files inside the `common` folder — thanks @MatissJanis
- [#1251](https://github.com/actualbudget/actual/pull/1251) Cancel previous CI jobs if a new push is made — thanks @MatissJanis
- [#1256](https://github.com/actualbudget/actual/pull/1256) Remove lingering references to `locationPtr` after `react-router` upgrade — thanks @j-f1
- [#1257](https://github.com/actualbudget/actual/pull/1257) Moving more components from `common.tsx` to separate files inside the `common` folder — thanks @MatissJanis
- [#1258](https://github.com/actualbudget/actual/pull/1258) Reorganized accounts directory. Pulled our Header functions to make the accounts.js smaller and more manageable. — thanks @carkom
- [#1259](https://github.com/actualbudget/actual/pull/1259) Refactoring some usages of legacy `Select` component to autocompletes or `CustomSelect` — thanks @MatissJanis
- [#1265](https://github.com/actualbudget/actual/pull/1265) Back change on cleared/uncleared boxes for accounts page. — thanks @carkom

### Actual Server

Version: 23.7.0

#### Features

- [#214](https://github.com/actualbudget/actual-server/pull/214) Add a health check script (useful if running inside of a Docker container) — thanks @j-f1

#### Maintenance

- [#218](https://github.com/actualbudget/actual-server/pull/218) Port from `@actual-app/api` usage to `@actual-app/crdt` — thanks @MatissJanis

## 23.6.0

Release date: 2023-06-01

**Docker tag: 23.6.0**

### Actual

Version: 23.6.0

#### Features

- [#994](https://github.com/actualbudget/actual/pull/994) Reports: ability to filter the data by payee/account/category/etc. — thanks @MatissJanis
- [#1060](https://github.com/actualbudget/actual/pull/1060) Added the ability to hide category groups while keeping them in the same category group. — thanks @Miodec
- [#1011](https://github.com/actualbudget/actual/pull/1011) Add ability to filter the Manage Payees screen to show orphaned payees only. — thanks @sudoCerb

#### Enhancements

- [#964](https://github.com/actualbudget/actual/pull/964) Introduces a ResponsiveProvider as a foundation for future mobile development. Makes transaction entry available to many mobile users in landscape orientation. — thanks @trevdor
- [#995](https://github.com/actualbudget/actual/pull/995) Number Format: Add a new option (space-dot) e.g. "1 234.56" — thanks @TheTrueCaligari
- [#1004](https://github.com/actualbudget/actual/pull/1004) Add option to not remove funds when using an "up to" goal template. — thanks @youngcw
- [#1016](https://github.com/actualbudget/actual/pull/1016) Add menu item and keywords for end-of-month budget reassignments — thanks @shall0pass
- [#1023](https://github.com/actualbudget/actual/pull/1023) Created development docker container — thanks @jonezy35
- [#1029](https://github.com/actualbudget/actual/pull/1029) Make number parsing agnostic to decimal and thousands separators — thanks @chylex
- [#1034](https://github.com/actualbudget/actual/pull/1034) Updated account order inside the account autocomplete popup to: On Budget, Off Budget, Closed Accounts. Removed closed accounts from suggestions when creating a new transaction. — thanks @Miodec
- [#1052](https://github.com/actualbudget/actual/pull/1052) Templates: Add option to only apply schedule template to the month of the schedule instead of spreading out the charge. — thanks @youngcw

#### Bugfix

- [#999](https://github.com/actualbudget/actual/pull/999) Transactions table: when creating a split transaction - focus on the "debit" field next. — thanks @MatissJanis
- [#1000](https://github.com/actualbudget/actual/pull/1000) Reports: 1y date range should be 12 months, not 13 months — thanks @MatissJanis
- [#1008](https://github.com/actualbudget/actual/pull/1008) Reports: Add Upcoming/Due transactions in the "Selected balance" sum (Issue #319) — thanks @TheTrueCaligari
- [#1017](https://github.com/actualbudget/actual/pull/1017) Bugfix: amounts for schedules incorrectly read in 'space-dot' format. — thanks @TheTrueCaligari
- [#1019](https://github.com/actualbudget/actual/pull/1019) Fix infinite loop condition in repeat goal — thanks @youngcw
- [#1028](https://github.com/actualbudget/actual/pull/1028) Bugfix: Goals template compounding - Large target differences resulted in not enough funding — thanks @shall0pass
- [#1033](https://github.com/actualbudget/actual/pull/1033) Remove unnecessary message in the "Find schedules" modal — thanks @j-f1
- [#1038](https://github.com/actualbudget/actual/pull/1038) Fixed a bug where it was possible to make a transfer to the same account as the one making the transfer. — thanks @Miodec
- [#1048](https://github.com/actualbudget/actual/pull/1048) Fix a couple of bugs/inconsistencies in the Electron app — thanks @j-f1
- [#1049](https://github.com/actualbudget/actual/pull/1049) Goals Schedule - Include spent in calculation — thanks @shall0pass
- [#1054](https://github.com/actualbudget/actual/pull/1054) Re-export the API methods at the top level of the `@actual-budget/api` package like they were in the past. Note: If you were using the `api.methods.<method>` syntax to access API methods in recent versions, that is now deprecated and will stop working with the next major release of the API package. — thanks @j-f1
- [#1056](https://github.com/actualbudget/actual/pull/1056) Change copy-migrations shebang to bash. yarn build failed on copy-migrations because /bin/sh is not bash on WSL and doesn't expect -e — thanks @fry
- [#1058](https://github.com/actualbudget/actual/pull/1058) Fix date calculations in Goal Templates by adding a time zone correction — thanks @shall0pass
- [#1059](https://github.com/actualbudget/actual/pull/1059) Goals: Undo change that broke some template parsing — thanks @youngcw
- [#1067](https://github.com/actualbudget/actual/pull/1067) Fix link to spent transactions for a budget category — thanks @MatissJanis
- [#1083](https://github.com/actualbudget/actual/pull/1083) Goals: Fix bug that made repeat values >9 fail parsing. — thanks @youngcw
- [#1084](https://github.com/actualbudget/actual/pull/1084) Fix error if sink/source were defined in same category. — thanks @shall0pass

#### Maintenance

- [#979](https://github.com/actualbudget/actual/pull/979) Convert top common components in `desktop-client` to Typescript — thanks @albertogasparin
- [#1001](https://github.com/actualbudget/actual/pull/1001) Improve Actions setup, add more automation around issue management — thanks @j-f1
- [#1002](https://github.com/actualbudget/actual/pull/1002) Add missing migrations to the API package — thanks @j-f1
- [#1003](https://github.com/actualbudget/actual/pull/1003) Fixing Electron App — thanks @Shazib
- [#1005](https://github.com/actualbudget/actual/pull/1005) Detect more errors in JS OFX importer. — thanks @Sinistersnare
- [#1012](https://github.com/actualbudget/actual/pull/1012) Add link to current feature requests to README. — thanks @youngcw
- [#1015](https://github.com/actualbudget/actual/pull/1015) Enable ESLint's `curly` rule — thanks @j-f1
- [#1022](https://github.com/actualbudget/actual/pull/1022) Improve behavior of shift-clicking checkboxes to select multiple transactions. — thanks @j-f1
- [#1032](https://github.com/actualbudget/actual/pull/1032) Adds support for dev containers, allowing for easier contributions. — thanks @jlsjonas
- [#1036](https://github.com/actualbudget/actual/pull/1036) Remove dependency on `@reactions/component` — thanks @j-f1
- [#1037](https://github.com/actualbudget/actual/pull/1037) Convert few other components in `desktop-client` to Typescript — thanks @albertogasparin
- [#1042](https://github.com/actualbudget/actual/pull/1042) Update Yarn — thanks @j-f1
- [#1043](https://github.com/actualbudget/actual/pull/1043) Upgrade `react-spring`, remove `wobble` dependency — thanks @j-f1
- [#1045](https://github.com/actualbudget/actual/pull/1045) Update to React Router v5.1 conventions to facilitate the v6 upgrade. — thanks @trevdor
- [#1061](https://github.com/actualbudget/actual/pull/1061) Use the `useLiveQuery` hook in a couple more places — thanks @j-f1
- [#1064](https://github.com/actualbudget/actual/pull/1064) Integrate `useMemo` into `useLiveQuery` — thanks @j-f1
- [#1070](https://github.com/actualbudget/actual/pull/1070) Add a few more `eslint-plugin-import` rules to keep our imports tidy — thanks @j-f1
- [#1078](https://github.com/actualbudget/actual/pull/1078) Migrate some files in `desktop-client` to use Typescript. — thanks @TomAFrench
- [#1079](https://github.com/actualbudget/actual/pull/1079) Remove stale reference to `loot-design` package. — thanks @TomAFrench

### Actual Server

Version: 23.6.0

#### Maintenance

- [#204](https://github.com/actualbudget/actual-server/pull/204) Fix build process for edge Docker images — thanks @j-f1
- [#208](https://github.com/actualbudget/actual-server/pull/208) Migrate to the combined release notes action from the main repo — thanks @j-f1

## 23.5.0

Release date: 2023-05-04

**Docker tag: 23.5.0**

### Actual

Version: 23.5.0

#### Features

- [#921](https://github.com/actualbudget/actual/pull/921) Add experimental OFX importer written in pure javascript. — thanks @sinistersnare

#### Enhancements

- [#858](https://github.com/actualbudget/actual/pull/858) Goals: Added support for percentage driven targets — thanks @shall0pass
- [#879](https://github.com/actualbudget/actual/pull/879) Goal templates: Changed how compounding 'by' matches are filled. Now uses an average across templates. — thanks @shall0pass
- [#910](https://github.com/actualbudget/actual/pull/910) Add setting to change first day of the week — thanks @biohzrddd
- [#919](https://github.com/actualbudget/actual/pull/919) Show pending transactions from Nordigen in transactions table — thanks @henrikmaa
- [#933](https://github.com/actualbudget/actual/pull/933) Autocomplete: set min-width for the tooltip — thanks @MatissJanis
- [#953](https://github.com/actualbudget/actual/pull/953) Re-arrange schedule operation options to start with "is approximately" (the default selection) — thanks @MatissJanis
- [#961](https://github.com/actualbudget/actual/pull/961) Goals: Add priority support — thanks @shall0pass & @youngcw
- [#968](https://github.com/actualbudget/actual/pull/968) Nordigen: ability to configure credentials via the UI — thanks @MatissJanis
- [#987](https://github.com/actualbudget/actual/pull/987) Add support for credit card OFX files — thanks @j-f1

#### Bugfix

- [#939](https://github.com/actualbudget/actual/pull/939) Fix j/k shortcuts to move between transactions on account pages — thanks @j-f1
- [#946](https://github.com/actualbudget/actual/pull/946) Don't reset checked transactions when creating a schedule — thanks @j-f1
- [#947](https://github.com/actualbudget/actual/pull/947) Autocomplete: fix multi-autocomplete filtering UX — thanks @MatissJanis
- [#949](https://github.com/actualbudget/actual/pull/949) Autocomplete: support touch events — thanks @MatissJanis
- [#950](https://github.com/actualbudget/actual/pull/950) Nordigen: add fallback link to re-init bank-sync in case the popover was blocked — thanks @MatissJanis
- [#951](https://github.com/actualbudget/actual/pull/951) Forces CSV importer to ignore extra lines ensuring valid import field keys. — thanks @aaroneiche
- [#955](https://github.com/actualbudget/actual/pull/955) Schedules: make transfer transactions appear in both affecting accounts — thanks @MatissJanis
- [#960](https://github.com/actualbudget/actual/pull/960) Mobile: use the correct top-bar background color in settings page — thanks @MatissJanis
- [#966](https://github.com/actualbudget/actual/pull/966) Transaction table: show action checkbox on row hover — thanks @MatissJanis
- [#967](https://github.com/actualbudget/actual/pull/967) Re-introduce single line text blocks (useful for mobile) — thanks @MatissJanis
- [#969](https://github.com/actualbudget/actual/pull/969) Nordigen: improved error handling when bank-list API fails — thanks @MatissJanis
- [#972](https://github.com/actualbudget/actual/pull/972) Position notification banners always at bottom of the page — thanks @MatissJanis
- [#992](https://github.com/actualbudget/actual/pull/992) Allow creating transactions by clicking "enter" in the notes/payee/category field — thanks @MatissJanis

#### Maintenance

- [#896](https://github.com/actualbudget/actual/pull/896) Convert few more folders in `loot-core` to Typescript — thanks @albertogasparin
- [#931](https://github.com/actualbudget/actual/pull/931) Cleaning up state management in autocomplete — thanks @MatissJanis
- [#932](https://github.com/actualbudget/actual/pull/932) Improving e2e test stability — thanks @MatissJanis
- [#934](https://github.com/actualbudget/actual/pull/934) Move from deprecated peg.js to Peggy for Goal template parser. — thanks @sinistersnare
- [#945](https://github.com/actualbudget/actual/pull/945) Autocomplete: upgrade `Downshift` dependency — thanks @MatissJanis
- [#954](https://github.com/actualbudget/actual/pull/954) Automatically close feature request issues so the open issue list can focus on bugs — thanks @MatissJanis
- [#957](https://github.com/actualbudget/actual/pull/957) Finish converting `loot-core` to Typescript — thanks @albertogasparin
- [#962](https://github.com/actualbudget/actual/pull/962) TypeScript: migrated an assortment of common components to TS — thanks @MatissJanis
- [#974](https://github.com/actualbudget/actual/pull/974) eslint: Switch to TypeScript-aware `no-unused-vars` rule. — thanks @trevdor
- [#976](https://github.com/actualbudget/actual/pull/976) Remove unused `prop-types` dependency — thanks @MatissJanis
- [#977](https://github.com/actualbudget/actual/pull/977) Make `yarn start:browser` the default `start` command instead of `start:desktop` which currently doesn't reliably work — thanks @MatissJanis
- [#978](https://github.com/actualbudget/actual/pull/978) Contributors: add back Rich, add also Alberto — thanks @MatissJanis
- [#980](https://github.com/actualbudget/actual/pull/980) Run feature-request management github action when the "feature" label is added — thanks @MatissJanis
- [#982](https://github.com/actualbudget/actual/pull/982) Run feature-request management github action only once and for the "feature" label only (not for other labels) — thanks @MatissJanis
- [#985](https://github.com/actualbudget/actual/pull/985) Remove unused payee rules feature — thanks @j-f1

### Actual Server

Version: 23.5.0

#### Features

- [#194](https://github.com/actualbudget/actual-server/pull/194) Adds support for setting and getting secrets in actual-server. Additionally the secrets can be set from client using api. — thanks @henrikmaa

#### Enhancements

- [#190](https://github.com/actualbudget/actual-server/pull/190) Add an `all` field to /nordigen/transactions endpoint with ordered array of both booked and pending transactions — thanks @Jackenmen

#### Bugfix

- [#197](https://github.com/actualbudget/actual-server/pull/197) Set the secrets response to be JSON instead of plain-text — thanks @MatissJanis

#### Maintenance

- [#195](https://github.com/actualbudget/actual-server/pull/195) Remove the unused `migrations` folder — thanks @j-f1

## 23.4.2

Release date: 2023-04-22

**Docker tag: 23.4.2**

### Actual

Version: 23.4.2

#### Features

- [#885](https://github.com/actualbudget/actual/pull/885) Add template keyword to budget according to named schedules — thanks @pole95

#### Enhancements

- [#868](https://github.com/actualbudget/actual/pull/868) Improve sidebar auto-floating behavior — thanks @j-f1

#### Bugfix

- [#915](https://github.com/actualbudget/actual/pull/915) Fix reconciling a budget with a zero value — thanks @j-f1
- [#926](https://github.com/actualbudget/actual/pull/926) Fix undo keyboard shortcut being ignored — thanks @j-f1

#### Maintenance

- [#916](https://github.com/actualbudget/actual/pull/916) Remove `@jlongster/lively` dependency; refactor old autocomplete to not use it any more; disable new autocomplete — thanks @MatissJanis
- [#924](https://github.com/actualbudget/actual/pull/924) Remove `react-select` and the new autocomplete — thanks @MatissJanis

### Actual Server

Version: 23.4.2

#### Features

- [#186](https://github.com/actualbudget/actual-server/pull/186) Add an `npm run reset-password` script to set or reset the server password. — thanks @j-f1

#### Enhancements

- [#189](https://github.com/actualbudget/actual-server/pull/189) More clearly report the problem with Nordigen requests that fail with an unexpected status code — thanks @j-f1

## 23.4.1

Release date: 2023-04-16

**Docker tag: 23.4.1**

The release fixes a issue with creating rules from the transaction list.

### Actual

Version: 23.4.1

#### Enhancements

- [#860](https://github.com/actualbudget/actual/pull/860) Allow goal template 'by' matches to compound — thanks @shall0pass
- [#887](https://github.com/actualbudget/actual/pull/887) Mobile: unify "settings" page header with the style of "accounts" page — thanks @MatissJanis
- [#891](https://github.com/actualbudget/actual/pull/891) Goal template can now use single decimal places to define targets — thanks @shall0pass
- [#895](https://github.com/actualbudget/actual/pull/895) Improve error reporting for goal templates — thanks @shall0pass
- [#900](https://github.com/actualbudget/actual/pull/900) Add "Daily" option to scheduled transactions — thanks @biohzrddd

#### Bugfix

- [#865](https://github.com/actualbudget/actual/pull/865) Fix case-insensitive matching of strings for uppercase letters from non-English alphabets — thanks @Jackenmen
- [#881](https://github.com/actualbudget/actual/pull/881) Autocomplete: do not show "create payee" option if the typed-in payee is an exact match of an existing payee — thanks @MatissJanis
- [#882](https://github.com/actualbudget/actual/pull/882) Fix rule creation from account page (transaction list) — thanks @MatissJanis
- [#883](https://github.com/actualbudget/actual/pull/883) Recognize numpad enter key as enter key — thanks @j-f1
- [#886](https://github.com/actualbudget/actual/pull/886) Fill category field when selecting 'Create rule' from accounts screen — thanks @shall0pass
- [#902](https://github.com/actualbudget/actual/pull/902) Remove currently viewed account from list of possible transfer accounts — thanks @biohzrddd

#### Maintenance

- [#864](https://github.com/actualbudget/actual/pull/864) Don't check for release notes on `release/*` branches — thanks @j-f1
- [#869](https://github.com/actualbudget/actual/pull/869) Disable ESLint when building in CI (since we have a separate linting job) — thanks @j-f1
- [#870](https://github.com/actualbudget/actual/pull/870) Remove duplicate migration and default-db.sqlite files — thanks @j-f1
- [#877](https://github.com/actualbudget/actual/pull/877) Convert most CommonJS imports/exports to ESM — thanks @albertogasparin
- [#884](https://github.com/actualbudget/actual/pull/884) Update `@typescript-eslint/*` packages to their latest versions — thanks @j-f1
- [#889](https://github.com/actualbudget/actual/pull/889) Convert few other folders in `loot-core` to Typescript — thanks @albertogasparin
- [#890](https://github.com/actualbudget/actual/pull/890) Add a CodeQL workflow to automatically scan for potential security issues — thanks @j-f1
- [#893](https://github.com/actualbudget/actual/pull/893) Remove usage of `realpath` command in build script — thanks @j-f1

### Actual Server

Version: 23.4.1

#### Features

- [#182](https://github.com/actualbudget/actual-server/pull/182) Add support for armv6l (Alpine-based images only) — thanks @intiplink

#### Enhancements

- [#187](https://github.com/actualbudget/actual-server/pull/187) Add rate limiting to all server requests — thanks @j-f1

#### Maintenance

- [#181](https://github.com/actualbudget/actual-server/pull/181) Don't check for release notes on `release/*` branches — thanks @j-f1
- [#185](https://github.com/actualbudget/actual-server/pull/185) Use the proper Typescript Babel preset — thanks @albertogasparin

## 23.4.0

Release date: 2023-04-16

**Docker tag: 23.4.0**

:::info

Actual has now been moved to a stand-alone Docker organization. If you were previously using `jlongster/actual-server` docker image - please update it to `actualbudget/actual-server`.

:::

The release has the following notable features:

- Rules can now optionally be applied when any of their conditions match (in addition to the existing option to apply when all of their conditions match)
- Rules: quick-create option from the transaction table (in the "X selected" menu that shows up after selecting a transaction, choose "Create rule")
- Ability to hide decimal places for currencies with large numbers (in Settings → Formatting)
- New autocomplete component (please report any bugs [here](https://github.com/actualbudget/actual/issues/773))
- Lots of smaller improvements and bugfixes

### Actual

Version: 23.4.0

#### Features

- [#725](https://github.com/actualbudget/actual/pull/725) A "hide decimal places" option has been added to improve readability for currencies that typically have large values. — thanks @j-f1
- [#792](https://github.com/actualbudget/actual/pull/792) Improved UX when setting up account links for bank-sync via Nordigen — thanks @MatissJanis
- [#802](https://github.com/actualbudget/actual/pull/802) Add quick rule creation from transactions table in accounts page — thanks @albertogasparin
- [#811](https://github.com/actualbudget/actual/pull/811) Allow rules to apply to "all" or "any" of the provided conditions — thanks @albertogasparin

#### Enhancements

- [#736](https://github.com/actualbudget/actual/pull/736) Save payee name in "imported payee" field during YNAB4/YNAB5 import — thanks @ostat
- [#756](https://github.com/actualbudget/actual/pull/756) Make goal template keywords case insensitive — thanks @j-f1
- [#762](https://github.com/actualbudget/actual/pull/762) Change when the welcome screen is shown, add a button to start by importing a file — thanks @j-f1
- [#768](https://github.com/actualbudget/actual/pull/768) Update wording across the UI to clarify that we don't own any servers — thanks @j-f1
- [#774](https://github.com/actualbudget/actual/pull/774) Clarify in the UI that Account Type cannot be changed after creation — thanks @pmamberti
- [#785](https://github.com/actualbudget/actual/pull/785) Allow importing `.blob` files from actual-server — thanks @Jackenmen
- [#791](https://github.com/actualbudget/actual/pull/791) Replace straight quotes with curly quotes in user-visible text — thanks @j-f1
- [#793](https://github.com/actualbudget/actual/pull/793) Slightly improve the layout of the new autocomplete. — thanks @j-f1
- [#799](https://github.com/actualbudget/actual/pull/799) Improve visual consistency on the settings page — thanks @j-f1
- [#801](https://github.com/actualbudget/actual/pull/801) Add explicit bank-sync warning disclaimer — thanks @MatissJanis
- [#808](https://github.com/actualbudget/actual/pull/808) Import transactions with negative amounts represented as `(amount)` — thanks @aharbis
- [#834](https://github.com/actualbudget/actual/pull/834) Autocomplete: set min-width of the menu — thanks @MatissJanis
- [#835](https://github.com/actualbudget/actual/pull/835) Force the sidebar to always float when the window is narrow — thanks @j-f1
- [#848](https://github.com/actualbudget/actual/pull/848) Remove Safari pinned tab icon — thanks @j-f1
- [#850](https://github.com/actualbudget/actual/pull/850) Autocomplete: turn on new autocomplete by default — thanks @MatissJanis

#### Bugfix

- [#751](https://github.com/actualbudget/actual/pull/751) Fix `#template 0` causing an error — thanks @j-f1
- [#754](https://github.com/actualbudget/actual/pull/754) (Nordigen) Use bookingDate as fallback during sync — thanks @waseem-h
- [#777](https://github.com/actualbudget/actual/pull/777) Fix missing `onHover` prop in `TransactionsTable` — thanks @MatissJanis
- [#787](https://github.com/actualbudget/actual/pull/787) New autocomplete: making consistent height between multi/single value inputs — thanks @MatissJanis
- [#797](https://github.com/actualbudget/actual/pull/797) Re-enable goal templates by passing flag values to the budget summary component — thanks @modrzew
- [#819](https://github.com/actualbudget/actual/pull/819) Fix error when running importTransactions from the API — thanks @j-f1
- [#836](https://github.com/actualbudget/actual/pull/836) PayeeAutocomplete: fix long delay when clicking on "make transfer" — thanks @MatissJanis
- [#837](https://github.com/actualbudget/actual/pull/837) PayeeAutocomplete: fix flipping of the menu when it's opened near the bottom of the page — thanks @MatissJanis
- [#839](https://github.com/actualbudget/actual/pull/839) Autocomplete: remove portalization from usage in transaction table in order to improve the UX — thanks @MatissJanis
- [#851](https://github.com/actualbudget/actual/pull/851) Fix "no server" link no longer working — thanks @MatissJanis
- [#853](https://github.com/actualbudget/actual/pull/853) Hide the file list/import screens when loading a budget — thanks @j-f1
- [#854](https://github.com/actualbudget/actual/pull/854) Dismiss the update notification only after clicking the close button — thanks @MatissJanis
- [#855](https://github.com/actualbudget/actual/pull/855) Normalize value when single/multi select is changed — thanks @MatissJanis
- [#856](https://github.com/actualbudget/actual/pull/856) Autocomplete: allow editing previously selected payees — thanks @MatissJanis
- [#862](https://github.com/actualbudget/actual/pull/862) Autocomplete: styling fixes — thanks @MatissJanis

#### Maintenance

- [#670](https://github.com/actualbudget/actual/pull/670) `node-libofx`: add transaction_acct_name function — thanks @j-f1
- [#696](https://github.com/actualbudget/actual/pull/696) Upgrade React to v18 — thanks @MatissJanis
- [#741](https://github.com/actualbudget/actual/pull/741) Refactored PaymentAutocomplete component to use react-select — thanks @MatissJanis
- [#746](https://github.com/actualbudget/actual/pull/746) Add support for automatically generating release notes — thanks @j-f1
- [#750](https://github.com/actualbudget/actual/pull/750) Reduce JavaScript bundle size by 1MB — thanks @j-f1
- [#755](https://github.com/actualbudget/actual/pull/755) Removing unused `Debugger` component and its dependencies: perf-deets, codemirror — thanks @MatissJanis
- [#758](https://github.com/actualbudget/actual/pull/758) Fix end-to-end testing workflow — thanks @j-f1
- [#763](https://github.com/actualbudget/actual/pull/763) Disable ESLint when building in CI — thanks @j-f1
- [#765](https://github.com/actualbudget/actual/pull/765) Make desktop-client integration tests independent — thanks @MatissJanis
- [#769](https://github.com/actualbudget/actual/pull/769) Refactor `TransactionsTable` to react-hook component — thanks @MatissJanis
- [#771](https://github.com/actualbudget/actual/pull/771) Reducing unit test flakiness by removing randomization — thanks @MatissJanis
- [#772](https://github.com/actualbudget/actual/pull/772) Upgrade `fast-check` dependency to improve unit test speed — thanks @MatissJanis
- [#775](https://github.com/actualbudget/actual/pull/775) Revert small change to `useTableNavigator` — thanks @MatissJanis
- [#776](https://github.com/actualbudget/actual/pull/776) Finish React v18 upgrade: react-dom change — thanks @MatissJanis
- [#778](https://github.com/actualbudget/actual/pull/778) Further autocomplete component refactors: AccountAutocomplete & GenericInput — thanks @MatissJanis
- [#780](https://github.com/actualbudget/actual/pull/780) Add `waitFor` to a flaky unit test to make it more stable — thanks @MatissJanis
- [#781](https://github.com/actualbudget/actual/pull/781) Remove unused `tableNavigatorOpts` code-path — thanks @MatissJanis
- [#783](https://github.com/actualbudget/actual/pull/783) Remove a few unused class components, convert a few components to functions — thanks @j-f1
- [#784](https://github.com/actualbudget/actual/pull/784) Refactor `Nordigen` and category Autocomplete to the new react-select component — thanks @MatissJanis
- [#786](https://github.com/actualbudget/actual/pull/786) Refactored all feature flags to use the new `useFeatureFlag` hook — thanks @MatissJanis
- [#789](https://github.com/actualbudget/actual/pull/789) Enable new autocomplete in dev/preview builds — thanks @MatissJanis
- [#790](https://github.com/actualbudget/actual/pull/790) Expose demo bank for easy bank-sync testing in dev and preview builds — thanks @MatissJanis
- [#795](https://github.com/actualbudget/actual/pull/795) Disable flaky unit test steps — thanks @MatissJanis
- [#800](https://github.com/actualbudget/actual/pull/800) Eliminate the `loot-design` package and move all of its code into `desktop-client` — thanks @j-f1
- [#803](https://github.com/actualbudget/actual/pull/803) Docs: remove Rich from core contributors — thanks @MatissJanis
- [#806](https://github.com/actualbudget/actual/pull/806) Retry loading backend script in web-workers (for local dev server) — thanks @MatissJanis
- [#813](https://github.com/actualbudget/actual/pull/813) Added onboarding and budget e2e tests — thanks @MatissJanis
- [#816](https://github.com/actualbudget/actual/pull/816) Initial setup to allow Typescript migration — thanks @albertogasparin
- [#831](https://github.com/actualbudget/actual/pull/831) Moved `NewAutocomplete` component to TypeScript — thanks @MatissJanis
- [#832](https://github.com/actualbudget/actual/pull/832) Allow `data:` URLs for images in Netlify deploys — thanks @j-f1
- [#841](https://github.com/actualbudget/actual/pull/841) Initial migration of loot-core to Typescript — thanks @albertogasparin
- [#845](https://github.com/actualbudget/actual/pull/845) Improve stability of budget e2e test file — thanks @MatissJanis
- [#849](https://github.com/actualbudget/actual/pull/849) Update to latest stable `date-fns` version — thanks @j-f1
- [#861](https://github.com/actualbudget/actual/pull/861) Enable linting for all packages — thanks @j-f1

### Actual Server

Version: 23.4.0

#### Features

- [#178](https://github.com/actualbudget/actual-server/pull/178) Add some optional logging to help troubleshoot configuration issues — thanks @j-f1

#### Enhancements

- [#141](https://github.com/actualbudget/actual-server/pull/141) Make the official Docker images available for armv7 — thanks @jamesmortensen
- [#166](https://github.com/actualbudget/actual-server/pull/166) Expose sha256 hashes of account IBANs in Nordigen get-accounts and transactions endpoints — thanks @Jackenmen
- [#172](https://github.com/actualbudget/actual-server/pull/172) Changed budget file download endpoint to use less memory by using streams — thanks @Jackenmen

#### Bugfix

- [#167](https://github.com/actualbudget/actual-server/pull/167) Fix config.json in a default location getting silently ignored when it contains syntax errors. — thanks @Jackenmen

#### Maintenance

- [#150](https://github.com/actualbudget/actual-server/pull/150) Update `docker-compose.yml` to clarify proper usage in production — thanks @j-f1
- [#165](https://github.com/actualbudget/actual-server/pull/165) Add support for automatically generating release notes — thanks @j-f1
- [#168](https://github.com/actualbudget/actual-server/pull/168) Expose demo bank that can be used to test Nordigen bank-sync — thanks @MatissJanis
- [#171](https://github.com/actualbudget/actual-server/pull/171) Fix app-sync.test.js not being ran due to faulty jest configuration — thanks @Jackenmen
- [#175](https://github.com/actualbudget/actual-server/pull/175) Push Docker images to new `actualbudget` Docker Hub organization. — thanks @trevdor

## 23.3.2

Release date: 2023-03-13

**Docker tag: 23.3.2**

The release has the following notable features:

- Docker fix: don't make symlink
- Various Nordigen bank-sync bugfixes

### Actual

Version: 23.3.2

#### Bugfix

- [#738](https://github.com/actualbudget/actual/pull/738) Set the filename/filetype before attempting to parse — thanks @j-f1
- [#744](https://github.com/actualbudget/actual/pull/744) (nordigen) fix detection of -0.00 "debited" transactions — thanks @Jackenmen
- [#745](https://github.com/actualbudget/actual/pull/745) (nordigen) fallback to array version of remittanceInformationUnstructured if necessary — thanks @Jackenmen
- [#247](https://github.com/actualbudget/actual/pull/247) Route aggregate queries in transaction grouped mode through the correct layer to remove deleted transactions — thanks @jlongster
- [#743](https://github.com/actualbudget/actual/pull/743) (nordigen) fallback to bookingDate if valueDate is not set — thanks @MatissJanis
- [#742](https://github.com/actualbudget/actual/pull/742) (nordigen) check server status before linking accounts — thanks @MatissJanis

#### Maintenance

- [#665](https://github.com/actualbudget/actual/pull/665) Remove year from the LICENSE — thanks @MatissJanis

### Actual Server

Version: 23.3.2

#### Features

- [#162](https://github.com/actualbudget/actual-server/pull/162) (nordigen) add status endpoint for checking status — thanks @MatissJanis

#### Bugfix

- [#156](https://github.com/actualbudget/actual-server/pull/156) Re-generate nordigen token — thanks @fstybel
- [#157](https://github.com/actualbudget/actual-server/pull/157) Don't make Dockerfile a symlink — thanks @j-f1
- [#160](https://github.com/actualbudget/actual-server/pull/160) (nordigen) close window when opening /nordigen/link path — thanks @MatissJanis
- [#163](https://github.com/actualbudget/actual-server/pull/163) (nordigen) add currency to account name — thanks @MatissJanis

#### Maintenance

- [#161](https://github.com/actualbudget/actual-server/pull/161) Update README.md — thanks @suryaatevellore
- [#140](https://github.com/actualbudget/actual-server/pull/140) Remove year from the LICENSE — thanks @MatissJanis

## 23.3.1

Release date: 2023-03-09

**Docker tag: 23.3.1**

### Actual Server

Version: 23.3.1

#### Bugfix

- [#155](https://github.com/actualbudget/actual-server/pull/155) fix nordigen usage in fly.io — thanks @MatissJanis

## 23.3.0

Release date: 2023-03-01

**Docker tag: 23.3.0**

The release has the following notable features:

- _Experimental_ support for automatically syncing transactions from European bank accounts using Nordigen.
- Filters in the transaction list can now be edited.
- When connecting to a server for the first time, you no longer need to enter the server URL.
- You'll now be notified of future updates to Actual.
- Large imports will no longer break in Safari.

### Actual

Version: 23.3.0

#### Features

- [#457](https://github.com/actualbudget/actual/pull/457) Nordigen integration - account sync — thanks @fstybel, @eberureon & @j-f1
- [#621](https://github.com/actualbudget/actual/pull/621) Implement outdated version indicator — thanks @vincentscode
- [#646](https://github.com/actualbudget/actual/pull/646) Allow editing filters — thanks @j-f1
- [#651](https://github.com/actualbudget/actual/pull/651) Add Toggle for hiding "Cleared" column — thanks @mnsrv
- [#649](https://github.com/actualbudget/actual/pull/649) Allow the server to auto-configure the server URL for the client — thanks @j-f1
- [#690](https://github.com/actualbudget/actual/pull/690) Added option to include exchange rate multiplier during import — thanks @carkom & @MatissJanis
- [#693](https://github.com/actualbudget/actual/pull/693) Add button and 'esc' shortcut to clear transaction filter — thanks @gsumpster

#### Enhancements

- [#588](https://github.com/actualbudget/actual/pull/588) Updates to the template/goal feature — thanks @j-f1
- [#648](https://github.com/actualbudget/actual/pull/648) Block enabling e2e encryption when the crypto API is unavailable — thanks @j-f1
- [#657](https://github.com/actualbudget/actual/pull/657) Better explain the process for importing an exported file — thanks @j-f1
- [#675](https://github.com/actualbudget/actual/pull/675) Don't force user to re-enter password after changing it — thanks @j-f1
- [#674](https://github.com/actualbudget/actual/pull/674) Make the "Not logged in" warning a button — thanks @j-f1
- [#464](https://github.com/actualbudget/actual/pull/464) Updates to the @actual-budget/api package — thanks @j-f1
- [#676](https://github.com/actualbudget/actual/pull/676) Update the Bootstrap page to be more welcoming — thanks @j-f1
- [#680](https://github.com/actualbudget/actual/pull/680) Intelligently adjust field for newly added action — thanks @j-f1
- [#692](https://github.com/actualbudget/actual/pull/692) (import) date formats supporting digits without leading zeros — thanks @MatissJanis
- [#668](https://github.com/actualbudget/actual/pull/668) Adds delay before note is displayed on hover. — thanks @venkata-krishnas
- [#727](https://github.com/actualbudget/actual/pull/727) (bank-sync) use full bank list + autocomplete — thanks @MatissJanis

#### Bugfix

- [#660](https://github.com/actualbudget/actual/pull/660) Stop editing when clicking on blank areas of tables — thanks @j-f1
- [#681](https://github.com/actualbudget/actual/pull/681) Don't post messages to the worker until it is ready — thanks @j-f1
- [#705](https://github.com/actualbudget/actual/pull/705) Don't allow bulk editing to set a field to null — thanks @j-f1
- [#700](https://github.com/actualbudget/actual/pull/700) Fix notes button not being visible unless hovered — thanks @j-f1
- [#706](https://github.com/actualbudget/actual/pull/706) Allow rendering a schedule in `<Value />` — thanks @j-f1
- [#707](https://github.com/actualbudget/actual/pull/707) Fix check for crypto.subtle — thanks @j-f1
- [#712](https://github.com/actualbudget/actual/pull/712) Add a missing space to the fatal error message — thanks @j-f1
- [#659](https://github.com/actualbudget/actual/pull/659) Improve handling of the undo/redo shortcuts — thanks @j-f1
- [#457](https://github.com/actualbudget/actual/pull/457/commits/d868645d40fbc6105fe8b1d1a48e93b03c7a4c27) Fix for syncing large batches of updates in Safari — thanks @j-f1

#### Maintenance

- [#647](https://github.com/actualbudget/actual/pull/647) (prettier) adding trailing commas — thanks @MatissJanis
- [#663](https://github.com/actualbudget/actual/pull/663) remove closed-source subscription notification code — thanks @MatissJanis
- [#671](https://github.com/actualbudget/actual/pull/671) Log more debugging information for an invalid-schema sync error — thanks @j-f1
- [#678](https://github.com/actualbudget/actual/pull/678) Fix error cases in displaying filters/rules — thanks @j-f1
- [#683](https://github.com/actualbudget/actual/pull/683) upgrade yarn to v3.4.1 (latest stable) — thanks @MatissJanis
- [#684](https://github.com/actualbudget/actual/pull/684) add interactive-tools yarn plugin — thanks @MatissJanis
- [#689](https://github.com/actualbudget/actual/pull/689) Don't run linting while building in CI — thanks @j-f1
- [#694](https://github.com/actualbudget/actual/pull/694) (e2e) adding e2e tests for schedules page — thanks @MatissJanis
- [#695](https://github.com/actualbudget/actual/pull/695) (e2e) adding e2e tests for accounts: creating & closing — thanks @MatissJanis
- [#697](https://github.com/actualbudget/actual/pull/697) moving back to create-react-app — thanks @MatissJanis
- [#702](https://github.com/actualbudget/actual/pull/702) Remove/dedupe/upgrade several dependencies — thanks @j-f1
- [#703](https://github.com/actualbudget/actual/pull/703) removing lively from MonthPicker — thanks @MatissJanis
- [#704](https://github.com/actualbudget/actual/pull/704) remove unused component library code — thanks @MatissJanis
- [#708](https://github.com/actualbudget/actual/pull/708) remove dead code: budget-sheets-old — thanks @MatissJanis
- [#709](https://github.com/actualbudget/actual/pull/709) refactor MonthPicker and remove ElementQuery — thanks @MatissJanis
- [#710](https://github.com/actualbudget/actual/pull/710) remove more dead code — thanks @MatissJanis
- [#711](https://github.com/actualbudget/actual/pull/711) upgrade github actions — thanks @MatissJanis
- [#713](https://github.com/actualbudget/actual/pull/713) removed usage of babel-preset-jwl-app — thanks @MatissJanis
- [#714](https://github.com/actualbudget/actual/pull/714) Upgrade better-sqlite3 to the latest version — thanks @j-f1
- [#715](https://github.com/actualbudget/actual/pull/715) re-enable react-hooks/rules-of-hooks eslint rule — thanks @MatissJanis
- [#717](https://github.com/actualbudget/actual/pull/717) Fix e2e test to not assume it's been run on Feb 28, 2023 — thanks @j-f1
- [#718](https://github.com/actualbudget/actual/pull/718) upgrade react-modal to v3.16.1 and remove the patch — thanks @MatissJanis
- [#720](https://github.com/actualbudget/actual/pull/720) Enable most of the disabled ESLint rules — thanks @j-f1
- [#721](https://github.com/actualbudget/actual/pull/721) Remove code in loot-core/src/server/spreadsheet that uses escodegen — thanks @j-f1
- [#729](https://github.com/actualbudget/actual/pull/729) Create an artifact with the built web UI for each commit — thanks @j-f1
- [#733](https://github.com/actualbudget/actual/pull/733) Remove outdated part of the postinstall script — thanks @j-f1

### Actual Server

Version: 23.3.0

#### Features

- [#74](https://github.com/actualbudget/actual-server/pull/74) & [#145](https://github.com/actualbudget/actual-server/pull/145) Backend integration with Nordigen - account sync — thanks @fstybel & @MatissJanis
- [#135](https://github.com/actualbudget/actual-server/pull/135) Auto-configure the client's server URL — thanks @j-f1

#### Bugfix

- [#133](https://github.com/actualbudget/actual-server/pull/133) Replace require with import — thanks @j-f1

#### Maintenance

- [#121](https://github.com/actualbudget/actual-server/pull/121) Update the :edge images to use the very latest web UI version — thanks @j-f1 & @trevdor
- [#146](https://github.com/actualbudget/actual-serve/pull/146) upgrade yarn to v3.4.1 and add interactive-tools plugin — thanks @MatissJanis
- [#147](https://github.com/actualbudget/actual-serve/pull/147) Improve edge image build times — thanks @j-f1
- [#148](https://github.com/actualbudget/actual-serve/pull/148) adding trailing commas everywhere — thanks @MatissJanis
- [#149](https://github.com/actualbudget/actual-serve/pull/149) Fix edge image tagging — thanks @j-f1
- [#153](https://github.com/actualbudget/actual-server/pull/153) Fix Docker actions failing on PRs from forks — thanks @j-f1

## 23.2.9

Release date: 2023-02-09

**Docker tag: 23.2.9**

:::info

This release allows the user to bypass the SharedArrayBuffer warning that prevented the budget from loading in 23.2.5 when HTTPS was not in place with a certificate

:::

The release has the following improvement.

- Allow bypassing of SharedArrayBuffer warning when not using HTTPS

### Actual

Version: 23.2.9

#### Features

- [#644](https://github.com/actualbudget/actual/pull/644) Allow bypassing SharedArrayBuffer override — thanks @j-f1

#### Bugfix

- [#640](https://github.com/actualbudget/actual/pull/640) Fix coloring of the "Split Transaction" button in the category picker — thanks @j-f1
- [#641](https://github.com/actualbudget/actual/pull/641) Fix prop name for button to enable e2ee — thanks @j-f1

#### Maintenance

- [#638](https://github.com/actualbudget/actual/pull/638) Allow the Netlify frontend to connect to arbitrary servers — thanks @j-f1
- [#639](https://github.com/actualbudget/actual/pull/639) Move desktop-client deps to devDeps — thanks @j-f1

### Actual Server

Version: 23.2.9

#### Maintenance

- [#128](https://github.com/actualbudget/actual-server/pull/128) Upgrade to ESM, update to latest dependencies — thanks @j-f1
- [#131](https://github.com/actualbudget/actual-server/pull/131) Move source code to an src/ directory — thanks @j-f1

## 23.2.5

Release date: 2023-02-05

**Docker tag: 23.2.5**

:::warning

This release introduces a breaking change, there is now a requirement for Actual to be served over HTTPS when not running on localhost. If you don't have a reverse proxy or certificate Actual will not load your budget.

:::

The release has notable security improvements. Highlights:

- e2e encryption
- login invalidation when changing password
- dependency upgrades to remove potential actual-server security vulnerabilities (although we don't believe there were any severe issues)

### Actual

Version: 23.2.5

#### Features

- [#355](https://github.com/actualbudget/actual/pull/355) Schedule Editor: Keep payee list open while toggling transfer payees focus — thanks @trevdor
- [#467](https://github.com/actualbudget/actual/pull/467) Add an "Experimental Features" section in the settings — thanks @j-f1
- [#475](https://github.com/actualbudget/actual/pull/475) Add support for filtering the rules list — thanks @j-f1
- [#482](https://github.com/actualbudget/actual/pull/482) Add option to control the "cleared state" in Rules — thanks @shall0pass
- [#569](https://github.com/actualbudget/actual/pull/569) List of categories in transfer money dialog — thanks @shall0pass
- [#570](https://github.com/actualbudget/actual/pull/570) Use navigator.userAgent to determine isMobile — thanks @shall0pass
- [#573](https://github.com/actualbudget/actual/pull/573) Goal templates — thanks @shall0pass
- [#579](https://github.com/actualbudget/actual/pull/579) Add 'View on Hover' to Category Notes for #563 — thanks @gsumpster
- [#580](https://github.com/actualbudget/actual/pull/580) Added date to export file name — thanks @rich-howell
- [#584](https://github.com/actualbudget/actual/pull/585) Cover Overspending dropdown menu, open on click — thanks @shall0pass
- [#590](https://github.com/actualbudget/actual/pull/590) Add support for filtering the schedules table — thanks @j-f1
- [#593](https://github.com/actualbudget/actual/pull/593) Allow creating a payee with a name matching an existing account — thanks @j-f1
- [#598](https://github.com/actualbudget/actual/pull/595) Allow configuring the server from any page on the management app — thanks @j-f1
- [#600](https://github.com/actualbudget/actual/pull/600) Add a warning when SharedArrayBuffer is not available — thanks @j-f1
- [#601](https://github.com/actualbudget/actual/pull/601) Improve handling of schedules that are missing a date — thanks @j-f1
- [#602](https://github.com/actualbudget/actual/pull/602) Support arbitrary currency symbols in expressions — thanks @j-f1
- [#617](https://github.com/actualbudget/actual/pull/617) Improve behavior of deleted payees/categories/accounts in rules — thanks @j-f1

#### Bugfix

- [#88](https://github.com/actualbudget/actual/pull/88) Fix some YNAB4 importer bugs — thanks @rianmcguire
- [#414](https://github.com/actualbudget/actual/pull/414) Fix condition mapping for payee rule creation from payee modal — thanks @winklevos
- [#451](https://github.com/actualbudget/actual/pull/451) Fix bug where rules page may not load due to link-schedule payee dependency — thanks @winklevos
- [#486](https://github.com/actualbudget/actual/pull/486) Fix TypeScript warning about too many files — thanks @j-f1
- [#489](https://github.com/actualbudget/actual/pull/489) Fix "Repair split transactions" button being missing — thanks @j-f1
- [#490](https://github.com/actualbudget/actual/pull/490) 🐛 (ynab4) transaction cleared state in imports — thanks @MatissJanis
- [#574](https://github.com/actualbudget/actual/pull/574) Fix #488 — thanks @MatissJanis
- [#572](https://github.com/actualbudget/actual/pull/572) fix: typo in reconciliation transaction creation — thanks @MatissJanis
- [#591](https://github.com/actualbudget/actual/pull/591) Allow libofx to handle decoding imported files — thanks @j-f1
- [#592](https://github.com/actualbudget/actual/pull/592) Update SelectedBalance to use useSheetValue — thanks @j-f1
- [#599](https://github.com/actualbudget/actual/pull/599) Don't crash when loading an invalid account ID — thanks @j-f1
- [#605](https://github.com/actualbudget/actual/pull/605) Add a suggestion to upload the imported file if reporting an import bug — thanks @j-f1
- [#620](https://github.com/actualbudget/actual/pull/620) Fixes editing closed account names issue #616 — thanks @n1thun
- [#629](https://github.com/actualbudget/actual/pull/629) Fix form submission on TransferTooltip when pressing enter — thanks @gsumpster
- [#630](https://github.com/actualbudget/actual/pull/630) Skip the "Starting Balance" transaction if the balance is 0 — thanks @j-f1
- [#632](https://github.com/actualbudget/actual/pull/632) Fix default value of "Move to a category" — thanks @j-f1

#### Maintenance

- [#469](https://github.com/actualbudget/actual/pull/469) 🚨 enabling no-unused-vars eslint rule — thanks @MatissJanis
- [#472](https://github.com/actualbudget/actual/pull/372) 👷 disable failing electron builds — thanks @MatissJanis
- [#485](https://github.com/actualbudget/actual/pull/485) Regenerate icons without the .web.js extension — thanks @j-f1
- [#575](https://github.com/actualbudget/actual/pull/575) Add an issue template for feature requests — thanks @j-f1
- [#586](https://github.com/actualbudget/actual/pull/586) ⬆️ upgrade caniuse-lite — thanks @MatissJanis
- [#609](https://github.com/actualbudget/actual/pull/609) ⬆️ upgrade node-fetch to ^2.6.9 — thanks @MatissJanis
- [#610](https://github.com/actualbudget/actual/pull/610) 🔖 (api) 4.1.6: node-fetch upgrade — thanks @MatissJanis
- [#624](https://github.com/actualbudget/actual/pull/624) Fatal error dialog update to reflect open source — thanks @rich-howell
- [#627](https://github.com/actualbudget/actual/pull/627) Remove all references to help@actualbudget.com — thanks @rich-howell
- [#633](https://github.com/actualbudget/actual/pull/633) Removed reference to blog — thanks @rich-howell
- [#635](https://github.com/actualbudget/actual/pull/635) Removing dead links — thanks @rich-howell

### Actual Server

Version: 23.2.5

#### Features

- [#115](https://github.com/actualbudget/actual-server/pull/115) Add support for HTTPS — thanks @j-f1

#### Bugfix

- [#109](https://github.com/actualbudget/actual-server/pull/109) fix: listen also listen on ipv6 addresses — thanks @heilerich

#### Maintenance

- [#116](https://github.com/actualbudget/actual-server/pull/116) 🔥 remove unused code (plaid, sync-full) — thanks @MatissJanis
- [#110](https://github.com/actualbudget/actual-server/pull/110) build(deps): bump node-fetch from 2.2.0 to 2.6.7
- [#111](https://github.com/actualbudget/actual-server/pull/111) build(deps): bump minimatch from 3.0.4 to 3.1.2
- [#112](https://github.com/actualbudget/actual-server/pull/112) build(deps): bump moment from 2.29.3 to 2.29.4
- [#117](https://github.com/actualbudget/actual-server/pull/117) build(deps): bump http-cache-semantics from 4.1.0 to 4.1.1
- [#118](https://github.com/actualbudget/actual-server/pull/118) ⬆️ upgrade @actual-app/api to 4.1.6: node-fetch v2 support — thanks @MatissJanis
- [#119](https://github.com/actualbudget/actual-server/pull/119) ⬆️ upgrade express\*, bcrypt and body-parser — thanks @MatissJanis

## 23.1.12

Release date: 2023-01-12

**Docker tag: 23.1.12**

The release has notable of improvements of:

- Read-only responsive view, this replaces our mobile apps, it is notable that this is read-only at this stage.
- Improvements to the sidebar design

### Actual

Version: 23.1.12

#### Features

- [#403](https://github.com/actualbudget/actual/pull/403) Replace URLs to point to https://actualbudget.github.io/docs — thanks @shall0pass
- [#413](https://github.com/actualbudget/actual/pull/413) feat: allow creating test budget in Netlify deployments — thanks @MatissJanis
- [#420](https://github.com/actualbudget/actual/pull/420) feat: creating test budget on the config page — thanks @MatissJanis
- [#426](https://github.com/actualbudget/actual/pull/426) Move "Find schedules" to a button on the Schedules page — thanks @j-f1
- [#435](https://github.com/actualbudget/actual/pull/435) Read-only Responsive view — thanks @trevdor
- [#440](https://github.com/actualbudget/actual/pull/440) Further iteration on the sidebar design — thanks @j-f1

#### Bugfix

- [#423](https://github.com/actualbudget/actual/pull/423) Improve handling of "no server" state — thanks @j-f1
- [#430](https://github.com/actualbudget/actual/pull/430) fix: select date filtering by month #406 🚑 — thanks @iurynogueira
- [#441](https://github.com/actualbudget/actual/pull/441) Fix overlap of version info and server URL — thanks @trevdor

#### Maintenance

- [#401](https://github.com/actualbudget/actual/pull/401) Update git attributes for better End of Line handling — thanks @winklevos
- [#412](https://github.com/actualbudget/actual/pull/412) test: re-enable skipped unit tests — thanks @MatissJanis
- [#415](https://github.com/actualbudget/actual/pull/415) chore: fix eslint issues and make warnings CI blocking — thanks @MatissJanis
- [#418](https://github.com/actualbudget/actual/pull/418) fix: some react warnings — thanks @MatissJanis
- [#421](https://github.com/actualbudget/actual/pull/421) chore: remove unused variables — thanks @MatissJanis
- [#425](https://github.com/actualbudget/actual/pull/425) fix: re-disable no-unused-vars eslint rule — thanks @MatissJanis
- [#428](https://github.com/actualbudget/actual/pull/428) chore: remove more unused variables — thanks @MatissJanis
- [#429](https://github.com/actualbudget/actual/pull/429) prune: remove unused icons — thanks @MatissJanis
- [#431](https://github.com/actualbudget/actual/pull/431) prune: remove unused variables — thanks @MatissJanis
- [#434](https://github.com/actualbudget/actual/pull/434) Split the Settings component into multiple files — thanks @j-f1
- [#437](https://github.com/actualbudget/actual/pull/437) chore: remove unused vars & cleanups — thanks @MatissJanis
- [#439](https://github.com/actualbudget/actual/pull/439) docs: add Netlify as sponsors to README — thanks @MatissJanis
- [#442](https://github.com/actualbudget/actual/pull/442) 🔥 removal of react-native mobile apps — thanks @MatissJanis
- [#443](https://github.com/actualbudget/actual/pull/443) ⬆️ upgrade prettier and fix new issues — thanks @MatissJanis

### Actual Server

Version: 23.1.12

No pull requests were merged in this release.

## 22.12.03

Release date: 2022-12-03

**Docker tag: 22.12.9**

:::warning

If you are upgrading from a release older than 22.10.25, read that versions release notes for steps regarding a breaking change.

Using Docker tags 22.12.3 or 22.12.8 have errors. **Use Docker tag 22.12.9**

:::

The release has notable of improvements of:

- Large values are supported
- Fix YNAB 4 and nYnab importers
- Fixed crashes in certain situations
- Accounts can now have notes
- Icon design was changed for more contrast.

A full accounting of the changes are listed below. Thank you to everyone who contributed!

### Actual

Version: 22.12.03

- [#218](https://github.com/actualbudget/actual/pull/218) Fix enter to create accounts — thanks @ezfe)
- [#266](https://github.com/actualbudget/actual/pull/266) RUpdate data-file-index.txt — thanks @j-f1
- [#272](https://github.com/actualbudget/actual/pull/272) a11y: update cleared state display for clarity — thanks @rickdoesdev
- [#273](https://github.com/actualbudget/actual/pull/273) Remove the hold for future months button — thanks @shall0pass
- [#385](https://github.com/actualbudget/actual/pull/385) feat: ability to add notes to accounts — thanks @MatissJanis
- [#386](https://github.com/actualbudget/actual/pull/386) Always pull in API package from workspace (fixes #378) — thanks @jlongster
- [#387](https://github.com/actualbudget/actual/pull/387) Remove 32bit limit on amounts — thanks @jlongster
- [#389](https://github.com/actualbudget/actual/pull/389) Add a help button to the menu — thanks @shall0pass
- [#394](https://github.com/actualbudget/actual/pull/389) fix(useSheetValue): default value should be null not undefined — thanks @MatissJanis
- [#396](https://github.com/actualbudget/actual/pull/396) Avoid pulling in the bundled app from API in backend — thanks @jlongster

### Actual Server

Version : 22.12.09

Builds with Actual 22.12.03 and API 4.1.5.

## 22.10.25

Release date: 2022-10-25

**Docker tag: 22.10.25**

:::warning
This release includes a breaking change to the sync component that requires manual migration. Ensure your budget is [backed up](./backup-restore/backup.md) before you update to avoid data loss.
:::

This release of Actual does not include any of the following

- Actual Electron Desktop Application
- iOS Application
- Android Application

### Actual

Version: 22.10.25

- [#1](https://github.com/actualbudget/actual/pull/1) Add fields to package.json — thanks @coliff
- [#3](https://github.com/actualbudget/actual/pull/3) Create .editorconfig — thanks @coliff
- [#7](https://github.com/actualbudget/actual/pull/7) Add missing comma in package.json — thanks @S3B4S
- [#20](https://github.com/actualbudget/actual/pull/20) add: tsconfig.json — thanks @wmertens
- [#25](https://github.com/actualbudget/actual/pull/25) Building for Windows — thanks @ejmurra
- [#46](https://github.com/actualbudget/actual/pull/46) Minor fixes to package.json file formatting — thanks @TomAFrench
- [#47](https://github.com/actualbudget/actual/pull/47) Add missing comma to jest.config.js — thanks @TomAFrench
- [#48](https://github.com/actualbudget/actual/pull/48) Remove some unnecessary files + add logs to gitignore — thanks @TomAFrench
- [#50](https://github.com/actualbudget/actual/pull/50) Migrate to yarn v3 — thanks @TomAFrench
- [#52](https://github.com/actualbudget/actual/pull/52) Remove unused imports — thanks @TomAFrench
- [#53](https://github.com/actualbudget/actual/pull/53) Remove unused patch for react-native-safe-area-view — thanks @TomAFrench
- [#54](https://github.com/actualbudget/actual/pull/54) Update importer packages package.json to point to monorepo — thanks @TomAFrench
- [#55](https://github.com/actualbudget/actual/pull/55) Lock packages to the versions for which patches have been made — thanks @TomAFrench
- [#59](https://github.com/actualbudget/actual/pull/59) Fix timestamp test suite — thanks @TomAFrench
- [#64](https://github.com/actualbudget/actual/pull/64) Group CRDT files into their own directory — thanks @TomAFrench
- [#65](https://github.com/actualbudget/actual/pull/65) Add documentation on how to build the protobuf — thanks @TomAFrench
- [#68](https://github.com/actualbudget/actual/pull/68) Route all imports of AQL code through an index.js file — thanks @TomAFrench
- [#69](https://github.com/actualbudget/actual/pull/69) Enforce sorting of contents of data-file-index.txt — thanks @TomAFrench
- [#70](https://github.com/actualbudget/actual/pull/70) Add linting job to CI — thanks @TomAFrench
- [#71](https://github.com/actualbudget/actual/pull/71) Add ability to import Actual files; enable export on desktop — thanks @jlongster
- [#72](https://github.com/actualbudget/actual/pull/72) Fix some errors caused by using bash syntax with sh shebang — thanks @TomAFrench
- [#73](https://github.com/actualbudget/actual/pull/73) Add a CI workflow to perform builds of api, web and electron packages — thanks @TomAFrench
- [#80](https://github.com/actualbudget/actual/pull/80) Improved yarn scripts in desktop-electron package — thanks @TomAFrench
- [#81](https://github.com/actualbudget/actual/pull/81) Remove unused yarn scripts — thanks @TomAFrench
- [#94](https://github.com/actualbudget/actual/pull/94) currency-formatter -> Intl.NumberFormat — thanks @trevdor
- [#95](https://github.com/actualbudget/actual/pull/95) Fix official node version to 16.15.0 — thanks @TomAFrench
- [#96](https://github.com/actualbudget/actual/pull/96) Fix yaml formatting in CI config — thanks @TomAFrench
- [#99](https://github.com/actualbudget/actual/pull/99) Dependency cleanup — thanks @TomAFrench
- [#102](https://github.com/actualbudget/actual/pull/102) Fix test failure due to non-integer weight values — thanks @TomAFrench
- [#104](https://github.com/actualbudget/actual/pull/104) Delete unused directory browser/build — thanks @TomAFrench
- [#107](https://github.com/actualbudget/actual/pull/107) Update downshift patch to match installed version — thanks @TomAFrench
- [#111](https://github.com/actualbudget/actual/pull/111) Remove holiday text from README — thanks @TomAFrench
- [#112](https://github.com/actualbudget/actual/pull/112) display version on settings page — thanks @PartyLich
- [#117](https://github.com/actualbudget/actual/pull/117) Fix: parse dates without a delimiter in CSV import — thanks @PartyLich
- [#124](https://github.com/actualbudget/actual/pull/124) fix: hitting enter after setting password redirects to demo page — thanks @andremralves
- [#129](https://github.com/actualbudget/actual/pull/129) Add action to mark new issues for triage — thanks @TomAFrench
- [#130](https://github.com/actualbudget/actual/pull/130) Enforce prettier rules — thanks @TomAFrench
- [#131](https://github.com/actualbudget/actual/pull/131) Silence warning for missing moment.js install — thanks @TomAFrench
- [#132](https://github.com/actualbudget/actual/pull/132) Replace jwl-dev-utils with react-dev-utils — thanks @TomAFrench
- [#135](https://github.com/actualbudget/actual/pull/135) Remove unused dependencies — thanks @TomAFrench
- [#137](https://github.com/actualbudget/actual/pull/137) Skip failing test suites — thanks @TomAFrench
- [#139](https://github.com/actualbudget/actual/pull/139) Remove unused rollup config and dependencies — thanks @TomAFrench
- [#163](https://github.com/actualbudget/actual/pull/163) Force react-error-overlay to 6.0.9 to fix error — thanks @jlongster
- [#164](https://github.com/actualbudget/actual/pull/164) build on windows — thanks @bdoherty
- [#202](https://github.com/actualbudget/actual/pull/202) Run tests on github actions — thanks @TomAFrench
- [#219](https://github.com/actualbudget/actual/pull/219) 199 Adding translation to schedules list — thanks @manuelcanepa
- [#203](https://github.com/actualbudget/actual/pull/203) Replace babel-jest with ts-jest — thanks @TomAFrench
- [#204](https://github.com/actualbudget/actual/pull/204) Use workspace ranges for monorepo dependencies — thanks @TomAFrench
- [#208](https://github.com/actualbudget/actual/pull/208) Bug Report Template & Issues Configuration — thanks @rich-howell
- [#213](https://github.com/actualbudget/actual/pull/213) Enforce linting in desktop-client — thanks @TomAFrench
- [#214](https://github.com/actualbudget/actual/pull/214) Fix adm-zip install failure — thanks @trevdor
- [#217](https://github.com/actualbudget/actual/pull/217) Remove unused imports and sort imports in desktop-client — thanks @TomAFrench
- [#222](https://github.com/actualbudget/actual/pull/222) Remove patch-package dependency from loot-design — thanks @TomAFrench
- [#224](https://github.com/actualbudget/actual/pull/224) Adding translation to rule editor and transaction table — thanks @manuelcanepa
- [#225](https://github.com/actualbudget/actual/pull/225) Implement localization for schedule descriptions — thanks @j-f1
- [#228](https://github.com/actualbudget/actual/pull/228) Add macOS to list of operating systems in the issue template — thanks @rich-howell
- [#229](https://github.com/actualbudget/actual/pull/229) Fix handling of -0 in budget summary — thanks @j-f1
- [#230](https://github.com/actualbudget/actual/pull/230) Revert change to make importers use the api bundle from inside the monorepo — thanks @TomAFrench
- [#234](https://github.com/actualbudget/actual/pull/234) Allow enter to create new transaction when focused on cleared column — thanks @ezfe
- [#232](https://github.com/actualbudget/actual/pull/232) Fix linter issues — thanks @TomAFrench
- [#233](https://github.com/actualbudget/actual/pull/233) Enforce linting in loot-design — thanks @TomAFrench
- [#237](https://github.com/actualbudget/actual/pull/237) Separate external, monorepo and internal imports — thanks @TomAFrench
- [#238](https://github.com/actualbudget/actual/pull/238) Sort import in alphabetical order — thanks @TomAFrench
- [#240](https://github.com/actualbudget/actual/pull/240) Fix CI to an exact node version — thanks @TomAFrench
- [#244](https://github.com/actualbudget/actual/pull/244) Remove dollar sign from close account modal — thanks @TomAFrench
- [#262](https://github.com/actualbudget/actual/pull/262) Render a schedule rule with the mapped payee id; fixes crash — thanks @jlongster

### Actual Server

Version: 22.10.25

- [#1](https://github.com/actualbudget/actual-server/pull/1) - Adjust Dockerfile to build successfully — thanks @Kovah
- [#2](https://github.com/actualbudget/actual-server/pull/2) - Instructions for running via Docker — thanks @ajtrichards
- [#6](https://github.com/actualbudget/actual-server/pull/6) - Add hostname binding — thanks @UnexomWid
- [#7](https://github.com/actualbudget/actual-server/pull/7) - added a basic docker-compose file — thanks @Kk-ships
- [#11](https://github.com/actualbudget/actual-server/pull/11) - Add Github Actions workflow to automatically build a Docker image — thanks @Kovah
- [#12](https://github.com/actualbudget/actual-server/pull/12) - Adjust Dockerfile to use multi-stage builds — thanks @Kovah
- [#13](https://github.com/actualbudget/actual-server/pull/13) - add: tsconfig.json — thanks @wmertens
- [#14](https://github.com/actualbudget/actual-server/pull/14) - Use Alpine Linux as base image for docker container — thanks @ldotlopez
- [#19](https://github.com/actualbudget/actual-server/pull/19) - Add GH Action workflow to publish Docker image — thanks @m3nu
- [#20](https://github.com/actualbudget/actual-server/pull/20) - Add one-click hosting option — thanks @m3nu
- [#21](https://github.com/actualbudget/actual-server/pull/21) - Health Check Endpoint — thanks @Silvenga
- [#22](https://github.com/actualbudget/actual-server/pull/22) - Add Dockerfile.alpine for alpine build add tini to debian image — thanks @brtwrst
- [#28](https://github.com/actualbudget/actual-server/pull/28) Transition to typescript — thanks @PartyLich
- [#31](https://github.com/actualbudget/actual-server/pull/31) Correct fly template port — thanks @ciwchris
- [#33](https://github.com/actualbudget/actual-server/pull/33) Add more appropriate linting setup — thanks @TomAFrench
- [#37](https://github.com/actualbudget/actual-server/pull/37) Add linter checks to CI — thanks @TomAFrench
- [#41](https://github.com/actualbudget/actual-server/pull/41) Check builds are successful on PRs/master — thanks @TomAFrench
- [#43](https://github.com/actualbudget/actual-server/pull/43) Enforce prettier rules — thanks @TomAFrench
- [#46](https://github.com/actualbudget/actual-server/pull/46) fix: error handling middleware signature — thanks @JazzaG
- [#50](https://github.com/actualbudget/actual-server/pull/50) Fix Cross-Origin issues to enable SharedArrayBuffer — thanks @jlongster
- [#51](https://github.com/actualbudget/actual-server/pull/51) Bump Actual to 4.1.0 — thanks @jlongster
- [#52](https://github.com/actualbudget/actual-server/pull/52) Fix 'Out of sync' error — thanks @7brend7
- [#64](https://github.com/actualbudget/actual-server/pull/64) build: add node GC argument to fly template — thanks @PartyLich
- [#65](https://github.com/actualbudget/actual-server/pull/65) build: add tini subreaper arg to fly template — thanks @PartyLich
- [#70](https://github.com/actualbudget/actual-server/pull/70) Update Express to version 4.17 — thanks @rich-howell
- [#72](https://github.com/actualbudget/actual-server/pull/72) Fix/download only necessary files — thanks @PartyLich
- [#75](https://github.com/actualbudget/actual-server/pull/75) Switch syncing to simple sync method — thanks @jlongster
- [#78](https://github.com/actualbudget/actual-server/pull/78) Respect configuration for user-files and don't init the app — thanks @jlongster
- [#81](https://github.com/actualbudget/actual-server/pull/81) Store user files as blobs instead of unzipping them — thanks @jlongster
- [#82](https://github.com/actualbudget/actual-server/pull/82) Build docker image on push to master or tag — thanks @trevdor
