import { useCallback } from 'react';
// Not our `useNavigate`: it would record the page we replace as
// `previousLocation`, and a later link back to that page would then turn
// into a Back press with nowhere to go.
// oxlint-disable-next-line eslint/no-restricted-imports
import { useNavigate } from 'react-router';

// React Router stores the position of each entry in `history.state.idx`;
// 0 means this is the first page the app opened in this tab. Checking
// `location.key === 'default'` is not enough: a `<Navigate replace>` (such
// as the start page redirect) gives the first entry a new key.
export function hasPreviousHistoryEntry(state: unknown): boolean {
  return (
    state != null &&
    typeof state === 'object' &&
    'idx' in state &&
    typeof state.idx === 'number' &&
    state.idx > 0
  );
}

/**
 * Go back a page, or to the budget when there is no earlier page to go back
 * to (e.g. the page was opened directly as the mobile start page). Not `/`:
 * that could redirect straight back to the page we are leaving.
 */
export function useNavigateBack() {
  const navigate = useNavigate();

  return useCallback(() => {
    if (hasPreviousHistoryEntry(window.history.state)) {
      void navigate(-1);
    } else {
      void navigate('/budget', { replace: true });
    }
  }, [navigate]);
}

/**
 * Put the budget behind the current page, for a tab opened with no earlier
 * history (e.g. the "Add transaction" shortcut), so Back has somewhere to go.
 * Not `/`: when Transaction is the mobile start page, `/` redirects straight
 * back to the form.
 *
 * Both entries keep React Router's `idx`. Without it, `useNavigateBack` sees
 * no earlier page and replaces the current one with another budget entry, so
 * the next Back press only moves between two budget entries.
 */
export function addBudgetBehindCurrentPage() {
  const { state } = window.history;
  const { pathname, search, hash } = window.location;

  window.history.replaceState(
    { usr: null, key: Math.random().toString(36).slice(2, 10), idx: 0 },
    '',
    '/budget',
  );
  window.history.pushState(
    state != null && typeof state === 'object'
      ? { ...state, idx: 1 }
      : { idx: 1 },
    '',
    `${pathname}${search}${hash}`,
  );
}
