import createDebug from 'debug';

const debugSensitive = createDebug('actual-sensitive:enable-banking');

const debug = createDebug('actual:enable-banking:errors');

export class EnableBankingError extends Error {
  error_type: string;
  error_code: string;

  constructor(error_type: string, error_code: string, message?: string) {
    super(message || `Enable Banking error: ${error_type} - ${error_code}`);
    this.name = 'EnableBankingError';
    this.error_type = error_type;
    this.error_code = error_code;
  }
}

export function handleEnableBankingError(
  statusCode: number,
  body: unknown,
): EnableBankingError {
  const bodyStr =
    typeof body === 'string' ? body : JSON.stringify(body ?? 'unknown');
  debug('Enable Banking API error: status=%d', statusCode);
  debugSensitive(
    'Enable Banking API error: status=%d body=%s',
    statusCode,
    bodyStr,
  );

  const parsed: Record<string, unknown> =
    typeof body === 'object' && body !== null
      ? Object.fromEntries(Object.entries(body))
      : {};
  const message = typeof parsed.message === 'string' ? parsed.message : bodyStr;
  const errorType = typeof parsed.error === 'string' ? parsed.error : 'UNKNOWN';

  if (statusCode === 401 || statusCode === 403) {
    return new EnableBankingError(message, 'INVALID_ACCESS_TOKEN', message);
  }

  if (statusCode === 429) {
    return new EnableBankingError(message, 'RATE_LIMIT_EXCEEDED', message);
  }

  if (statusCode === 408 || errorType === 'ASPSP_TIMEOUT') {
    return new EnableBankingError(message, 'TIMED_OUT', message);
  }

  if (statusCode >= 400 && statusCode < 500) {
    // Check for closed/expired session errors (case-insensitive)
    const lowerErrorType = (errorType || '').toLowerCase();
    const lowerMessage = (message || '').toLowerCase();
    if (
      lowerErrorType === 'closed_session' ||
      lowerErrorType === 'expired_session' ||
      lowerMessage.includes('session') ||
      lowerMessage.includes('expired')
    ) {
      return new EnableBankingError(message, 'INVALID_ACCESS_TOKEN', message);
    }
    // After the session check: a session that no longer exists is a 404 too,
    // and needs a new login rather than a "not found".
    if (statusCode === 404) {
      return new EnableBankingError(message, 'NOT_FOUND', message);
    }
    // The bank will not serve the requested dates.
    if (errorType === 'WRONG_TRANSACTIONS_PERIOD') {
      return new EnableBankingError(
        message,
        'WRONG_TRANSACTIONS_PERIOD',
        message,
      );
    }
    return new EnableBankingError(message, 'INVALID_INPUT', message);
  }

  return new EnableBankingError(message, 'INTERNAL_ERROR', message);
}
