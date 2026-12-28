import { useCallback } from 'react';
import type { Ref, RefCallback, RefObject } from 'react';

export function useMergedRefs<T>(
  ...refs: (
    | RefCallback<T | null>
    | RefObject<T | null | undefined>
    | Ref<T | null>
    | null
    | undefined
  )[]
): Ref<T> {
  return useCallback(
    (value: T) => {
      [...refs].forEach(ref => {
        if (typeof ref === 'function') {
          ref(value);
        } else if (ref != null) {
          ref.current = value;
        }
      });
    },
    [refs],
  );
}
