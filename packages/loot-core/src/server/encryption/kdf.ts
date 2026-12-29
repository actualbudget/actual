export type KeyDerivation = {
  algorithm: 'pbkdf2-sha512';
  iterations: number;
};

// Keys created before the derivation settings were stored with the key. Their
// stored metadata has no `kdf` entry.
export const LEGACY_KEY_DERIVATION: KeyDerivation = {
  algorithm: 'pbkdf2-sha512',
  iterations: 10000,
};

// https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#pbkdf2
export const DEFAULT_KEY_DERIVATION: KeyDerivation = {
  algorithm: 'pbkdf2-sha512',
  iterations: 220000,
};

// The settings come from the server, so bound them: never derive a key weaker
// than the legacy one, and never let a bad value hang the app.
const MAX_ITERATIONS = 10_000_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/**
 * Reads the key derivation settings stored alongside a key. Returns `null`
 * when this version of Actual cannot derive a key with them.
 */
export function parseKeyDerivation(value: unknown): KeyDerivation | null {
  if (value == null) {
    return LEGACY_KEY_DERIVATION;
  }

  if (!isRecord(value) || value.algorithm !== 'pbkdf2-sha512') {
    return null;
  }

  const { iterations } = value;
  if (
    typeof iterations !== 'number' ||
    !Number.isInteger(iterations) ||
    iterations < LEGACY_KEY_DERIVATION.iterations ||
    iterations > MAX_ITERATIONS
  ) {
    return null;
  }

  return { algorithm: 'pbkdf2-sha512', iterations };
}

// An unsupported key (`null`) is not outdated: generating a new key with this
// version would not improve on it.
export function isOutdatedKeyDerivation(kdf: KeyDerivation | null) {
  return kdf != null && kdf.iterations < DEFAULT_KEY_DERIVATION.iterations;
}
