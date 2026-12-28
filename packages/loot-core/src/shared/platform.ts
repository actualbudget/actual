const isWindows =
  typeof navigator !== 'undefined' &&
  navigator.platform &&
  navigator.platform.toLowerCase() === 'win32';

const isMac =
  typeof navigator !== 'undefined' &&
  navigator.platform &&
  navigator.platform.toUpperCase().indexOf('MAC') >= 0;

export const isPlaywright =
  typeof navigator !== 'undefined' &&
  navigator.userAgent.includes('playwright');

// True in the Electron renderer (the desktop app's UI).
export const isElectron: boolean =
  typeof navigator !== 'undefined' && navigator.userAgent.includes('Electron');

export const OS: 'windows' | 'mac' | 'linux' | 'unknown' = isWindows
  ? 'windows'
  : isMac
    ? 'mac'
    : 'linux';
export const env: 'web' | 'mobile' | 'unknown' = 'web';
export const isBrowser: boolean = true;

// True inside the Capacitor (App Store / Play Store) builds. The native shell
// injects window.Capacitor before any page script runs; on the plain web the
// global may also exist once @capacitor/core is loaded, but reports false.
export const isNativeMobileApp: boolean =
  (
    globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }
  ).Capacitor?.isNativePlatform?.() === true;

// True inside the iOS app only. There the backend runs natively, outside the
// web view, and the page reaches it through the native shell instead of a
// worker. Asked of Capacitor rather than the user agent, which reads as a
// Mac on an iPad.
export const isNativeIOSApp: boolean =
  isNativeMobileApp &&
  (
    globalThis as { Capacitor?: { getPlatform?: () => string } }
  ).Capacitor?.getPlatform?.() === 'ios';

const userAgent = navigator.userAgent;

// True for all browsers on iOS (iPhone/iPad/iPod) — not macOS.
export const isIOS = /iP(hone|ad|od)/.test(userAgent);

export const isAndroid = /Android/.test(userAgent);

// True only for Safari on iOS — Chrome (CriOS), Firefox (FxiOS), Edge (EdgiOS),
// etc. carry their own tokens and are excluded.
export const isIOSAgent =
  isIOS &&
  /Safari/.test(userAgent) &&
  /Mobile\//.test(userAgent) &&
  !/(CriOS|FxiOS|EdgiOS|OPiOS|mercury)/.test(userAgent);
