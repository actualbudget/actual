// A backend request that the client carries out, and the client's reply
// (see platform/server/fetch/relay.ts).

export type RelayedRequest = {
  id: string;
  /** The server the request is for, whose login page may have to be shown. */
  serverUrl: string;
  url: string;
  method: string;
  headers: Record<string, string>;
  /** base64 */
  body?: string;
};

export type RelayedResponse = {
  status: number;
  headers: Record<string, string>;
  /** base64 */
  body: string;
};
