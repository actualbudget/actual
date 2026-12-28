import { colors } from './themes/source/colors';
import { toCssVariable } from './themes/source/generate';
import type { TokenDefinition } from './themes/source/types';

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `fromEntries` loses the keys
export const theme = Object.fromEntries(
  Object.entries<TokenDefinition>(colors).map(([name, definition]) => [
    name,
    toCssVariable(name, definition),
  ]),
) as Record<keyof typeof colors, string>;
