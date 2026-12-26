import {
  parsePeaConfig,
  serializePeaSecurities,
} from '@actual-app/core/shared/pea/config';
import type {
  PeaConfigError,
  PeaSecurity,
} from '@actual-app/core/shared/pea/config';
import type { AccountEntity } from '@actual-app/core/types/models';

// Pure helpers for the PEA settings section (fork): draft rows as edited
// in the form, validation through the shared config module, and the
// preference payload to save. Kept separate from the component so the
// rules are unit-testable without rendering.

export type PeaSecurityDraft = {
  payeeId: string;
  ticker: string;
  // Empty string while editing; stored as null when unset.
  isin: string;
};

export function peaDraftFromSecurity(security: PeaSecurity): PeaSecurityDraft {
  return {
    payeeId: security.payeeId,
    ticker: security.ticker,
    isin: security.isin ?? '',
  };
}

export function emptyPeaDraft(): PeaSecurityDraft {
  return { payeeId: '', ticker: '', isin: '' };
}

function draftToSecurity(draft: PeaSecurityDraft): PeaSecurity {
  return {
    payeeId: draft.payeeId,
    ticker: draft.ticker,
    isin: draft.isin.trim() === '' ? null : draft.isin,
  };
}

export type PeaSettingsDraft = {
  // Empty string = not configured.
  accountId: string;
  securities: PeaSecurityDraft[];
  quotesUrl: string;
};

export type PeaSettingsValidation = {
  errors: PeaConfigError[];
  // Error codes attached to a draft row index, for inline display.
  rowErrors: Record<number, PeaConfigError[]>;
};

// Validates the whole draft by round-tripping through the shared config
// parser: what validates here is exactly what will be stored.
export function validatePeaSettingsDraft(
  draft: PeaSettingsDraft,
): PeaSettingsValidation {
  const result = parsePeaConfig({
    accountId: draft.accountId,
    securities: serializePeaSecurities(draft.securities.map(draftToSecurity)),
    quotesUrl: draft.quotesUrl,
  });
  const errors = result.ok ? [] : result.errors;

  const rowErrors: Record<number, PeaConfigError[]> = {};
  for (const error of errors) {
    const index = rowIndexForError(error, draft.securities);
    if (index != null) {
      rowErrors[index] = [...(rowErrors[index] ?? []), error];
    }
  }
  return { errors, rowErrors };
}

function rowIndexForError(
  error: PeaConfigError,
  drafts: PeaSecurityDraft[],
): number | null {
  if (error.detail == null) {
    return null;
  }
  // Per-entry errors carry the entry index as detail; duplicate errors
  // carry the duplicated payee id or ticker, attached to the later row.
  if (/^\d+$/.test(error.detail)) {
    const index = Number(error.detail);
    return index < drafts.length ? index : null;
  }
  if (error.code === 'duplicate-payee') {
    const matches = drafts
      .map((draft, index) => (draft.payeeId === error.detail ? index : -1))
      .filter(index => index >= 0);
    return matches.length > 1 ? matches[matches.length - 1] : null;
  }
  if (error.code === 'duplicate-ticker') {
    const matches = drafts
      .map((draft, index) =>
        draft.ticker.trim().toUpperCase() === error.detail ? index : -1,
      )
      .filter(index => index >= 0);
    return matches.length > 1 ? matches[matches.length - 1] : null;
  }
  if (error.code === 'invalid-ticker' || error.code === 'invalid-isin') {
    const index = drafts.findIndex(
      draft =>
        draft.ticker.trim().toUpperCase() === error.detail ||
        draft.isin.trim().toUpperCase() === error.detail,
    );
    return index >= 0 ? index : null;
  }
  return null;
}

// Preference payload for saveSyncedPrefs. Callers must validate first:
// this assumes a valid draft and never writes an invalid mapping.
export function peaPrefsFromDraft(draft: PeaSettingsDraft): {
  'pea-account-id': string;
  'pea-securities': string;
  'pea-quotes-url': string;
} {
  return {
    'pea-account-id': draft.accountId.trim(),
    'pea-securities': serializePeaSecurities(
      draft.securities.map(draftToSecurity),
    ),
    'pea-quotes-url': draft.quotesUrl.trim(),
  };
}

export type PeaAccountWarning = 'on-budget' | 'closed' | null;

// The PEA account is expected off-budget; an on-budget account still
// works but earns a warning (validated convention, no blocking).
export function peaAccountWarning(
  account: AccountEntity | null | undefined,
): PeaAccountWarning {
  if (account == null) {
    return null;
  }
  if (account.closed) {
    return 'closed';
  }
  if (!account.offbudget) {
    return 'on-budget';
  }
  return null;
}
