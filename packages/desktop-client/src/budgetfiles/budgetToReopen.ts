const STORAGE_KEY = 'budget-to-reopen';

export type BudgetToReopen =
  | { type: 'load'; fileId: string }
  | { type: 'download'; cloudFileId: string; localId?: string };

// Closing a budget reloads the page where SharedArrayBuffer is overridden, as
// it is in the mobile apps, so what to open next has to outlive the page.
export function rememberBudgetToReopen(budget: BudgetToReopen) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(budget));
  } catch {
    // The page still has to reload; the file list is shown after it
  }
}

export function takeBudgetToReopen(): BudgetToReopen | null {
  try {
    const stored = sessionStorage.getItem(STORAGE_KEY);
    sessionStorage.removeItem(STORAGE_KEY);
    return stored ? JSON.parse(stored) : null;
  } catch {
    // This runs on every start, which must not fail over it
    return null;
  }
}
