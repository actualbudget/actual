import { getClock, merkle, Timestamp } from '@actual-app/crdt';
import fc from 'fast-check';
import type { Arbitrary } from 'fast-check';

import * as db from '#server/db';
import * as prefs from '#server/prefs';
import * as sheet from '#server/sheet';
import * as mockSyncServer from '#server/tests/mockSyncServer';

import * as encoder from './encoder';
import { serializeValue } from './serialization';
import { isError } from './utils';

import * as sync from './index';
import type { Message } from './index';

const uuidGenerator = fc
  .integer({ min: 97, max: 122 })
  .map(x => String.fromCharCode(x));

beforeEach(() => {
  sync.setSyncingMode('enabled');
  mockSyncServer.reset();
  global.restoreDateNow();
});

afterEach(() => {
  sync.setSyncingMode('disabled');
  global.resetTime();
});

const schema: Record<string, Record<string, string>> = {
  spreadsheet_cells: {
    expr: 'text',
  },
  accounts: {
    account_id: 'text',
    name: 'text',
    balance_current: 'integer',
    balance_available: 'integer',
    balance_limit: 'integer',
    mask: 'text',
    official_name: 'text',
    type: 'text',
    subtype: 'text',
    bank: 'text',
    offbudget: 'integer',
    closed: 'integer',
    tombstone: 'integer',
  },
  transactions: {
    isParent: 'integer',
    isChild: 'integer',
    acct: 'text',
    category: 'text',
    amount: 'integer',
    description: 'text',
    notes: 'text',
    date: 'integer',
    financial_id: 'text',
    type: 'text',
    location: 'text',
    error: 'text',
    imported_description: 'text',
    starting_balance_flag: 'integer',
    transferred_id: 'text',
    sort_order: 'real',
    tombstone: 'integer',
  },
  categories: {
    name: 'text',
    is_income: 'integer',
    cat_group: 'text',
    sort_order: 'real',
    tombstone: 'integer',
  },
  category_groups: {
    name: 'text',
    is_income: 'integer',
    sort_order: 'real',
    tombstone: 'integer',
  },
  category_mapping: { transferId: 'text' },
  payees: {
    name: 'text',
    transfer_acct: 'text',
    category: 'text',
    tombstone: 'integer',
  },
  payee_mapping: { targetId: 'text' },
};

// The base time is 2019-08-09T18:14:31.903Z
const baseTime = 1565374471903;
const clientId1 = '80dd7da215247293';
const clientId2 = '90xU1sd5124329ac';

// oxlint-disable-next-line typescript/no-explicit-any
function makeGen<T extends Arbitrary<any>>({
  table,
  row,
  field,
  value,
}: {
  table: string;
  row?: Arbitrary<string>;
  field: string;
  value: T;
}) {
  return fc.record({
    dataset: fc.constant(table),
    row: row || uuidGenerator,
    column: fc.constant(field),
    value,
    timestamp: fc
      .tuple(
        fc.integer({ min: 1000, max: 10000 }),
        fc.constantFrom(clientId1, clientId2),
      )
      .map(([x, clientId]) => new Timestamp(baseTime + x, 0, clientId)),
  });
}

const generators: ReturnType<typeof makeGen>[] = [];
Object.keys(schema).forEach(table => {
  Object.keys(schema[table]).reduce((obj, field) => {
    if (table === 'spreadsheet_cells' && field === 'expr') {
      generators.push(
        makeGen({
          table,
          row: fc.string({ minLength: 1 }).map(x => 'sheet!' + x),
          field: 'expr',
          value: fc.constant(JSON.stringify('fooooo')),
        }),
      );
      return obj;
    }

    const type = schema[table][field];
    switch (type) {
      case 'text':
        generators.push(
          makeGen({ table, field, value: fc.string({ minLength: 1 }) }),
        );
        break;

      case 'integer':
        if (field === 'amount') {
          generators.push(
            makeGen({ table, field, value: fc.integer({ min: 0, max: 255 }) }),
          );
        } else {
          generators.push(
            makeGen({ table, field, value: fc.constantFrom(0, 1) }),
          );
        }
        break;

      case 'real':
        generators.push(
          makeGen({
            table,
            field,
            value: fc.integer({ min: 0, max: 0xffffffff }),
          }),
        );
        break;

      default:
        throw new Error('Unknown type: ' + type);
    }
    return obj;
  }, {});
});

function shuffle<T>(arr: T[]): T[] {
  const src = [...arr];
  const shuffled = new Array<T>(src.length);
  let item: T | undefined;
  while ((item = src.pop())) {
    const idx = Math.floor(Math.random() * shuffled.length);
    if (shuffled[idx]) {
      src.push(item);
    } else {
      shuffled[idx] = item;
    }
  }
  return shuffled;
}

function divide<T>(arr: T[]): T[][] {
  const res: T[][] = [];
  for (let i = 0; i < arr.length; i += 10) {
    res.push(arr.slice(i, i + 10));
  }
  return res;
}

async function run(msgs: Message[]) {
  mockSyncServer.reset();

  // Do some post-processing of the data
  const knownTimestamps = new Set<string>();
  const res = msgs.reduce<{
    firstMessages: Message[];
    secondMessages: Message[];
  }>(
    (acc, msg) => {
      // Filter out duplicate timestamps
      const ts = msg.timestamp.toString();
      if (knownTimestamps.has(ts)) {
        return acc;
      }
      knownTimestamps.add(ts);

      if (msg.timestamp.node() === clientId1) {
        acc.firstMessages.push(msg);
      } else if (msg.timestamp.node() === clientId2) {
        acc.secondMessages.push(msg);
      } else {
        throw new Error('unknown client');
      }

      return acc;
    },
    { firstMessages: [], secondMessages: [] },
  );

  void prefs.loadPrefs();
  void prefs.savePrefs({
    cloudFileId: 'file',
    groupId: 'group',
    lastSyncedTimestamp: new Timestamp(
      Date.now(),
      0,
      '0000000000000000',
    ).toString(),
  });

  await global.emptyDatabase()();
  await sheet.loadSpreadsheet(db, vi.fn());

  // The test: split up the messages into chunks and in parallel send
  // them all through `sendMessages`. Then add some messages to the
  // server from another client, wait for all the `sendMessages` to
  // complete, then do another `fullSync`, and finally check the
  // merkle tree to see if there are any differences.
  const chunks = divide(res.firstMessages);

  const client1Sync = Promise.all(
    chunks.slice(0, -1).map(slice => sync.receiveMessages(slice)),
  );
  await client1Sync;

  await mockSyncServer.handlers['/sync/sync'](
    await encoder.encode(
      'group',
      clientId2,
      Timestamp.zero,
      res.secondMessages.map(x => ({
        ...x,
        value: serializeValue(x.value),
      })),
    ),
  );

  const syncPromise = sync.fullSync();

  // Add in some more messages while the sync is running, this makes
  // sure that the loop works
  const lastReceive = sync.receiveMessages(chunks[chunks.length - 1]);

  mockSyncServer.handlers['/sync/sync'](
    await encoder.encode(
      'group',
      clientId2,
      Timestamp.zero,
      res.secondMessages.map(x => ({
        ...x,
        value: serializeValue(x.value),
      })),
    ),
  );

  const result = await syncPromise;
  if (isError(result)) {
    console.log(result.error);
    throw new Error('Full sync failed', { cause: result.error });
  }

  const serverMerkle = mockSyncServer.getClock().merkle;

  // Double-check that the data is in sync
  let diff = merkle.diff(serverMerkle, getClock().merkle);
  if (diff !== null) {
    return false;
  }

  // Make sure that last batch of messages is applied
  await lastReceive;

  // The full sync should have looped completely until it was fully in
  // sync, including the messages we sent while it was syncing. Make
  // sure it properly finished by compared the previous merkle trie on
  // the server.
  diff = merkle.diff(serverMerkle, getClock().merkle);
  if (diff !== null) {
    return false;
  }

  return true;
}

describe('sync property test', () => {
  it.skip('should always sync clients into the same state', async () => {
    // fast-check reports (and shrinks) the failing messages itself.
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.oneof(...generators), { minLength: 100, maxLength: 100 }),
        async msgs => {
          if ((await run(msgs)) === false) {
            return false;
          }

          for (let i = 0; i < 10; i++) {
            if ((await run(shuffle(msgs))) === false) {
              return false;
            }
          }

          return true;
        },
      ),
      { numRuns: 100 },
    );
  }, 50000);

  it.skip('should run a counterexample that needs to be fixed', async () => {
    function convert(
      data: (Omit<Message, 'timestamp'> & { timestamp: string })[],
    ): Message[] {
      return data.map(x => ({
        ...x,
        timestamp: mockSyncServer.parseTimestamp(x.timestamp),
      }));
    }

    // Copy and paste a counterexample that the property test finds
    // here. That way you can work on it separately and figure out
    // what's wrong.
    const msgs = convert([
      {
        dataset: 'accounts',
        row: 't',
        column: 'balance_limit',
        value: 0,
        timestamp: '2019-08-09T18:14:34.545Z-0000-90xU1sd5124329ac',
      },
      // ...
    ]);

    const res = await run(msgs);
    expect(res).toBe(true);
  });
});
