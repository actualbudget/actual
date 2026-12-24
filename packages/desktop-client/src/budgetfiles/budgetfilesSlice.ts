import { send } from '@actual-app/core/platform/client/connection';
import type { InitialSyncedPrefs } from '@actual-app/core/server/budgetfiles/app';
import type { RemoteFile } from '@actual-app/core/server/cloud-storage';
import { getUnsafeZipMeta } from '@actual-app/core/shared/errors';
import type { Budget } from '@actual-app/core/types/budget';
import type { File } from '@actual-app/core/types/file';
import type { Handlers } from '@actual-app/core/types/handlers';
import { createSlice } from '@reduxjs/toolkit';
import type { PayloadAction } from '@reduxjs/toolkit';
import { t } from 'i18next';

import { resetApp, resetSync, setAppState } from '#app/appSlice';
import { closeModal, pushModal } from '#modals/modalsSlice';
import {
  addNotification,
  removeNotification,
} from '#notifications/notificationsSlice';
import { loadGlobalPrefs, loadPrefs } from '#prefs/prefsSlice';
import { createAppAsyncThunk } from '#redux';
import { signOut } from '#users/usersSlice';
import {
  getCreateKeyError,
  getDownloadError,
  getOpfsUnavailableError,
  getSyncError,
  getUnsafeZipError,
  getUserAccessErrors,
} from '#util/error';

const sliceName = 'budgetfiles';

// For a budget the browser keeps out of reach, with what the browser said
// when it refused the backend its private file system
async function describeOpfsUnavailable(budgetName: string) {
  const info = await send('storage-info').catch(() => null);
  return getOpfsUnavailableError(budgetName, info?.opfsError);
}

export const loadBudgets = createAppAsyncThunk(
  `${sliceName}/loadBudgets`,
  async (_, { dispatch }) => {
    const budgets = await send('get-budgets');

    dispatch(setBudgets({ budgets }));
  },
);

export const loadRemoteFiles = createAppAsyncThunk(
  `${sliceName}/loadRemoteFiles`,
  async (_, { dispatch }) => {
    const files = await send('get-remote-files');

    dispatch(setRemoteFiles({ remoteFiles: files }));
  },
);

export const loadAllFiles = createAppAsyncThunk(
  `${sliceName}/loadAllFiles`,
  async (_, { dispatch, getState }) => {
    const request = getState().budgetfiles.lastRequest;
    const serverUrl = await send('get-server-url');
    // The server's part first: it can be long in coming, and a budget may
    // be made or deleted on this device meanwhile. Read after it, the
    // device's part is as it stands when the two are put together
    const files = await send('get-remote-files');
    const budgets = await send('get-budgets');

    // The server may have been changed, or given up, while it was answering.
    // Its files do not belong in the list then
    if ((await send('get-server-url')) === serverUrl) {
      dispatch(setAllFiles({ budgets, remoteFiles: files, request }));
    }

    return getState().budgetfiles.allFiles;
  },
);

// How long the server gets to give its part of the list of files before the
// manager is shown without it, in milliseconds
const FILE_LIST_WAIT = 5_000;

export const loadAllFilesInTime = createAppAsyncThunk(
  `${sliceName}/loadAllFilesInTime`,
  async (_, { dispatch, getState }) => {
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const loading = dispatch(loadAllFiles());
    const request = getState().budgetfiles.lastRequest;
    const hasFileList = await Promise.race([
      loading.unwrap().then(
        () => true,
        () => false,
      ),
      new Promise<boolean>(resolve => {
        timeoutId = setTimeout(() => resolve(false), FILE_LIST_WAIT);
      }),
    ]);
    clearTimeout(timeoutId);
    if (!hasFileList) {
      // What is on this device is listed meanwhile. The server's part
      // joins it when it comes
      const budgets = await send('get-budgets');
      if (request > getState().budgetfiles.lastUsedRequest) {
        dispatch(setBudgets({ budgets }));
      }
    }
  },
);

type LoadBudgetPayload = {
  id: string;
  // TODO: Is this still needed?
  options?: Record<string, unknown>;
};

export const loadBudget = createAppAsyncThunk(
  `${sliceName}/loadBudget`,
  async ({ id, options = {} }: LoadBudgetPayload, { dispatch }) => {
    dispatch(setAppState({ loadingText: t('Loading...') }));

    // Loading a budget may fail
    const {
      error,
      budgetName,
      canKeepPreviousStorage = null,
    } = await send('load-budget', { id, ...options });

    if (error) {
      // By the name the user knows the budget by, where the backend got
      // far enough to tell it
      const message =
        error === 'opfs-unavailable'
          ? await describeOpfsUnavailable(budgetName ?? id)
          : getSyncError(error, budgetName ?? id);
      if (error === 'storage-migration-failed') {
        dispatch(
          pushModal({
            modal: {
              name: 'storage-migration-failed',
              options: { budgetId: id, message, canKeepPreviousStorage },
            },
          }),
        );
      } else if (error === 'out-of-sync-migrations') {
        dispatch(pushModal({ modal: { name: 'out-of-sync-migrations' } }));
      } else if (error === 'out-of-sync-data') {
        // confirm is not available on iOS
        if (typeof window.confirm !== 'undefined') {
          const showBackups = window.confirm(
            message +
              ' ' +
              t(
                'Make sure the app is up-to-date. Do you want to load a backup?',
              ),
          );

          if (showBackups) {
            dispatch(
              pushModal({ modal: { name: 'load-backup', options: {} } }),
            );
          }
        } else {
          alert(message + ' ' + t('Make sure the app is up-to-date.'));
        }
      } else {
        alert(message);
      }
    } else {
      dispatch(closeModal());
      await dispatch(loadPrefs());
    }

    dispatch(setAppState({ loadingText: null }));
  },
);

export const closeBudget = createAppAsyncThunk(
  `${sliceName}/closeBudget`,
  async (_, { dispatch, getState, extra: { queryClient } }) => {
    const prefs = getState().prefs.local;
    if (prefs && prefs.id) {
      dispatch(resetApp());
      queryClient.clear();
      dispatch(setAppState({ loadingText: t('Closing...') }));
      await send('close-budget');
      dispatch(setAppState({ loadingText: null }));
      if (localStorage.getItem('SharedArrayBufferOverride')) {
        window.location.reload();
      }
    }
  },
);

export const closeBudgetUI = createAppAsyncThunk(
  `${sliceName}/closeBudgetUI`,
  async (_, { dispatch, getState, extra: { queryClient } }) => {
    const prefs = getState().prefs.local;
    if (prefs && prefs.id) {
      dispatch(resetApp());
      queryClient.clear();
    }
  },
);

type DeleteBudgetPayload = {
  id?: string;
  cloudFileId?: string;
  // Give up a local copy the browser keeps out of reach
  shouldAbandonUnreachable?: boolean;
};

export const deleteBudget = createAppAsyncThunk(
  `${sliceName}/deleteBudget`,
  async (
    { id, cloudFileId, shouldAbandonUnreachable }: DeleteBudgetPayload,
    { dispatch },
  ) => {
    const result = await send('delete-budget', {
      id,
      cloudFileId,
      shouldAbandonUnreachable,
    });
    await dispatch(loadAllFiles());
    return result;
  },
);

// The id of the notice the store gives for any action that fails, as making
// a budget does when the backend refuses it. The notice given here for that,
// with more to say, goes by the same id: only one of the two shows
const createBudgetFailureNoticeId = `${sliceName}/createBudget/rejected`;

// How long the server gets to delete its copy of a budget that was taken
// back, and to say that it is gone, in milliseconds
const SERVER_TAKE_BACK_WAIT = 10_000;

type CreateBudgetPayload = {
  testMode?: boolean;
  demoMode?: boolean;
  budgetName?: string;
  // Preferences the budget starts with, in place of the defaults
  syncedPrefs?: InitialSyncedPrefs;
  // Keep the budget on this device instead of uploading it to the server
  isLocalOnly?: boolean;
  // Gives the password that encrypts the budget end-to-end once it is on
  // the server. Asked for when it is needed and not handed over as it is:
  // what a thunk is given travels in the actions it dispatches, where any
  // tool that reads those would find it
  getEncryptionPassword?: () => string;
  // On a multi-user server, the other users who may open the budget
  userIdsWithAccess?: string[];
};

export const createBudget = createAppAsyncThunk(
  `${sliceName}/createBudget`,
  async (
    {
      testMode = false,
      demoMode = false,
      budgetName,
      syncedPrefs,
      isLocalOnly = false,
      getEncryptionPassword,
      userIdsWithAccess = [],
    }: CreateBudgetPayload,
    { dispatch },
  ) => {
    const encryptionPassword = getEncryptionPassword?.();

    // What was said of the last budget that could not be made is taken
    // down. Left up, it would keep what goes wrong this time from being
    // said: a notice is not shown twice under one id
    dispatch(removeNotification({ id: createBudgetFailureNoticeId }));

    dispatch(
      setAppState({
        loadingText:
          testMode || demoMode ? t('Making demo...') : t('Creating budget...'),
      }),
    );

    async function showCreatedBudget() {
      dispatch(closeModal());

      await dispatch(loadAllFiles());
      await dispatch(loadPrefs());

      // Set the loadingText to null after we've loaded the budget prefs
      // so that the existing manager page doesn't flash
      dispatch(setAppState({ loadingText: null }));
    }

    // After a failure: whatever was made by then is listed, and opened if
    // the backend has it open. Read from this device alone: the server, the
    // likely cause of the failure, is not waited on, and its part of the
    // list joins when it comes. The loading text goes even where this fails
    // in turn, or it would stay up over a page that cannot be reached
    async function showWhatWasMade() {
      try {
        dispatch(closeModal());
        await dispatch(loadBudgets());
        void dispatch(loadAllFiles());
        await dispatch(loadPrefs());
      } finally {
        dispatch(setAppState({ loadingText: null }));
      }
    }

    // A request that fails outright; the store tells the user why
    async function sendCreation<Result>(request: Promise<Result>) {
      try {
        return await request;
      } catch (creationError) {
        await showWhatWasMade();
        throw creationError;
      }
    }

    // Says that there is no budget, and why. Under the id of the notice the
    // store gives for the action that fails with it
    function notifyNotCreated(message: string) {
      dispatch(
        addNotification({
          notification: {
            id: createBudgetFailureNoticeId,
            type: 'error',
            title: t('The budget could not be created'),
            message,
            sticky: true,
          },
        }),
      );
    }

    {
      const { error, id, cloudFileId } = await sendCreation(
        demoMode
          ? send('create-demo-budget')
          : send('create-budget', {
              testMode,
              budgetName,
              syncedPrefs,
              isLocalOnly,
              // A budget that is to be encrypted is of no use on this
              // device alone: uploaded later, as it is by then, it would
              // reach the server unencrypted
              isUploadRequired: Boolean(encryptionPassword),
            }),
      );

      if (error) {
        const describedName = budgetName ?? t('the new budget');
        let message: string;
        if (error === 'opfs-unavailable') {
          message = await describeOpfsUnavailable(describedName);
        } else if (error === 'upload-failed') {
          message = t(
            'It could not be uploaded to the server, so it could not be ' +
              'encrypted, and nothing was created. Try again once the ' +
              'server can be reached, or untick encryption to create the ' +
              'budget without it.',
          );
        } else if (error === 'upload-failed-budget-left') {
          message = t(
            'It could not be uploaded to the server, so it could not be ' +
              'encrypted. What was made of it is still on this device, ' +
              'without encryption: delete it from the list of files ' +
              'before you try again.',
          );
        } else {
          message = getSyncError(error, describedName);
        }
        // What was made of the budget before it failed is still on this
        // device, and holds on to its name. Listed, it is there to be seen
        // and deleted. Read from the device alone: the server, which may be
        // the reason for the failure, is not waited on
        await dispatch(loadBudgets());
        dispatch(setAppState({ loadingText: null }));
        notifyNotCreated(message);
        throw new Error(message);
      }

      // Takes back a budget that was to be encrypted and has no key to be
      // encrypted with. Kept, it would open and sync like any other, and
      // what is entered into it would reach the server unencrypted. Says
      // whether it is gone from this device
      let isBudgetTakenBack = false;
      async function takeBackBudget() {
        try {
          await send('close-budget');
          // The copy on this device alone, which is the one that would go
          // on to sync. Removing it needs no word from the server, the
          // likely cause of the failure
          isBudgetTakenBack = (await send('delete-budget', { id })) === 'ok';
        } catch {
          isBudgetTakenBack = false;
        }
        return isBudgetTakenBack;
      }

      // Has the server delete its copy of a budget that is gone from this
      // device. Says whether it is gone from there too, which is not known
      // of a server that fails, or does not answer in time
      async function takeBackServerCopy() {
        let timeoutId: ReturnType<typeof setTimeout> | undefined;
        const isGoneFromServer = await Promise.race([
          (async () => {
            await send('delete-budget', { cloudFileId });
            const remoteFiles = await send('get-remote-files');
            return (
              remoteFiles != null &&
              !remoteFiles.some(
                file => file.fileId === cloudFileId && !file.deleted,
              )
            );
          })().catch(() => false),
          new Promise<boolean>(resolve => {
            timeoutId = setTimeout(() => resolve(false), SERVER_TAKE_BACK_WAIT);
          }),
        ]);
        clearTimeout(timeoutId);
        return isGoneFromServer;
      }

      // What to say of a budget that was taken back for the given reason
      async function describeTakenBackBudget(reason: string) {
        const isGoneFromServer = await takeBackServerCopy();
        return (
          reason +
          ' ' +
          t(
            'The budget was not created. Try again, or untick encryption ' +
              'to create the budget without it.',
          ) +
          (isGoneFromServer
            ? ''
            : ' ' +
              t(
                'An empty copy of it may be left on the server, which you ' +
                  'can delete from the list of files.',
              ))
        );
      }

      // The server-side choices need the budget to be on the server, and
      // are made before the budget opens so that it opens as it was asked for
      const hasEncryption = Boolean(encryptionPassword);
      const hasUserAccess = userIdsWithAccess.length > 0;
      try {
        if (cloudFileId) {
          // Sharing waits on the encryption that was asked for with it. A
          // budget whose encryption failed is on the server without it, or
          // not there in full: nobody is let into that unasked
          let isSharingWithheld = false;
          if (encryptionPassword) {
            const { error: keyError } = await send('key-make', {
              password: encryptionPassword,
            });
            if (keyError) {
              isSharingWithheld = true;
              const sharingNote = hasUserAccess
                ? ' ' +
                  t(
                    'It was not shared with anyone either. You can share ' +
                      'it from the user menu, under User access.',
                  )
                : '';
              // The key is saved before the budget is uploaded again, and
              // both steps fail for the same reasons. The budget tells
              // which of them it was
              const prefsAfterKey = await send('load-prefs');
              const hasSavedKey = Boolean(prefsAfterKey?.encryptKeyId);
              if (!hasSavedKey && (await takeBackBudget())) {
                const message = await describeTakenBackBudget(
                  getCreateKeyError(keyError),
                );
                notifyNotCreated(message);
                throw new Error(message);
              }
              // With its key saved the budget is encrypted from here on,
              // and only its upload is owed. Without one, it is still
              // there only where it could not be taken back
              dispatch(
                addNotification({
                  notification: hasSavedKey
                    ? {
                        // The id of the notice a sync gives for a budget in
                        // this state, so that only one of the two shows
                        id: 'upload-file',
                        type: 'warning',
                        title: t('The encrypted budget was not uploaded'),
                        message:
                          t(
                            'The encryption key was saved, but the upload ' +
                              'did not finish.',
                          ) +
                          ' ' +
                          getCreateKeyError(keyError) +
                          ' ' +
                          t('Upload the budget to start syncing it.') +
                          sharingNote,
                        sticky: true,
                        button: {
                          title: t('Upload'),
                          // Uploads with the saved key, and gives the budget
                          // the sync group it was left without
                          action: () => {
                            void dispatch(resetSync());
                          },
                        },
                      }
                    : {
                        type: 'warning',
                        title: t('The budget was created without encryption'),
                        message:
                          getCreateKeyError(keyError) +
                          ' ' +
                          t('You can enable encryption in the settings.') +
                          sharingNote,
                        sticky: true,
                      },
                }),
              );
            }
          }

          const accessErrors = new Set<string>();
          const userIdsToShareWith = isSharingWithheld ? [] : userIdsWithAccess;
          for (const userId of userIdsToShareWith) {
            const result = await send('access-add', {
              fileId: cloudFileId,
              userId,
            });
            if (result == null) {
              accessErrors.add('unauthorized');
            } else if ('error' in result && result.error) {
              accessErrors.add(result.error);
            }
          }
          if (accessErrors.size > 0) {
            dispatch(
              addNotification({
                notification: {
                  type: 'warning',
                  title: t('The budget could not be shared with everyone'),
                  message:
                    [...accessErrors].map(getUserAccessErrors).join(' ') +
                    ' ' +
                    t(
                      'You can share it from the user menu, under User access.',
                    ),
                  sticky: true,
                },
              }),
            );
          }
        } else if (!isLocalOnly && (hasEncryption || hasUserAccess)) {
          dispatch(
            addNotification({
              notification: {
                type: 'warning',
                title: t('The budget is only on this device'),
                message: t(
                  'It could not be uploaded to the server, so it was not ' +
                    'encrypted or shared. You can set these up once it has ' +
                    'been uploaded.',
                ),
                sticky: true,
              },
            }),
          );
        }
      } catch (serverChoiceError) {
        // A request that failed outright. Where it left a budget that was
        // to be encrypted without its key, the budget is taken back like
        // one whose key could not be made
        if (encryptionPassword && !isBudgetTakenBack) {
          const prefsAfterFailure = await send('load-prefs').catch(() => null);
          if (!prefsAfterFailure?.encryptKeyId && (await takeBackBudget())) {
            notifyNotCreated(
              await describeTakenBackBudget(
                serverChoiceError instanceof Error
                  ? serverChoiceError.message
                  : String(serverChoiceError),
              ),
            );
          }
        }
        // What is left of the budget is listed, and opened where the
        // backend still has it open. The store tells the user what went
        // wrong
        await showWhatWasMade();
        throw serverChoiceError;
      }
    }

    await showCreatedBudget();
  },
);

type DuplicateBudgetPayload = {
  id?: string | undefined;
  cloudId?: string | undefined;
  oldName: string;
  newName: string;
  managePage?: boolean;
  loadBudget: 'none' | 'original' | 'copy';
  /**
   * cloudSync is used to determine if the duplicate budget
   * should be synced to the server
   */
  cloudSync: boolean;
};

export const duplicateBudget = createAppAsyncThunk(
  `${sliceName}/duplicateBudget`,
  async (
    {
      id,
      oldName,
      newName,
      managePage,
      loadBudget = 'none',
      cloudSync,
    }: DuplicateBudgetPayload,
    { dispatch },
  ) => {
    if (!id) {
      throw new Error('Unable to duplicate a budget that is not local.');
    }

    try {
      dispatch(
        setAppState({
          loadingText: t('Duplicating: {{oldName}} to: {{newName}}', {
            oldName,
            newName,
          }),
        }),
      );

      const { error } = await send(
        'duplicate-budget',
        { id, newName, cloudSync, open: loadBudget },
        { catchErrors: true },
      );
      if (error) {
        // Logged whole; the user is told in a sentence
        console.error('Error duplicating budget:', error);
        throw new Error(
          error.code === 'opfs-unavailable'
            ? await describeOpfsUnavailable(oldName)
            : t('Failed to duplicate budget file.'),
        );
      }

      dispatch(closeModal());

      if (managePage) {
        await dispatch(loadAllFiles());
      }
    } finally {
      dispatch(setAppState({ loadingText: null }));
    }
  },
);

type ImportBudgetPayload = {
  filepath: string;
  type: Parameters<Handlers['import-budget']>[0]['type'];
};

export const importBudget = createAppAsyncThunk(
  `${sliceName}/importBudget`,
  async ({ filepath, type }: ImportBudgetPayload, { dispatch }) => {
    const { error, meta } = await send('import-budget', { filepath, type });
    if (error) {
      const zipMeta = getUnsafeZipMeta(meta);
      throw new Error(zipMeta ? getUnsafeZipError(zipMeta) : error);
    }

    dispatch(closeModal());
    await dispatch(loadPrefs());
  },
);

type UploadBudgetPayload = {
  id?: string;
};

export const uploadBudget = createAppAsyncThunk(
  `${sliceName}/uploadBudget`,
  async ({ id }: UploadBudgetPayload, { dispatch }) => {
    const { error } = await send('upload-budget', { id });
    if (error) {
      return { error };
    }

    await dispatch(loadAllFiles());
    return {};
  },
);

type CloseAndLoadBudgetPayload = {
  fileId: string;
};

export const closeAndLoadBudget = createAppAsyncThunk(
  `${sliceName}/closeAndLoadBudget`,
  async ({ fileId }: CloseAndLoadBudgetPayload, { dispatch }) => {
    await dispatch(closeBudget());
    await dispatch(loadBudget({ id: fileId }));
  },
);

type CloseAndDownloadBudgetPayload = {
  cloudFileId: string;
  localId?: string;
};

export const closeAndDownloadBudget = createAppAsyncThunk(
  `${sliceName}/closeAndDownloadBudget`,
  async (
    { cloudFileId, localId }: CloseAndDownloadBudgetPayload,
    { dispatch },
  ) => {
    await dispatch(closeBudget());
    await dispatch(downloadBudget({ cloudFileId, localId, replace: true }));
  },
);

type DownloadBudgetPayload = {
  cloudFileId: string;
  localId?: string;
  replace?: boolean;
};

export const downloadBudget = createAppAsyncThunk(
  `${sliceName}/downloadBudget`,
  async (
    { cloudFileId, localId, replace = false }: DownloadBudgetPayload,
    { dispatch },
  ): Promise<string | null> => {
    dispatch(
      setAppState({
        loadingText: t('Downloading...'),
      }),
    );

    const { id, error } = await send('download-budget', {
      cloudFileId,
      localId,
    });

    if (error) {
      if (error.reason === 'decrypt-failure') {
        const opts = {
          hasExistingKey: Boolean(
            error.meta &&
            typeof error.meta === 'object' &&
            'isMissingKey' in error.meta &&
            error.meta.isMissingKey,
          ),
          cloudFileId,
          onSuccess: () => {
            void dispatch(downloadBudget({ cloudFileId, localId, replace }));
          },
        };

        dispatch(
          pushModal({ modal: { name: 'fix-encryption-key', options: opts } }),
        );
        dispatch(setAppState({ loadingText: null }));
      } else if (error.reason === 'file-exists') {
        alert(
          t(
            'A file with id "{{id}}" already exists with the name "{{name}}". ' +
              'This file will be replaced. This probably happened because files were manually ' +
              'moved around outside of Actual.',
            {
              id:
                error.meta &&
                typeof error.meta === 'object' &&
                'id' in error.meta &&
                error.meta.id,
              name:
                error.meta &&
                typeof error.meta === 'object' &&
                'name' in error.meta &&
                error.meta.name,
            },
          ),
        );

        return await dispatch(
          downloadBudget({ cloudFileId, localId, replace: true }),
        ).unwrap();
      } else {
        dispatch(setAppState({ loadingText: null }));
        alert(getDownloadError(error));
      }
      return null;
    } else {
      if (!id) {
        throw new Error('No id returned from download.');
      }
      await Promise.all([
        dispatch(loadGlobalPrefs()),
        dispatch(loadAllFiles()),
        dispatch(loadBudget({ id })),
      ]);
      dispatch(setAppState({ loadingText: null }));
      return id;
    }
  },
);

type LoadBackupPayload = {
  budgetId: string;
  backupId: string;
};

// Take in the budget id so that backups can be loaded when a budget isn't opened
export const loadBackup = createAppAsyncThunk(
  `${sliceName}/loadBackup`,
  async ({ budgetId, backupId }: LoadBackupPayload, { dispatch, getState }) => {
    const prefs = getState().prefs.local;
    if (prefs && prefs.id) {
      await dispatch(closeBudget());
    }

    await send('backup-load', { id: budgetId, backupId });
    await dispatch(loadBudget({ id: budgetId }));
  },
);

export const makeBackup = createAppAsyncThunk(
  `${sliceName}/makeBackup`,
  async (_, { getState }) => {
    const prefs = getState().prefs.local;
    if (prefs && prefs.id) {
      await send('backup-make', { id: prefs.id });
    }
  },
);

type BudgetsState = {
  budgets: Budget[];
  remoteFiles: RemoteFile[] | null;
  allFiles: File[] | null;
  // The requests for all files are numbered, as their answers may come in
  // another order. Those up to the last one used are out of date
  lastRequest: number;
  lastUsedRequest: number;
};

const initialState: BudgetsState = {
  budgets: [],
  remoteFiles: null,
  allFiles: null,
  lastRequest: 0,
  lastUsedRequest: 0,
};

type SetBudgetsPayload = {
  budgets: Budget[];
};

type SetRemoteFilesPayload = {
  remoteFiles: RemoteFile[];
};

type SetAllFilesPayload = {
  budgets: Budget[];
  remoteFiles: RemoteFile[] | null;
  request: number;
};

const budgetfilesSlice = createSlice({
  name: sliceName,
  initialState,
  reducers: {
    setBudgets(state, action: PayloadAction<SetBudgetsPayload>) {
      state.budgets = action.payload.budgets;
      state.allFiles = reconcileFiles(
        action.payload.budgets,
        state.remoteFiles,
      );
    },
    setRemoteFiles(state, action: PayloadAction<SetRemoteFilesPayload>) {
      state.remoteFiles = action.payload.remoteFiles;
      state.allFiles = reconcileFiles(
        state.budgets,
        action.payload.remoteFiles,
      );
    },
    setAllFiles(state, action: PayloadAction<SetAllFilesPayload>) {
      if (action.payload.request <= state.lastUsedRequest) {
        return;
      }
      if (action.payload.remoteFiles) {
        // Not for one that failed, so that the list of an earlier one that is
        // still on its way is used when it comes
        state.lastUsedRequest = action.payload.request;
      }
      state.budgets = action.payload.budgets;
      state.remoteFiles = action.payload.remoteFiles;
      state.allFiles = reconcileFiles(
        action.payload.budgets,
        action.payload.remoteFiles,
      );
    },
  },
  extraReducers: builder => {
    builder.addCase(loadAllFiles.pending, state => {
      state.lastRequest += 1;
    });
    builder.addCase(signOut.fulfilled, state => {
      state.allFiles = null;
      state.remoteFiles = null;
      // What was asked for before is not for whoever signs in next
      state.lastUsedRequest = state.lastRequest;
    });
    builder.addCase(resetApp, state => state || initialState);
  },
});

export const { name, reducer, getInitialState } = budgetfilesSlice;

export const actions = {
  ...budgetfilesSlice.actions,
  loadBudgets,
  loadRemoteFiles,
  loadAllFiles,
  loadAllFilesInTime,
  loadBudget,
  closeBudget,
  closeBudgetUI,
  deleteBudget,
  createBudget,
  duplicateBudget,
  importBudget,
  uploadBudget,
  closeAndLoadBudget,
  closeAndDownloadBudget,
  downloadBudget,
  loadBackup,
  makeBackup,
};

export const { setBudgets, setRemoteFiles, setAllFiles } = actions;

function sortFiles(arr: File[]) {
  arr.sort((x, y) => {
    const name1 = x.name.toLowerCase();
    const name2 = y.name.toLowerCase();
    let i = name1 < name2 ? -1 : name1 > name2 ? 1 : 0;
    if (i === 0) {
      const xId = x.state === 'remote' ? x.cloudFileId : x.id;
      const yId = y.state === 'remote' ? y.cloudFileId : y.id;
      i = xId < yId ? -1 : xId > yId ? 1 : 0;
    }
    return i;
  });
  return arr;
}

// States of a file:
// 1. local - Only local (not uploaded/synced)
// 2. remote - Unavailable locally, available to download
// 3. synced - Downloaded & synced
// 4. detached - Downloaded but broken group id (reset sync state)
// 5. broken - user shouldn't have access to this file
// 6. unknown - user is offline so can't determine the status
function reconcileFiles(
  localFiles: Budget[],
  remoteFiles: RemoteFile[] | null,
): File[] {
  const reconciled = new Set();

  const files = localFiles.map((localFile): File & { deleted: boolean } => {
    const { cloudFileId, groupId } = localFile;
    if (cloudFileId && groupId) {
      // This is the case where for some reason getting the files from
      // the server failed. We don't want to scare the user, just show
      // an unknown state and tell them it'll be OK once they come
      // back online
      if (remoteFiles == null) {
        return {
          ...localFile,
          cloudFileId,
          groupId,
          deleted: false,
          state: 'unknown',
          hasKey: true,
          owner: '',
        };
      }

      const remote = remoteFiles.find(f => localFile.cloudFileId === f.fileId);
      if (remote) {
        // Mark reconciled
        reconciled.add(remote.fileId);

        if (remote.groupId === localFile.groupId) {
          return {
            ...localFile,
            cloudFileId,
            groupId,
            name: remote.name,
            deleted: remote.deleted,
            encryptKeyId: remote.encryptKeyId,
            hasKey: remote.hasKey,
            state: 'synced',
            owner: remote.owner,
            usersWithAccess: remote.usersWithAccess,
          };
        } else {
          return {
            ...localFile,
            cloudFileId,
            groupId,
            name: remote.name,
            deleted: remote.deleted,
            encryptKeyId: remote.encryptKeyId,
            hasKey: remote.hasKey,
            state: 'detached',
            owner: remote.owner,
            usersWithAccess: remote.usersWithAccess,
          };
        }
      } else {
        return {
          ...localFile,
          cloudFileId,
          groupId,
          deleted: false,
          state: 'broken',
          hasKey: true,
          owner: '',
        };
      }
    } else {
      return { ...localFile, deleted: false, state: 'local', hasKey: true };
    }
  });

  const sorted = sortFiles(
    files
      .concat(
        (remoteFiles || [])
          .filter(f => !reconciled.has(f.fileId))
          .map(f => {
            return {
              cloudFileId: f.fileId,
              groupId: f.groupId,
              name: f.name,
              deleted: f.deleted,
              encryptKeyId: f.encryptKeyId,
              hasKey: f.hasKey,
              state: 'remote',
              owner: f.owner,
              usersWithAccess: f.usersWithAccess,
            };
          }),
      )
      .filter(f => !f.deleted),
  );

  // One last pass to list all the broken (unauthorized) files at the
  // bottom
  return sorted
    .filter(f => f.state !== 'broken')
    .concat(sorted.filter(f => f.state === 'broken'));
}
