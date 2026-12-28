import { getNativeHost } from '#platform/server/jsc/native';

import { join } from './path-join';

export { getDocumentDir, getBudgetDir, _setDocumentDir } from './shared';
export { join };

// The filesystem for the backend running in JavaScriptCore inside the iOS
// app: real files in the app's container, through the native host's
// synchronous file functions.

export async function init() {
  // Nothing to prepare: the host created the folders
}

export const getDataDir = () => getNativeHost().dataDir;

// The read-only folder the web build ships its data files in
export const bundledDatabasePath: string = join(
  getNativeHost().resourceDir,
  'default-db.sqlite',
);
export const migrationsPath: string = join(
  getNativeHost().resourceDir,
  'migrations',
);
export const demoBudgetPath: string = join(
  getNativeHost().resourceDir,
  'demo-budget',
);

// The client names files it hands over `/uploads/<name>`, a folder of the
// browser's in-memory filesystem. Here they land in a real folder.
const UPLOADS_PREFIX = '/uploads/';

function resolve(filepath: string): string {
  if (!filepath.startsWith(UPLOADS_PREFIX)) {
    return filepath;
  }
  const { fs, dataDir } = getNativeHost();
  const uploadsDir = join(dataDir, 'uploads');
  if (!fs.exists(uploadsDir)) {
    fs.mkdir(uploadsDir);
  }
  return join(uploadsDir, filepath.slice(UPLOADS_PREFIX.length));
}

export async function listDir(filepath: string): Promise<string[]> {
  return getNativeHost().fs.listDir(resolve(filepath));
}

export async function exists(filepath: string): Promise<boolean> {
  return getNativeHost().fs.exists(resolve(filepath));
}

export async function mkdir(filepath: string): Promise<undefined> {
  getNativeHost().fs.mkdir(resolve(filepath));
  return undefined;
}

export async function copyFile(
  frompath: string,
  topath: string,
): Promise<boolean> {
  getNativeHost().fs.copy(resolve(frompath), resolve(topath));
  return true;
}

export async function readFile(
  filepath: string,
  encoding?: 'utf8',
): Promise<string>;
export async function readFile(
  filepath: string,
  encoding: 'binary',
): Promise<Uint8Array>;
export async function readFile(
  filepath: string,
  encoding: 'binary' | 'utf8' = 'utf8',
): Promise<string | Uint8Array> {
  const { fs } = getNativeHost();
  if (encoding === 'utf8') {
    return fs.readText(resolve(filepath));
  }
  // A Buffer, as the desktop app's filesystem returns
  return Buffer.from(fs.readBytes(resolve(filepath)));
}

export async function writeFile(
  filepath: string,
  contents: string | ArrayBuffer | Uint8Array,
): Promise<undefined> {
  getNativeHost().fs.write(
    resolve(filepath),
    contents instanceof ArrayBuffer ? new Uint8Array(contents) : contents,
  );
  return undefined;
}

export async function removeFile(filepath: string): Promise<undefined> {
  getNativeHost().fs.remove(resolve(filepath));
  return undefined;
}

export async function removeDir(dirpath: string): Promise<undefined> {
  getNativeHost().fs.remove(resolve(dirpath));
  return undefined;
}

export async function removeDirRecursively(dirpath: string): Promise<void> {
  const { fs } = getNativeHost();
  const root = resolve(dirpath);
  if (!fs.exists(root)) {
    return;
  }
  for (const name of fs.listDir(root)) {
    const fullpath = join(root, name);
    if (fs.isDirectory(fullpath)) {
      await removeDirRecursively(fullpath);
    } else {
      fs.remove(fullpath);
    }
  }
  fs.remove(root);
}

export async function getModifiedTime(filepath: string): Promise<Date> {
  return new Date(getNativeHost().fs.modifiedTime(resolve(filepath)));
}
