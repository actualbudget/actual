// @ts-strict-ignore
import { captureBreadcrumb, captureException } from '#platform/exceptions';
import { flushSqliteStorage } from '#platform/server/sqlite';
import { sequential } from '#shared/async';
import type { HandlerFunctions, Handlers } from '#types/handlers';

const runningMethods = new Set();
const runningMutators = new Set<Promise<unknown>>();

let currentContext = null;
const mutatingMethods = new WeakMap();
let globalMutationsEnabled = false;

let _latestHandlerNames = [];

export function mutator<T extends HandlerFunctions>(handler: T): T {
  mutatingMethods.set(handler, true);
  return handler;
}

export function isMutating(handler) {
  return mutatingMethods.has(handler);
}

async function flushRunningMethods() {
  // Give the client some time to invoke new requests
  await wait(200);

  while (runningMethods.size > 0) {
    // Wait for all of them; rejections already went to their callers.
    await Promise.allSettled([...runningMethods.values()]);

    // We give clients more time to make other requests. This lets them continue
    // to do an async workflow
    await wait(100);
  }
}

function wait(time) {
  return new Promise(resolve => setTimeout(resolve, time));
}

export async function runHandler<T extends Handlers[keyof Handlers]>(
  handler: T,
  args?: Parameters<T>[0],
  {
    undoTag,
    name,
    requestId,
  }: {
    undoTag?;
    name?;
    requestId?: string;
  } = {},
): Promise<ReturnType<T>> {
  // For debug reasons, track the latest handlers that have been
  // called
  _latestHandlerNames.push(name);
  if (_latestHandlerNames.length > 5) {
    _latestHandlerNames = _latestHandlerNames.slice(-5);
  }

  if (mutatingMethods.has(handler)) {
    return runMutator(() => handler(args), { undoTag, requestId }) as Promise<
      ReturnType<T>
    >;
  }

  // When closing a file, it clears out all global state for the file. That
  // means any async workflows currently executed would be cut off. We handle
  // this by letting all async workflows finish executing before closing the
  // file
  if (name === 'close-budget') {
    await flushRunningMethods();
  }

  const promise = handler(args);
  runningMethods.add(promise);
  // Remove on rejection too — a stale promise poisons every later flush.
  const remove = () => runningMethods.delete(promise);
  void promise.then(remove, remove);
  return promise as Promise<ReturnType<T>>;
}

// These are useful for tests. Only use them in tests.
export function enableGlobalMutations() {
  if (process.env.NODE_ENV === 'test') {
    globalMutationsEnabled = true;
  }
}

export function disableGlobalMutations() {
  if (process.env.NODE_ENV === 'test') {
    globalMutationsEnabled = false;
  }
}

function _runMutator<T extends () => Promise<unknown>>(
  func: T,
  initialContext = {},
): Promise<Awaited<ReturnType<T>>> {
  currentContext = initialContext;
  return func()
    .finally(() => {
      currentContext = null;
    })
    .then(async result => {
      await waitForSave();
      return result;
    }) as Promise<Awaited<ReturnType<T>>>;
}

// The IndexedDB fallback saves after a delay, which a tab closed right
// after a change would cut short, so a mutator ends only once it is saved
async function waitForSave() {
  try {
    await flushSqliteStorage();
  } catch {
    // The storage reports a failed save and keeps the changes in memory
  }
}
// Type cast needed as TS looses types over nested generic returns
const runMutatorSequential = sequential(_runMutator) as typeof _runMutator;

export function runMutator<T extends () => Promise<unknown>>(
  func: T,
  initialContext = {},
): Promise<Awaited<ReturnType<T>>> {
  const promise = runMutatorSequential(func, initialContext);
  runningMutators.add(promise);
  const remove = () => runningMutators.delete(promise);
  void promise.then(remove, remove);
  return promise;
}

export async function flushRunningMutators(): Promise<void> {
  // A settling mutator can queue another, e.g. a sync error queues a
  // schedule run, so wait until none are left
  while (runningMutators.size > 0) {
    await Promise.allSettled([...runningMutators]);
  }
}

export function withMutatorContext<T>(
  context: { undoListening: boolean; undoTag?: unknown },
  func: () => Promise<T>,
): Promise<T> {
  if (currentContext == null && !globalMutationsEnabled) {
    captureBreadcrumb('Recent methods: ' + _latestHandlerNames.join(', '));
    captureException(new Error('withMutatorContext: mutator not running'));

    // See comment below. This is not an error right now, but it will
    // be in the future.
    return func();
  }

  const prevContext = currentContext;
  currentContext = { ...currentContext, ...context };
  return func().finally(() => {
    currentContext = prevContext;
  });
}

export function getCurrentMutatorRequestId(): string | undefined {
  return currentContext?.requestId;
}

export function getMutatorContext() {
  if (currentContext == null) {
    captureBreadcrumb({
      category: 'server',
      message: 'Recent methods: ' + _latestHandlerNames.join(', '),
    });
    // captureException(new Error('getMutatorContext: mutator not running'));

    // For now, this is a non-fatal error. It will be in the future,
    // but this is relatively non-critical (undo just won't work) so
    // return an empty context. When we have more confidence that
    // everything is running inside a mutator, throw an error.
    return {};
  }

  if (currentContext == null && globalMutationsEnabled) {
    return {};
  }
  return currentContext;
}
