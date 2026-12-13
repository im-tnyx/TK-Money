import assert from 'node:assert/strict';
import test from 'node:test';
import { randomBytes } from 'node:crypto';
import { driver, fixture, seedSix, at, schema, wallet } from '../fixtures/data-backup-financial';
import { createSharedV11ReminderOwner } from '../../src/data/accounts/shared-v11-reminder-owner';
import { createSqliteDatabase } from '../../src/data/sqlite/database';
import { PAYMENT_REMINDER_MIGRATIONS } from '../../src/data/sqlite/payment-reminder-migrations';
import { captureV11Snapshot } from '../../src/data/backup/snapshot';
import { makeBackupPayload, sealBackup, openBackup, type BackupPayload } from '../../src/data/backup/container';
import { BACKUP_PREFERENCE_KEYS } from '../../src/data/backup/preference-keys';
import { defaultCurrencyPreferences } from '../../src/shared/currency/currency-preference';
import { sameFinancialImage, replaceV11FinancialImage, validateRestoreImage, prepareResetImage } from '../../src/data/maintenance/financial-image';
import { resetPreferencePolicy, verifiedMainCurrency, applyPreferenceImage } from '../../src/data/maintenance/preference-policy';
import { createDataManagementSession, maintenanceDisclosure } from '../../src/data/maintenance/management-session';
import { encodeFinancialExport, writeFinancialExport } from '../../src/data/backup/financial-export';
const preferences = BACKUP_PREFERENCE_KEYS.map((key, i) => [key, i === 0 ? JSON.stringify({ ...defaultCurrencyPreferences(), mainCode: 'USD', subCodes: ['INR'] }) : i % 2 ? null : ' raw legacy value '] as const);
async function capture(path: string) {
  const db = createSharedV11ReminderOwner(async () => driver(path));
  try { await db.initialize(); return makeBackupPayload(await db.captureBackup(), preferences, at); } finally { await db.close(); }
}
const dbFor = (path: string) => createSqliteDatabase(async () => driver(path), PAYMENT_REMINDER_MIGRATIONS);

test('Restore reconstructs all six groups, archived history, receipts, reminders, exact types and seven raw preferences with canonical SQL only', () => fixture(async path => {
  await seedSix(path); const source = await capture(path), originalSchema = schema(path);
  const encrypted = await sealBackup(source, 'several unrelated backup words', async size => new Uint8Array(randomBytes(size)));
  const restored = await openBackup(encrypted, 'several unrelated backup words');
  await validateRestoreImage(restored, async () => driver(path + '.validation'));
  const target = dbFor(path + '.restore');
  try { await target.initialize(); await target.write(s => replaceV11FinancialImage(s, restored)); assert.ok(sameFinancialImage(await target.snapshot(captureV11Snapshot), source.database)); }
  finally { await target.close(); }
  assert.deepEqual(schema(path + '.restore'), originalSchema); assert.deepEqual(restored.preferences, preferences);
  assert.ok(sameFinancialImage((await capture(path)).database, source.database));
}));

for (const kind of ['reset-financial', 'reset-app'] as const) test(kind + ' replaces complete six-group data with exactly one canonical zero Default Cash and preserves schema', () => fixture(async path => {
  await seedSix(path); const before = await capture(path), priorSchema = schema(path);
  const pref = resetPreferencePolicy(kind, before.preferences), currency = verifiedMainCurrency(pref);
  const reset = await prepareResetImage(currency, pref, at, async () => driver(path + '.reset-target'));
  const db = dbFor(path);
  try {
    await db.initialize(); await db.write(s => replaceV11FinancialImage(s, reset));
    const after = await db.snapshot(captureV11Snapshot);
    assert.equal(after.accountCount, 1); const cash = after.tables.find(t => t.name === 'accounts')!.rows[0];
    assert.equal(cash[2].value, 'cash'); assert.equal(cash[3].value, kind === 'reset-app' ? 'INR' : 'USD');
    assert.equal(after.tables.find(t => t.name === 'account_create_operations')!.rows.length, 1);
    for (const name of ['ledger_entries', 'ledger_events', 'payment_reminder_preferences', 'bank_create_evidence', 'investment_create_evidence', 'pending_account_create', 'pending_bank_lifecycle']) assert.equal(after.tables.find(t => t.name === name)!.rows.length, 0);
    assert.deepEqual(schema(path), priorSchema);
    assert.deepEqual(reset.preferences, kind === 'reset-financial' ? preferences : resetPreferencePolicy('reset-app', preferences));
  } finally { await db.close(); }
}));

test('invalid financial image rolls back replacement including immutable guards, preserving valid source records', () => fixture(async path => {
  await seedSix(path); const before = await capture(path), priorSchema = schema(path), bad = structuredClone(before);
  const entries = bad.database.tables.find(t => t.name === 'ledger_entries')!;
  (entries.rows[0] as { type: string; value: string | null }[])[0] = { type: 'text', value: '' };
  const db = dbFor(path); try { await db.initialize(); await assert.rejects(db.write(s => replaceV11FinancialImage(s, bad))); }
  finally { await db.close(); }
  assert.deepEqual(schema(path), priorSchema); assert.ok(sameFinancialImage((await capture(path)).database, before.database));
}));

test('artifact schema SQL, incompatible V11 and corrupt evidence fail before source replacement', () => fixture(async path => {
  await seedSix(path); const source = await capture(path), bad = structuredClone(source);
  (bad.database.schema[0] as { sql: string }).sql = 'DROP TABLE accounts'; let opened = false;
  await assert.rejects(validateRestoreImage(bad, async () => { opened = true; return driver(path + '.never'); })); assert.equal(opened, false);
  const malformed = structuredClone(source);
  (malformed.database.tables.find(t => t.name === 'account_create_operations')!.rows[0] as { type: string; value: string | null }[])[2] = { type: 'text', value: 'invalid financial evidence' };
  await assert.rejects(validateRestoreImage(malformed, async () => driver(path + '.bad-evidence')));
}));

for (const committed of [false, true]) test('pending ' + (committed ? 'committed' : 'prepared') + ' financial recovery refuses maintenance without acknowledgment', () => fixture(async path => {
  const journal = createSharedV11ReminderOwner(async () => driver(path));
  await journal.initialize(); const empty = makeBackupPayload(await journal.captureBackup(), preferences, at);
  await journal.stage(wallet()); if (committed) await journal.commit(wallet()); await journal.close();
  const db = dbFor(path); try { await db.initialize(); await assert.rejects(db.write(s => replaceV11FinancialImage(s, empty))); }
  finally { await db.close(); }
  const reopened = createSharedV11ReminderOwner(async () => driver(path));
  try { const state = await reopened.inspect(); assert.equal(state.create.status, committed ? 'committed' : 'prepared'); } finally { await reopened.close(); }
}));

test('financial-only preference preservation is byte exact; entire-app defaults are canonical and invalid Main Currency refuses', () => {
  assert.deepEqual(resetPreferencePolicy('reset-financial', preferences), preferences);
  const defaults = resetPreferencePolicy('reset-app', preferences);
  assert.deepEqual(defaults.map(p => p[1]), [JSON.stringify(defaultCurrencyPreferences()), 'system', 'solid', 'green', 'system', 'on', '{"version":1,"nextId":1,"groups":[]}']);
  assert.throws(() => verifiedMainCurrency(BACKUP_PREFERENCE_KEYS.map(k => [k, 'invalid'])));
  assert.throws(() => resetPreferencePolicy('reset-financial', []));
});

test('scoped preference restoration preserves absence and unrelated keys, detects partial writes and resumes idempotently', async () => {
  const values = new Map<string, string>([['unrelated-host-key', 'preserve']]); let fail = true;
  const port = { read: async () => BACKUP_PREFERENCE_KEYS.map(k => [k, values.get(k) ?? null] as const),
    set: async (k: string, v: string) => { if (fail && k === 'app-font-v1') throw Error('lost write response'); values.set(k, v); }, remove: async (k: string) => { values.delete(k); } };
  await assert.rejects(applyPreferenceImage(port, preferences)); fail = false; await applyPreferenceImage(port, preferences);
  assert.equal(values.get('unrelated-host-key'), 'preserve'); assert.deepEqual(await port.read(), preferences);
});

test('portable JSON export retains exact typed financial values/history and never includes seven application preferences or recovery slots', () => fixture(async path => {
  await seedSix(path); const source = await capture(path), result = JSON.parse(encodeFinancialExport(source));
  assert.equal(result.format, 'tk-money-financial-records'); assert.equal(result.version, 1); assert.equal(result.restorableBackup, false);
  assert.equal(result.tables.find((t: { name: string }) => t.name === 'accounts').records.length, source.database.accountCount);
  for (const table of source.database.tables.filter(t => !t.name.startsWith('pending_'))) {
    const exported = result.tables.find((t: { name: string }) => t.name === table.name);
    for (const [i, row] of table.rows.entries()) assert.deepEqual(Object.values(exported.records[i]), row);
  }
  assert.equal(result.preferences, undefined); assert.ok(!result.tables.some((t: { name: string }) => t.name.startsWith('pending_')));
}));

test('export awaits native write then independently reads and rejects incomplete or rejected writes without deletion', async () => {
  let release!: () => void; const pending = new Promise<void>(r => { release = r; }), events: string[] = [];
  const write = writeFinancialExport('sensitive records', { create: () => { events.push('create'); }, write: async () => { events.push('write'); await pending; events.push('done'); }, text: async () => { events.push('read'); return 'sensitive records'; } });
  await Promise.resolve(); assert.deepEqual(events, ['create', 'write']); release(); await write;
  assert.deepEqual(events, ['create', 'write', 'done', 'read']);
  await assert.rejects(writeFinancialExport('records', { create() {}, async write() { throw Error('ENOSPC'); }, async text() { assert.fail('must not read'); } }));
  await assert.rejects(writeFinancialExport('records', { create() {}, async write() {}, async text() { return 'partial'; } }));
});

test('Restore preview rejects wrong password and invalid image; verified metadata never exposes financial payload or password', () => fixture(async path => {
  await seedSix(path); const source = await capture(path), password = 'several unrelated preview words';
  const content = await sealBackup(source, password, async n => new Uint8Array(randomBytes(n))); let fullValidation = 0;
  const session = createDataManagementSession({ unavailableReason: () => null, readArtifact: async () => content, capture: async () => source,
    validateImage: async p => { await validateRestoreImage(p, async () => driver(path + '.preview')); fullValidation++; }, exportFile: async () => {} });
  assert.equal(await session.previewRestore('a'.repeat(32), 'wrong long preview password'), false); assert.equal(fullValidation, 0);
  assert.equal(await session.previewRestore('a'.repeat(32), password), true); assert.equal(fullValidation, 1);
  const snapshot = session.getSnapshot(); assert.equal(snapshot.preview?.accountCount, source.database.accountCount);
  assert.ok(!JSON.stringify(snapshot).includes(password)); assert.ok(!JSON.stringify(snapshot).includes('command_json'));
  assert.ok(snapshot.maintenanceUnavailable.includes('interrupted Restore')); session.clearPreview(); assert.equal(session.getSnapshot().preview, null);
}));

test('management execution rechecks admission, refuses duplicates and requires explicit export disclosure consent', () => fixture(async path => {
  const source = await capture(path); let available = false, exports = 0, release!: () => void;
  const wait = new Promise<void>(r => { release = r; });
  const session = createDataManagementSession({ unavailableReason: () => available ? null : 'busy', readArtifact: async () => { throw Error('blocked'); },
    validateImage: async () => {}, capture: async () => source, exportFile: async () => { exports++; await wait; } });
  assert.equal(await session.exportRecords(false), false); assert.equal(await session.exportRecords(true), false); assert.equal(exports, 0);
  available = true; const first = session.exportRecords(true); await new Promise<void>(r => setImmediate(r));
  assert.equal(await session.exportRecords(true), false); release(); assert.equal(await first, true); assert.equal(exports, 1);
}));

test('reset and replacement disclosures cover irreversibility, preserved backups/preferences and six groups', () => {
  for (const kind of ['restore', 'reset-financial', 'reset-app'] as const) {
    const text = maintenanceDisclosure(kind); assert.match(text, /six Account Groups/); assert.match(text, /encrypted backup files/); assert.match(text, /cannot be undone/);
  }
});
