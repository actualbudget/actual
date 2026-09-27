# Using the API

import { Method, MethodBox } from './types';

:::warning

Many people mistake the term "API" for a HTTP and/or REST-full API. Actual **does not** expose HTTP endpoints that can be called. We do, however, offer a NPM package - API - that allows interacting with the product programmatically.

:::

The API gives you full programmatic access to your data. It allows to run the UI in _headless_ mode thus interacting with it as-if it was a user clicking around in it. If you are a developer, you can use this to import transactions from a custom source, export data to another app like Excel, or write anything you want on top of Actual.

One thing to keep in mind: Actual is not like most other apps. While your data is stored on a server, the server does not have the functionality for analyzing details of or modifying your budget. As a result, the API client contains all the code necessary to query your data and will work on a local copy. Right now, the primary use case is custom importers and exporters.

## Getting Started

We provide an official Node.js client in the `@actual-app/api` package. Other languages are not supported at this point.

The client is [open-source on GitHub](https://github.com/actualbudget/actual/tree/master/packages/api) along with the rest of Actual if you want to see the code.

Install it with either `npm` or `yarn`:

```
npm install --save @actual-app/api
```

```
yarn add @actual-app/api
```

### TypeScript

`@actual-app/api` ships TypeScript declarations. To consume them, your `tsconfig.json` must use a modern `moduleResolution`:

```json
{
  "compilerOptions": {
    "moduleResolution": "bundler" // or "nodenext" / "node16"
  }
}
```

Legacy `"node"` / `"node10"` / `"classic"` resolution is not supported in strict TypeScript mode. The published declarations rely on package.json `exports` conditions, which older resolvers don't honor.

### Connecting to a Remote Server

Next, you'll need connect to your running server version of Actual to access your budget files.

```js
let api = require('@actual-app/api');

(async () => {
  await api.init({
    // Budget data will be cached locally here, in subdirectories for each file.
    dataDir: '/some/path',
    // This is the URL of your running server
    serverURL: 'http://localhost:5006',
    // This is the password you use to log into the server
    password: 'hunter2',
  });

  // This is the ID from Settings → Show advanced settings → Sync ID
  await api.downloadBudget('1cfdbb80-6274-49bf-b0c2-737235a4c81f');
  // or, if you have end-to-end encryption enabled:
  await api.downloadBudget('1cfdbb80-6274-49bf-b0c2-737235a4c81f', {
    password: 'password1',
  });

  let budget = await api.getBudgetMonth('2019-10');
  console.log(budget);
  await api.shutdown();
})();
```

Heads up! You probably don't want to hard-code the passwords like that, especially if you'll be using Git to track your code. You can use environment variables to store the passwords instead, or read them in from a file, or request them interactively when running the script instead.

### API Keys

For even more security, you can generate budget-scoped API keys rather than providing your password.

1. In your budget, go to **Settings → General → Security → API keys** and select **Add key**.
2. Enter a name for your API key and configure any additional permissions, then select **Create key**.
3. Copy the generated key (it will not be displayed again).
4. The key will appear in the **API keys** section in case you need to revoke it later.

Pass the key as `sessionToken` when connecting:

```js
await api.init({
  dataDir: '/some/path',
  serverURL: 'https://actual.example.com',
  sessionToken: process.env.ACTUAL_API_KEY,
});
```

### Self-Signed Https Certificates

If the serverURL is using [self-signed or custom CA certificates](../config/https.md), additional Node.js configuration will be needed for the connections to succeed.

The API communicates with the server using Node's built-in `fetch`. There are a few ways to get Node.js to trust the self-signed certificate.

- Option 1: Point environment variable [NODE_EXTRA_CA_CERTS](https://nodejs.org/api/cli.html#node_extra_ca_certsfile) to the path of a file containing the public certificate.
- Option 2: Set environment variable [NODE_TLS_REJECT_UNAUTHORIZED](https://nodejs.org/api/cli.html#node_tls_reject_unauthorizedvalue) to `0`. Not recommended if your program reaches out to any other endpoints other than the Actual server.
- Options 3: Use OpenSSL CA certificates configuration for Node and add your certificate to the OpenSSL SSL_CERT_DIR. What this requires depends on your build of Node.js, and the configuration details are beyond the scope of this documentation. See the [Node.js OpenSSL Strategy](https://github.com/nodejs/TSC/blob/main/OpenSSL-Strategy.md) page for a starting point.

## Using the API in a Browser

<ExperimentalFeatureWarning />

The package also ships a browser build. When you bundle your web app with a modern bundler (for example Vite), the package's `browser` entry is picked up automatically and you use the same methods as in Node.js:

```js
import * as api from '@actual-app/api';

await api.init({
  serverURL: 'https://your-server.example.com',
  password: 'hunter2',
});

await api.downloadBudget('1cfdbb80-6274-49bf-b0c2-737235a4c81f');
console.log(await api.getAccounts());
await api.shutdown();
```

Behind the scenes, `init` starts a Web Worker running the same budget engine the Actual web app uses, backed by SQLite compiled to WebAssembly. Your budget data is stored in the browser's origin private file system, or in IndexedDB in browsers without it, and stays on the device. Budgets stored by earlier versions of the package are moved over the first time they are opened.

In the browser, `dataDir` is a path inside the worker's virtual file system rather than a folder on disk. It is optional: it defaults to `/documents`, and if you pass a custom path it is created automatically and persisted just the same.

The browser build is fully self-contained: the Web Worker and its WebAssembly and data files are inlined into the package. There are no extra files to copy or serve, and no bundler configuration is required (no `optimizeDeps` tweaks, no worker or asset plugins). Importing the package and calling `init()` is all that's needed.

:::note No special headers
The browser build does not use `SharedArrayBuffer`, so the page running it does not need to be cross-origin isolated. Serve it over HTTPS (or from `localhost`) like any other page that stores data.

A budget can be open in one tab at a time. Opening the same budget from a second tab fails until the first one closes it.
:::

## Handling Errors

When an API method fails, the rejected error usually carries a human-readable `message` in English. For the most common connection and download failures, the error also carries a stable, machine-readable `code`. Use `code` when your app needs to react to a specific kind of failure (for example, to show its own translated message) — matching on the text of `message` is fragile because the wording can change between releases.

```js
try {
  await api.init({
    dataDir: '/some/path',
    serverURL: 'http://localhost:5006',
    password: 'hunter2',
  });
  await api.downloadBudget('1cfdbb80-6274-49bf-b0c2-737235a4c81f');
} catch (error) {
  switch (error.code) {
    case 'network-failure':
    case 'network':
      // The server could not be reached. Check the serverURL.
      break;
    case 'invalid-password':
      // The server password is wrong.
      break;
    case 'budget-not-found':
      // No budget file matches the given sync ID.
      break;
    default:
      // Fall back to the message text.
      console.error(error.message);
  }
}
```

These are the codes for the common failures:

| Code                     | Meaning                                                                                              |
| ------------------------ | ---------------------------------------------------------------------------------------------------- |
| `network-failure`        | The server could not be reached — the `serverURL` is wrong, or the server is offline or unreachable. |
| `network`                | Same as `network-failure`, reported by the download and encryption-key checks.                       |
| `invalid-password`       | The server password given to `init` is wrong.                                                        |
| `token-expired`          | The session token given to `init` is invalid or has expired.                                         |
| `unauthorized`           | The client is not logged in to the server.                                                           |
| `budget-not-found`       | No budget file matches the given sync ID.                                                            |
| `missing-key`            | The budget file is end-to-end encrypted, and no encryption password was given.                       |
| `decrypt-failure`        | The budget file could not be decrypted — the encryption password is wrong.                           |
| `old-key-style`          | The budget file uses an old, unsupported encryption key style.                                       |
| `unsupported-key`        | The budget file uses an encryption key this version of the API does not support. Update the API.     |
| `out-of-sync-migrations` | The budget file is damaged or from a version too old to open. Files from a newer Actual open fine.   |

:::note
`code` is present for the common connection and download failures listed above. Other errors may only carry a `message`, so always keep a fallback.
:::

## Writing Data Importers

If you are using another app, like YNAB or Mint, you might want to migrate your data into Actual. Right now, Actual officially supports [importing YNAB4 data](../migration/ynab4.md) and [importing nYNAB data](../migration/nynab.md) (and it works very well). But if you want to import all of your data into Actual, you can write a custom importer.

Note that this is not about importing transactions. If all you want to do is add transactions from a custom source (like your bank's API), use [`importTransactions`](./reference.md#importtransactions). In this context, a custom importer is something that takes _all_ of your data (budgets, transactions, payees, etc) and dumps them all into a new file in Actual.

The API has a special mode for bulk importing data. In this mode, a new file is always created (you can't bulk import into an existing file), and it will run much faster than if you did it normally.

To write a custom importer, use `runImport`. It takes the _name_ of the file you want to create and runs a function. Here is an example importer:

```js
let api = require('@actual-app/api');
let data = require('my-data.json');

async function run() {
  for (let account of data.accounts) {
    let acctId = await api.createAccount(convertAccount(account));
    await api.addTransactions(
      acctId,
      data.transactions
        .filter(t => t.acctId === acctId)
        .map(convertTransaction),
    );
  }
}

api.runImport('My-Budget', run);
```

This is very simple, but it takes some data in `my-data.json` and creates all the accounts and transactions from it. Functions used to convert items (like `convertAccount`) are not included here. Use the [reference docs](./reference.md) to learn the shape of objects that Actual expects.

**Note:** it's important that [`addTransactions`](./reference.md#addtransactions) is used here. You want to use it instead of [`importTransactions`](./reference.md#importtransactions) when dumping raw data into Actual. The former will not run the reconciliation process (which deduplicates transactions), and won't create the other side of transfer transactions, and more. If you use `importTransactions` it may adjust your data in ways that don't match the data you're importing.

Check out the [YNAB4](https://github.com/actualbudget/actual/blob/master/packages/loot-core/src/server/importers/ynab4.ts) and [YNAB5](https://github.com/actualbudget/actual/blob/master/packages/loot-core/src/server/importers/ynab5.ts) importers to see how a real importer works.

## Methods

These are the public methods that you can use. The API also exports low-level functions like `init`, `send`, `disconnect`, and `loadBudget` if you want to manually manage the connection. You can [read the source](https://github.com/actualbudget/actual/blob/master/packages/loot-core/src/server/main.ts) to learn about those methods (search for `export const lib`).

#### `init`

<Method name="init" argsObject={true} args={[{ properties: [{ name: 'dataDir', type: 'string' }, { name: 'serverURL', type: 'string' }, { name: 'password', type: 'string' }, { name: 'verbose', type: 'boolean' }]}]} returns="Promise<void>" />

Call this before attempting to use any of the API methods. This will connect to the server using the provided password and load the budget data.

`dataDir` defaults to the current working directory in Node.js, and to `/documents` in the [browser build](#using-the-api-in-a-browser).

If no `serverURL` is provided, no network connections will be made, and you'll only be able to access budget files already downloaded locally.

You can find your budget id in the "Advanced" section of the settings page.

In the [browser build](#using-the-api-in-a-browser), `init` fails while the API is already running. Call `shutdown` first.

#### `shutdown`

<Method name="shutdown" args={[]} returns="Promise<void>" />

Close the current budget file, and stop any other ongoing processes. It's recommended to call this before exiting your script.

In the [browser build](#using-the-api-in-a-browser), `shutdown` fails when the last changes could not be saved to the browser's storage, for example because the storage is full. Nothing is shut down when that happens, so the changes are not lost. Make room in the storage and call `shutdown` again.

#### `utils.amountToInteger`

<Method name="utils.amountToInteger" args={[{ name: 'amount', type: 'number' }]} returns="number" />

Convert a currency amount (such as `123.45`) represented as a floating point number to the integer format Actual uses internally (i.e. `12345`). An optional second argument sets the decimal precision or currency code, and defaults to 2.

#### `utils.integerToAmount`

<Method name="utils.integerToAmount" args={[{ name: 'amount', type: 'number' }]} returns="number" />

Convert an integer amount as used internally by Actual (such as `12345`) to the traditional floating point (i.e. `123.45`). An optional second argument sets the decimal precision or currency code, and defaults to 2.
