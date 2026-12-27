const ENCRYPTION_ALGORITHM = 'aes-256-gcm';

// A key in the form the platform's crypto API takes (`raw`: a CryptoKey in
// the browser, a Buffer on Electron and in the API) and as it is stored
// (`base64`).
export type KeyValue = {
  raw: CryptoKey | Buffer;
  base64: string;
};

// The parts of an encryption key (`Key` in `index.ts`) used here.
export type MasterKey = {
  getId(): string;
  getValue(): KeyValue;
};

// Everything besides the key that is needed to decrypt a value. `iv` and
// `authTag` are base64.
export type EncryptionMeta = {
  keyId: string;
  algorithm: string;
  iv: string;
  authTag: string;
};

function browserAlgorithmName(name: string) {
  switch (name) {
    case 'aes-256-gcm':
      return 'AES-GCM';
    default:
      throw new Error('unsupported crypto algorithm: ' + name);
  }
}

function getCryptoKey(masterKey: MasterKey) {
  const { raw } = masterKey.getValue();
  if (Buffer.isBuffer(raw)) {
    throw new Error('Expected a CryptoKey, got a Buffer');
  }
  return raw;
}

export function randomBytes(n: number) {
  return Buffer.from(crypto.getRandomValues(new Uint8Array(n)));
}

export async function encrypt(
  masterKey: MasterKey,
  value: Uint8Array<ArrayBuffer>,
): Promise<{ value: Buffer<ArrayBuffer>; meta: EncryptionMeta }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));

  const encryptedArrayBuffer = await crypto.subtle.encrypt(
    {
      name: browserAlgorithmName(ENCRYPTION_ALGORITHM),
      iv,
      tagLength: 128,
    },
    getCryptoKey(masterKey),
    value,
  );

  const encrypted = Buffer.from(encryptedArrayBuffer);

  // Strip the auth tag off the end
  const authTag = encrypted.slice(-16);
  const strippedEncrypted = encrypted.slice(0, -16);

  return {
    value: strippedEncrypted,
    meta: {
      keyId: masterKey.getId(),
      algorithm: ENCRYPTION_ALGORITHM,
      iv: Buffer.from(iv).toString('base64'),
      authTag: authTag.toString('base64'),
    },
  };
}

export async function decrypt(
  masterKey: MasterKey,
  encrypted: Buffer,
  meta: Omit<EncryptionMeta, 'keyId'>,
): Promise<Buffer<ArrayBuffer>> {
  const { algorithm, iv, authTag } = meta;

  const decrypted = await crypto.subtle.decrypt(
    {
      name: browserAlgorithmName(algorithm),
      iv: Buffer.from(iv, 'base64'),
      tagLength: 128,
    },
    getCryptoKey(masterKey),
    Buffer.concat([encrypted, Buffer.from(authTag, 'base64')]),
  );

  return Buffer.from(decrypted);
}

export async function createKey({
  secret,
  salt,
  iterations,
}: {
  secret: string;
  salt: string;
  iterations: number;
}): Promise<KeyValue> {
  const passwordBuffer = Buffer.from(secret);
  const saltBuffer = Buffer.from(salt);

  const passwordKey = await crypto.subtle.importKey(
    'raw',
    passwordBuffer,
    { name: 'PBKDF2' },
    false,
    ['deriveBits', 'deriveKey'],
  );

  const derivedKey = await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      hash: 'SHA-512',
      salt: saltBuffer,
      iterations,
    },
    passwordKey,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt'],
  );

  const exported = await crypto.subtle.exportKey('raw', derivedKey);

  return {
    raw: derivedKey,
    base64: Buffer.from(exported).toString('base64'),
  };
}

export async function importKey(str: string): Promise<KeyValue> {
  const key = await crypto.subtle.importKey(
    'raw',
    Buffer.from(str, 'base64'),
    { name: 'AES-GCM' },
    false,
    ['encrypt', 'decrypt'],
  );

  return {
    raw: key,
    base64: str,
  };
}
