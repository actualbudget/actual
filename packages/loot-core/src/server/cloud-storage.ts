// @ts-strict-ignore
import { v4 as uuidv4 } from 'uuid';

import * as asyncStorage from '#platform/server/asyncStorage';
import { fetch } from '#platform/server/fetch';
import * as fs from '#platform/server/fs';
import { logger } from '#platform/server/log';
import * as memory from '#platform/server/memory';
import * as sqlite from '#platform/server/sqlite';
import {
  databaseEntries,
  PROTECTED_DATABASE,
  readDatabaseEntries,
} from '#server/amount-encoding/files';
import * as monthUtils from '#shared/months';

import * as encryption from './encryption';
import {
  FileDownloadError,
  FileUploadError,
  HTTPError,
  PostError,
} from './errors';
import { runMutator } from './mutators';
import { getServerErrorReason, post } from './post';
import * as prefs from './prefs';
import { getServer } from './server-config';
import {
  exceedsSafeUnzipLimits,
  safeUnzip,
  safeZip,
  UnsafeZipError,
} from './util/zip';

const UPLOAD_FREQUENCY_IN_DAYS = 7;

export type UsersWithAccess = {
  userId: string;
  userName: string;
  displayName: string;
  owner: boolean;
};
export type RemoteFile = {
  deleted: boolean;
  fileId: string;
  groupId: string;
  name: string;
  encryptKeyId: string;
  hasKey: boolean;
  owner: string;
  usersWithAccess: UsersWithAccess[];
};

async function checkHTTPStatus(res) {
  if (res.status === 200) {
    return res;
  }

  const text = await res.text();
  if (res.status === 401 || res.status === 403) {
    try {
      const body = JSON.parse(text);
      const error = res.status === 403 ? body.data : body;
      if (getServerErrorReason(error) === 'token-expired') {
        await asyncStorage.removeItem('user-token');
      }
    } catch {
      // Preserve the original HTTP error when the response is not JSON.
    }
  }

  throw new HTTPError(res.status, text);
}

async function fetchJSON(...args: Parameters<typeof fetch>) {
  let res = await fetch(...args);
  res = await checkHTTPStatus(res);
  return res.json();
}

export async function checkKey(): Promise<{
  valid: boolean;
  error?: { reason: string };
}> {
  const userToken = await asyncStorage.getItem('user-token');

  const { cloudFileId, encryptKeyId } = prefs.getPrefs();

  let res;
  try {
    res = await post(getServer().SYNC_SERVER + '/user-get-key', {
      token: userToken,
      fileId: cloudFileId,
    });
  } catch (e) {
    logger.log(e);
    return { valid: false, error: { reason: 'network' } };
  }

  return {
    valid:
      // This == comparison is important, they could be null or undefined
      // oxlint-disable-next-line eslint/eqeqeq
      res.id == encryptKeyId &&
      (encryptKeyId == null || encryption.hasKey(encryptKeyId)),
  };
}

export async function supportsAmountEncoding(): Promise<boolean> {
  const userToken = await asyncStorage.getItem('user-token');
  if (!userToken || !getServer()?.SYNC_SERVER) return false;
  try {
    const response = await fetchJSON(
      getServer().SYNC_SERVER + '/amount-encoding-capabilities',
      { headers: { 'X-ACTUAL-TOKEN': userToken } },
    );
    return response.data?.amountEncodingVersion === 1;
  } catch {
    return false;
  }
}

export async function resetSyncState(newKeyState) {
  const userToken = await asyncStorage.getItem('user-token');

  const { cloudFileId } = prefs.getPrefs();

  try {
    await post(
      getServer().SYNC_SERVER + '/reset-user-file',
      {
        token: userToken,
        fileId: cloudFileId,
      },
      {
        'X-ACTUAL-AMOUNT-ENCODING': '1',
        'X-ACTUAL-GROUP-ID': prefs.getPrefs().groupId,
      },
    );
  } catch (e) {
    if (e instanceof PostError) {
      return {
        error: {
          reason: e.reason === 'unauthorized' ? 'unauthorized' : 'network',
        },
      };
    }
    return { error: { reason: 'internal' } };
  }

  if (newKeyState) {
    try {
      await post(
        getServer().SYNC_SERVER + '/user-create-key',
        {
          token: userToken,
          fileId: cloudFileId,
          keyId: newKeyState.key.getId(),
          keySalt: newKeyState.salt,
          testContent: newKeyState.testContent,
        },
        {
          'X-ACTUAL-AMOUNT-ENCODING': '1',
          'X-ACTUAL-GROUP-ID': prefs.getPrefs().groupId,
        },
      );
    } catch (e) {
      if (e instanceof PostError) {
        return { error: { reason: 'network' } };
      }
      return { error: { reason: 'internal' } };
    }
  }

  return {};
}

export async function exportBuffer({
  omitAmountEncodingTransition = false,
  alreadyMutating = false,
}: {
  omitAmountEncodingTransition?: boolean;
  alreadyMutating?: boolean;
} = {}) {
  const { id, budgetName } = prefs.getPrefs();
  if (!budgetName) {
    return null;
  }

  const budgetDir = fs.getBudgetDir(id);

  // We run this in a mutator even though its not mutating anything
  // because we are reading the sqlite file from disk. We want to make
  // sure that we get a valid snapshot of it so we want this to be
  // serialized with all other mutations.
  const createSnapshot = async () => {
    const rawDbContent = await fs.readFile(
      fs.join(fs.getBudgetDir(id), 'db.sqlite'),
      'binary',
    );

    // Do some post-processing of the database. We NEVER upload the cache with
    // the database; this forces new downloads to always recompute everything
    // which is not only safer, but reduces the filesize a lot.
    const memDb = await sqlite.openDatabase(rawDbContent);
    sqlite.execQuery(
      memDb,
      `
        DELETE FROM kvcache;
        DELETE FROM kvcache_key;
      `,
    );

    if (omitAmountEncodingTransition) {
      sqlite.execQuery(
        memDb,
        "DELETE FROM preferences WHERE id = 'amountEncodingTransition'",
      );
    }

    const dbContent = await sqlite.exportDatabase(memDb);

    sqlite.closeDatabase(memDb);

    // mark it as a file that needs a new clock so when a new client
    // downloads it, it'll get set to a unique node
    const meta = JSON.parse(
      await fs.readFile(fs.join(budgetDir, 'metadata.json')),
    );
    if (omitAmountEncodingTransition) {
      delete meta.amountEncodingTransition;
    }

    meta.resetClock = true;
    // Keeping a budget on a device is that device's choice. A copy of the
    // budget, exported or uploaded, starts without it
    delete meta.isLocalOnly;
    const metaContent = Buffer.from(JSON.stringify(meta), 'utf8');

    const entries = {
      ...databaseEntries(
        Buffer.from(dbContent),
        Boolean(prefs.getPrefs().amountEncoding),
      ),
      'metadata.json': metaContent,
    };

    return { zipped: safeZip(entries), entries };
  };
  const { zipped, entries } = alreadyMutating
    ? await createSnapshot()
    : await runMutator(createSnapshot);

  const warnings: string[] = [];
  if (exceedsSafeUnzipLimits(zipped, entries)) {
    warnings.push('exceeds-import-size-limit');
  }

  const availableMemory = memory.getAvailableMemory();
  if (
    availableMemory != null &&
    (entries[PROTECTED_DATABASE] ?? entries['db.sqlite']).length >
      availableMemory
  ) {
    warnings.push('may-exceed-available-memory');
  }

  return { data: Buffer.from(zipped), warnings };
}

export async function importBuffer(fileData, buffer, localId?: string) {
  let entries;
  try {
    entries = safeUnzip(buffer);
  } catch (e) {
    if (e instanceof UnsafeZipError) {
      throw FileDownloadError('zip-too-large', e.meta);
    }
    throw FileDownloadError('not-zip-file');
  }
  const entryNames = Object.keys(entries);
  const dbDirs = entryNames
    .filter(name => name === 'db.sqlite' || name.endsWith('/db.sqlite'))
    .map(name => name.slice(0, -'db.sqlite'.length));
  const metaDirs = entryNames
    .filter(name => name === 'metadata.json' || name.endsWith('/metadata.json'))
    .map(name => name.slice(0, -'metadata.json'.length));

  // Both files must come from the same directory: prefer the archive root,
  // otherwise there must be exactly one directory containing both.
  const sharedDirs = dbDirs.filter(dir => metaDirs.includes(dir));
  const dir = sharedDirs.includes('')
    ? ''
    : sharedDirs.length === 1
      ? sharedDirs[0]
      : null;

  if (dir == null) {
    throw FileDownloadError('invalid-zip-file');
  }

  const metaEntryName = dir + 'metadata.json';
  let databaseEntry;
  try {
    databaseEntry = readDatabaseEntries(entries, dir);
  } catch {
    throw FileDownloadError('invalid-zip-file');
  }
  const dbContent = Buffer.from(databaseEntry.content);
  const metaContent = Buffer.from(entries[metaEntryName]);

  let meta;
  try {
    meta = JSON.parse(metaContent.toString('utf8'));
  } catch {
    throw FileDownloadError('invalid-meta-file');
  }
  if (databaseEntry.isProtected !== Boolean(meta.amountEncoding)) {
    throw FileDownloadError('invalid-meta-file');
  }

  // Only local selection can authorize replacement. Archive IDs are never
  // used as destinations, including for archives imported from disk.
  const id = localId || uuidv4();
  if (localId) {
    const localMeta = JSON.parse(
      await fs.readFile(fs.join(fs.getBudgetDir(id), 'metadata.json')),
    );
    if (!fileData.fileId || localMeta.cloudFileId !== fileData.fileId) {
      throw FileDownloadError('mismatched-cloud-file');
    }
  }

  meta = {
    ...meta,
    // Not taken over from the device the copy was made on
    isLocalOnly: undefined,
    id,
    cloudFileId: fileData.fileId,
    groupId: fileData.groupId,
    lastUploaded: monthUtils.currentDay(),
    encryptKeyId: fileData.encryptMeta ? fileData.encryptMeta.keyId : null,
  };
  const budgetDir = fs.getBudgetDir(id);
  if (await fs.exists(budgetDir)) {
    // Don't remove the directory so that backups are retained
    const dbFile = fs.join(budgetDir, 'db.sqlite');
    const metaFile = fs.join(budgetDir, 'metadata.json');

    if (await fs.exists(dbFile)) {
      await fs.removeFile(dbFile);
    }
    if (await fs.exists(metaFile)) {
      await fs.removeFile(metaFile);
    }
  } else {
    await fs.mkdir(budgetDir);
  }

  await fs.writeFile(
    fs.join(budgetDir, 'db.sqlite'),
    new Uint8Array(dbContent),
  );
  await fs.writeFile(fs.join(budgetDir, 'metadata.json'), JSON.stringify(meta));

  return { id: meta.id };
}

/**
 * Whether the open budget was chosen to stay on this device, and has. One
 * that has reached the server since is synced like any other.
 */
export function isKeptOnDevice(): boolean {
  const { isLocalOnly, cloudFileId } = prefs.getPrefs() ?? {};
  return Boolean(isLocalOnly) && !cloudFileId;
}

export async function upload({
  isStartingToSync = false,
}: {
  /**
   * The upload its user asks for of a budget that was kept on this device.
   * Any other upload of such a budget is refused.
   */
  isStartingToSync?: boolean;
} = {}) {
  // Not put on the server by the way, as loading a backup or importing a
  // file would. Its user asks for it to start syncing first
  if (isKeptOnDevice() && !isStartingToSync) {
    throw FileUploadError('local-only');
  }

  if (prefs.getPrefs()?.amountEncodingTransition) {
    throw FileUploadError('amount-encoding-transition-pending');
  }
  const userToken = await asyncStorage.getItem('user-token');
  if (!userToken) {
    throw FileUploadError('unauthorized');
  }

  const exported = await exportBuffer();
  if (exported == null) {
    return;
  }
  const zipContent = exported.data;

  const {
    id,
    groupId,
    budgetName,
    cloudFileId: originalCloudFileId,
    encryptKeyId,
    amountEncoding,
  } = prefs.getPrefs();
  let cloudFileId = originalCloudFileId;
  let uploadContent = zipContent;
  let uploadMeta = null;

  // The upload process encrypts with the key tagged in the prefs for
  // the file. It will upload the file and the server is responsible
  // for checking that the key is up-to-date and rejecting it if not
  if (encryptKeyId) {
    let encrypted;
    try {
      encrypted = await encryption.encrypt(zipContent, encryptKeyId);
    } catch (e) {
      throw FileUploadError('encrypt-failure', {
        isMissingKey: e.message === 'missing-key',
      });
    }
    uploadContent = encrypted.value;
    uploadMeta = encrypted.meta;
  }

  if (!cloudFileId) {
    cloudFileId = uuidv4();
  }

  let res;
  try {
    res = await fetchJSON(getServer().SYNC_SERVER + '/upload-user-file', {
      method: 'POST',
      headers: {
        'Content-Length': String(uploadContent.length),
        'Content-Type': 'application/encrypted-file',
        'X-ACTUAL-TOKEN': userToken,
        'X-ACTUAL-FILE-ID': cloudFileId,
        'X-ACTUAL-NAME': encodeURIComponent(budgetName),
        'X-ACTUAL-FORMAT': '2',
        'X-ACTUAL-AMOUNT-ENCODING': '1',
        'X-ACTUAL-TARGET-ENCODING': amountEncoding ? '1' : '0',
        ...(uploadMeta
          ? { 'X-ACTUAL-ENCRYPT-META': JSON.stringify(uploadMeta) }
          : null),
        ...(groupId ? { 'X-ACTUAL-GROUP-ID': groupId } : null),
        // TODO: fix me
        // oxlint-disable-next-line typescript/no-explicit-any
      },
      body: uploadContent,
    });
  } catch (err) {
    logger.log('Upload failure', err);

    if (err instanceof PostError) {
      throw FileUploadError(
        err.reason === 'unauthorized'
          ? 'unauthorized'
          : err.reason || 'network',
      );
    }

    throw FileUploadError('internal');
  }

  if (res.status === 'ok') {
    // Only save it if we are still working on the same file
    if (prefs.getPrefs() && prefs.getPrefs().id === id) {
      await prefs.savePrefs({
        lastUploaded: monthUtils.currentDay(),
        cloudFileId,
        groupId: res.groupId,
      });
    }
  } else {
    throw FileUploadError('internal');
  }
}

export async function publishAmountEncodingTransition(): Promise<string> {
  const userToken = await asyncStorage.getItem('user-token');
  const transition = prefs.getPrefs()?.amountEncodingTransition;
  const { budgetName, cloudFileId, encryptKeyId } = prefs.getPrefs() || {};
  if (!userToken || !transition || !cloudFileId || !budgetName) {
    throw FileUploadError('amount-encoding-transition-invalid');
  }
  const exported = await exportBuffer({
    omitAmountEncodingTransition: true,
    alreadyMutating: true,
  });
  if (!exported) throw FileUploadError('amount-encoding-transition-invalid');
  let content = exported.data;
  let encryptMeta = null;
  if (encryptKeyId) {
    const encrypted = await encryption.encrypt(content, encryptKeyId);
    content = encrypted.value;
    encryptMeta = encrypted.meta;
  }
  const target = transition.targetEncoding ? '1' : '0';
  const response = await fetchJSON(
    getServer().SYNC_SERVER + '/amount-encoding-transition',
    {
      method: 'POST',
      headers: {
        'Content-Length': String(content.length),
        'Content-Type': 'application/encrypted-file',
        'X-ACTUAL-TOKEN': userToken,
        'X-ACTUAL-FILE-ID': cloudFileId,
        'X-ACTUAL-GROUP-ID': transition.sourceGroupId,
        'X-ACTUAL-NAME': encodeURIComponent(budgetName),
        'X-ACTUAL-FORMAT': '2',
        'X-ACTUAL-AMOUNT-ENCODING': '1',
        'X-ACTUAL-TARGET-ENCODING': target,
        'X-ACTUAL-TRANSITION-ID': transition.id,
        ...(encryptMeta
          ? { 'X-ACTUAL-ENCRYPT-META': JSON.stringify(encryptMeta) }
          : null),
      },
      body: content,
    },
  );
  if (response.status !== 'ok' || typeof response.groupId !== 'string') {
    throw FileUploadError('amount-encoding-transition-invalid');
  }
  return response.groupId;
}

export async function possiblyUpload() {
  const { cloudFileId, groupId, lastUploaded } = prefs.getPrefs();

  const threshold =
    lastUploaded && monthUtils.addDays(lastUploaded, UPLOAD_FREQUENCY_IN_DAYS);
  const currentDay = monthUtils.currentDay();

  // We only want to try to upload every UPLOAD_FREQUENCY_IN_DAYS days
  if (lastUploaded && currentDay < threshold) {
    return;
  }

  // We only want to upload existing cloud files that are part of a
  // valid group
  if (!cloudFileId || !groupId) {
    return;
  }

  // Don't block on uploading
  upload().catch(() => {
    // Ignore errors
  });
}

export async function removeFile(fileId) {
  const userToken = await asyncStorage.getItem('user-token');

  await post(
    getServer().SYNC_SERVER + '/delete-user-file',
    {
      token: userToken,
      fileId,
    },
    { 'X-ACTUAL-AMOUNT-ENCODING': '1' },
  );
}

export async function listRemoteFiles(): Promise<RemoteFile[]> {
  const userToken = await asyncStorage.getItem('user-token');
  if (!userToken) {
    return null;
  }

  let res;
  try {
    res = await fetchJSON(getServer().SYNC_SERVER + '/list-user-files', {
      headers: {
        'X-ACTUAL-TOKEN': userToken,
      },
    });
  } catch (e) {
    logger.log('Unexpected error fetching file list from server', e);
    return null;
  }

  if (res.status === 'error') {
    logger.log('Error fetching file list from server', res);
    return null;
  }

  return res.data
    .map(file => ({
      ...file,
      hasKey: encryption.hasKey(file.encryptKeyId),
    }))
    .filter(Boolean);
}

export async function download(cloudFileId, localId?: string) {
  const userToken = await asyncStorage.getItem('user-token');
  const syncServer = getServer().SYNC_SERVER;

  const userFileFetch = fetch(`${syncServer}/download-user-file`, {
    headers: {
      'X-ACTUAL-TOKEN': userToken,
      'X-ACTUAL-FILE-ID': cloudFileId,
      'X-ACTUAL-AMOUNT-ENCODING': '1',
    },
  })
    .then(checkHTTPStatus)
    .then(res => {
      if (res.arrayBuffer) {
        return res.arrayBuffer().then(ab => Buffer.from(ab));
      }
      return res.buffer();
    })
    .catch(err => {
      logger.log('Download failure', err);
      throw FileDownloadError('download-failure');
    });

  const userFileInfoFetch = fetchJSON(`${syncServer}/get-user-file-info`, {
    headers: {
      'X-ACTUAL-TOKEN': userToken,
      'X-ACTUAL-FILE-ID': cloudFileId,
      'X-ACTUAL-AMOUNT-ENCODING': '1',
    },
  }).catch(err => {
    logger.log('Error fetching file info', err);
    throw FileDownloadError('internal', { fileId: cloudFileId });
  });

  const [userFileInfoRes, userFileRes] = await Promise.all([
    userFileInfoFetch,
    userFileFetch,
  ]);

  if (userFileInfoRes.status !== 'ok') {
    logger.log(
      'Could not download file from the server. Are you sure you have the right file ID?',
      userFileInfoRes,
    );
    throw FileDownloadError('internal', { fileId: cloudFileId });
  }

  const fileData = userFileInfoRes.data;
  if (fileData.fileId !== cloudFileId) {
    throw FileDownloadError('mismatched-cloud-file');
  }
  let buffer = userFileRes;

  // The download process checks if the server gave us decrypt
  // information. It is assumed that this key has already been loaded
  // in, which is done in a previous step
  if (fileData.encryptMeta) {
    try {
      buffer = await encryption.decrypt(buffer, fileData.encryptMeta);
    } catch (e) {
      throw FileDownloadError('decrypt-failure', {
        isMissingKey: e.message === 'missing-key',
      });
    }
  }

  return importBuffer(fileData, buffer, localId);
}
