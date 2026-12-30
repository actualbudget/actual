# Managing Multi-User Support

:::caution

This feature requires you to have set up an [OpenID Provider](./oauth-auth.md). The usernames which people will log into your Actual instance will be fetched from the provider.

:::

## User Directory

Use this page to manage users who have access to the Actual Budget instance.

To access the **User Directory** page, access the menu from the server:

<img width="139" alt="The server menu with User Directory highlighted" src="/img/config/multi-user-user-directory-menu@2x.webp" />

Users can be added, disabled, enabled, removed from this page:

<img width="847" alt="The User Directory page with its controls labeled" src="/img/config/multi-user-user-directory@2x.webp" />

- **A. Add new user.** Adds a user. Their username must match the one they use with your OpenID provider.
- **B. Edit.** Changes a user's username, display name and role, or enables or disables the user.
- **C. Select.** Tick the users you want to remove.
- **D. Delete users.** Removes the selected users. It appears once at least one user is selected.

### How Logins Are Matched to Users

The username matches a user only the first time they log in. Actual then remembers their account at the provider, so they keep their user in Actual if their username or email changes there, and nobody else can log in as them by taking over the old one. This needs a provider that sends a permanent account ID (`sub` or `id`), which OpenID providers and GitHub do. With any other provider, the username is used every time.

If someone gets a new account at the provider and sees the error `openid-identity-mismatch`, an admin can let them back in:

1. If their new account already has its own user in Actual, delete that user. Its budgets move to the server owner. The server owner cannot be deleted, so change their username instead.
2. Edit the user, change the username to a different value and save.
3. Edit the user again, set the username they have at the provider and save.

The next login with that username is then remembered instead. If you switch to another provider or client ID, everyone is matched by username again the first time they log in there. If you switch back, users who have not logged in since are still remembered from before.

### Roles

There are two user roles _Basic_ or _Admin_.

- The Basic role:
  Users with the Basic role can create new budgets and collaborate on budgets made by others.
  This role is ideal for users who primarily need to manage and participate in shared budget activities.

- The Admin role:
  This role can do everything the Basic user role can. It can also add new users to the user directory and allow all users to access budget files.
  The role can assign ownership of a budget to another person, ensuring efficient budget management.

## User Access Management

Use this page to manage user access to the current open budget file.

:::info
The **User Access Management** menu is only visible from within an open budget:

<img width="181" alt="The server menu inside an open budget with User Access Management highlighted" src="/img/config/multi-user-access-menu@2x.webp" />

:::

This screen is where you assign, give and revoke budget access and transfer ownership:

<img width="847" alt="The User Access page with its controls labeled" src="/img/config/multi-user-user-access@2x.webp" />

- **A. Access.** Tick a user to give them access to the budget, or untick them to revoke it.
- **B. Owner.** Shows who owns the budget.
- **C. Transfer ownership.** Makes another user the owner of the budget.
