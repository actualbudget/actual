import {
  create,
  EncryptedDataSchema,
  MessageEnvelopeSchema,
  MessageSchema,
  SyncResponseSchema,
  Timestamp,
  toBinary,
} from '@actual-app/crdt';

import * as prefs from '#server/prefs';

import { decode } from './encoder';

function encodeResponse(timestamp: string, { isEncrypted = false } = {}) {
  const message = toBinary(
    MessageSchema,
    create(MessageSchema, {
      dataset: 'transactions',
      row: 'row-1',
      column: 'amount',
      value: 'N:100',
    }),
  );

  const content = isEncrypted
    ? toBinary(
        EncryptedDataSchema,
        create(EncryptedDataSchema, {
          data: message,
          iv: new Uint8Array(12),
          authTag: new Uint8Array(16),
        }),
      )
    : message;

  return toBinary(
    SyncResponseSchema,
    create(SyncResponseSchema, {
      merkle: JSON.stringify({ hash: 0 }),
      messages: [
        create(MessageEnvelopeSchema, { timestamp, content, isEncrypted }),
      ],
    }),
  );
}

beforeEach(async () => {
  await prefs.loadPrefs();
});

describe('sync encoder', () => {
  it('decodes the messages of a sync response', async () => {
    const timestamp = '2018-11-13T13:00:00.000Z-0000-0123456789ABCDEF';

    const { messages, merkle } = await decode(encodeResponse(timestamp));

    expect(merkle).toEqual({ hash: 0 });
    expect(messages).toHaveLength(1);
    expect(messages[0].timestamp.toString()).toBe(timestamp);
    expect(messages[0]).toMatchObject({
      dataset: 'transactions',
      row: 'row-1',
      column: 'amount',
      value: 'N:100',
    });
  });

  it('rejects a message whose timestamp cannot be parsed', async () => {
    await expect(decode(encodeResponse('not-a-timestamp'))).rejects.toThrow(
      Timestamp.InvalidError,
    );
  });

  it('reports a missing key before checking the timestamp', async () => {
    await prefs.savePrefs({ encryptKeyId: 'unknown-key' }, { avoidSync: true });

    await expect(
      decode(encodeResponse('not-a-timestamp', { isEncrypted: true })),
    ).rejects.toMatchObject({
      reason: 'decrypt-failure',
      meta: { isMissingKey: true },
    });
  });
});
