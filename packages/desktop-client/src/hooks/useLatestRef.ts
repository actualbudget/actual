import { useInsertionEffect, useRef } from 'react';
import type { RefObject } from 'react';

/** Read the ref from event handlers and effects only, never while rendering. */
export function useLatestRef<T>(value: T): RefObject<T> {
  const ref = useRef(value);

  // Insertion effects run before layout effects, so those see the new value too
  useInsertionEffect(() => {
    ref.current = value;
  });

  return ref;
}
