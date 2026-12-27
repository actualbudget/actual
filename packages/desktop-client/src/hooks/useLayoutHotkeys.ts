import { useHotkeys } from 'react-hotkeys-hook';
import type { HotkeyCallback, Options } from 'react-hotkeys-hook';

// Layouts such as Cyrillic or Greek have no Latin letters to match, so their
// shortcuts go by the position of the key instead.
function producesNonLatinCharacter({ key }: KeyboardEvent) {
  return key.length === 1 && key > '\u007f';
}

/**
 * Like `useHotkeys`, but matches the character that the active keyboard layout
 * types instead of the position of the key on a QWERTY keyboard.
 */
export function useLayoutHotkeys(
  keys: string,
  callback: HotkeyCallback,
  options: Omit<Options, 'useKey' | 'ignoreEventWhen'> = {},
  dependencies: unknown[] = [],
) {
  useHotkeys(keys, callback, { ...options, useKey: true }, dependencies);
  useHotkeys(
    keys,
    callback,
    { ...options, ignoreEventWhen: event => !producesNonLatinCharacter(event) },
    dependencies,
  );
}
