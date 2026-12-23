---
category: Bugfix
authors: [AzwadK]
---

Return HTTP 400 instead of 500 when `DELETE /admin/users` or `DELETE /admin/access` receives missing, non-array, or empty `ids`.
