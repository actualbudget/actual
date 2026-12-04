import { describe, expect, it } from 'vitest';

import { investmentSyncErrorMessage, isConsentFailure } from './consent-errors';

describe('consent-errors', () => {
  it('detects consent revoked / expired style errors', () => {
    expect(isConsentFailure(new Error('Item login required'))).toBe(true);
    expect(isConsentFailure(new Error('Consent expired for item'))).toBe(true);
    expect(isConsentFailure('connection revoked by user')).toBe(true);
    expect(isConsentFailure({ message: '403 Forbidden' })).toBe(true);
  });

  it('treats generic network failures as non-consent', () => {
    expect(isConsentFailure(new Error('ECONNRESET'))).toBe(false);
    expect(isConsentFailure(new Error('timeout'))).toBe(false);
  });

  it('returns a stable non-PII message', () => {
    expect(investmentSyncErrorMessage(new Error('Consent expired'))).toMatch(
      /consent/i,
    );
    expect(investmentSyncErrorMessage(new Error('boom'))).toMatch(/Failed/i);
    expect(
      investmentSyncErrorMessage(new Error('CPF 123.456.789-09')),
    ).not.toMatch(/123\.456/);
  });
});
