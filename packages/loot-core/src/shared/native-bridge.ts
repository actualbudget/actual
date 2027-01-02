// Messages between the client in the web view and the backend running
// natively in a mobile app travel as JSON text, which cannot carry bytes
// the way a worker's `postMessage` does. Bytes are sent as base64 under a
// marker key and turned back into a Uint8Array on the other side.
//
// Not carried over: `undefined` in arrays, NaN and Infinity (all become
// null), and Dates (become ISO strings), as with any JSON.

// What the page says to a backend that outlives it: a page is (again)
// listening. The backend answers with where it stands.
export const CLIENT_ATTACH = '__client-attach';

const BYTES_KEY = '$actualBytes';
const CHUNK = 0x8000;

export function isBytes(
  value: unknown,
): value is ArrayBuffer | ArrayBufferView {
  return value instanceof ArrayBuffer || ArrayBuffer.isView(value);
}

export function asBytes(value: ArrayBuffer | ArrayBufferView): Uint8Array {
  return value instanceof ArrayBuffer
    ? new Uint8Array(value)
    : new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
}

export function bytesToBase64(value: ArrayBuffer | ArrayBufferView): string {
  const bytes = asBytes(value);
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + CHUNK));
  }
  return btoa(binary);
}

function fromBase64(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

// Bytes only ever travel near the top of a message (a file being handed
// over, an export coming back) and never inside a list, so a shallow look
// that skips arrays decides whether the slower walk over every value is
// needed. Query results, which are long arrays of rows, never pay for it.
function hasBytes(value: unknown, depth: number): boolean {
  if (isBytes(value)) {
    return true;
  }
  if (
    depth === 0 ||
    value === null ||
    typeof value !== 'object' ||
    Array.isArray(value)
  ) {
    return false;
  }
  return Object.values(value).some(child => hasBytes(child, depth - 1));
}

const BYTES_SEARCH_DEPTH = 3;

export function encodeBridgeMessage(message: unknown): string {
  if (!hasBytes(message, BYTES_SEARCH_DEPTH)) {
    return JSON.stringify(message);
  }
  return JSON.stringify(message, function (key, value) {
    // Read from the holder: a Buffer has already been through its own
    // `toJSON` by the time it arrives as `value`
    const raw: unknown = (this as Record<string, unknown>)[key];
    return isBytes(raw) ? { [BYTES_KEY]: bytesToBase64(raw) } : value;
  });
}

export function decodeBridgeMessage(json: string): unknown {
  if (!json.includes(BYTES_KEY)) {
    return JSON.parse(json);
  }
  return JSON.parse(json, (_key, value) =>
    value !== null &&
    typeof value === 'object' &&
    typeof value[BYTES_KEY] === 'string'
      ? fromBase64(value[BYTES_KEY])
      : value,
  );
}
