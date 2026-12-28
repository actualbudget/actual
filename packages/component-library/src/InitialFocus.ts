import {
  Children,
  cloneElement,
  isValidElement,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { ReactElement, Ref, RefCallback } from 'react';

type InitialFocusProps<T extends HTMLElement> = {
  /**
   * The child element to focus when the component mounts. This can be either a single React element or a function that returns a React element.
   * The child element should have a `ref` prop for this to work. For child components which receives a ref via another prop
   * e.g. `inputRef`, use a function as child and pass the ref to the appropriate prop.
   */
  children:
    | ReactElement<{ ref: Ref<T> }>
    | ((ref: RefCallback<T>) => ReactElement);
};

/**
 * InitialFocus sets focus on its child element
 * when it mounts.
 * @param {ReactElement | function} children - A single React element or a function that returns a React element.
 * The child element should have a `ref` prop for this to work. For child components which receives a ref via another prop
 * e.g. `inputRef`, use a function as child and pass the ref to the appropriate prop.
 */
export function InitialFocus<T extends HTMLElement = HTMLElement>({
  children,
}: InitialFocusProps<T>) {
  const [element, setElement] = useState<T | null>(null);
  const hasFocused = useRef(false);

  useEffect(() => {
    if (!element || hasFocused.current) {
      return;
    }
    hasFocused.current = true;

    // This is needed to avoid a strange interaction with
    // `ScopeTab`, which doesn't allow it to be focused at first for
    // some reason. Need to look into it.
    setTimeout(() => {
      if (element.isConnected) {
        element.focus();
        if (
          element instanceof HTMLInputElement ||
          element instanceof HTMLTextAreaElement
        ) {
          element.setSelectionRange(0, 10000);
        }
      }
    }, 0);
  }, [element]);

  if (typeof children === 'function') {
    return children(setElement);
  }

  const child = Children.only(children);
  if (isValidElement(child)) {
    return cloneElement(child, { ref: setElement });
  }
  throw new Error(
    'InitialFocus expects a single valid React element as its child.',
  );
}
