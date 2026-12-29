import { closeDatabase, finalizeStatement, prepare } from './index.jsc';
import type { Database } from './index.jsc';

describe('native sqlite', () => {
  it("finalizes a database's statements when it closes", () => {
    const calls: string[] = [];
    let nextStatement = 10;
    vi.stubGlobal('__actualNative', {
      sqlite: {
        prepare: () => nextStatement++,
        finalize: (statement: number) => calls.push(`finalize ${statement}`),
        close: (db: number) => calls.push(`close ${db}`),
      },
    });
    const first = 1 as unknown as Database;
    const second = 2 as unknown as Database;

    prepare(first, 'SELECT 1');
    finalizeStatement(prepare(first, 'SELECT 2'));
    prepare(second, 'SELECT 3');
    prepare(first, 'SELECT 4');
    calls.length = 0;

    closeDatabase(first);
    expect(calls).toEqual(['finalize 10', 'finalize 13', 'close 1']);

    closeDatabase(second);
    expect(calls.slice(3)).toEqual(['finalize 12', 'close 2']);
  });
});
