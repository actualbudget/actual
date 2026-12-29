// The JavaScript half of the Android app's backend host. BackendRuntime
// runs it in V8 after putting its functions on `__actualNative` and before
// the backend bundle. Those functions take and return only text, numbers and
// bytes, because every richer value costs a call between V8 and Java for
// each of its parts; this shapes them into the `NativeHost` the backend
// expects (packages/loot-core/src/platform/server/jsc/native.ts).
(() => {
  const host = globalThis.__actualNative;

  // ---- sqlite: parameters and rows cross as JSON text ----

  const sqlite = host.sqlite;
  // SQL functions written in JavaScript, by the id sqlite calls them with
  const sqlFunctions = new Map();
  const sqlFunctionsOf = new Map();
  let nextSqlFunction = 1;

  host.sqlite = {
    open: sqlite.open,
    openBytes: sqlite.openBytes,
    exec: sqlite.exec,
    prepare: sqlite.prepare,
    finalize: sqlite.finalize,
    serialize: sqlite.serialize,
    close(db) {
      for (const id of sqlFunctionsOf.get(db) ?? []) {
        sqlFunctions.delete(id);
      }
      sqlFunctionsOf.delete(db);
      sqlite.close(db);
    },
    all(statement, params) {
      const text = sqlite.all(statement, JSON.stringify(params ?? []));
      // A leading "B" says some values are blobs, written {"$b": hex}
      if (text.charCodeAt(0) !== 66) {
        return JSON.parse(text);
      }
      const rows = JSON.parse(text.slice(1));
      for (const row of rows) {
        for (const key in row) {
          const value = row[key];
          if (value !== null && typeof value === 'object') {
            row[key] = Uint8Array.fromHex(value.$b);
          }
        }
      }
      return rows;
    },
    run(statement, params) {
      return sqlite.run(statement, JSON.stringify(params ?? []));
    },
    defineFunction(db, name, arity, fn) {
      const id = nextSqlFunction++;
      sqlFunctions.set(id, fn);
      sqlFunctionsOf.set(db, [...(sqlFunctionsOf.get(db) ?? []), id]);
      sqlite.defineFunction(db, name, arity, id);
    },
  };

  globalThis.__actualSqlFunction = (id, json) => {
    const result = sqlFunctions.get(id)(...JSON.parse(json));
    return result === undefined ? 'null' : JSON.stringify(result);
  };

  // ---- files ----

  const listDir = host.fs.listDir;
  host.fs.listDir = path => JSON.parse(listDir(path));

  // ---- network: a request is known to Java by a number ----

  const fetches = new Map();
  let nextFetch = 1;
  const startFetch = host.fetch;
  const cancelFetch = host.cancelFetch;

  host.fetch = (request, callback) => {
    const id = nextFetch++;
    fetches.set(id, callback);
    startFetch(
      id,
      request.url,
      request.method,
      JSON.stringify(request.headers ?? {}),
      request.body ?? null,
      request.redirect === 'manual',
    );
    return () => {
      if (fetches.delete(id)) {
        cancelFetch(id);
      }
    };
  };

  globalThis.__actualFetchDone = (
    id,
    error,
    status,
    statusText,
    url,
    headers,
    body,
  ) => {
    const callback = fetches.get(id);
    if (!fetches.delete(id)) {
      return;
    }
    if (typeof error === 'string') {
      callback(error);
    } else {
      callback(null, {
        status,
        statusText,
        url,
        headers: JSON.parse(headers),
        body,
      });
    }
  };
})();
