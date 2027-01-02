import type EventEmitter from 'events';

import type { ServerSocket } from '#platform/client/connection/index-types';

export type IpcClient = {
  on: EventEmitter['on'];
  emit: (name: string, data: unknown) => void;
};

export type { ServerSocket };

type FileDialogOptions = {
  properties?: Array<'openFile' | 'openDirectory'>;
  filters?: {
    name: string;
    extensions: string[];
  }[];
};

export type Actual = {
  IS_DEV: boolean;
  ACTUAL_VERSION: string;
  openURLInBrowser: (url: string) => void;
  openInFileManager: (filepath: string) => void;
  saveFile: (
    contents: string | Buffer,
    filename: string,
    dialogTitle?: string,
  ) => Promise<void>;
  openFileDialog: (options: FileDialogOptions) => Promise<string[]>;
  relaunch: () => void;
  reload: (() => Promise<void>) | undefined;
  restartElectronServer: () => void;
  moveBudgetDirectory: (
    currentBudgetDirectory: string,
    newDirectory: string,
  ) => Promise<void>;
  /**
   * Persists the budget data folder directly from the desktop app's main
   * process, so it works even when the backend failed to start. Validates
   * that the folder exists and is writable. The app must be relaunched
   * afterwards for the change to take effect.
   */
  setDocumentDir: (directory: string) => Promise<void>;
  /**
   * Desktop app only. The SHA-256 fingerprint of the certificate of the server
   * at `url` if the app refuses it, or null if it does not.
   */
  getRejectedServerCertificate?: (url: string) => Promise<string | null>;
  /**
   * Desktop app only. Accepts that certificate, and only that one, for the
   * server at `url`.
   */
  trustServerCertificate?: (url: string, fingerprint: string) => Promise<void>;
  applyAppUpdate: () => Promise<void>;
  ipcConnect: (callback: (client: IpcClient) => void) => void;
  getServerSocket: () => Promise<Worker | ServerSocket | null>;
  setTheme: (theme: string) => void;
  logToTerminal: (...args: unknown[]) => void;
  onEventFromMain: (
    event: string,
    listener: (...args: unknown[]) => void,
  ) => void;
  isUpdateReadyForDownload: () => boolean;
  waitForUpdateReadyForDownload: () => Promise<void>;
  startSyncServer: () => Promise<void>;
  stopSyncServer: () => Promise<void>;
  isSyncServerRunning: () => Promise<boolean>;
  startOAuthServer: () => Promise<string>;
};

declare global {
  var Actual: Actual;

  // oxlint-disable-next-line typescript/consistent-type-definitions -- global Window augmentation requires interface
  interface Window {
    Actual: Actual;
  }

  var IS_TESTING: boolean;

  var currentMonth: string | null;

  var currentWeek: string | null;

  var emptyDatabase: (avoidUpdate?: boolean) => () => Promise<void>;
  var stepForwardInTime: (time?: number) => void;
  var resetTime: () => void;
  var restoreDateNow: () => void;
  var restoreFakeDateNow: () => void;
}
