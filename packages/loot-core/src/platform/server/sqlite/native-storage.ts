import type { FileStoreKind } from './storage/types';
import type { StorageBackend } from './types';

// The storage layouts and their migrations only exist for sqlite in the
// browser. Native sqlite (desktop, mobile apps) works on plain files, so these are
// the parts of the module's interface that have nothing to do there.

export async function init(_options?: {
  baseURL?: string;
  wasmBinary?: ArrayBuffer | Uint8Array;
  storage?: StorageBackend;
}): Promise<StorageBackend> {
  // Nothing to initialise; the native build reports `legacy`
  return 'legacy';
}

export function getStorageBackend(): StorageBackend {
  return 'legacy';
}

export async function flushSqliteStorage(): Promise<void> {
  // Native sqlite writes through to disk
}

export async function releaseSqliteStorage(): Promise<void> {
  // Nothing to release on native sqlite
}

export function resumeSqliteStorage(): void {
  // Nothing was released on native sqlite
}

export async function revertSqliteStorageToLegacy(
  _onlyPath?: string,
): Promise<void> {
  // Only the browser has a legacy storage layout
}

export function getOpfsError(): string | null {
  // Only a browser can refuse its private file system
  return null;
}

export async function forgetUnreachableSqliteFiles(
  _paths: string[],
): Promise<void> {
  // Native sqlite files are always within reach
}

export async function hasMigratedSqliteFiles(
  _kind?: FileStoreKind,
  _exceptPath?: string,
): Promise<boolean> {
  // Only the browser moves files between storage layouts
  return false;
}

export function setWasmBinary(_binary: ArrayBuffer | Uint8Array) {
  // No wasm on native sqlite
}
