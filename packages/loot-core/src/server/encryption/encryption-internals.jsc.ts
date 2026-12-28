import { getNativeHost } from '#platform/server/jsc/native';

// Encryption for the backend running in JavaScriptCore inside the iOS app.
// A bare JavaScriptCore context has no Web Crypto, so the native host does
// the work with the system's crypto. Keys are raw bytes, as in the desktop
// app.

const ENCRYPTION_ALGORITHM = 'aes-256-gcm';
const AUTH_TAG_LENGTH = 16;

type MasterKey = {
  getId(): string;
  getValue(): { raw: Uint8Array };
};

type EncryptionMeta = {
  keyId: string;
  algorithm: string;
  iv: string;
  authTag: string;
};

export function randomBytes(n: number): Buffer {
  return Buffer.from(getNativeHost().randomBytes(n));
}

export async function encrypt(masterKey: MasterKey, value: Uint8Array) {
  const iv = randomBytes(12);
  const encrypted = Buffer.from(
    getNativeHost().crypto.aesGcmEncrypt(masterKey.getValue().raw, iv, value),
  );

  return {
    value: encrypted.subarray(0, -AUTH_TAG_LENGTH),
    meta: {
      keyId: masterKey.getId(),
      algorithm: ENCRYPTION_ALGORITHM,
      iv: iv.toString('base64'),
      authTag: encrypted.subarray(-AUTH_TAG_LENGTH).toString('base64'),
    },
  };
}

export async function decrypt(
  masterKey: MasterKey,
  encrypted: Uint8Array,
  meta: EncryptionMeta,
): Promise<Buffer> {
  if (meta.algorithm !== ENCRYPTION_ALGORITHM) {
    throw new Error('unsupported crypto algorithm: ' + meta.algorithm);
  }
  return Buffer.from(
    getNativeHost().crypto.aesGcmDecrypt(
      masterKey.getValue().raw,
      Buffer.from(meta.iv, 'base64'),
      Buffer.concat([encrypted, Buffer.from(meta.authTag, 'base64')]),
    ),
  );
}

export async function createKey({
  secret,
  salt,
  iterations,
}: {
  secret: string;
  salt: string;
  iterations: number;
}) {
  const raw = Buffer.from(
    getNativeHost().crypto.pbkdf2Sha512(
      Buffer.from(secret),
      Buffer.from(salt),
      iterations,
      32,
    ),
  );
  return { raw, base64: raw.toString('base64') };
}

export async function importKey(str: string) {
  return { raw: Buffer.from(str, 'base64'), base64: str };
}
