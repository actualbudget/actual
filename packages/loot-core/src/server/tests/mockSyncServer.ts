import {
  create,
  fromBinary,
  makeClock,
  merkle,
  MessageEnvelopeSchema,
  MessageSchema,
  SyncRequestSchema,
  SyncResponseSchema,
  Timestamp,
  toBinary,
} from '@actual-app/crdt';
import type { Clock } from '@actual-app/crdt';

import type { Message } from '#server/sync';

import { basic as defaultMockData } from './mockData.json';

type MockData = typeof defaultMockData;

// Method syntax keeps the parameter bivariant, so each handler can declare the
// body it expects: binary for /sync/sync, JSON for the rest.
type MockHandler = { handle(data: unknown): unknown }['handle'];

const handlers: Record<string, MockHandler> = {};
let currentMockData = defaultMockData;
let currentClock = makeClock(new Timestamp(0, 0, '0000000000000000'));
let currentMessages: {
  timestamp: string;
  is_encrypted: boolean;
  content: Uint8Array;
}[] = [];

// Ugh, this is duplicated...
function deserializeValue(value: string): string | number | null {
  const type = value[0];
  switch (type) {
    case '0':
      return null;
    case 'N':
      return parseFloat(value.slice(2));
    case 'S':
      return value.slice(2);
    default:
  }

  throw new Error('Invalid type key for value: ' + value);
}

export function parseTimestamp(timestamp: string): Timestamp {
  const parsed = Timestamp.parse(timestamp);
  if (parsed === null) {
    throw new Timestamp.InvalidError(timestamp);
  }
  return parsed;
}

handlers['/'] = () => {
  return 'development';
};

handlers['/sync/sync'] = async (data: Uint8Array): Promise<Uint8Array> => {
  const requestPb = fromBinary(SyncRequestSchema, data);

  const newMessages = currentMessages.filter(
    msg => msg.timestamp > requestPb.since,
  );

  requestPb.messages.forEach(msg => {
    if (!currentMessages.find(m => m.timestamp === msg.timestamp)) {
      currentMessages.push({
        timestamp: msg.timestamp,
        is_encrypted: msg.isEncrypted,
        content: msg.content,
      });

      currentClock.merkle = merkle.insert(
        currentClock.merkle,
        parseTimestamp(msg.timestamp),
      );
    }
  });

  currentClock.merkle = merkle.prune(currentClock.merkle);

  const responsePb = create(SyncResponseSchema, {
    merkle: JSON.stringify(currentClock.merkle),
    messages: newMessages.map(msg =>
      create(MessageEnvelopeSchema, {
        timestamp: msg.timestamp,
        isEncrypted: msg.is_encrypted,
        content: msg.content,
      }),
    ),
  });

  return toBinary(SyncResponseSchema, responsePb);
};

handlers['/gocardless/accounts'] = () => {
  // Ignore the parameters and just return the accounts.
  return { accounts: currentMockData.accounts };
};

export const filterMockData = (func: (data: MockData) => MockData) => {
  const copied: MockData = JSON.parse(JSON.stringify(defaultMockData));
  currentMockData = func(copied);
};

export const reset = () => {
  currentMockData = defaultMockData;
  currentClock = makeClock(new Timestamp(0, 0, '0000000000000000'));
  currentMessages = [];
};

export const getClock = (): Clock => {
  return currentClock;
};

export const getMessages = (): Message[] => {
  return currentMessages.map(msg => {
    const { timestamp, content } = msg;
    const fields = fromBinary(MessageSchema, content);

    return {
      timestamp: parseTimestamp(timestamp),
      dataset: fields.dataset,
      row: fields.row,
      column: fields.column,
      value: deserializeValue(fields.value),
    };
  });
};

export const handleRequest = (url: string, data: unknown) => {
  url = url.replace(/http(s)?:\/\/[^/]*/, '');
  if (!handlers[url]) {
    throw new Error('No url handler for ' + url);
  }
  return Promise.resolve(handlers[url](data));
};

export { handlers, handleRequest as handleRequestBinary };
