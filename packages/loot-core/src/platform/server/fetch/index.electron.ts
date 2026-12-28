import { logger } from '#platform/server/log';

import type * as T from './index';

export const fetch: typeof T.fetch = async (input, options) => {
  try {
    const headers = new Headers(options?.headers);
    headers.set('origin', 'app://actual');
    return await globalThis.fetch(input, { ...options, headers });
  } catch (error) {
    logger.error(error); // log error
    throw error;
  }
};
