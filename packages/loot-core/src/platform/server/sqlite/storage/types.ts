import type { WasmDatabase } from '#platform/server/sqlite/wasm';

export type FileStoreKind = 'opfs' | 'memory-idb';

export type MigrationPhase = 'copy' | 'verify' | 'cleanup' | 'done' | 'failed';
export type MigrationProgress = (
  phase: MigrationPhase,
  percent?: number,
) => void;

// Where the bytes of sqlite files live on the web. The sqlite engine opens
// and closes databases through it; the filesystem layer uses it for whole
// file reads and writes (import, export, duplicate, delete).
export type SqliteFileStore = {
  readonly kind: FileStoreKind;
  open(path: string): Promise<WasmDatabase>;
  close(path: string, db: WasmDatabase): void;
  readFile(path: string): Promise<Uint8Array>;
  writeFile(path: string, bytes: Uint8Array): Promise<void>;
  // A removal also drops the file's absurd-sql copy and its row
  removeFile(path: string): Promise<void>;
  // All or nothing: every budget involved is locked and checked before the
  // first file goes, so a directory never ends up half deleted
  removeFiles(paths: string[]): Promise<void>;
  // Moves the file back to an absurd-sql copy and leaves the legacy
  // filesystem's marker, holding the budget from the read to the cutover so
  // the copy is never older than the file; a file recorded but never saved
  // just loses its row
  revertFile(path: string): Promise<void>;
  // Gives up files whose bytes this store cannot reach (the fallback, for
  // files in an OPFS pool): only their rows go, the bytes stay where they
  // are. Files the store holds itself are left alone
  forgetUnreachableFiles?(paths: string[]): Promise<void>;
  exists(path: string): Promise<boolean>;
  // Persist anything pending (the fallback store writes lazily)
  flush(path?: string): Promise<void>;
  // Let go of every handle and lock so another worker can take over
  releaseAll(): Promise<void>;
  // Called by the engine after a statement that may have written
  onWrite?(db: WasmDatabase): void;
};
