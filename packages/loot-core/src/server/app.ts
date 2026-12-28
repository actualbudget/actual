import mitt from 'mitt';
import type { Emitter, Handler, WildcardHandler } from 'mitt';

import { captureException } from '#platform/exceptions';
import { typedKeys } from '#shared/typed-keys';
import type { ServerEvents } from '#types/server-events';

// This is a simple helper abstraction for defining methods exposed to
// the client. It doesn't do much, but checks for naming conflicts and
// makes it cleaner to combine methods. We call a group of related
// methods an "app".

type Events = {
  sync: ServerEvents['sync-event'];
  'load-budget': { id: string };
};

type UnlistenService = () => void;
type Service = () => UnlistenService;

// Partial<Handlers> alone lets an app with extra handler names through
// as long as one of its names matches
type OnlyKnownHandlers<Apps, Handlers> = {
  [I in keyof Apps]: Apps[I] extends App<infer AppHandlers>
    ? Exclude<keyof AppHandlers, keyof Handlers> extends never
      ? Apps[I]
      : never
    : never;
};

class App<Handlers> {
  events: Emitter<Events>;
  handlers: Handlers;
  services: Service[];
  unlistenServices: UnlistenService[];

  constructor() {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- filled in by `method`
    this.handlers = {} as Handlers;
    this.services = [];
    this.events = mitt<Events>();
    this.unlistenServices = [];
  }

  method<Name extends string & keyof Handlers>(
    name: Name,
    func: Handlers[Name],
  ) {
    if (this.handlers[name] != null) {
      throw new Error(
        'Conflicting method name, names must be globally unique: ' + name,
      );
    }
    this.handlers[name] = func;
  }

  service(func: Service) {
    this.services.push(func);
  }

  combine<Apps extends App<Partial<Handlers>>[]>(
    ...apps: Apps & OnlyKnownHandlers<Apps, Handlers>
  ) {
    const combined: App<Partial<Handlers>>[] = apps;
    for (const app of combined) {
      const names = typedKeys(app.handlers);
      names.forEach(name => {
        const handler = app.handlers[name];
        if (handler != null) {
          this.method(name, handler);
        }
      });

      app.services.forEach(service => {
        this.service(service);
      });

      // mitt's listener map doesn't tie each list's type to its event name
      for (const [name, listeners] of app.events.all.entries()) {
        for (const listener of listeners) {
          if (name === '*') {
            // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the list under this name holds these
            this.events.on(name, listener as WildcardHandler<Events>);
          } else {
            // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the list under this name holds these
            this.events.on(name, listener as Handler<Events[typeof name]>);
          }
        }
      }
    }
  }

  startServices() {
    if (this.unlistenServices.length > 0) {
      captureException(
        new Error(
          'App: startServices called while services are already running',
        ),
      );
    }
    this.unlistenServices = this.services.map(service => service());
  }

  async stopServices() {
    this.unlistenServices.forEach(unlisten => {
      if (unlisten) {
        unlisten();
      }
    });
    this.unlistenServices = [];
  }
}

export function createApp<T>() {
  return new App<T>();
}
