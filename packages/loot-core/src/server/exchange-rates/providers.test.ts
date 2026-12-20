import { providerSettings } from './providers';
import type { RateProvider } from './rate-provider';

const provider: RateProvider = {
  id: 'example',
  version: '1.0.0',
  settings: [
    { name: 'key', required: true },
    { name: 'server', required: false },
  ],
  lookup: async () => ({ status: 'error', code: 'unavailable' }),
};

describe('providerSettings', () => {
  it("reads only the provider's own declared values", () => {
    expect(
      providerSettings(provider, {
        example: { key: ' abc ', server: '', extra: 'x' },
        other: { server: 'https://other.example' },
      }),
    ).toEqual({ key: 'abc' });
  });

  it('skips the provider while a required value is empty', () => {
    expect(providerSettings(provider, undefined)).toBeNull();
    expect(
      providerSettings(provider, { other: { key: 'not mine' } }),
    ).toBeNull();
    expect(providerSettings(provider, { example: { key: '  ' } })).toBeNull();
  });

  it('needs nothing for a provider without settings', () => {
    expect(
      providerSettings({ ...provider, settings: undefined }, undefined),
    ).toEqual({});
  });
});
