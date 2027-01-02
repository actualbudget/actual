// Checks the functions the Android app gives the backend (BackendHost,
// BackendSQLite and backend-host.js), from inside the backend's own V8
// context. Evaluates to "ok", or to what failed. Run by BackendHostTest.
(() => {
  const host = globalThis.__actualNative;
  const { sqlite, fs, crypto } = host;
  const failures = [];

  function check(name, actual, expected) {
    const a = JSON.stringify(actual);
    const e = JSON.stringify(expected);
    if (a !== e) {
      failures.push(`${name}: got ${a}, expected ${e}`);
    }
  }
  function throws(name, fn) {
    try {
      fn();
      failures.push(`${name}: did not throw`);
    } catch {
      // Expected
    }
  }
  const hex = bytes => new Uint8Array(bytes).toHex();

  // ---- sqlite ----
  const db = sqlite.open(':memory:');
  sqlite.exec(db, 'CREATE TABLE t (a, b, c, d); CREATE TABLE u (x);');
  const text = 'tex\u0000t "q" \\ é 😀 \n\t\u2028';
  const insert = sqlite.prepare(db, 'INSERT INTO t VALUES (?, ?, ?, ?)');
  check('run changes', sqlite.run(insert, [1, 1.5, text, null]), 1);
  check(
    'run again',
    sqlite.run(insert, [-9007199254740000, 1e21, '', undefined]),
    1,
  );
  sqlite.finalize(insert);
  throws('finalized statement', () => sqlite.run(insert, []));

  const select = sqlite.prepare(
    db,
    'SELECT a, b, c, d, typeof(a) ta, typeof(b) tb FROM t ORDER BY rowid',
  );
  check('rows', sqlite.all(select, []), [
    { a: 1, b: 1.5, c: text, d: null, ta: 'integer', tb: 'real' },
    {
      a: -9007199254740000,
      b: 1e21,
      c: '',
      d: null,
      ta: 'integer',
      tb: 'real',
    },
  ]);
  check('rows again', sqlite.all(select, []).length, 2);
  sqlite.finalize(select);

  const one = (sql, params = []) => {
    const statement = sqlite.prepare(db, sql);
    try {
      return sqlite.all(statement, params);
    } finally {
      sqlite.finalize(statement);
    }
  };
  check('no rows', one('SELECT * FROM u'), []);
  const huge = one('SELECT 9e999 big, -9e999 small')[0];
  check(
    'infinity',
    [huge.big === Infinity, huge.small === -Infinity],
    [true, true],
  );
  const blob = one("SELECT x'00ff10' b, 7 n")[0];
  check('blob type', blob.b instanceof Uint8Array, true);
  check('blob bytes', Array.from(blob.b), [0, 255, 16]);
  check('beside a blob', blob.n, 7);
  check('where param', one('SELECT a FROM t WHERE c = ?', [text]), [{ a: 1 }]);
  throws('bad sql', () => sqlite.exec(db, 'SELEC 1'));
  throws('bad parameter', () => one('SELECT ?', [{ no: 1 }]));
  check('after an error', one('SELECT 1 v'), [{ v: 1 }]);

  sqlite.defineFunction(db, 'SHOUT', 1, value =>
    typeof value === 'string' ? value.toUpperCase() + '!' : value,
  );
  sqlite.defineFunction(db, 'PAIR', 2, (a, b) => a === b);
  sqlite.defineFunction(db, 'FAIL', 0, () => {
    throw new Error('on purpose');
  });
  check(
    'function',
    one("SELECT SHOUT('é\"x') s, SHOUT(NULL) n, SHOUT(2) i, SHOUT(2.5) f"),
    [{ s: 'É"X!', n: null, i: 2, f: 2.5 }],
  );
  check('function boolean', one('SELECT PAIR(1, 1) yes, PAIR(1, 2) no'), [
    { yes: 1, no: 0 },
  ]);
  throws('function error', () => one('SELECT FAIL()'));
  check('function per row', one('SELECT SHOUT(c) s FROM t ORDER BY rowid')[1], {
    s: '!',
  });

  const copy = sqlite.openBytes(new Uint8Array(sqlite.serialize(db)));
  const copied = sqlite.prepare(copy, 'SELECT count(*) n FROM t');
  check('serialize and openBytes', sqlite.all(copied, []), [{ n: 2 }]);
  sqlite.finalize(copied);
  sqlite.close(copy);
  sqlite.close(db);
  throws('closed database', () => sqlite.exec(db, 'SELECT 1'));

  // ---- text and bytes ----
  check('encodeText', hex(host.encodeText('é😀')), 'c3a9f09f9880');
  check('encodeText type', host.encodeText('a') instanceof ArrayBuffer, true);
  // Only the part of the buffer the array shows
  const padded = new Uint8Array([0x41, 0xc3, 0xa9, 0x42]);
  check(
    'decodeText of a part',
    host.decodeText(padded.subarray(1, 3), 'utf-8', false),
    'é',
  );
  check(
    'decodeText latin1',
    host.decodeText(new Uint8Array([0xe9, 0x80]), 'latin1', false),
    'é€',
  );
  check(
    'decodeText bom',
    host.decodeText(new Uint8Array([0xef, 0xbb, 0xbf, 0x41]), 'utf8', false),
    'A',
  );
  check(
    'decodeText malformed',
    host.decodeText(new Uint8Array([0x41, 0xff]), 'utf-8', false),
    'A\ufffd',
  );
  throws('decodeText fatal', () =>
    host.decodeText(new Uint8Array([0xff]), 'utf-8', true),
  );
  throws('decodeText unknown', () =>
    host.decodeText(new Uint8Array([0x41]), 'no-such-encoding', false),
  );
  check('randomBytes', host.randomBytes(16).byteLength, 16);
  check('now', typeof host.now(), 'number');

  // ---- crypto ----
  const ascii = value => new Uint8Array(host.encodeText(value));
  check(
    'pbkdf2',
    hex(crypto.pbkdf2Sha512(ascii('password'), ascii('salt'), 2, 64)),
    'e1d9c16aa681708a45f5c7c4e215ceb66e011a2e9f0040713f18aefdb866d53c' +
      'f76cab2868a39b9f7840edce4fef5a82be67335c77a6068e04112754f27ccf4e',
  );
  check(
    'pbkdf2 length',
    crypto.pbkdf2Sha512(ascii('p'), ascii('s'), 1, 100).byteLength,
    100,
  );
  const key = new Uint8Array(32).fill(7);
  const iv = new Uint8Array(12).fill(9);
  const sealed = new Uint8Array(
    crypto.aesGcmEncrypt(key, iv, ascii('secret text')),
  );
  check('aes length', sealed.length, 'secret text'.length + 16);
  check(
    'aes round trip',
    host.decodeText(
      new Uint8Array(crypto.aesGcmDecrypt(key, iv, sealed)),
      'utf-8',
      true,
    ),
    'secret text',
  );
  sealed[0] ^= 1;
  throws('aes tampered', () => crypto.aesGcmDecrypt(key, iv, sealed));

  // ---- files ----
  const dir = `${host.dataDir}/host-test`;
  fs.mkdir(`${dir}/inner`);
  fs.write(`${dir}/a.txt`, 'héllo');
  fs.write(`${dir}/a.txt`, 'héllo again');
  fs.write(`${dir}/b.bin`, new Uint8Array([1, 2, 3, 4]).subarray(1, 3));
  check('readText', fs.readText(`${dir}/a.txt`), 'héllo again');
  check('readBytes', hex(fs.readBytes(`${dir}/b.bin`)), '0203');
  check('listDir', fs.listDir(dir).sort(), ['a.txt', 'b.bin', 'inner']);
  check(
    'isDirectory',
    [fs.isDirectory(`${dir}/inner`), fs.isDirectory(`${dir}/a.txt`)],
    [true, false],
  );
  fs.copy(`${dir}/a.txt`, `${dir}/b.bin`);
  check('copy over', fs.readText(`${dir}/b.bin`), 'héllo again');
  check('modifiedTime', fs.modifiedTime(`${dir}/a.txt`) > 1e12, true);
  throws('remove a full folder', () => fs.remove(dir));
  fs.remove(`${dir}/a.txt`);
  fs.remove(`${dir}/b.bin`);
  fs.remove(`${dir}/inner`);
  fs.remove(dir);
  check('removed', fs.exists(dir), false);
  throws('read a missing file', () => fs.readText(`${dir}/a.txt`));
  // The web build's data files, which are inside the APK
  check(
    'bundled file',
    fs.exists(`${host.resourceDir}/default-db.sqlite`),
    true,
  );
  check(
    'bundled missing',
    fs.exists(`${host.resourceDir}/no-such-file`),
    false,
  );
  check(
    'bundled folder',
    fs.isDirectory(`${host.resourceDir}/migrations`),
    true,
  );
  check(
    'bundled list',
    fs.listDir(`${host.resourceDir}/migrations`).length > 10,
    true,
  );
  check(
    'bundled bytes',
    hex(fs.readBytes(`${host.resourceDir}/default-db.sqlite`)).slice(0, 12),
    '53514c697465',
  );

  return failures.length ? failures.join('\n') : 'ok';
})();
