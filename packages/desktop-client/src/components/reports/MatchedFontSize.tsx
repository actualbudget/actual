import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useReducer,
  useState,
} from 'react';
import type { Dispatch, ReactNode } from 'react';

// How long the numbers that have loaded wait for the ones that have not
// before showing anyway. A card can stay loading forever (an invalid date
// range never returns data) and must not keep the others hidden.
export const MAX_PENDING_WAIT_MS = 1000;

// The largest font size that fits each member's own container, or null for a
// member that has joined but cannot tell yet (it is still loading)
type MemberFontSizes = ReadonlyMap<string, number | null>;

type MemberFontSizesAction =
  | { type: 'register'; memberId: string }
  | { type: 'report'; memberId: string; fontSize: number }
  | { type: 'remove'; memberId: string };

const NO_MEMBERS: MemberFontSizes = new Map();

function memberFontSizesReducer(
  memberFontSizes: MemberFontSizes,
  action: MemberFontSizesAction,
): MemberFontSizes {
  switch (action.type) {
    case 'register': {
      // A member that registers again keeps the size it already reported
      if (memberFontSizes.has(action.memberId)) {
        return memberFontSizes;
      }
      return new Map(memberFontSizes).set(action.memberId, null);
    }
    case 'report': {
      if (memberFontSizes.get(action.memberId) === action.fontSize) {
        return memberFontSizes;
      }
      return new Map(memberFontSizes).set(action.memberId, action.fontSize);
    }
    case 'remove': {
      if (!memberFontSizes.has(action.memberId)) {
        return memberFontSizes;
      }
      const remainingFontSizes = new Map(memberFontSizes);
      remainingFontSizes.delete(action.memberId);
      return remainingFontSizes;
    }
    default: {
      action satisfies never;
      return memberFontSizes;
    }
  }
}

// Two contexts so that a member only re-renders when the shared size changes:
// the dispatch function never changes and the size is a plain number
const MatchedFontSizeDispatchContext =
  createContext<Dispatch<MemberFontSizesAction> | null>(null);
const MatchedFontSizeValueContext = createContext<number | null>(null);

type MatchedFontSizeProviderProps = {
  children: ReactNode;
};

/**
 * Lets the numbers rendered inside it share one font size: the largest size
 * that still fits every one of them, which is the smallest of the sizes that
 * each would use on its own.
 */
export function MatchedFontSizeProvider({
  children,
}: MatchedFontSizeProviderProps) {
  const [memberFontSizes, dispatch] = useReducer(
    memberFontSizesReducer,
    NO_MEMBERS,
  );
  const [hasStoppedWaiting, setHasStoppedWaiting] = useState(false);

  const reportedFontSizes = [...memberFontSizes.values()].filter(
    fontSize => fontSize !== null,
  );
  const hasPendingMembers = reportedFontSizes.length < memberFontSizes.size;

  useEffect(() => {
    if (!hasPendingMembers) {
      return;
    }

    const timeout = setTimeout(
      () => setHasStoppedWaiting(true),
      MAX_PENDING_WAIT_MS,
    );
    return () => {
      clearTimeout(timeout);
      setHasStoppedWaiting(false);
    };
  }, [hasPendingMembers]);

  // Hold the size back until every member has reported, so that they appear
  // together at the final size instead of shrinking as each one loads
  const isWaitingForMembers = hasPendingMembers && !hasStoppedWaiting;
  const matchedFontSize =
    reportedFontSizes.length > 0 && !isWaitingForMembers
      ? Math.min(...reportedFontSizes)
      : null;

  return (
    <MatchedFontSizeDispatchContext.Provider value={dispatch}>
      <MatchedFontSizeValueContext.Provider value={matchedFontSize}>
        {children}
      </MatchedFontSizeValueContext.Provider>
    </MatchedFontSizeDispatchContext.Provider>
  );
}

type UseMatchedFontSizeProps = {
  // Identifies this number among the ones sharing a size. Leave undefined
  // for a number that sizes itself.
  memberId: string | undefined;
  // The largest font size in pixels that fits this number's own container,
  // or null while that is unknown
  fitFontSize: number | null;
};

type UseMatchedFontSizeResult = {
  // False when there is no member id or no provider to share a size through
  isMatched: boolean;
  // The font size in pixels to render at, or null while the group is still
  // waiting for its members
  matchedFontSize: number | null;
};

export function useMatchedFontSize({
  memberId,
  fitFontSize,
}: UseMatchedFontSizeProps): UseMatchedFontSizeResult {
  const dispatch = useContext(MatchedFontSizeDispatchContext);
  const matchedFontSize = useContext(MatchedFontSizeValueContext);

  // Layout effects, so the shared size is settled before the browser paints
  useLayoutEffect(() => {
    if (memberId === undefined || dispatch === null) {
      return;
    }

    dispatch({ type: 'register', memberId });
    return () => dispatch({ type: 'remove', memberId });
  }, [memberId, dispatch]);

  // A member whose size becomes unknown again (its data is reloading) keeps
  // the last size it reported rather than making the whole group wait
  useLayoutEffect(() => {
    if (memberId === undefined || dispatch === null || fitFontSize === null) {
      return;
    }

    dispatch({ type: 'report', memberId, fontSize: fitFontSize });
  }, [memberId, dispatch, fitFontSize]);

  const isMatched = memberId !== undefined && dispatch !== null;

  return {
    isMatched,
    matchedFontSize: isMatched ? matchedFontSize : null,
  };
}
