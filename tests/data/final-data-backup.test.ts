import test from 'node:test';
import assert from 'node:assert/strict';
import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate';
import { fixture, driver, seedSix, at } from '../fixtures/data-backup-financial';
import { createSharedV11ReminderOwner, createSharedV12ReminderOwner } from '../../src/data/accounts/shared-v11-reminder-owner';
import { createV11DevelopmentAccountComposition } from '../../src/platform/accounts/isolated-account-upgrade-orchestrator';
import { publicFinancialRecords, RECORD_FORMAT, RECORD_FIELDS } from '../../src/data/records/mapping';
import { encodeRecords, parseRecords } from '../../src/data/records/formats';
import { planCashImport } from '../../src/data/records/import-plan';
import { createImportSample } from '../../src/data/records/import-sample';
import { makeBackupPayload, sealBackup } from '../../src/data/backup/container';
import { BACKUP_PREFERENCE_KEYS } from '../../src/data/backup/preference-keys';
import { defaultCurrencyPreferences } from '../../src/shared/currency/currency-preference';
import { defaultAutomaticSettings, parseAutomaticSettings, automaticDue, createAutomaticSettingsStore } from '../../src/data/automatic-backup/policy';
import { runAutomaticBackup, planRetention, disconnectCompleteReset } from '../../src/data/automatic-backup/protocol';
import { humanBytes } from '../../src/shared/format/bytes';
import { createDataManagementSession } from '../../src/data/maintenance/management-session';
const prefs = BACKUP_PREFERENCE_KEYS.map(k => [k, k === 'currency-preferences-v1' ? JSON.stringify(defaultCurrencyPreferences()) : null] as const);
async function capture(path: string) { const owner = createSharedV11ReminderOwner(async () => driver(path)); try { await owner.initialize(); return makeBackupPayload(await owner.captureBackup(), prefs, at); } finally { await owner.close(); } }
const fingerprintFor = async (target: ReturnType<typeof createV11DevelopmentAccountComposition>, rows: Parameters<typeof planCashImport>[0]) => planCashImport(rows, await target.captureBackup(c => c()), prefs, at).fingerprint;
const syntheticScheduler = () => ({ async reconcile(accountId: string) { return { status: 'retry-required' as const, accountId, reason: 'observation' as const, scheduled: 0, cancelled: 0 }; }, async requestPermission() { return { status: 'retry-required' as const }; } });
for (const format of ['csv', 'json', 'xlsx'] as const) test(format + ' six-group public financial round trip preserves decimal strings/relationships without security metadata', () => fixture(async path => {
  await seedSix(path); const payload = await capture(path), rows = publicFinancialRecords(payload), encoded = encodeRecords(rows, format);
  assert.deepEqual(parseRecords(encoded, format), rows);
  const json = JSON.stringify(rows); for (const forbidden of ['command_json', 'canonical_payload', 'operation_key', 'password', 'token']) assert.ok(!json.includes(forbidden));
  assert.equal(new Set(rows.filter(r => r.record_type === 'account').map(r => r.account_type)).size, 6);
}));

test('CSV escapes formula prefixes without losing quotes, newlines, apostrophes or numeric precision; XLSX uses text only', () => fixture(async path => {
  const payload = await capture(path); const blank = Object.fromEntries(RECORD_FIELDS.map(k => [k, ''])) as any;
  const rows = ['=1+1', '+SUM(A1)', '-100', '@x', "'literal", 'comma,quote"\nnext', '&lt; hello < & >'].map((name, i) => ({ ...blank, format: RECORD_FORMAT, record_type: 'account', record_id: String(i), account_id: String(i), name, currency: 'INR', account_type: 'cash', status: 'active', minor_units: '9007199254740991' }));
  for (const format of ['csv', 'xlsx'] as const) assert.deepEqual(parseRecords(encodeRecords(rows, format), format), rows);
  assert.ok(strFromU8(encodeRecords(rows, 'csv')).includes('"""=1+1'));
  assert.ok(!strFromU8(unzipSync(encodeRecords(rows, 'xlsx'))['xl/worksheets/sheet1.xml']).includes('<f>'));
}));

test('CSV/JSON malformed, duplicate, unsupported and oversized files are rejected before mapping', () => {
  for (const text of ['"unclosed', 'not,a,valid,header', '\u0000', '']) assert.throws(() => parseRecords(strToU8(text), 'csv'));
  for (const text of ['{}', '[]', '{bad']) assert.throws(() => parseRecords(strToU8(text), 'json'));
  assert.throws(() => parseRecords(new Uint8Array(4 * 1024 * 1024 + 1), 'xlsx'));
});

test('XLSX rejects oversized declared expansion, DTD, formulas, macros and external relationships', () => fixture(async path => {
  const base = encodeRecords(publicFinancialRecords(await capture(path)), 'xlsx');
  for (const injection of ['<!DOCTYPE x [<!ENTITY x "boom">]>', '<f>1+1</f>', '<Relationship TargetMode="External"/>']) {
    const entries = unzipSync(base); entries['xl/worksheets/sheet1.xml'] = strToU8(strFromU8(entries['xl/worksheets/sheet1.xml']).replace('<sheetData>', '<sheetData>' + injection));
    assert.throws(() => parseRecords(zipSync(entries), 'xlsx'));
  }
  const invalidUtf8 = unzipSync(base); invalidUtf8['xl/worksheets/sheet1.xml'] = new Uint8Array([0xc0, 0xaf]); assert.throws(() => parseRecords(zipSync(invalidUtf8), 'xlsx'));
  const extra = unzipSync(base); extra['xl/vbaProject.bin'] = new Uint8Array([1]); assert.throws(() => parseRecords(zipSync(extra), 'xlsx'));
  const bomb = base.slice(), v = new DataView(bomb.buffer), start = v.getUint32(bomb.length - 6, true); v.setUint32(start + 24, 100 * 1024 * 1024, true); assert.throws(() => parseRecords(bomb, 'xlsx'));
}));

test('Cash import uses existing exclusive V11 owner and immutable command receipts; duplicate import cannot add a second account', () => fixture(async path => {
  await seedSix(path); const source = await capture(path), rows = publicFinancialRecords(source).filter(r => r.account_id === 'cash');
  const target = createV11DevelopmentAccountComposition(async () => driver(path + '.import'), work => work('INR'), syntheticScheduler, () => new Date(at));
  try {
    assert.equal(await target.initialize(), true);
    const first = await target.importCashRecords(rows, prefs, await fingerprintFor(target, rows)); assert.deepEqual(first, { created: 1, duplicates: 0 });
    const second = await target.importCashRecords(parseRecords(encodeRecords(rows, 'xlsx'), 'xlsx'), prefs, await fingerprintFor(target, rows)); assert.deepEqual(second, { created: 0, duplicates: 1 });
    const result = await target.captureBackup(c => c()); assert.equal(result.accountCount, 2);
    const view = target.getSnapshot(); assert.equal(view.status, 'runtime');
  } finally { await target.close(); }
}));

test('unsupported import semantics or invalid later records never post any account; conflicting identities are not mislabeled duplicates', () => fixture(async path => {
  await seedSix(path); const payload = await capture(path), rows = publicFinancialRecords(payload);
  assert.throws(() => planCashImport(rows, payload.database, prefs, at)); // All groups are exportable, not all are importable.
  const cash = rows.filter(r => r.account_id === 'cash'); assert.equal(planCashImport(cash, payload.database, prefs, at).duplicates, 1);
  assert.throws(() => planCashImport(cash.map(r => r.record_type === 'account' ? { ...r, name: 'conflict' } : r), payload.database, prefs, at));
  const target = createV11DevelopmentAccountComposition(async () => driver(path + '.invalid'), work => work('INR'), syntheticScheduler, () => new Date(at));
  await target.initialize();
  const bad = cash.map(r => ({ ...r, account_id: 'new-' + r.account_id, record_id: 'new-' + r.record_id, name: r.record_type === 'account' ? 'x'.repeat(31) : r.name }));
  await assert.rejects(target.importCashRecords(bad, prefs, 'invalid')); await target.close();
  const verified = createSharedV12ReminderOwner(async () => driver(path + '.invalid'));
  try { await verified.initialize(); assert.equal((await verified.captureBackup()).accountCount, 1); }
  finally { await verified.close(); }
}));

test('automatic settings default Off, reject unsupported activation/unknown fields, persist only nonsecret options with readback', async () => {
  assert.equal(parseAutomaticSettings(null).enabled, false);
  assert.throws(() => parseAutomaticSettings(JSON.stringify({ ...defaultAutomaticSettings(), enabled: true })));
  assert.throws(() => parseAutomaticSettings(JSON.stringify({ ...defaultAutomaticSettings(), password: 'never' })));
  let value: string | null = null; const store = createAutomaticSettingsStore({ read: async () => value, write: async v => { value = v; } });
  await store.write({ ...defaultAutomaticSettings(), schedule: 'weekly', retention: 15 }); assert.equal((await store.read()).retention, 15);
});

test('best-effort schedule and retention plan are bounded; no deletion of foreign/unverified or sole replacement', () => {
  assert.equal(automaticDue('2026-01-31T10:00:00.000Z', '2026-02-28T10:00:00.000Z', 'monthly'), true);
  assert.equal(automaticDue('2026-01-31T10:00:00.000Z', '2026-02-27T10:00:00.000Z', 'monthly'), false);
  const items = Array.from({ length: 12 }, (_, i) => ({ id: String(i), owned: true, verified: true, createdAt: new Date(2026, 0, i + 1).toISOString() }));
  items.push({ id: 'foreign', owned: false, verified: true, createdAt: at });
  const removal = planRetention(items, 7, '11'); assert.equal(removal.length, 5); assert.ok(!removal.includes('11')); assert.ok(!removal.includes('foreign')); assert.deepEqual(planRetention(items, 7, 'missing'), []);
});

test('automatic backup never reads secrets/uploads without verified consent, key recovery and maintenance/Wi-Fi admission', () => fixture(async path => {
  const payload = await capture(path); let secrets = 0, uploads = 0;
  const ports = { async admission() { return { verified: true, consent: true, maintenance: true, wifi: true, accountId: 'synthetic', keyRecoverable: true }; }, async lastSuccess() { return null; }, now: () => at,
    exclusive: async <T>(f: () => Promise<T>) => f(), capture: async () => payload, protectedSecret: async () => { secrets++; return 'independent protected recovery secret'; }, random: async (n: number) => new Uint8Array(n),
    uploadUnique: async () => { uploads++; return { id: 'owned', accountId: 'synthetic' }; }, download: async () => '', recordVerified: async () => {} };
  assert.equal(await runAutomaticBackup({ ...defaultAutomaticSettings(), enabled: true }, ports), 'unavailable'); assert.equal(secrets, 0); assert.equal(uploads, 0);
}));

test('complete-reset disconnection refuses destruction of only recovery mechanism and reports remote revocation honestly', async () => {
  let clears = 0; const p = { recoveryVerified: async () => false, stopBackground: async () => {}, disconnect: async () => ({ remoteRevoked: false }), clearLocalCredentials: async () => { clears++; } };
  await assert.rejects(disconnectCompleteReset(p)); assert.equal(clears, 0);
  assert.deepEqual(await disconnectCompleteReset({ ...p, recoveryVerified: async () => true }), { localDisconnected: true, remoteRevoked: false }); assert.equal(clears, 1);
});

test('human-readable measurement refuses unknown sizes and never manufactures totals', () => {
  assert.equal(humanBytes(undefined), 'Unavailable'); assert.equal(humanBytes(-1), 'Unavailable'); assert.equal(humanBytes(1024), '1 KiB'); assert.equal(humanBytes(1536), '1.5 KiB');
});

for (const outcome of ['verified', 'tampered', 'identity-change']) test('synthetic cloud upload/download ' + outcome + ' never reports success without encrypted readback and stable account', () => fixture(async path => {
  const payload = await capture(path); let content = '', recorded = 0, observations = 0;
  const admission = () => ({ verified: true, consent: true, maintenance: false, wifi: true, accountId: outcome === 'identity-change' && observations > 1 ? 'other' : 'synthetic', keyRecoverable: true });
  const p = { async admission() { observations++; return admission(); }, async lastSuccess() { return null; }, now: () => at, exclusive: async <T>(f: () => Promise<T>) => f(), capture: async () => payload,
    protectedSecret: async () => 'separate protected automatic recovery key', random: async (n: number) => new Uint8Array(n).fill(7),
    async uploadUnique(v: string) { content = v; assert.ok(!v.includes('preferences')); return { id: 'owned', accountId: 'synthetic' }; }, async download() { return outcome === 'tampered' ? content.slice(0, -1) : content; }, async recordVerified() { recorded++; } };
  if (outcome === 'tampered') await assert.rejects(runAutomaticBackup({ ...defaultAutomaticSettings(), enabled: true }, p));
  else assert.equal(await runAutomaticBackup({ ...defaultAutomaticSettings(), enabled: true }, p), outcome === 'verified' ? 'verified' : 'unavailable');
  assert.equal(recorded, outcome === 'verified' ? 1 : 0);
}));

test('native bounded reader awaits asynchronous chunks, closes on rejection and refuses document growth', async () => {
  const { readBoundedFile } = await import('../../src/platform/backup/portable-files');
  let closed = 0, reads = 0, release!: () => void; const wait = new Promise<void>(r => { release = r; });
  const f = { size: 1, open: () => ({ async readBytes() { reads++; await wait; return reads === 1 ? new Uint8Array([3]) : new Uint8Array(); }, close() { closed++; } }) };
  const pending = readBoundedFile(f as never, 1); await Promise.resolve(); assert.equal(closed, 0); release(); assert.deepEqual(await pending, new Uint8Array([3])); assert.equal(closed, 1);
  await assert.rejects(readBoundedFile({ size: 1, open: () => ({ async readBytes() { throw Error('native rejection'); }, close() { closed++; } }) } as never, 1));
  await assert.rejects(readBoundedFile({ size: 1, open: () => ({ async readBytes() { return new Uint8Array(2); }, close() { closed++; } }) } as never, 1)); assert.equal(closed, 3);
});

test('portable backup copy authenticates before saving and independently verifies returned encrypted artifact without retaining a password', () => fixture(async path => {
  const payload = await capture(path), password = 'separate manual backup passphrase', encrypted = await sealBackup(payload, password, async n => new Uint8Array(n).fill(9)); let saves = 0;
  const session = createDataManagementSession({ unavailableReason: () => null, readArtifact: async () => encrypted, validateImage: async () => {}, capture: async () => payload, exportFile: async () => {},
    saveFile: async (bytes, extension) => { assert.equal(extension, 'tkmoneybackup'); assert.ok(!strFromU8(bytes).includes('accounts')); saves++; return bytes; } });
  assert.equal(await session.copyBackup('a'.repeat(32), 'wrong long manual password'), false); assert.equal(saves, 0);
  assert.equal(await session.copyBackup('a'.repeat(32), password), true); assert.equal(saves, 1); assert.ok(!JSON.stringify(session.getSnapshot()).includes(password));
}));

test('stale import selection and confirmation cannot execute after cancellation or a replacement preview', () => fixture(async path => {
  const payload = await capture(path); let release!: () => void, imports = 0; const held = new Promise<void>(r => { release = r; });
  const session = createDataManagementSession({ unavailableReason: () => null, readArtifact: async () => '', validateImage: async () => {}, capture: async () => payload, exportFile: async () => {},
    pickImport: async () => { await held; return { bytes: encodeRecords([], 'json'), format: 'json' as const }; }, importRecords: async () => { imports++; return { created: 0, duplicates: 0 }; } });
  const task = session.prepareImport(); session.clearPreview(); release(); assert.equal(await task, false);
  assert.equal(await session.confirmImport(true, { accounts: 0, duplicates: 0, items: [], format: 'json' }), false); assert.equal(imports, 0);
}));

test('read-only storage inspection preserves verified counts when filesystem measurement is unavailable', () => fixture(async path => {
  await seedSix(path); const payload = await capture(path);
  const session = createDataManagementSession({ unavailableReason: () => null, readArtifact: async () => '', validateImage: async () => {}, capture: async () => payload, exportFile: async () => {}, listFiles: async () => { throw Error('filesystem unavailable'); } });
  await session.inspectStorage(); const report = session.getSnapshot().storageReport;
  assert.ok(report);
  assert.equal(report.accounts, 7);
  assert.equal(report.active, 6);
  assert.equal(report.archived, 1);
  assert.equal(report.accounts, report.active + report.archived);
  assert.equal(report.backupBytes, null);
  assert.equal(report.backups, null);
  assert.equal(report.cloud, undefined);
}));

test('import claim blocks concurrent Save, backup, reminder and close requests until existing journal commits settle', () => fixture(async path => {
  await seedSix(path); const rows = publicFinancialRecords(await capture(path)).filter(r => r.account_id === 'cash'); let release!: () => void, entered!: () => void, hold = true;
  const waiting = new Promise<void>(r => { release = r; }), ready = new Promise<void>(r => { entered = r; });
  const target = createV11DevelopmentAccountComposition(async () => { const raw = driver(path + '.concurrent'); return { ...raw, async run(sql, params) { if (hold && /INSERT INTO pending_account_create/iu.test(sql)) { hold = false; entered(); await waiting; } return raw.run(sql, params); } }; }, work => work('INR'), syntheticScheduler, () => new Date(at));
  try { await target.initialize(); const view = target.getSnapshot(); assert.equal(view.status, 'runtime'); if (view.status !== 'runtime') return;
    const importing = target.importCashRecords(rows, prefs, await fingerprintFor(target, rows)); await ready;
    assert.equal(view.runtime.attachEditor(() => { throw Error('must not enter'); }), null); assert.equal(await target.close(), false); await assert.rejects(target.captureBackup(c => c()));
    await assert.rejects(target.getReminders()!.load('card')); release(); assert.equal((await importing).created, 1);
  } finally { release(); await target.close(); }
}));

test('lost import commit response preserves the original committed journal/receipt and does not replay automatically', () => fixture(async path => {
  const { DatabaseSync } = await import('node:sqlite'); await seedSix(path); const records = publicFinancialRecords(await capture(path)).filter(r => r.account_id === 'cash'); let injected = false;
  const target = createV11DevelopmentAccountComposition(async () => driver(path + '.lost', { afterExec(sql) { if (sql !== 'COMMIT' || injected) return;
    const read = new DatabaseSync(path + '.lost'); try { if (read.prepare("SELECT name FROM sqlite_schema WHERE name='pending_account_create'").get() && read.prepare("SELECT 1 FROM pending_account_create WHERE phase='committed'").get()) { injected = true; throw Error('lost import commit response'); } } finally { read.close(); } } }), work => work('INR'), syntheticScheduler, () => new Date(at));
  await target.initialize(); await assert.rejects(target.importCashRecords(records, prefs, await fingerprintFor(target, records))); assert.equal(injected, true);
  const reopened = createSharedV12ReminderOwner(async () => driver(path + '.lost')); try { await reopened.initialize(); const observed = await reopened.inspect(); assert.equal(observed.create.status, 'committed'); assert.equal((await reopened.list()).length, 2); } finally { await reopened.close(); }
}));

test('malformed XLSX XML rejection stays bounded for repeated tag starts without a closing bracket', () => fixture(async path => {
  const entries = unzipSync(encodeRecords(publicFinancialRecords(await capture(path)), 'xlsx'));
  entries['xl/worksheets/sheet1.xml'] = strToU8('<a'.repeat(40000));
  const malicious = zipSync(entries), start = performance.now();
  assert.throws(() => parseRecords(malicious, 'xlsx'));
  assert.ok(performance.now() - start < 2000, '80 KiB malformed XML must reject without quadratic rescanning');
}));

test('import sample is a supported synthetic zero-balance CSV and never captures personal data', () => fixture(async path => {
  const payload = await capture(path);
  const rows = parseRecords(createImportSample(), 'csv');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].name, 'Sample Cash');
  assert.equal(rows[0].minor_units, '0');
  assert.equal(planCashImport(rows, payload.database, prefs, at).commands.length, 1);
  let captures = 0, saves = 0;
  const session = createDataManagementSession({ unavailableReason: () => null, readArtifact: async () => '', validateImage: async () => {}, capture: async () => { captures++; return payload; }, exportFile: async () => {},
    saveFile: async (bytes, extension) => { assert.equal(extension, 'csv'); assert.deepEqual(parseRecords(bytes, 'csv'), rows); saves++; return bytes; } });
  assert.equal(await session.saveImportSample(), true);
  assert.equal(captures, 0); assert.equal(saves, 1); assert.equal(session.getSnapshot().busy, false);
}));

test('cancelled import picker releases busy state without a preview or financial write', async () => {
  let captures = 0;
  const session = createDataManagementSession({ unavailableReason: () => null, readArtifact: async () => '', validateImage: async () => {}, capture: async () => { captures++; throw Error('Unexpected capture'); }, exportFile: async () => {},
    pickImport: async () => { throw Error('File selection cancelled'); } });
  assert.equal(await session.prepareImport(), false);
  assert.equal(session.getSnapshot().busy, false);
  assert.equal(session.getSnapshot().error, null);
  assert.equal(session.getSnapshot().importPreview, null);
  assert.equal(captures, 0);
});

test('restore inventory is independent of financial capture and picker cancellation differs from failure', async () => {
  let captures = 0, mode = 'cancel';
  const id = 'a'.repeat(32);
  const session = createDataManagementSession({
    unavailableReason: () => null, readArtifact: async () => '', validateImage: async () => {},
    capture: async () => { captures++; throw Error('must not capture'); }, exportFile: async () => {},
    listLocalBackups: async () => [{ id: id + '.tkmoneybackup', bytes: 10, status: 'not-rechecked' }, { id: id + '.incomplete', bytes: 10, status: 'incomplete' }],
    pickBackup: async () => { throw Error(mode === 'cancel' ? 'File selection cancelled' : 'Permission denied'); },
  });
  await session.inspectLocalBackups();
  assert.equal(session.getSnapshot().restoreInventory?.length, 1);
  assert.equal(captures, 0);
  assert.equal(await session.pickBackup(), null); assert.equal(session.getSnapshot().error, null);
  mode = 'failure';
  assert.equal(await session.pickBackup(), null); assert.match(session.getSnapshot().error ?? '', /Could not open/);
  assert.equal(session.getSnapshot().busy, false);
  session.clearPreview(); assert.equal(session.getSnapshot().restoreInventory, undefined);
});

test('changed source identity conflicts and stale confirmation writes nothing under exclusive owner', () => fixture(async path => {
  await seedSix(path);
  const rows = publicFinancialRecords(await capture(path)).filter(r => r.account_id === 'cash');
  const target = createV11DevelopmentAccountComposition(async () => driver(path + '.identity'), work => work('INR'), syntheticScheduler, () => new Date(at));
  try {
    await target.initialize();
    const fingerprint = await fingerprintFor(target, rows);
    assert.equal((await target.importCashRecords(rows, prefs, fingerprint)).created, 1);
    await assert.rejects(target.importCashRecords(rows, prefs, fingerprint), /Import preview changed/);
    const changed = rows.map(r => r.record_type === 'account' ? { ...r, name: 'Changed Cash' } : r);
    await assert.rejects(target.importCashRecords(changed, prefs, fingerprint), /Import preview changed/);
    assert.equal((await target.captureBackup(c => c())).accountCount, 2);
    assert.equal((await target.importCashRecords(rows, prefs, await fingerprintFor(target, rows))).duplicates, 1);
  } finally { await target.close(); }
}));
