import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runSqlCipherFileFixture, runNativeSqlCipherFileFixture, SQLCIPHER_FIXTURE_NAME } from '../native/sqlcipher-file-fixture';

type Scenario = { unsupported?: boolean; occupied?: boolean; badPath?: boolean; plaintext?: boolean; readWrong?: boolean; readMissing?: boolean; wrongIo?: boolean; closeFailure?: boolean; modify?: boolean; missingFile?: boolean; wrongOpenPath?: boolean; badFinal?: boolean };
const dir = '/synthetic/tk-money-cipher-fixture-v1';
const marker = 'tk-money-cipher-synthetic-marker-v1';

function fixture(scenario: Scenario = {}) {
  const calls: string[] = [];
  let bytes: Uint8Array | null = scenario.occupied ? new Uint8Array(32) : null;
  let count = 0;
  let closes = 0;
  const deps = {
    capability: async () => {
      calls.push('capability');
      return scenario.unsupported ? { status: 'unavailable' as const } : { status: 'available' as const, version: '4.17.0' };
    },
    reserveFresh: async () => {
      calls.push('reserve');
      return {
        directory: scenario.badPath ? '/real/accounts' : dir,
        readBytes: async (maximum: number) => {
          assert.equal(maximum, 1024 * 1024);
          return bytes;
        },
      };
    },
    open: async (name: typeof SQLCIPHER_FIXTURE_NAME, options: {useNewConnection: true; enableChangeListener: false}, directory: string) => {
      assert.equal(name, SQLCIPHER_FIXTURE_NAME);
      assert.deepEqual(options, { useNewConnection: true, enableChangeListener: false });
      assert.equal(directory, dir);
      const current = ++count;
      calls.push('open:' + current);
      let key: 'none' | 'good' | 'wrong' = 'none';
      return {
        databasePath: scenario.wrongOpenPath ? '/different.db' : dir + '/' + name,
        async execAsync(sql: string) {
          if (sql === "PRAGMA key = 'tk-money-public-fixture-v1'") key = 'good';
          else if (sql === "PRAGMA key = 'tk-money-public-wrong-v1'") key = 'wrong';
          else {
            assert.equal(current, 1);
            assert.equal(key, 'good');
            assert.match(sql, /^BEGIN; CREATE TABLE cipher_fixture/);
            calls.push('write');
            bytes = scenario.plaintext ? Uint8Array.from(Buffer.from('SQLite format 3\0' + marker)) : new Uint8Array(4096).fill(171);
          }
        },
        async getFirstAsync<T>(sql: string, params: unknown[]): Promise<T | null> {
          assert.deepEqual(params, []);
          calls.push('read:' + current + ':' + key);
          if (current === 1 && sql === 'SELECT count(*) AS n FROM sqlite_schema') return { n: 0 } as T;
          if (sql === 'SELECT count(*) FROM sqlite_schema') {
            if (scenario.wrongIo && key === 'wrong') throw new Error('disk IO error');
            if ((scenario.readWrong && key === 'wrong') || (scenario.readMissing && key === 'none')) return { n: 1 } as T;
            if (scenario.modify && bytes) bytes[31] = 99;
            if (scenario.missingFile && key === 'wrong') bytes = null;
            throw Object.assign(new Error('file is not a database'), { code: 'SQLITE_NOTADB' });
          }
          assert.equal(sql, 'SELECT count(*) AS n, min(marker) AS marker FROM cipher_fixture');
          assert.equal(key, 'good');
          return { n: 1, marker: scenario.badFinal && current === 5 ? 'changed' : marker } as T;
        },
        async closeAsync() {
          closes++;
          if (scenario.closeFailure && current === 3) throw new Error('close failed');
        },
      };
    },
  };
  return { deps, calls, counts: () => [count, closes], bytes: () => bytes };
}

test('cipher fixture checks correct, wrong and absent key, final marker and unchanged file', async () => {
  const f = fixture();
  assert.deepEqual(await runSqlCipherFileFixture(f.deps), { status: 'pass' });
  assert.deepEqual(f.counts(), [5, 5]);
  assert.equal(f.calls.filter(c => c === 'write').length, 1);
  assert.ok(f.calls.includes('read:3:wrong') && f.calls.includes('read:4:none') && f.calls.includes('read:5:good'));
});

test('unsupported capability never reserves or opens any file', async () => {
  const f = fixture({ unsupported: true });
  assert.deepEqual(await runSqlCipherFileFixture(f.deps), { status: 'blocked', stage: 'capability' });
  assert.deepEqual(f.calls, ['capability']);
});

test('occupied or unexpected directory never opens a database', async () => {
  for (const scenario of [{ occupied: true }, { badPath: true }]) {
    const f = fixture(scenario);
    assert.deepEqual(await runSqlCipherFileFixture(f.deps), { status: 'blocked', stage: 'reservation' });
    assert.deepEqual(f.counts(), [0, 0]);
  }
});

test('unexpected native database path closes without executing key or writes', async () => {
  const f = fixture({ wrongOpenPath: true });
  assert.deepEqual(await runSqlCipherFileFixture(f.deps), { status: 'blocked', stage: 'create' });
  assert.deepEqual(f.counts(), [1, 1]);
  assert.ok(!f.calls.includes('write'));
  assert.ok(!f.calls.some(c => c.startsWith('read:')));
});

test('plaintext file evidence blocks before reopening', async () => {
  const f = fixture({ plaintext: true });
  assert.deepEqual(await runSqlCipherFileFixture(f.deps), { status: 'blocked', stage: 'disk' });
  assert.deepEqual(f.counts(), [1, 1]);
});

test('wrong key readability, unrelated IO or close errors are not accepted as rejection', async () => {
  for (const scenario of [{ readWrong: true }, { wrongIo: true }, { closeFailure: true }]) {
    const f = fixture(scenario);
    assert.deepEqual(await runSqlCipherFileFixture(f.deps), { status: 'blocked', stage: 'wrong-key' });
    assert.deepEqual(f.counts(), [3, 3]);
  }
});

test('no-key readability fails instead of claiming encryption', async () => {
  const f = fixture({ readMissing: true });
  assert.deepEqual(await runSqlCipherFileFixture(f.deps), { status: 'blocked', stage: 'missing-key' });
  assert.deepEqual(f.counts(), [4, 4]);
});

test('changed or missing bytes after negative attempt fail without further opens', async () => {
  for (const scenario of [{ modify: true }, { missingFile: true }]) {
    const f = fixture(scenario);
    assert.deepEqual(await runSqlCipherFileFixture(f.deps), { status: 'blocked', stage: 'wrong-key' });
    assert.deepEqual(f.counts(), [3, 3]);
  }
});

test('final correct-key read must still find exactly the original marker', async () => {
  const f = fixture({ badFinal: true });
  assert.deepEqual(await runSqlCipherFileFixture(f.deps), { status: 'blocked', stage: 'final-read' });
  assert.deepEqual(f.counts(), [5, 5]);
});

test('concurrent diagnostic is blocked and the single-flight guard is released', async () => {
  const f = fixture();
  const first = runSqlCipherFileFixture(f.deps);
  assert.deepEqual(await runSqlCipherFileFixture(f.deps), { status: 'blocked', stage: 'busy' });
  assert.deepEqual(await first, { status: 'pass' });
  assert.deepEqual(await runSqlCipherFileFixture(fixture().deps), { status: 'pass' });
});

test('native file fixture cannot reserve files from a non-development Node runtime', async () => {
  assert.deepEqual(await runNativeSqlCipherFileFixture(async () => { throw new Error('must not reserve'); }), { status: 'blocked', stage: 'runtime' });
});
