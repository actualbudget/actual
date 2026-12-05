---
category: Bugfix
authors: [isihussain]
---

Keep saved encryption keys when a session expires or the server URL changes; only signing out from the user menu clears them. On a shared browser profile, local files may still be visible to the next user after a session expires. Use the menu's Sign out when you're finished to remove the saved key.
