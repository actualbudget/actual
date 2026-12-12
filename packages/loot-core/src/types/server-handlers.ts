import type { RelayedResponse } from '#platform/server/fetch/relay';
import type { QueryState } from '#shared/query';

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
  }) => Promise<{ error?: string }>;

  'app-focused': () => Promise<void>;

  /**
   * Makes the client carry out the requests to the server at this origin
   * (see platform/server/fetch/relay.ts); null turns that off.
   */
  'set-server-fetch-relay': (arg: { origin: string | null }) => Promise<void>;

  /** The client's reply to a 'server-fetch-relay' event; null if it failed. */
  'settle-server-fetch-relay': (arg: {
    id: string;
    response: RelayedResponse | null;
  }) => Promise<void>;
};
