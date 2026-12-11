import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { probeSqlCipherCapability, runNativeSqlCipherCapabilityProbe } from '../native/sqlcipher-capability';

function fixture(row: unknown, options: { path?: string; readError?: boolean; closeError?: boolean } = {}) {
  const calls: string[] = [];
  return {
    calls,
    open: async (name: ':memory:', settings: { useNewConnection: true; enableChangeListener: false }) => {
      assert.equal(name, ':memory:');
      assert.deepEqual(settings, { useNewConnection: true, enableChangeListener: false });
      calls.push('open');
      return {
        databasePath: options.path ?? ':memory:',
        async getFirstAsync<T>(sql: string, params: unknown[]): Promise<T | null> {
          assert.equal(sql, 'PRAGMA cipher_version');
          assert.deepEqual(params, []);
          calls.push('probe');
          if (options.readError) throw new Error('synthetic private error');
          return row as T | null;
        },
        async closeAsync() {
          calls.push('close');
          if (options.closeError) throw new Error('synthetic private error');
        },
      };
    },
  };
}

test('SQLCipher capability probe uses only an isolated memory connection and returns sanitized version', async () => {
  const f = fixture({ cipher_version: '4.6.1 community' });
  assert.deepEqual(await probeSqlCipherCapability(f.open), { status: 'available', version: '4.6.1' });
  assert.deepEqual(f.calls, ['open', 'probe', 'close']);
});

test('ordinary SQLite really returns no cipher row; probe cannot claim encryption', async () => {
  let closed = false;
  const result = await probeSqlCipherCapability(async (name, settings) => {
    assert.equal(name, ':memory:');
    assert.deepEqual(settings, { useNewConnection: true, enableChangeListener: false });
    const db = new DatabaseSync(name);
    return {
      databasePath: name,
      async getFirstAsync<T>(sql: string, params: unknown[]): Promise<T | null> {
        assert.equal(sql, 'PRAGMA cipher_version');
        assert.deepEqual(params, []);
        return (db.prepare(sql).get() ?? null) as T | null;
      },
      async closeAsync() { db.close(); closed = true; },
    };
  });
  assert.deepEqual(result, { status: 'unavailable' });
  assert.equal(closed, true);
});

test('malformed cipher evidence fails closed and always closes', async () => {
  for (const row of [{}, { cipher_version: 4 }, { cipher_version: '' }, { cipher_version: '0.0.0' }, { cipher_version: 'not a version' }, { cipher_version: '4.6.1\nprivate' }, { cipher_version: '4.6.1\n' }]) {
    const f = fixture(row);
    assert.deepEqual(await probeSqlCipherCapability(f.open), { status: 'blocked', stage: 'probe' });
    assert.deepEqual(f.calls, ['open', 'probe', 'close']);
  }
});

test('unexpected file-backed connection is closed without executing any query', async () => {
  const f = fixture({ cipher_version: '4.6.1' }, { path: '/synthetic/fixture.db' });
  assert.deepEqual(await probeSqlCipherCapability(f.open), { status: 'blocked', stage: 'path' });
  assert.deepEqual(f.calls, ['open', 'close']);
});

test('open and probe errors are redacted and failed probes release the connection', async () => {
  assert.deepEqual(await probeSqlCipherCapability(async () => { throw new Error('synthetic private path'); }), { status: 'blocked', stage: 'open' });
  const f = fixture(null, { readError: true });
  assert.deepEqual(await probeSqlCipherCapability(f.open), { status: 'blocked', stage: 'probe' });
  assert.deepEqual(f.calls, ['open', 'probe', 'close']);
});

test('close failure overrides available, unavailable and failed probe outcomes', async () => {
  for (const [row, readError] of [[{ cipher_version: '4.6.1' }, false], [null, false], [null, true]] as const) {
    const f = fixture(row, { readError, closeError: true });
    assert.deepEqual(await probeSqlCipherCapability(f.open), { status: 'blocked', stage: 'close' });
    assert.deepEqual(f.calls, ['open', 'probe', 'close']);
  }
});

test('native diagnostic refuses non-development Node runtime without importing native modules', async () => {
  assert.deepEqual(await runNativeSqlCipherCapabilityProbe(), { status: 'blocked', stage: 'runtime' });
});
