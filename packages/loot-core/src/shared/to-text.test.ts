import { toText } from './to-text';

describe('toText', () => {
  it('matches String() for primitives and objects with their own text', () => {
    const values = [
      'text',
      12.5,
      true,
      null,
      undefined,
      [1, 2],
      new Date(0),
      new Error('failed'),
    ];
    for (const value of values) {
      expect(toText(value)).toBe(String(value));
    }
  });

  it('writes plain objects as JSON', () => {
    expect(toText({ code: 'EPERM' })).toBe('{"code":"EPERM"}');
  });

  it('survives circular objects', () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(toText(circular)).toBe('[object Object]');
  });
});
