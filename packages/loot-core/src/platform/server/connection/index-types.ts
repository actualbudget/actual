import type { Handlers } from '#types/handlers';
import type { ServerEvents } from '#types/server-events';

// A request from the client to run one of the server handlers
export type HandlerRequest = {
  id: string;
  name: keyof Handlers;
  args?: Parameters<Handlers[keyof Handlers]>[0];
  undoTag?: string;
  catchErrors?: boolean;
};

export declare function init(
  channel: Window | number, // in electron the port number, in web the worker
  handlers: Handlers,
): void;
export type Init = typeof init;

export declare function send<K extends keyof ServerEvents>(
  type: K,
  args?: ServerEvents[K],
): void;
export type Send = typeof send;

export declare function getNumClients(): number;
export type GetNumClients = typeof getNumClients;

export declare function resetEvents(): void;
export type ResetEvents = typeof resetEvents;
