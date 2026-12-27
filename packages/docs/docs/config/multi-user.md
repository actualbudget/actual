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

- **A. Add new user.** Adds a user. Their username must match the one they use with your OpenID provider. See [Which Username to Use](#which-username-to-use).
- **B. Edit.** Changes a user's display name and role, or enables or disables the user.
- **C. Select.** Tick the users you want to remove.
- **D. Delete users.** Removes the selected users. It appears once at least one user is selected.

There are two user roles _Basic_ or _Admin_.

- The Basic role:
  Users with the Basic role can create new budgets and collaborate on budgets made by others.
  This role is ideal for users who primarily need to manage and participate in shared budget activities.

- The Admin role:
  This role can do everything the Basic user role can. It can also add new users to the user directory and allow all users to access budget files.
  The role can assign ownership of a budget to another person, ensuring efficient budget management.

### Which Username to Use

Actual takes the username from the first of these fields that your OpenID provider returns for the user:

1. `preferred_username`
2. `login`
3. `email`
4. `id`
5. `sub`

The username in the User Directory must be the same as that value. If your provider returns a `preferred_username`, a user added by their email address cannot log in unless both are the same, and sees the `openid-grant-failed` error instead.

Some providers only return an internal ID until you allow more fields. If the usernames in the User Directory look like random characters, check that your provider shares the `profile` and `email` scopes with Actual.

To add users automatically the first time they log in, set [`ACTUAL_USER_CREATION_MODE`](./oauth-auth.md#actual_user_creation_mode) to `login`. Anyone your provider lets through can then use the server, so limit who has access to Actual at the provider.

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
