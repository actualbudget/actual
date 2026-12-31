# Redesigned Sidebar

<ExperimentalFeatureWarning issueId="9007" />

The redesigned sidebar replaces the navigation panel on the left of the screen. It's based on the winning entry from the [sidenav design competition](../../blog/sidenav-design-winner) and adds:

- Account groups, such as "Checking", "Savings" or "Retirement"
- Drag and drop reordering of accounts and groups
- Account search
- Collapsible sections and groups
- Bank sync status for each account

![The redesigned sidebar next to the budget page](/img/experimental/redesigned-sidebar/redesigned-sidebar-overview@2x.webp)

## Turning On the Redesigned Sidebar

The redesigned sidebar is an experimental feature, so it's switched off until you enable it:

1. Open **Settings** from the sidebar.
2. Click **Show advanced settings**.
3. Open **Experimental features** and acknowledge the warning.
4. Tick **Redesigned sidebar**.

To switch back to the classic sidebar, untick the same setting. Your account groups are not deleted.

## A Quick Tour

The screenshot at the top of this page is labeled with the four parts of the sidebar:

- **A. Budget name and sync status.** Hover over the budget name and click the pencil to rename the budget. Click the Actual logo to switch to another budget file. The line underneath tells you whether the budget is synced, syncing, offline, or kept on this device only.
- **B. Navigation.** Links to the Budget, Reports and Schedules pages. Payees, Rules, Tags and Bank Sync are in Settings.
- **C. Accounts.** Your accounts, their balances and your account groups.
- **D. Settings.** A shortcut to the Settings page, always at the bottom of the sidebar.

## The Accounts List

<img width="270" alt="The top of the accounts list with its buttons labeled" src="/img/experimental/redesigned-sidebar/redesigned-sidebar-accounts-header@2x.webp" />

The **Accounts** heading has a few buttons next to it:

- **A. Collapse or expand all.** Folds every section and group away, or opens them all back up.
- **B. Find account.** Opens a search box above the list. See [Finding an Account](#finding-an-account).
- **C. Add.** Opens a menu with **Add account**, which opens the usual dialog for adding a new account, and **Add account group**, which creates a new group. See [Creating a Group](#creating-a-group).
- **D. Total balance.** The balance of all your open accounts. Click it (or the **Accounts** heading) to see the transactions from every account together.

Below the heading, your accounts are split into sections:

- **On budget** and **Off budget** each show their own total. Click a section's name to see all of its transactions in one list.
- Inside each section, accounts that aren't in a group come first, followed by your [account groups](#organizing-accounts-into-groups). Each group shows the combined balance of the accounts in it.
- **Closed** accounts are listed at the bottom. This section is collapsed by default.

Click an account to open it. Right-click an account to rename it, close it (or reopen it, if it's already closed), or change its group.

### Collapsing Sections and Groups

Click the arrow next to a section or group to collapse it. A collapsed section or group still shows its balance, along with the number of accounts in it.

<img width="270" alt="The accounts list with the Checking and Property groups collapsed" src="/img/experimental/redesigned-sidebar/redesigned-sidebar-collapsed-groups@2x.webp" />

Which sections and groups are collapsed is saved separately on each device.

## Organizing Accounts into Groups

Account groups list related accounts together under a name you choose, for example "Checking", "Savings" or "Retirement".

- Groups are shared between the on budget and off budget sections. If a group has both kinds of account in it, it appears in both sections, each time showing only the accounts that belong there.
- A group only appears in the sidebar once it has at least one account in it.
- Groups only change how accounts are listed. They don't affect your budget, your balances or your reports.

### Creating a Group

Click the **+** button next to the **Accounts** heading and choose **Add account group**. Type a name and click **Create**. The new group appears in the sidebar once you add an account to it.

You can also create a group while adding an account to it, as described below.

### Adding an Account to a Group

When you add a new account by hand, choose its group in the **Group** box of the dialog. To create a new group at the same time, type its name and choose **Create** from the list. The group is only created when you add the account.

To add a new account straight to a group, right-click the group in the sidebar and choose **Add account**. The **Group** box is filled in for you.

To move an existing account into a group:

1. Right-click the account in the sidebar and choose **Set account group**. You can also choose **Set account group** from the menu on the account's own page.

   <img width="340" alt="The right-click menu for an account" src="/img/experimental/redesigned-sidebar/redesigned-sidebar-account-menu@2x.webp" />

2. In the dialog that opens, click the group you want to put the account in.
3. To create a new group instead, type its name into the **Find or create a group** box and choose **Create** from the list.

   <img width="512" alt="Creating a new group called Credit cards" src="/img/experimental/redesigned-sidebar/redesigned-sidebar-create-group@2x.webp" />

To take an account out of its group, open the same dialog and choose **None**. You can also [drag the account](#rearranging-accounts-and-groups) to where you want it.

### Managing Your Groups

The **Account group** dialog also lets you manage your groups:

<img width="512" alt="The Account group dialog with its controls labeled" src="/img/experimental/redesigned-sidebar/redesigned-sidebar-account-group-dialog@2x.webp" />

- **A. Rename** a group.
- **B. Move** a group up or down. Groups appear in the sidebar in this order.
- **C. Delete** a group.
- **D. Find or create** a group by typing its name.

You can also rename or delete a group, or add an account to it, directly from the sidebar by right-clicking its name.

<img width="340" alt="The right-click menu for a group" src="/img/experimental/redesigned-sidebar/redesigned-sidebar-group-menu@2x.webp" />

Deleting a group doesn't delete its accounts. They become ungrouped.

## Account Groups on Mobile

On a phone, the **Accounts** page lists your accounts under the same groups, each with its balance.

- Tap the arrow next to a group to collapse or expand it.
- Tap a group's name to rename it, add an account to it, move it up or down, or delete it.
- Tap **+** at the top of the page and choose **Add account group** to create a group.
- To change an account's group, open the account, tap its name at the top of the page and choose **Set account group**. Then choose a group, **None**, or **New group**.

## Rearranging Accounts and Groups

Accounts and groups can be reordered by dragging them:

- **Reorder accounts** by dragging an account above or below another one.
- **Move an account into a group** by dropping it onto the group's name, or between two accounts in that group. The group is highlighted while you drag over it.
- **Take an account out of a group** by dropping it among the ungrouped accounts at the top of the section.
- **Reorder groups** by dragging a group by its name. All groups are collapsed while a group is being dragged.

<img width="262" alt="An account being dragged into the Checking group" src="/img/experimental/redesigned-sidebar/redesigned-sidebar-drag-and-drop@2x.webp" />

Accounts can't be dragged between the on budget, off budget and closed sections. Dragging is turned off while searching.

:::tip
Accounts and groups can also be moved with the keyboard. Move the focus to an account or group, press <Key arrow="right" /> to reach its drag handle, and press <Key k="enter" /> to pick it up. Use the arrow keys to choose where it should go, then press <Key k="enter" /> to drop it, or <Key k="escape" /> to cancel.
:::

## Finding an Account

Click the magnifying glass next to the **Accounts** heading and type part of an account or group name. The list shows only the matching accounts.

<img width="270" alt="A search that matches the Savings group and the Ally Savings account" src="/img/experimental/redesigned-sidebar/redesigned-sidebar-search@2x.webp" />

All groups are expanded while searching. Click the **×** at the end of the search box to close it and show the full list again.

## Account Details on Hover

Hover over an account for about a second to see a card with the account's name and notes. Click the arrow next to the name to show or hide a graph of the account's balance history.

## Bank Sync Status

If any of your accounts are linked to [bank sync](../advanced/bank-sync.md), a small dot appears in front of each linked account to show its sync status: synced, syncing, or a sync error.

When an account has a sync error, its group and section show a red badge with the number of accounts that need attention. The badge is also shown when the group or section is collapsed.
