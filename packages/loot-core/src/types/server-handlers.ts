import type { QueryState } from '#shared/query';

import type { RelayedResponse } from './server-fetch-relay';

export type ServerHandlers = {
  undo: () => Promise<void>;
  redo: () => Promise<void>;

  'make-filters-from-conditions': (arg: {
    conditions: unknown;
    applySpecialCases?: boolean;
  }) => Promise<{ filters: unknown[] }>;

  // oxlint-disable-next-line typescript/no-explicit-any
  query: (query: QueryState) => Promise<{ data: any; dependencies: string[] }>;

  'get-server-version': () => Promise<
    { error: 'no-server' } | { error: 'network-failure' } | { version: string }
  >;

  'get-server-url': () => Promise<string | null>;

  'set-server-url': (arg: {
    url: string;
    validate?: boolean;
    /**
     * The client has signed in to a login page in front of this server, and
     * will carry out the requests to it (see platform/server/fetch/relay.ts).
     */
    isBehindLoginPage?: boolean;
  }) => Promise<{ error?: string }>;

  'app-focused': () => Promise<void>;

  /** The client's reply to a 'server-fetch-relay' event; null if it failed. */
  'settle-server-fetch-relay': (arg: {
    id: string;
    response: RelayedResponse | null;
  }) => Promise<void>;
};
