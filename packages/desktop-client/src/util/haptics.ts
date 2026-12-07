import { Capacitor, registerPlugin } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';

const NativeHaptics = registerPlugin<{
  keyPress(): Promise<void>;
  thresholdCrossed(): Promise<void>;
  thresholdDeactivated(): Promise<void>;
}>('ActualHaptics');

function vibrateUsingBrowserAPI(durationMs: number) {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    navigator.vibrate(durationMs);
  }
}

function runIgnoringErrors(action: () => Promise<void>) {
  // Haptics are a nicety: a device without a haptics engine (or a plugin
  // that failed to load) must never surface an error to the user.
  action().catch(() => undefined);
}

/** A key on an on-screen keypad was pressed. */
export function hapticKeyPress() {
  if (Capacitor.getPlatform() === 'android') {
    runIgnoringErrors(() => NativeHaptics.keyPress());
    return;
  }
  if (Capacitor.getPlatform() === 'ios') {
    runIgnoringErrors(() => Haptics.impact({ style: ImpactStyle.Light }));
    return;
  }
  vibrateUsingBrowserAPI(3);
}

/**
 * A drag crossed the point at which releasing it takes effect, e.g. a swipe
 * revealing its actions or a pull far enough to refresh.
 */
export function hapticThresholdCrossed() {
  if (Capacitor.getPlatform() === 'android') {
    runIgnoringErrors(() => NativeHaptics.thresholdCrossed());
    return;
  }
  if (Capacitor.getPlatform() === 'ios') {
    runIgnoringErrors(() => Haptics.impact({ style: ImpactStyle.Medium }));
    return;
  }
  vibrateUsingBrowserAPI(10);
}

/** A drag retreated past the point at which its action is deactivated. */
export function hapticThresholdDeactivated() {
  if (Capacitor.getPlatform() === 'android') {
    runIgnoringErrors(() => NativeHaptics.thresholdDeactivated());
    return;
  }
  if (Capacitor.getPlatform() === 'ios') {
    runIgnoringErrors(() => Haptics.impact({ style: ImpactStyle.Medium }));
    return;
  }
  vibrateUsingBrowserAPI(10);
}
