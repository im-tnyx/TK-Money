import assert from 'node:assert/strict';
import test from 'node:test';
import { driver, fixture, rows, schema, seedSix } from '../fixtures/data-backup-financial';
import { migrateDisposableV11ToV12 } from '../../src/data/sqlite/account-upgrade';
import { advanceV13Generation, migrateOwnedV12Identity, readV13Identity } from '../../src/data/sqlite/maintenance-identity-v13';
import type { MaintenanceReceipt } from '../../src/data/maintenance/atomic-receipt';
import { createSharedV12ReminderOwner } from '../../src/data/accounts/shared-v11-reminder-owner';

const installationId = 'a'.repeat(32), databaseId = 'b'.repeat(32), operationId = 'c'.repeat(32);
const receipt: MaintenanceReceipt = { version: 1, status: 'committed', operationId, scope: 'synthetic-v13',
  kind: 'reset-financial', databaseId, generation: 0, createdAt: '2026-12-13T00:00:00.000Z',
  sourceDigest: 'd'.repeat(64), targetDigest: 'e'.repeat(64), artifactId: null };
async function prepared(path: string) {
  await seedSix(path);
  await migrateDisposableV11ToV12({ kind: 'disposable-synthetic', maintenance: 'idle', driver: driver(path) });
}
test('disposable V12 identity enrollment preserves financial rows and receipts across reopen', () =>
  fixture(async path => {
    await prepared(path);
    const before = rows(path);
    await migrateOwnedV12Identity(driver(path), { installationId, databaseId });
    assert.equal(schema(path).version, 13);
    assert.deepEqual(rows(path), before);
    const connection = driver(path);
    try {
      assert.deepEqual(await readV13Identity(connection),
        { installationId, databaseId, generation: 0, lastOperationId: null });
    } finally { await connection.close(); }
    await assert.rejects(migrateOwnedV12Identity(driver(path), { installationId, databaseId }));
    const older = createSharedV12ReminderOwner(async () => driver(path));
    try { await assert.rejects(older.initialize()); } finally { await older.close(); }
  }));

test('V13 generation advances once only after matching durable receipt', () =>
  fixture(async path => {
    await prepared(path);
    await migrateOwnedV12Identity(driver(path), { installationId, databaseId });
    const connection = driver(path);
    try {
      await connection.exec('PRAGMA foreign_keys = ON');
      await connection.run('INSERT INTO reset_operation_receipts VALUES (?,?,?,?,?,?,?,?,?,?,?)',
        [receipt.version, receipt.status, receipt.operationId, receipt.scope, receipt.kind, receipt.databaseId,
          receipt.generation, receipt.createdAt, receipt.sourceDigest, receipt.targetDigest, receipt.artifactId]);
      const initial = await readV13Identity(connection);
      await assert.rejects(advanceV13Generation(connection, initial, { ...receipt, operationId: 'f'.repeat(32) }));
      await connection.exec('BEGIN IMMEDIATE');
      const { artifactId, ...fields } = receipt;
      const reordered = { artifactId, ...fields };
      assert.equal(Object.keys(reordered)[0], 'artifactId');
      const advanced = await advanceV13Generation(connection, initial, reordered);
      await connection.exec('COMMIT');
      assert.equal(advanced.generation, 1);
      assert.equal((await advanceV13Generation(connection, initial, reordered)).generation, 1);
      await assert.rejects(advanceV13Generation(connection, initial, { ...reordered, targetDigest: 'f'.repeat(64) }));
      await assert.rejects(advanceV13Generation(connection, advanced, receipt));
    } finally { await connection.close(); }
    const reopened = driver(path);
    try { assert.equal((await readV13Identity(reopened)).generation, 1); }
    finally { await reopened.close(); }
  }));

test('V13 missing identity row is rejected without silent re-enrollment', () =>
  fixture(async path => {
    await prepared(path);
    await migrateOwnedV12Identity(driver(path), { installationId, databaseId });
    const connection = driver(path);
    try {
      await connection.run('DELETE FROM maintenance_identity', []);
      await assert.rejects(readV13Identity(connection));
    } finally { await connection.close(); }
    const reopened = driver(path);
    try { await assert.rejects(readV13Identity(reopened)); }
    finally { await reopened.close(); }
  }));

test('V13 identity enrollment failure rolls back DDL, row and version', () =>
  fixture(async path => {
    await prepared(path);
    const before = rows(path);
    const fault = driver(path, { afterExec(sql) {
      if (sql === 'PRAGMA user_version = 13') throw new Error('synthetic interruption');
    } });
    await assert.rejects(migrateOwnedV12Identity(fault, { installationId, databaseId }));
    assert.equal(schema(path).version, 12);
    assert.deepEqual(rows(path), before);
  }));
