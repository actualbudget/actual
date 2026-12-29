// Preload for the native iOS and Android (Capacitor) apps. The mobile build
// (`vite build --mode=mobile`) resolves `#browser-preload` to this file, so
// native-only code stays out of the bundle that web users download.
//
// The apps run the same web app, so this starts from the browser preload and
// replaces only what has to go through the native shell.
import * as Platform from '@actual-app/core/shared/platform';

import { startWorkerBackend } from './browser-preload.js';
import { moveStorageToNativeBackend } from './util/moveStorageToNativeBackend';
import { connectNativeBackend } from './util/nativeBackend';
import { saveFileInNativeApp } from './util/saveFileInNativeApp';

window.Actual.saveFile = saveFileInNativeApp;

// In the apps the backend runs natively, outside the web view, so the
// browser preload started no worker. Budgets an earlier version kept in the
// web view are moved over first; if that fails the app runs on the worker as
// before and the move is tried again on the next launch.
if (Platform.isNativeMobileApp) {
  const socket = connectBackend();
  window.Actual.getServerSocket = () => socket;
}

function startWorker(): Worker {
  const worker = startWorkerBackend();
  if (!(worker instanceof Worker)) {
    throw new Error('The backend did not start in a worker of this page');
  }
  return worker;
}

async function connectBackend() {
  return (await moveStorageToNativeBackend(startWorker))
    ? connectNativeBackend()
    : startWorker();
}
