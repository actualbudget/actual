import { merkle, Timestamp } from '@actual-app/crdt';

import * as db from '#server/db';

import { rebuildMerkleHash } from './repair';

beforeEach(() => global.emptyDatabase()());

function insertMessage(timestamp: string) {
  db.runQuery(
    'INSERT INTO messages_crdt (timestamp, dataset, row, column, value) VALUES (?, ?, ?, ?, ?)',
    [timestamp, 'transactions', 'id1', 'amount', 'N:100'],
  );
}

describe('rebuildMerkleHash', () => {
  it('builds the merkle trie from the stored messages', () => {
    const timestamp = new Timestamp(
      Date.UTC(2024, 0, 1),
      0,
      '0123456789abcdef',
    );
    insertMessage(timestamp.toString());

    const rebuilt = rebuildMerkleHash();

    expect(rebuilt.numMessages).toBe(1);
    expect(rebuilt.trie).toEqual(merkle.insert(merkle.emptyTrie(), timestamp));
  });

  it('throws when a stored message has an invalid timestamp', () => {
    insertMessage('not-a-timestamp');

    expect(() => rebuildMerkleHash()).toThrow(Timestamp.InvalidError);
  });
});
