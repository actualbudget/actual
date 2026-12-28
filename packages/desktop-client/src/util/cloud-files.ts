import type {
  File,
  RemoteFile,
  SyncedLocalFile,
} from '@actual-app/core/types/file';

/** Whether the server holds the file, so that it has an owner and users. */
export function isCloudFile(file: File): file is SyncedLocalFile | RemoteFile {
  return (
    file.state === 'remote' ||
    file.state === 'synced' ||
    file.state === 'detached'
  );
}
