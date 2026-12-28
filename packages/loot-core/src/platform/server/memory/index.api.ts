import * as os from 'node:os';

import type * as T from './index';

export const getAvailableMemory: typeof T.getAvailableMemory = () =>
  os.freemem();
