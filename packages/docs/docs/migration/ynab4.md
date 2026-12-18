# Migrating from YNAB4

These steps are for the YNAB4 desktop app. If you use YNAB on the web, follow [Migrating from nYNAB](./nynab.md).

## Prepare Your Budget

Find the folder for the budget you want to import. Its name ends in `.ynab4`. YNAB4 usually stores these folders in `Documents/YNAB`.

Compress just that budget folder into a ZIP file. For example, compress `Household.ynab4` to create `Household.ynab4.zip`.

- On macOS, Control-click the folder in Finder and choose **Compress**.
- On Windows, right-click the folder and choose **Send to** → **Compressed (zipped) folder**. If you don't see **Send to**, select **Show more options** first.

## Import the ZIP File

1. Open the **Import From** dialog in Actual.

   - On the welcome screen, click **Import my budget**.
   - If you already have a budget open, click **Switch file**. On the **Files** screen, click **Import file**.

2. Choose **YNAB4**.
3. Click **Select zip file...** and choose the ZIP file you created.
4. When Actual opens the imported budget, compare the account balances with those in YNAB4.

## Known Issues

If a budget imported with an older version of Actual has missing payees on split transactions, go to **Settings** → **Advanced** and try **Reset budget cache**. If the payees are still missing, see [Repair Split Transactions](../settings/index.md#repair-split-transactions).
