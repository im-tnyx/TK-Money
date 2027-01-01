import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { driver, fixture, seedSix, schema } from '../fixtures/data-backup-financial';
import { migrateDisposableV11ToV12, verifyMaintenanceV12Schema } from '../../src/data/sqlite/account-upgrade';
import { createIsolatedV12ReceiptAdapter } from '../../src/data/maintenance/sqlite-receipt-adapter';
import { maintenanceReceipt, type MaintenanceDatabaseIdentity } from '../../src/data/maintenance/atomic-receipt';
import { BACKUP_PREFERENCE_KEYS } from '../../src/data/backup/preference-keys';
import type { MaintenanceIntent } from '../../src/data/maintenance/coordinator';
import type { ReadSession, SqliteDriver } from '../../src/data/sqlite/database';

const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const original = 'cash', next = 'stage-b-cash';
const identity: MaintenanceDatabaseIdentity = { databaseId: 'isolated-stage-b', generation: 3, sourceDigest: hash(original) };
const intent: MaintenanceIntent = { version: 1, id: 'a'.repeat(32), scope: 'synthetic-only', kind: 'reset-financial',
  phase: 'database', createdAt: '2026-12-13T00:00:00.000Z', sourceDigest: identity.sourceDigest,
  targetDigest: hash(next), artifactId: null, preferences: BACKUP_PREFERENCE_KEYS.map(key => [key, null] as const) };
const cashName = async (session: ReadSession) =>
  (await session.first<{ name: string }>("SELECT name FROM accounts WHERE id='cash'", []))?.name;
async function read(path: string) {
  const connection = driver(path);
  try {
    await connection.exec('PRAGMA foreign_keys = ON');
    await verifyMaintenanceV12Schema(connection);
    return { name: await cashName(connection), receipts: await connection.all('SELECT * FROM reset_operation_receipts', []),
      version: (await connection.first<{ user_version: number }>('PRAGMA user_version', []))?.user_version };
  } finally { await connection.close(); }
}
async function prepared(work: (path: string) => Promise<void>) {
  await fixture(async path => {
    await seedSix(path);
    await migrateDisposableV11ToV12({ kind: 'disposable-synthetic', maintenance: 'idle', driver: driver(path) });
    assert.equal(schema(path).version, 12);
    await work(path);
  });
}
type Fault = 'none' | 'before' | 'during' | 'after' | 'receipt' | 'after-receipt' | 'commit' | 'lost';
function open(path: string, fault: Fault = 'none', owner?: { current: boolean }, generation = 3) {
  const counts = { mutation: 0, commit: 0, receipt: 0 };
  const base = driver(path);
  let inOperation = false, armed = false, current = true;
  const sqlite: SqliteDriver = { ...base,
    async exec(sql) {
      if (sql === 'BEGIN IMMEDIATE') inOperation = true;
      if (sql === 'COMMIT' && inOperation) {
        counts.commit++;
        if (armed && fault === 'commit') throw Error('commit refused');
      }
      await base.exec(sql);
      if (sql === 'COMMIT' && inOperation && armed && fault === 'lost') throw Error('response lost');
      if (sql === 'COMMIT' || sql === 'ROLLBACK') inOperation = false;
    },
    async run(sql, params) {
      if (sql.startsWith('INSERT INTO reset_operation_receipts')) {
        counts.receipt++;
        if (fault === 'receipt') throw Error('receipt unavailable');
      }
      const result = await base.run(sql, params);
      if (sql.startsWith('INSERT INTO reset_operation_receipts') && fault === 'after-receipt') current = false;
      return result;
    },
  };
  const adapter = createIsolatedV12ReceiptAdapter({
    driver: sqlite,
    isCurrent: () => current && (owner?.current ?? true),
    async observe(session) { return { ...identity, generation, sourceDigest: hash(await cashName(session) ?? '') }; },
    async mutate(session) {
      counts.mutation++;
      if (fault === 'before') throw Error('before mutation');
      assert.equal((await session.run("UPDATE accounts SET name=? WHERE id='cash'", [next])).changes, 1);
      if (fault === 'during' || fault === 'after') throw Error('mutation failed');
    },
    async verifyPost(session) {
      return await cashName(session) === next;
    },
  });
  return { adapter, counts, arm: () => { armed = true; } };
}

test('Stage B commits synthetic financial row and bound receipt once on one SQLite connection', () => prepared(async path => {
  const { adapter, counts } = open(path);
  try {
    await adapter.initialize();
    assert.equal(await adapter.run(intent, identity), 'committed');
    assert.equal(await adapter.run(intent, identity), 'already-committed');
    assert.deepEqual(counts, { mutation: 1, commit: 3, receipt: 1 });
  } finally { await adapter.close(); }
  const state = await read(path);
  assert.equal(state.name, next); assert.equal(state.version, 12);
  assert.deepEqual(state.receipts.map(row => ({ ...row as object })), [maintenanceReceipt(intent, identity)]);
  const second = open(path);
  try {
    assert.equal(await second.adapter.reconcile(intent, identity), 'committed');
    assert.equal(second.counts.mutation, 0);
  } finally { await second.adapter.close(); }
}));

for (const fault of ['before', 'during', 'after', 'receipt', 'commit', 'after-receipt'] as const) {
  test('Stage B rolls back both SQLite effects on ' + fault, () => prepared(async path => {
    const { adapter, counts, arm } = open(path, fault);
    try {
      await adapter.initialize();
      arm();
      assert.equal(await adapter.run(intent, identity), 'rolled-back');
      assert.equal(counts.mutation, 1);
    } finally { await adapter.close(); }
    assert.deepEqual(await read(path), { name: original, receipts: [], version: 12 });
  }));
}

test('Stage B response loss after COMMIT requires read-only reconciliation', () => prepared(async path => {
  const { adapter, counts, arm } = open(path, 'lost');
  try {
    await adapter.initialize();
    arm();
    assert.equal(await adapter.run(intent, identity), 'unknown');
    assert.equal(counts.mutation, 1);
  } finally { await adapter.close(); }
  const fresh = open(path);
  try {
    assert.equal(await fresh.adapter.reconcile(intent, identity), 'committed');
    assert.equal(fresh.counts.mutation, 0);
  } finally { await fresh.adapter.close(); }
  assert.equal((await read(path)).receipts.length, 1);
}));

test('Stage B rejects conflicting operation, generation, database and missing receipt without mutation', () =>
  prepared(async path => {
    const first = open(path);
    try { await first.adapter.initialize(); assert.equal(await first.adapter.run(intent, identity), 'committed'); }
    finally { await first.adapter.close(); }
    const duplicate = open(path);
    try {
      assert.equal(await duplicate.adapter.run({ ...intent, targetDigest: hash('other') }, identity), 'rejected');
      assert.equal(await duplicate.adapter.run(intent, { ...identity, databaseId: 'other' }), 'rejected');
      assert.equal(duplicate.counts.mutation, 0);
      assert.equal(await duplicate.adapter.reconcile({ ...intent, id: 'b'.repeat(32) }, identity), 'unknown');
    } finally { await duplicate.adapter.close(); }
    const stale = open(path, 'none', undefined, 4);
    try {
      assert.equal(await stale.adapter.run(intent, identity), 'rejected');
      assert.equal(await stale.adapter.reconcile(intent, identity), 'conflict');
      assert.equal(stale.counts.mutation, 0);
    } finally { await stale.adapter.close(); }
  }));

test('Stage B serializes same-manager concurrent duplicate requests', () => prepared(async path => {
  const { adapter, counts } = open(path);
  try {
    await adapter.initialize();
    assert.deepEqual(await Promise.all([adapter.run(intent, identity), adapter.run(intent, identity)]),
      ['committed', 'already-committed']);
    assert.equal(counts.mutation, 1);
  } finally { await adapter.close(); }
}));

test('Stage B SQLite contention on two connections does not commit a second mutation', () => prepared(async path => {
  const first = open(path), second = open(path);
  try {
    await first.adapter.initialize(); await second.adapter.initialize();
    const results = await Promise.all([first.adapter.run(intent, identity), second.adapter.run(intent, identity)]);
    assert.equal(results.filter(x => x === 'committed').length, 1);
    assert.equal(results.filter(x => x === 'already-committed' || x === 'rolled-back' || x === 'unknown').length, 1);
    assert.equal((await read(path)).receipts.length, 1);
    assert.equal((await read(path)).name, next);
  } finally { await first.adapter.close(); await second.adapter.close(); }
}));

test('Stage B invalidated owner and unreadable or conflicting evidence stay blocked', () => prepared(async path => {
  const owner = { current: false }, blocked = open(path, 'none', owner);
  try {
    await blocked.adapter.initialize();
    assert.equal(await blocked.adapter.run(intent, identity), 'rejected'); assert.equal(blocked.counts.mutation, 0);
  }
  finally { await blocked.adapter.close(); }
  const first = open(path);
  try { assert.equal(await first.adapter.run(intent, identity), 'committed'); }
  finally { await first.adapter.close(); }
  const connection = driver(path);
  try {
    await connection.run("UPDATE reset_operation_receipts SET targetDigest=? WHERE operationId=?", [hash('other'), intent.id]);
  } finally { await connection.close(); }
  const reopened = open(path);
  try {
    assert.equal(await reopened.adapter.reconcile(intent, identity), 'conflict');
    assert.equal(await reopened.adapter.run(intent, identity), 'rejected');
    assert.equal(reopened.counts.mutation, 0);
  } finally { await reopened.adapter.close(); }
}));
