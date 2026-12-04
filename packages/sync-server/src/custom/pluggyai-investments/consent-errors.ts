// >>> CUSTOM: actual-financas — detect Pluggy consent / item access failures

const CONSENT_PATTERNS = [
  /consent/i,
  /revok/i,
  /expir/i,
  /item.*(invalid|inactive|login)/i,
  /login.*(required|needed|invalid)/i,
  /connection.*(expired|revoked|invalid)/i,
  /401/,
  /403/,
];

export function isConsentFailure(error: unknown): boolean {
  const message = errorMessage(error);
  if (!message) {
    return false;
  }
  return CONSENT_PATTERNS.some(pattern => pattern.test(message));
}

export function investmentSyncErrorMessage(error: unknown): string {
  if (isConsentFailure(error)) {
    return 'Pluggy Open Finance consent was revoked or expired';
  }
  return 'Failed to sync Pluggy investments';
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  if (typeof error === 'string') {
    return error;
  }
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message: unknown }).message;
    return typeof message === 'string' ? message : '';
  }
  return '';
}

// <<< CUSTOM
