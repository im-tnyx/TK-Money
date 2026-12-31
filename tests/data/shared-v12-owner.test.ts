import assert from 'node:assert/strict';
import test from 'node:test';
import { createSharedV11ReminderOwner, createSharedV12ReminderOwner } from '../../src/data/accounts/shared-v11-reminder-owner';
import { driver, fixture, rows, schema, seedSix, wallet } from '../fixtures/data-backup-financial';

const v12 = (path: string) => createSharedV12ReminderOwner(async () => driver(path));

test('fresh synthetic V10 database migrates through V11 to V12', async () => fixture(async path => {
  assert.equal(schema(path).version, 10);
  const current = v12(path);
  try {
    await current.initialize();
    assert.equal(schema(path).version, 12);
    assert.equal((await current.captureBackup()).schemaVersion, 11);
  } finally { await current.close(); }
}));

test('V11 owner migrates to V12 without changing financial records, then reopens', async () => fixture(async path => {
  await seedSix(path);
  const before = rows(path);
  const current = v12(path);
  try {
    await current.initialize();
    assert.equal(schema(path).version, 12);
    assert.deepEqual(rows(path), before);
    await current.initialize();
    assert.equal(schema(path).version, 12);
    assert.deepEqual(rows(path), before);
    assert.equal((await current.reminders.read('card')).revision, 1);
    assert.equal((await current.inspect()).create.status, 'empty');
    const portable = await current.captureBackup();
    assert.equal(portable.schemaVersion, 11);
    assert.equal(portable.accountCount, 7);
    assert.equal(portable.tables.some(table => table.name === 'reset_operation_receipts'), false);
    const receiptTable = driver(path);
    try {
      assert.equal((await receiptTable.first<{ name: string }>(
        "SELECT name FROM sqlite_schema WHERE name = 'reset_operation_receipts'", []))?.name, 'reset_operation_receipts');
      assert.deepEqual(await receiptTable.all('SELECT * FROM reset_operation_receipts', []), []);
    } finally { await receiptTable.close(); }
  } finally { await current.close(); }
  const reopened = v12(path);
  try {
    await reopened.initialize();
    assert.equal(schema(path).version, 12);
    assert.deepEqual(rows(path), before);
    assert.equal((await reopened.reminders.read('card')).revision, 1);
  } finally { await reopened.close(); }
  const old = createSharedV11ReminderOwner(async () => driver(path));
  try { await assert.rejects(old.initialize()); } finally { await old.close(); }
}));

test('V12 owner rejects a future schema version without changing it', async () => fixture(async path => {
  await seedSix(path);
  const base = v12(path);
  try { await base.initialize(); } finally { await base.close(); }
  const connection = driver(path);
  try { await connection.exec('PRAGMA user_version = 13'); } finally { await connection.close(); }
  const future = v12(path);
  try { await assert.rejects(future.initialize()); } finally { await future.close(); }
  assert.equal(schema(path).version, 13);
}));

test('V11 pending recovery blocks V12 migration until explicitly cleared', async () => fixture(async path => {
  await seedSix(path);
  const command = wallet('pending-v12');
  const prior = createSharedV11ReminderOwner(async () => driver(path));
  try { await prior.initialize(); await prior.stage(command); } finally { await prior.close(); }
  const before = rows(path);
  const blocked = v12(path);
  try { await assert.rejects(blocked.initialize(), { code: 'migration-pending' }); }
  finally { await blocked.close(); }
  assert.equal(schema(path).version, 11);
  assert.deepEqual(rows(path), before);
  const recovery = createSharedV11ReminderOwner(async () => driver(path));
  try { await recovery.initialize(); await recovery.cancel(command); } finally { await recovery.close(); }
  const upgraded = v12(path);
  try { await upgraded.initialize(); assert.equal(schema(path).version, 12); }
  finally { await upgraded.close(); }
}));
