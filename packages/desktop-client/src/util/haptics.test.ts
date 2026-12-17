import {
  hapticKeyPress,
  hapticThresholdCrossed,
  hapticThresholdDeactivated,
} from './haptics';

const native = vi.hoisted(() => ({
  platform: 'web',
  keyPress: vi.fn(),
  thresholdCrossed: vi.fn(),
  thresholdDeactivated: vi.fn(),
  impact: vi.fn(),
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: { getPlatform: () => native.platform },
  registerPlugin: () => native,
}));
vi.mock('@capacitor/haptics', () => ({
  Haptics: { impact: native.impact },
  ImpactStyle: { Light: 'LIGHT', Medium: 'MEDIUM' },
}));

beforeEach(() => {
  vi.resetAllMocks();
  native.keyPress.mockResolvedValue(undefined);
  native.thresholdCrossed.mockResolvedValue(undefined);
  native.thresholdDeactivated.mockResolvedValue(undefined);
  native.impact.mockResolvedValue(undefined);
  native.platform = 'web';
});
afterEach(() => vi.unstubAllGlobals());

it('uses Android semantic feedback without falling back to vibration', () => {
  native.platform = 'android';
  const vibrate = vi.fn();
  vi.stubGlobal('navigator', { vibrate });
  hapticKeyPress();
  hapticThresholdCrossed();
  hapticThresholdDeactivated();
  expect(native.keyPress).toHaveBeenCalledExactlyOnceWith();
  expect(native.thresholdCrossed).toHaveBeenCalledExactlyOnceWith();
  expect(native.thresholdDeactivated).toHaveBeenCalledExactlyOnceWith();
  expect(native.impact).not.toHaveBeenCalled();
  expect(vibrate).not.toHaveBeenCalled();
});

it('uses light and medium impacts on iOS', () => {
  native.platform = 'ios';
  hapticKeyPress();
  hapticThresholdCrossed();
  hapticThresholdDeactivated();
  expect(native.impact.mock.calls).toEqual([
    [{ style: 'LIGHT' }],
    [{ style: 'MEDIUM' }],
    [{ style: 'MEDIUM' }],
  ]);
  expect(native.keyPress).not.toHaveBeenCalled();
  expect(native.thresholdCrossed).not.toHaveBeenCalled();
  expect(native.thresholdDeactivated).not.toHaveBeenCalled();
});

it('preserves browser vibration durations', () => {
  const vibrate = vi.fn();
  vi.stubGlobal('navigator', { vibrate });
  hapticKeyPress();
  hapticThresholdCrossed();
  hapticThresholdDeactivated();
  expect(vibrate.mock.calls).toEqual([[3], [10], [10]]);
  expect(native.impact).not.toHaveBeenCalled();
});

it.each([{}, undefined])(
  'does nothing without browser vibration support',
  navigator => {
    vi.stubGlobal('navigator', navigator);
    expect(hapticKeyPress).not.toThrow();
    expect(hapticThresholdCrossed).not.toThrow();
    expect(hapticThresholdDeactivated).not.toThrow();
  },
);

it.each(['android', 'ios'])(
  'absorbs plugin rejection on %s without vibration fallback',
  async platform => {
    native.platform = platform;
    const vibrate = vi.fn();
    vi.stubGlobal('navigator', { vibrate });
    native.keyPress.mockRejectedValue(new Error('Unavailable'));
    native.thresholdCrossed.mockRejectedValue(new Error('Unavailable'));
    native.thresholdDeactivated.mockRejectedValue(new Error('Unavailable'));
    native.impact.mockRejectedValue(new Error('Unavailable'));
    expect(hapticKeyPress()).toBeUndefined();
    expect(hapticThresholdCrossed()).toBeUndefined();
    expect(hapticThresholdDeactivated()).toBeUndefined();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(vibrate).not.toHaveBeenCalled();
  },
);
