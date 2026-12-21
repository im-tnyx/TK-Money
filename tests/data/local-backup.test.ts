import { createLocalExpoReminderApi, type LocalExpoNotificationSdk } from '../../src/platform/reminders/native-payment-reminder-scheduler';
import { createExpoPaymentReminderPort } from '../../src/platform/reminders/expo-payment-reminder-port';
import { createPaymentReminderScheduler } from '../../src/platform/reminders/payment-reminder-scheduler';
import { createDeviceReminderContextReader } from '../../src/platform/reminders/device-reminder-context';
import { createSharedV11ReminderOwner } from '../../src/data/accounts/shared-v11-reminder-owner';
import { createV11DevelopmentAccountComposition, type ReminderSchedulerFactory } from '../../src/platform/accounts/isolated-account-upgrade-orchestrator';
import { DEFAULT_REMINDER_RULES } from '../../src/domain/reminders/payment-reminder';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { type SqliteDriver, type SqliteValue } from '../../src/data/sqlite/database';
import { createGuardedCreditCardFixtureDatabase, createGuardedOutstandingCardFixtureDatabase,
  createGuardedWalletFixtureDatabase, createGuardedLoanFixtureDatabase, createGuardedInvestmentFixtureDatabase } from '../../src/data/sqlite/account-upgrade';
import { createIsolatedSharedV6AccountOwner, createIsolatedSharedV9AccountOwner, createIsolatedSharedV10AccountOwner,
  type SharedV10CreateCommand } from '../../src/data/accounts/shared-v6-account-journal';
import type { CashCreateCommand } from '../../src/domain/accounts/cash/create-command';
import type { BankCreateCommand } from '../../src/domain/accounts/bank/create-command';
import type { BankLifecycleCommand } from '../../src/domain/accounts/bank/lifecycle-command';
import type { CreditCardCreateCommand } from '../../src/domain/accounts/credit-card/create-command';
import type { CreditCardOutstandingCreateCommand } from '../../src/domain/accounts/credit-card/outstanding-create-codec';
import type { WalletCreateCommand } from '../../src/domain/accounts/wallet/create-codec';
import { BASIC_LOAN_CALCULATION_MODEL } from '../../src/domain/accounts/loan/basic-amortization';
import { BASIC_LOAN_OPENING_ATTESTATION, prepareBasicLoanOpening } from '../../src/domain/accounts/loan/basic-opening';
import { captureNewBasicLoanCreate, type BasicLoanCreateCommand } from '../../src/domain/accounts/loan/create-codec';
import { BASIC_INVESTMENT_OPENING_MODEL, BASIC_INVESTMENT_OPENING_ATTESTATION, prepareBasicInvestmentOpening } from '../../src/domain/accounts/investment/basic-opening';
import { captureNewBasicInvestmentCreate, captureBasicInvestmentCreateSnapshot, type BasicInvestmentCreateCommand } from '../../src/domain/accounts/investment/create-codec';
import { captureRetainedInvestmentEnteredTerms } from '../../src/domain/accounts/investment/entered-terms';

const date = '2026-12-09', at = '2026-12-09T00:00:00.000Z';
type Faults = { afterExec?: (sql: string) => void; afterRun?: (sql: string) => void };
function driver(path: string, faults: Faults = {}): SqliteDriver {
  const db = new DatabaseSync(path);
  return { exec: async sql => { db.exec(sql); faults.afterExec?.(sql); },
    first: async <T>(sql: string, params: readonly SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
    all: async <T>(sql: string, params: readonly SqliteValue[]) => db.prepare(sql).all(...params) as T[],
    run: async (sql, params) => { const changes = Number(db.prepare(sql).run(...params).changes); faults.afterRun?.(sql); return { changes }; },
    close: async () => { db.close(); } };
}
const priorOwner = (path: string) => createIsolatedSharedV9AccountOwner(async () => driver(path));
const owner = (path: string, faults: Faults = {}) => createIsolatedSharedV10AccountOwner(async () => driver(path, faults));
const loanFoundation = (path: string) => createGuardedLoanFixtureDatabase(async () => driver(path));
const investmentFoundation = (path: string) => createGuardedInvestmentFixtureDatabase(async () => driver(path));
type Owner = ReturnType<typeof owner>;

async function migrateV8(path: string) {
  const db = createGuardedWalletFixtureDatabase(async () => driver(path));
  try { await db.initialize(); } finally { await db.close(); }
}
async function migrateV9(path: string) {
  const db = loanFoundation(path);
  try { await db.initialize(); } finally { await db.close(); }
}
async function migrateV10(path: string) {
  const db = investmentFoundation(path);
  try { await db.initialize(); } finally { await db.close(); }
}
async function fixture(work: (path: string) => Promise<void>, freshV10 = true) {
  const dir = mkdtempSync(join(tmpdir(), 'tk-investment-v10-'));
  try { const path = join(dir, 'synthetic.db'); if (freshV10) await migrateV10(path); await work(path); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}
const oldTables = ['accounts', 'ledger_events', 'ledger_entries', 'account_create_operations',
  'bank_payment_modes', 'bank_create_evidence', 'bank_lifecycle_operations', 'bank_mode_identities',
  'credit_card_metadata', 'credit_card_create_evidence', 'credit_card_outstanding_metadata',
  'credit_card_outstanding_create_evidence', 'wallet_create_evidence', 'loan_create_evidence', 'investment_create_evidence', 'pending_account_create', 'pending_bank_lifecycle'];
function rows(path: string, tables: readonly string[] = oldTables) {
  const db = new DatabaseSync(path);
  try { return tables.map(table => db.prepare('SELECT * FROM ' + table + ' ORDER BY 1').all()); }
  finally { db.close(); }
}
function schema(path: string) {
  const db = new DatabaseSync(path);
  try { return { version: db.prepare('PRAGMA user_version').get()?.user_version,
    objects: db.prepare("SELECT name,type,sql FROM sqlite_schema WHERE substr(name,1,7)<>'sqlite_' ORDER BY name").all() }; }
  finally { db.close(); }
}
function raw(path: string, work: (db: DatabaseSync) => void) {
  const db = new DatabaseSync(path);
  try { db.exec('PRAGMA foreign_keys=ON'); work(db); } finally { db.close(); }
}
const common = (id: string, amount: string) => ({ accountId: id, name: id, currency: 'INR' as const,
  effectiveDate: date, operationKey: 'create:' + id, opening: amount === '0' ? null :
    { eventId: 'event:' + id, entryId: 'entry:' + id, operationKey: 'opening:' + id, recordedAt: at } });
const cash = (): CashCreateCommand => ({ ...common('cash', '100'), kind: 'cash', openingAmount: '100' });
const bank = (): BankCreateCommand => ({ ...common('bank', '-12.34'), kind: 'bank', openingAmount: '-12.34',
  paymentModes: [{ id: 'bank:upi', kind: 'upi', name: 'Daily' }] });
const card = (): CreditCardOutstandingCreateCommand => ({ ...common('card', '7500'), kind: 'credit-card',
  payloadVersion: 4, creditLimit: '50000', outstandingAmount: '7500', billingDay: 1, dueDay: 15 });
const legacy = (): CreditCardCreateCommand => ({ ...common('legacy', '25.67'), kind: 'credit-card', creditLimit: '1000',
  availableLimit: { amount: '900', observedAt: at, source: 'manual-confirmed' },
  confirmedOpeningDebt: '25.67', billingDay: 31, dueDay: 15 });
const wallet = (id = 'wallet', amount = '25.67'): WalletCreateCommand => ({ ...common(id, amount), kind: 'wallet',
  payloadVersion: 5, openingAmount: amount });
const rename: BankLifecycleCommand = { kind: 'bank.rename', accountId: 'bank', expectedRevision: 0,
  operationKey: 'rename:bank', name: 'Renamed' };
async function save(journal: Owner, command: SharedV10CreateCommand) {
  try { assert.equal((await journal.stage(command)).status, 'prepared'); } catch (error) { throw new Error('stage ' + command.kind + ' ' + command.accountId, { cause: error }); }
  try { assert.equal((await journal.commit(command)).status, 'committed'); } catch (error) { throw new Error('commit ' + command.kind + ' ' + command.accountId, { cause: error }); }
  await journal.list(); await journal.acknowledge(command);
}
function loan(id = 'loan', currency = 'INR', zero = false): BasicLoanCreateCommand {
  const terms = { name: id, currency, principal: '100000', emiAmount: '5000',
    fees: '1000', otherCharges: '500', interestRate: '12', startDate: '2025-12-09', firstEmiDate: '2026-01-09' };
  const model = BASIC_LOAN_CALCULATION_MODEL;
  const effectiveDate = zero ? '2027-11-09' : date;
  const preview = prepareBasicLoanOpening({ model, terms, asOf: effectiveDate });
  assert.equal(preview.status, 'confirmation-required');
  return captureNewBasicLoanCreate({ ...terms, kind: 'loan', payloadVersion: 6, accountId: id, model,
    effectiveDate, confirmation: { attestation: BASIC_LOAN_OPENING_ATTESTATION, confirmationKey: preview.confirmationKey },
    operationKey: 'create:' + id, opening: zero ? null : { eventId: 'event:' + id, entryId: 'entry:' + id, operationKey: 'opening:' + id, recordedAt: at } }).command;
}

function counts(path: string) {
  return rows(path, ['accounts', 'ledger_events', 'ledger_entries', 'account_create_operations',
    'investment_create_evidence', 'pending_account_create', 'pending_bank_lifecycle']).map(table => table.length);
}


function investment(id = 'investment', currency = 'INR', zero = false): BasicInvestmentCreateCommand {
  const terms = { name: id, currency, amount: zero ? '0' : '100000.25',
    startDate: '2025-12-09', tenure: zero ? '' : '36' };
  const model = BASIC_INVESTMENT_OPENING_MODEL;
  const preview = prepareBasicInvestmentOpening({ model, terms, asOf: date });
  assert.equal(preview.status, 'confirmation-required');
  return captureNewBasicInvestmentCreate({ ...terms, kind: 'investment', payloadVersion: 7, accountId: id, model,
    effectiveDate: date, confirmation: { attestation: BASIC_INVESTMENT_OPENING_ATTESTATION, confirmationKey: preview.confirmationKey },
    operationKey: 'create:' + id, opening: zero ? null : { eventId: 'event:' + id, entryId: 'entry:' + id, operationKey: 'opening:' + id, recordedAt: at } }).command;
}


const noNative: ReminderSchedulerFactory = () => ({
  async reconcile(accountId) { return { status: 'retry-required', accountId, reason: 'observation', scheduled: 0, cancelled: 0 }; },
  async requestPermission() { return { status: 'retry-required' }; },
});
const composition = (path: string, factory: ReminderSchedulerFactory = noNative) => createV11DevelopmentAccountComposition(
  async () => driver(path), work => work('INR'), factory, () => new Date(at));
const v11 = (path: string) => createSharedV11ReminderOwner(async () => driver(path));


import { captureV11Snapshot } from '../../src/data/backup/snapshot';
import { verifyBackupCryptoCapabilities, makeBackupPayload, openBackup, sealBackup, backupDigest, BACKUP_ITERATIONS, validateBackupPayload, type BackupPayload } from '../../src/data/backup/container';
import { deriveV2PasswordRoot, inspectBackupVersionForReview, openV2Backup, sealV2Backup } from '../../src/data/backup/v2-container';
import { encodeRecoveryCode, recoveryKeyId } from '../../src/data/backup/v2-recovery';
import { BACKUP_PREFERENCE_KEYS } from '../../src/data/backup/preference-keys';
import { createPreferenceAdmission } from '../../src/data/preferences/preference-admission';
import { createBackupArtifacts, type BackupFiles } from '../../src/data/backup/artifacts';
import { createBackupSession } from '../../src/data/backup/session';
import { randomBytes, createDecipheriv, pbkdf2Sync, hkdfSync } from 'node:crypto';
import { gcm } from '@noble/ciphers/aes.js';
import { pbkdf2 } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { MAX_V2_CONTAINER_BYTES, v2PayloadAAD, v2WrapAAD } from '../../src/data/backup/v2-contract';

const pass = 'several unrelated backup words';
const random = async (size: number) => new Uint8Array(randomBytes(size));
const preferences = BACKUP_PREFERENCE_KEYS.map((key, i) => [key, i === 0 ? '{  "raw": "unaltered" }' : i % 2 ? null : 'legacy-value'] as const);
async function payload(path: string): Promise<BackupPayload> {
  const current = v11(path);
  try { await current.initialize(); return makeBackupPayload(await current.captureBackup(), preferences, at); }
  finally { await current.close(); }
}
function memoryFiles(failAt = '') {
  const saved = new Map<string, string>([['older', 'preserve']]);
  const temporary = new Map<string, string>();
  const files: BackupFiles = {
    async list() { return []; },
    async create(id, value) { if (failAt === 'write') throw new Error('ENOSPC'); temporary.set(id, value); },
    async finalize(id) { if (failAt === 'finalize') throw new Error('lost rename response'); saved.set(id, temporary.get(id)!); temporary.delete(id); },
    async read(id, stage) { if (failAt === 'read') throw new Error('read failed'); return (stage === 'incomplete' ? temporary : saved).get(id)!; },
  };
  return { files, saved, temporary };
}

test('independent AES-256-GCM and PBKDF2 SHA256 known-answer vectors', async () => {
  assert.equal(bytesToHex(gcm(new Uint8Array(32), new Uint8Array(12)).encrypt(new Uint8Array())), '530f8afbc74536b9a963b4f1c4cb738b');
  assert.equal(bytesToHex(pbkdf2(sha256, 'password', 'salt', { c: 1, dkLen: 32 })), '120fb6cffcf8b32c43e7225256c4f837a86548c92ccc35480805987cb70be17b');
  assert.equal(BACKUP_ITERATIONS, 600000);
  await verifyBackupCryptoCapabilities(random);
  await assert.rejects(verifyBackupCryptoCapabilities(async size => new Uint8Array(size === 32 ? 1 : size)));
});

test('complete six-group encrypted V11 logical round trip preserves exact SQL types, archived records, receipts and seven raw preferences', async () => fixture(async path => {
  const prior = owner(path);
  try {
    for (const command of [cash(), bank(), card(), wallet(), loan(), investment(), { ...cash(), ...common('archived', '0'), openingAmount: '0', opening: null }]) await save(prior, command as SharedV10CreateCommand);
    await prior.manageCash({ kind: 'cash.archive', accountId: 'archived', expectedName: 'archived' });
  } finally { await prior.close(); }
  const current = v11(path);
  await current.reminders.save({ payloadVersion: 1, accountId: 'card', operationKey: 'backup:reminder', expectedRevision: 0, expectedDueDay: 15, rules: DEFAULT_REMINDER_RULES });
  await current.close();
  const original = await payload(path), before = rows(path), encrypted = await sealBackup(original, pass, random);
  assert.ok(!encrypted.includes('unrelated')); assert.ok(!encrypted.includes('canonical_payload'));
  const decrypted = await openBackup(encrypted, pass);
  assert.deepEqual(decrypted, original);
  assert.deepEqual(decrypted.preferences, preferences);
  // Independent Node crypto implementation decrypts exact authenticated payload.
  const envelope = JSON.parse(encrypted), meta = envelope.metadata, ciphertext = Buffer.from(envelope.ciphertext, 'hex');
  const key = pbkdf2Sync(pass, Buffer.from(meta.salt, 'hex'), 600000, 32, 'sha256');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(meta.nonce, 'hex'));
  decipher.setAAD(Buffer.from(JSON.stringify(meta))); decipher.setAuthTag(ciphertext.subarray(-16));
  assert.deepEqual(JSON.parse(Buffer.concat([decipher.update(ciphertext.subarray(0, -16)), decipher.final()]).toString()), original); key.fill(0);
  const copyPath = path + '.roundtrip', db = new DatabaseSync(copyPath, { enableForeignKeyConstraints: false });
  try {
    // Test-only reconstruction, never an application Restore capability.
    db.exec('BEGIN');
    for (const object of decrypted.database.schema.filter(r => r.type === 'table')) db.exec(object.sql);
    for (const table of decrypted.database.tables) {
      const insert = db.prepare('INSERT INTO ' + table.name + ' VALUES (' + table.columns.map(() => '?').join(',') + ')');
      for (const row of table.rows) insert.run(...row.map(c => c.type === 'integer' ? BigInt(c.value!) : c.value));
    }
    for (const object of decrypted.database.schema.filter(r => r.type !== 'table')) db.exec(object.sql);
    db.exec('PRAGMA user_version=11; COMMIT; PRAGMA foreign_keys=ON');
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  } finally { db.close(); }
  const reconstructed = await payload(copyPath);
  assert.deepEqual(reconstructed.database.tables, original.database.tables);
  assert.deepEqual(reconstructed.database.schema, original.database.schema);
  assert.deepEqual(rows(path), before);
  assert.equal(new Set(original.database.tables.find(t => t.name === 'accounts')!.rows.map(r => r[2].value)).size, 6);
  await assert.rejects(openBackup(encrypted, 'a different long password'));
  const bad = JSON.parse(encrypted); bad.ciphertext = (bad.ciphertext[0] === 'a' ? 'b' : 'a') + bad.ciphertext.slice(1);
  await assert.rejects(openBackup(JSON.stringify(bad), pass));
  bad.metadata.iterations = 1; await assert.rejects(openBackup(JSON.stringify(bad), pass));
  await assert.rejects(openBackup(encrypted.slice(0, -5), pass));
}));

test('inactive v2 Off/On codec restores a six-group V11 image on an independent device without original device custody', async () => fixture(async path => {
  const prior = owner(path);
  try {
    for (const command of [cash(), bank(), card(), wallet(), loan(), investment(),
      { ...cash(), ...common('archived', '0'), openingAmount: '0', opening: null }])
      await save(prior, command as SharedV10CreateCommand);
    await prior.manageCash({ kind: 'cash.archive', accountId: 'archived', expectedName: 'archived' });
  } finally { await prior.close(); }
  const original = await payload(path), before = rows(path);
  const device = new Uint8Array(randomBytes(32)), recovery = new Uint8Array(randomBytes(32));
  const salt = new Uint8Array(randomBytes(16)), passwordRoot = await deriveV2PasswordRoot(pass, salt);
  const code = encodeRecoveryCode(recovery);
  try {
    for (const mode of ['off', 'on'] as const) {
      const raw = await sealV2Backup(original, mode, { device: { keyId: '1'.repeat(32), root: device },
        recovery: { root: recovery }, ...(mode === 'on' ? { password: { keyId: '2'.repeat(32), root: passwordRoot, salt } } : {}) }, random);
      assert.equal(inspectBackupVersionForReview(raw), 2);
      assert.ok(!raw.includes('archived') && !raw.includes('legacy-value'));
      assert.deepEqual(await openV2Backup(raw, { kind: 'device', keyId: '1'.repeat(32), root: device }), original);
      // A separate process/device needs only the exported bytes and independently retained code.
      assert.deepEqual(await openV2Backup(raw, { kind: 'recovery-code', code }), original);
      await assert.rejects(openV2Backup(raw, { kind: 'recovery-code', code: encodeRecoveryCode(new Uint8Array(32).fill(7)) }));
      await assert.rejects(openV2Backup(raw, { kind: 'device', keyId: '1'.repeat(32), root: new Uint8Array(32) }));
      if (mode === 'on') {
        assert.deepEqual(await openV2Backup(raw, { kind: 'password', password: pass }), original);
        await assert.rejects(openV2Backup(raw, { kind: 'password', password: 'different long password words' }));
      } else await assert.rejects(openV2Backup(raw, { kind: 'password', password: pass }));
      const parsed = JSON.parse(raw), header = parsed.metadata, recipients = parsed.recipients;
      assert.equal(header.recoveryKeyId, recoveryKeyId(recovery));
      // Node's independent HKDF/AES implementation authenticates the candidate Noble writer.
      const recipient = recipients[1];
      const { wrappedKey: _wrappedKey, ...descriptor } = recipient;
      const nodeKey = Buffer.from(hkdfSync('sha256', recovery, Buffer.from(header.backupId, 'hex'),
        Buffer.from(v2WrapAAD(header, descriptor)), 32));
      const wrapped = Buffer.from(recipient.wrappedKey, 'hex');
      const unwrap = createDecipheriv('aes-256-gcm', nodeKey, Buffer.from(recipient.wrapNonce, 'hex'));
      unwrap.setAAD(Buffer.from(v2WrapAAD(header, descriptor)));
      unwrap.setAuthTag(wrapped.subarray(-16));
      const dek = Buffer.concat([unwrap.update(wrapped.subarray(0, -16)), unwrap.final()]);
      const encrypted = Buffer.from(parsed.ciphertext, 'hex');
      const decipher = createDecipheriv('aes-256-gcm', dek, Buffer.from(header.payloadNonce, 'hex'));
      decipher.setAAD(Buffer.from(v2PayloadAAD(header, recipients)));
      decipher.setAuthTag(encrypted.subarray(-16));
      assert.deepEqual(JSON.parse(Buffer.concat([decipher.update(encrypted.subarray(0, -16)), decipher.final()]).toString()), original);
      nodeKey.fill(0); dek.fill(0);
      const altered = { ...parsed, metadata: { ...header, version: 1 } };
      assert.throws(() => inspectBackupVersionForReview(JSON.stringify(altered)));
      await assert.rejects(openBackup(raw, pass)); // No v2-to-v1 fallback.
      const removed = { ...parsed, recipients: recipients.slice(0, 1) };
      await assert.rejects(openV2Backup(JSON.stringify(removed), { kind: 'recovery-code', code }));
      const inserted = { ...parsed, recipients: [...recipients, recipients[0]] };
      await assert.rejects(openV2Backup(JSON.stringify(inserted), { kind: 'recovery-code', code }));
      const replaced = { ...parsed, recipients: recipients.map((recipient: { wrappedKey: string }, index: number) =>
        index === 1 ? { ...recipient, wrappedKey: '0'.repeat(96) } : recipient) };
      await assert.rejects(openV2Backup(JSON.stringify(replaced), { kind: 'recovery-code', code }));
      const downgraded = { ...parsed, metadata: { ...header, mode: mode === 'on' ? 'off' : 'on' } };
      await assert.rejects(openV2Backup(JSON.stringify(downgraded), { kind: 'recovery-code', code }));
      const other = JSON.parse(await sealV2Backup(original, mode, { device: { keyId: '1'.repeat(32), root: device },
        recovery: { root: recovery }, ...(mode === 'on' ? { password: { keyId: '2'.repeat(32), root: passwordRoot, salt } } : {}) }, random));
      const transplanted = { ...parsed, recipients: recipients.map((recipient: unknown, index: number) =>
        index === 1 ? other.recipients[1] : recipient) };
      await assert.rejects(openV2Backup(JSON.stringify(transplanted), { kind: 'device', keyId: '1'.repeat(32), root: device }));
      const unsupported = { ...parsed, metadata: { ...header, suite: 'AES-ECB' } };
      await assert.rejects(openV2Backup(JSON.stringify(unsupported), { kind: 'recovery-code', code }));
      if (mode === 'on') {
        const excessive = { ...parsed, recipients: recipients.map((recipient: unknown, index: number) =>
          index === 2 ? { ...recipient as object, iterations: 2_000_000 } : recipient) };
        await assert.rejects(openV2Backup(JSON.stringify(excessive), { kind: 'password', password: pass }));
      }
    }
    await assert.rejects(openV2Backup('x'.repeat(MAX_V2_CONTAINER_BYTES + 1), { kind: 'recovery-code', code }));
    const v1 = await sealBackup(original, pass, random);
    assert.equal(inspectBackupVersionForReview(v1), 1);
    assert.deepEqual(await openBackup(v1, pass), original);
    await assert.rejects(sealV2Backup(original, 'off', { device: { keyId: '1'.repeat(32), root: device },
      recovery: { root: recovery } }, async size => new Uint8Array(size - 1)));
    await assert.rejects(sealV2Backup(original, 'off', { device: { keyId: '1'.repeat(32), root: device },
      recovery: { root: recovery } }, async size => new Uint8Array(size))); // Reused payload/wrap nonce.
    assert.deepEqual(rows(path), before);
    assert.deepEqual(original.preferences, preferences);
    assert.equal(new Set(original.database.tables.find(t => t.name === 'accounts')!.rows.map(r => r[2].value)).size, 6);
  } finally { device.fill(0); recovery.fill(0); salt.fill(0); passwordRoot.fill(0); }
}));

for (const committed of [false, true]) test('pending recovery refuses backup without changing ' + (committed ? 'committed' : 'prepared') + ' evidence', async () => fixture(async path => {
  const current = v11(path); await current.initialize(); await current.stage(wallet()); if (committed) await current.commit(wallet());
  const before = rows(path);
  try { await assert.rejects(current.captureBackup()); assert.deepEqual(rows(path), before); }
  finally { await current.close(); }
}));

test('owner claim blocks financial editor/reminder/close and duplicate snapshots until preferences release', async () => fixture(async path => {
  const current = composition(path); await current.initialize();
  const view = current.getSnapshot(); assert.equal(view.status, 'runtime'); if (view.status !== 'runtime') return;
  let release!: () => void, entered!: () => void;
  const held = new Promise<void>(r => { release = r; }), ready = new Promise<void>(r => { entered = r; });
  try {
    const task = current.captureBackup(async capture => { entered(); await held; return capture(); }); await ready;
    assert.equal(view.runtime.attachEditor(() => { throw Error('not entered'); }), null);
    assert.equal(await view.runtime.refresh(), false); assert.equal(await current.close(), false);
    await assert.rejects(current.captureBackup(capture => capture()));
    release(); assert.equal((await task).schemaVersion, 11);
    assert.equal(await view.runtime.refresh(), true);
  } finally { release(); await current.close(); }
}, false));

test('preference snapshot waits admitted writes, rejects new writes and always releases', async () => {
  const lane = createPreferenceAdmission(); let release!: () => void;
  const task = lane.write(() => new Promise<void>(r => { release = r; }));
  await Promise.resolve(); let observed = false;
  const capture = lane.snapshot(async () => { observed = true; });
  await assert.rejects(lane.write(async () => {})); assert.equal(observed, false);
  release(); await task; await capture; assert.equal(observed, true);
  await assert.rejects(lane.snapshot(async () => { throw Error('read failed'); }));
  await lane.write(async () => {});
});

for (const failure of ['write', 'finalize', 'read']) test('artifact ' + failure + ' failure preserves all earlier backups', async () => fixture(async path => {
  const source = await payload(path), store = memoryFiles(failure), artifacts = createBackupArtifacts(store.files, random);
  await assert.rejects(artifacts.create(async () => source, pass, () => {}));
  assert.equal(store.saved.get('older'), 'preserve');
}));

test('duplicate artifact request does not capture twice; history stays unverified; complete readback required', async () => fixture(async path => {
  const source = await payload(path), store = memoryFiles(), artifacts = createBackupArtifacts(store.files, random);
  let release!: () => void, captures = 0;
  const task = artifacts.create(async () => { captures++; await new Promise<void>(r => { release = r; }); return source; }, pass, () => {});
  await assert.rejects(artifacts.create(async () => source, pass, () => {}));
  release(); const receipt = await task;
  assert.equal(captures, 1); assert.ok(receipt.bytes > 0); assert.equal(store.saved.get('older'), 'preserve');
  const session = createBackupSession({ unavailableReason: () => null, verifyCapabilities: async () => {}, capture: async () => source, create: async () => receipt, history: async () => [] });
  await session.inspect();
  assert.equal(await session.create(pass, pass), true); assert.ok(session.getSnapshot().receipt);
  await session.inspect(); assert.equal(session.getSnapshot().receipt, null);
}));

test('manual session admits only matching transient credentials and completes through authenticated artifact receipt', async () => fixture(async path => {
  const source = await payload(path), store = memoryFiles();
  const phases: string[] = [];
  let captures = 0, writes = 0;
  const artifacts = createBackupArtifacts({ ...store.files,
    async create(id, content) { writes++; await store.files.create(id, content); },
  }, random);
  const session = createBackupSession({ unavailableReason: () => null, verifyCapabilities: async () => {},
    capture: async () => { captures++; return source; },
    create: (capture, password, progress) => artifacts.create(capture, password, progress),
    history: () => artifacts.history(),
  });
  session.subscribe(() => { if (session.getSnapshot().busy) phases.push(session.getSnapshot().phase); });
  await session.inspect();
  const inspectedCaptures = captures;
  assert.equal(await session.create('short', 'short'), false);
  assert.equal(await session.create(pass, pass + ' mismatch'), false);
  assert.equal(captures, inspectedCaptures); assert.equal(writes, 0);
  assert.equal(await session.create(pass, pass), true);
  const receipt = session.getSnapshot().receipt;
  assert.ok(receipt); assert.equal(writes, 1); assert.equal(captures, inspectedCaptures + 1);
  assert.equal(store.saved.get('older'), 'preserve');
  const saved = store.saved.get(receipt.id);
  assert.ok(saved); assert.equal(receipt.bytes, saved.length);
  assert.equal((await openBackup(saved, pass)).database.schemaVersion, 11);
  assert.ok(phases.some(phase => phase.includes('Capturing consistent snapshot')));
  assert.ok(phases.some(phase => phase.includes('Encrypting backup')));
  assert.ok(phases.some(phase => phase.includes('Writing encrypted backup')));
  assert.ok(phases.some(phase => phase.includes('Verifying incomplete backup')));
  assert.ok(phases.some(phase => phase.includes('Verifying saved backup')));
}));

test('payload rejects unknown tables, numeric JSON integers, changed schema and missing preferences', async () => fixture(async path => {
  const original = await payload(path);
  for (const mutate of [
    (v: BackupPayload) => { (v.database.tables as unknown[]).pop(); },
    (v: BackupPayload) => { (v.database.schema as unknown[]).pop(); },
    (v: BackupPayload) => { (v.preferences as unknown[]).pop(); },
  ]) { const changed = structuredClone(original); mutate(changed); assert.throws(() => validateBackupPayload(changed)); }
}));

test('SQLite read transaction keeps one snapshot while an external fixture connection commits in WAL mode', async () => fixture(async path => {
  const prior = owner(path); await save(prior, cash()); await prior.close();
  const migrated = v11(path); await migrated.initialize(); await migrated.close();
  raw(path, db => { db.exec('PRAGMA journal_mode=WAL'); });
  let changed = false;
  const current = createSharedV11ReminderOwner(async () => {
    const base = driver(path);
    return { ...base, async all<T>(sql: string, params: readonly SqliteValue[]) {
      if (!changed && sql.startsWith('PRAGMA table_info')) {
        changed = true;
        raw(path, db => { db.exec("UPDATE accounts SET name='After snapshot' WHERE id='cash'"); });
      }
      return base.all<T>(sql, params);
    } };
  });
  try {
    await current.initialize(); const captured = await current.captureBackup();
    assert.equal(changed, true);
    assert.equal(captured.tables.find(t => t.name === 'accounts')!.rows[0][1].value, 'cash');
    assert.equal((await current.list())[0].account.name, 'After snapshot');
  } finally { await current.close(); }
}));

test('lost finalization response survives session restart as unverified artifact without destroying old backups', async () => fixture(async path => {
  const source = await payload(path), store = memoryFiles();
  const files: BackupFiles = { ...store.files, async finalize(id) { await store.files.finalize(id); throw Error('response lost after move'); },
    async list() { return [...store.saved.keys()].filter(id => id !== 'older').map(id => ({ id, bytes: store.saved.get(id)!.length, status: 'not-rechecked' as const })); } };
  await assert.rejects(createBackupArtifacts(files, random).create(async () => source, pass, () => {}));
  const restarted = createBackupArtifacts(files, random);
  assert.equal((await restarted.history())[0].status, 'not-rechecked');
  assert.equal(store.saved.get('older'), 'preserve');
  assert.equal(store.saved.size, 2);
}));

test('tagged integer values reject numeric JSON and malformed or out-of-range decimal text', async () => fixture(async path => {
  const source = await payload(path);
  const table = source.database.tables.find(t => t.name === 'account_create_operations');
  // Empty fixture: inject a structurally shaped receipt to exercise lossless cell decoder only.
  for (const value of [123, '01', '-0', '9223372036854775808']) {
    const candidate = structuredClone(source);
    const receipts = candidate.database.tables.find(t => t.name === 'account_create_operations')!;
    (receipts.rows as unknown[]).push([{ type: 'text', value: 'key' }, { type: 'integer', value }, { type: 'text', value: 'payload' }, { type: 'text', value: 'id' }]);
    assert.throws(() => validateBackupPayload(candidate));
  }
}));

import { verifyBackupDirectory } from '../../src/platform/backup/local-backup-files';
import { resolveV10RuntimeAdmission } from '../../src/platform/accounts/v10-runtime-admission';
for (const platform of ['android', 'ios'] as const) test('backup directory requires same admitted native root: ' + platform, () => {
  const admission = resolveV10RuntimeAdmission({ platform, dev: true, executionEnvironment: 'storeClient', appOwnership: 'expo',
    expoVersion: '58', manifestRuntimeVersion: '', owner: '', slug: '', projectId: '', previewMarker: '', scopeKey: 'scope-key' });
  assert.ok(admission);
  const base = platform === 'android' ? '/data/ExperienceData/scope-key' : '/data/ExponentExperienceData/scope-key';
  verifyBackupDirectory(admission, base + '/SQLite', 'file://' + base + '/');
  assert.throws(() => verifyBackupDirectory(admission, base + '/SQLite', 'file:///unrelated/'));
  assert.throws(() => verifyBackupDirectory(admission, base.replace('scope-key', 'foreign') + '/SQLite', 'file://' + base.replace('scope-key', 'foreign') + '/'));
  assert.throws(() => verifyBackupDirectory({ ...admission }, base + '/SQLite', 'file://' + base + '/'));
});

for (const unavailable of ['storage', 'admission', 'financial recovery', 'native filesystem', 'cryptography']) test('backup availability refuses ' + unavailable + ' without starting creation', async () => {
  let creations = 0;
  const financial = ['storage', 'admission', 'financial recovery'].includes(unavailable);
  const session = createBackupSession({
    unavailableReason: () => financial ? unavailable + ' unavailable; resolve Account recovery and retry' : null,
    verifyCapabilities: async () => { if (!financial) throw Error(unavailable + ' unsupported'); },
    capture: async () => { throw Error('must not capture'); }, history: async () => [],
    create: async () => { creations++; throw Error('must not create'); },
  });
  assert.equal(session.getSnapshot().availability.status, 'unchecked');
  await session.inspect(); assert.equal(session.getSnapshot().availability.status, 'unavailable');
  assert.equal(await session.create(pass, pass), false); assert.equal(creations, 0);
  assert.match(session.getSnapshot().availability.message, /retry|Retry/);
});

test('stale readiness rechecks owner admission, async native capability loss and recovery before capture', async () => fixture(async path => {
  const source = await payload(path); let reason: string | null = null, native = true, creations = 0, captures = 0;
  const session = createBackupSession({ unavailableReason: () => reason,
    verifyCapabilities: async () => { if (!native) throw Error('crypto disappeared'); },
    capture: async () => { captures++; return source; }, history: async () => [],
    create: async () => { creations++; throw Error('must not create'); },
  });
  await session.inspect(); assert.equal(session.getSnapshot().availability.status, 'ready');
  reason = 'New financial recovery requires resolution';
  assert.equal(await session.create(pass, pass), false); assert.equal(creations, 0);
  reason = null; await session.inspect(); native = false;
  const before = captures;
  assert.equal(await session.create(pass, pass), false); assert.equal(creations, 0); assert.equal(captures, before);
  native = true; await session.inspect(); reason = 'Editor acquired'; session.invalidateAdmission();
  assert.equal(session.getSnapshot().availability.status, 'unavailable');
  reason = null; session.invalidateAdmission(); assert.equal(session.getSnapshot().availability.status, 'unavailable');
  await session.inspect(); assert.equal(session.getSnapshot().availability.status, 'ready');
}));

test('admission changing during capability await cannot start a snapshot or artifact', async () => fixture(async path => {
  const source = await payload(path); let reason: string | null = null, creating = false, creations = 0;
  const session = createBackupSession({ unavailableReason: () => reason,
    verifyCapabilities: async () => { if (creating) { await Promise.resolve(); reason = 'Pending recovery'; } },
    capture: async () => source, history: async () => [], create: async () => { creations++; throw Error('must not create'); },
  });
  await session.inspect(); creating = true;
  assert.equal(await session.create(pass, pass), false); assert.equal(creations, 0);
}));

test('failed incomplete verification never attempts finalization and preserves previous backup', async () => fixture(async path => {
  const source = await payload(path), store = memoryFiles(); let finalizations = 0;
  const artifacts = createBackupArtifacts({ ...store.files,
    async read(id, stage) { return stage === 'incomplete' ? '{truncated' : store.files.read(id, stage); },
    async finalize(id) { finalizations++; await store.files.finalize(id); },
  }, random);
  await assert.rejects(artifacts.create(async () => source, pass, () => {}));
  assert.equal(finalizations, 0); assert.equal(store.temporary.size, 1); assert.equal(store.saved.size, 1);
  assert.equal(store.saved.get('older'), 'preserve');
}));

test('temporary authentication precedes single finalization and independent final authentication', async () => fixture(async path => {
  const source = await payload(path), store = memoryFiles(), order: string[] = [];
  const artifacts = createBackupArtifacts({ ...store.files,
    async create(id, bytes) { order.push('write'); await store.files.create(id, bytes); },
    async read(id, stage) { order.push('read:' + stage); return store.files.read(id, stage); },
    async finalize(id) { order.push('finalize'); await store.files.finalize(id); },
  }, random);
  await artifacts.create(async () => source, pass, () => {});
  assert.deepEqual(order, ['write', 'read:incomplete', 'finalize', 'read:final']);
}));

for (const failAt of ['finalize', 'final-read']) test('uncertain ' + failAt + ' produces no receipt or blind retry', async () => fixture(async path => {
  const source = await payload(path), store = memoryFiles(); let moves = 0, creates = 0;
  const artifacts = createBackupArtifacts({ ...store.files,
    async finalize(id) { moves++; await store.files.finalize(id); if (failAt === 'finalize') throw Error('lost move response'); },
    async read(id, stage) { if (stage === 'final' && failAt === 'final-read') throw Error('lost final read response'); return store.files.read(id, stage); },
  }, random);
  const session = createBackupSession({ unavailableReason: () => null, verifyCapabilities: async () => {},
    capture: async () => source, history: async () => [],
    create: async (...args) => { creates++; return artifacts.create(...args); },
  });
  await session.inspect(); assert.equal(await session.create(pass, pass), false);
  assert.equal(session.getSnapshot().receipt, null); assert.equal(session.getSnapshot().availability.status, 'unavailable');
  assert.equal(await session.create(pass, pass), false); assert.equal(creates, 1); assert.equal(moves, 1);
  assert.equal(store.saved.get('older'), 'preserve');
}));
