import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createBankLifecycleJournal } from '../../src/data/accounts/bank-lifecycle-journal';
import { createSharedV5AccountJournal, type SharedCreateCommand } from '../../src/data/accounts/shared-account-journal';
import { createGuardedCreditCardFixtureDatabase, createGuardedSharedV5AccountDatabase } from '../../src/data/sqlite/account-upgrade';
import { BANK_LIFECYCLE_JOURNAL_MIGRATIONS } from '../../src/data/sqlite/bank-lifecycle-journal-migrations';
import { CREDIT_CARD_MIGRATIONS } from '../../src/data/sqlite/credit-card-migrations';
import { createSqliteDatabase, SqliteFoundationError, type SqliteDriver, type SqliteValue } from '../../src/data/sqlite/database';
import { captureNewCreditCardCreate } from '../../src/domain/accounts/credit-card/create-codec';
import type { BankLifecycleCommand } from '../../src/domain/accounts/bank/lifecycle-command';

function driver(path: string, afterExec?: (sql: string) => void): SqliteDriver {
  const db = new DatabaseSync(path);
  return { exec: async sql => { db.exec(sql); afterExec?.(sql); },
    first: async <T>(sql: string, params: readonly SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
    all: async <T>(sql: string, params: readonly SqliteValue[]) => db.prepare(sql).all(...params) as T[],
    run: async (sql, params) => ({ changes: Number(db.prepare(sql).run(...params).changes) }), close: async () => { db.close(); } };
}
type Database = ReturnType<typeof createSqliteDatabase>;
const bank = (id = 'bank'): SharedCreateCommand => ({ kind: 'bank', name: 'Synthetic Bank', accountId: id, currency: 'INR',
  openingAmount: '-12.34', effectiveDate: '2026-12-09', operationKey: 'create:' + id,
  opening: { eventId: 'event:' + id, entryId: 'entry:' + id, operationKey: 'opening:' + id, recordedAt: '2026-12-09T00:00:00.000Z' },
  paymentModes: [{ id: id + ':upi', kind: 'upi', name: 'Daily' }] });
const cash: SharedCreateCommand = { kind: 'cash', name: 'Synthetic Cash', accountId: 'cash', currency: 'INR',
  openingAmount: '0', effectiveDate: '2026-12-09', operationKey: 'create:cash', opening: null };
const rename: BankLifecycleCommand = { kind: 'bank.rename', accountId: 'bank', operationKey: 'rename', expectedRevision: 0, name: 'Renamed' };
const v5 = (path: string) => createGuardedSharedV5AccountDatabase(async () => driver(path));
const v6 = (path: string, fault?: (sql: string) => void) => createGuardedCreditCardFixtureDatabase(async () => driver(path, fault));
const rawV6 = (path: string) => createSqliteDatabase(async () => driver(path), CREDIT_CARD_MIGRATIONS);
const tables = ['accounts','ledger_events','ledger_entries','account_create_operations','bank_create_evidence',
  'bank_payment_modes','bank_lifecycle_operations','bank_mode_identities','pending_account_create','pending_bank_lifecycle'];
const rows = (db: Database) => db.read(s => Promise.all(tables.map(table => s.all('SELECT * FROM ' + table + ' ORDER BY 1', []))));
const schema = (db: Database) => db.read(s => s.all('SELECT name,type,sql FROM sqlite_schema ORDER BY name', []));
const version = (db: Database) => db.read(async s => (await s.first<{ user_version: number }>('PRAGMA user_version', []))?.user_version);
const code = (expected: string) => (error: unknown) => error instanceof SqliteFoundationError && error.code === expected;
async function fixture(work: (path: string) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), 'tk-card-v6-'));
  try { await work(join(dir, 'synthetic.db')); } finally { rmSync(dir, { recursive: true, force: true }); }
}
async function save(db: Database, command: SharedCreateCommand) {
  const journal = createSharedV5AccountJournal(db);
  await journal.stage(command); await journal.commit(command); await journal.list(); await journal.acknowledge(command);
}

test('Fresh guarded V6 fixture retains exact earlier migrations and reopens empty', async () => fixture(async path => {
  const db = v6(path);
  try {
    assert.deepEqual(CREDIT_CARD_MIGRATIONS.slice(0,5), BANK_LIFECYCLE_JOURNAL_MIGRATIONS);
    assert.equal(await version(db), 6); assert.deepEqual(await rows(db), tables.map(() => []));
    await db.close(); assert.equal(await version(db), 6);
    await assert.rejects(createSharedV5AccountJournal(db).inspect());
  } finally { await db.close(); }
}));

test('Populated V5 upgrade preserves ledger, receipts, lifecycle replay and all prior trigger SQL', async () => fixture(async path => {
  const old = v5(path), next = v6(path);
  try {
    await save(old, cash); await save(old, bank());
    const lifecycle = createBankLifecycleJournal(old);
    await lifecycle.stage(rename); await lifecycle.commit(rename); await createSharedV5AccountJournal(old).list(); await lifecycle.acknowledge(rename);
    const before = await rows(old);
    const triggers = await old.read(s => s.all('SELECT name,sql FROM sqlite_schema WHERE type=\'trigger\' ORDER BY name', []));
    await old.close();
    assert.equal(await version(next), 6); assert.deepEqual(await rows(next), before);
    const after = await next.read(s => s.all<{ name: string; sql: string }>('SELECT name,sql FROM sqlite_schema WHERE type=\'trigger\' ORDER BY name', []));
    for (const trigger of triggers) assert.ok(after.some(row => JSON.stringify(row) === JSON.stringify(trigger)));
    await next.close(); await assert.rejects(old.initialize(), code('unsupported-schema'));
    assert.deepEqual(await rows(next), before);
  } finally { await old.close(); await next.close(); }
}));

for (const slot of ['create','lifecycle'] as const) {
  for (const phase of ['prepared','committed'] as const) {
    test('Guarded and raw V6 defer V5 ' + slot + ' ' + phase + ' without discarding intent', async () => fixture(async path => {
      const old = v5(path), next = v6(path), raw = rawV6(path);
      const creates = createSharedV5AccountJournal(old), lifecycle = createBankLifecycleJournal(old);
      const pending = bank('pending');
      try {
        await save(old, bank());
        if (slot === 'create') {
          await creates.stage(pending); if (phase === 'committed') await creates.commit(pending);
        } else {
          await lifecycle.stage(rename); if (phase === 'committed') await lifecycle.commit(rename);
        }
        const before = await rows(old), ddl = await schema(old); await old.close();
        await assert.rejects(next.initialize(), code('migration-pending')); await assert.rejects(raw.initialize());
        assert.equal(await version(old), 5); assert.deepEqual(await rows(old), before); assert.deepEqual(await schema(old), ddl);
        if (slot === 'create') {
          assert.equal((await creates.inspect()).status, phase);
          if (phase === 'prepared') await creates.cancel(pending); else { await creates.list(); await creates.acknowledge(pending); }
        } else {
          assert.equal((await lifecycle.inspect()).status, phase);
          if (phase === 'prepared') await lifecycle.cancel(rename); else { await creates.list(); await lifecycle.acknowledge(rename); }
        }
        const resolved = await rows(old); await old.close();
        assert.equal(await version(next), 6); assert.deepEqual(await rows(next), resolved);
      } finally { await old.close(); await next.close(); await raw.close(); }
    }));
  }
}

test('V6 injected post-DDL interruption rolls back exact prior version, rows and schema', async () => fixture(async path => {
  const old = v5(path), next = v6(path, sql => { if (sql.includes('CREATE TABLE credit_card_metadata')) throw new Error('Synthetic failure'); });
  try {
    await save(old, bank()); const before = await rows(old), ddl = await schema(old); await old.close();
    await assert.rejects(next.initialize(), code('transaction'));
    assert.equal(await version(old), 5); assert.deepEqual(await rows(old), before); assert.deepEqual(await schema(old), ddl);
  } finally { await old.close(); await next.close(); }
}));

test('Guarded V6 rejects unverified old history without repair', async () => fixture(async path => {
  const old = v5(path), next = v6(path);
  try {
    await save(old, bank()); await old.close();
    const raw = new DatabaseSync(path);
    try { raw.exec("UPDATE bank_payment_modes SET nickname='Corrupt'"); } finally { raw.close(); }
    await assert.rejects(next.initialize());
    const retained = new DatabaseSync(path);
    try {
      assert.equal(retained.prepare('PRAGMA user_version').get()?.user_version, 5);
      assert.equal(retained.prepare('SELECT nickname FROM bank_payment_modes').get()?.nickname, 'Corrupt');
    } finally { retained.close(); }
  } finally { await old.close(); await next.close(); }
}));

test('Guarded V6 refuses prior V3', async () => fixture(async path => {
  const prior = createSqliteDatabase(async () => driver(path), BANK_LIFECYCLE_JOURNAL_MIGRATIONS.slice(0,3));
  const next = v6(path);
  try {
    assert.equal(await version(prior), 3); await prior.close();
    await assert.rejects(next.initialize(), code('unsupported-schema'));
    assert.equal(await version(prior), 3);
  } finally { await prior.close(); await next.close(); }
}));

// Raw DDL fixture only, deliberately not a Card repository or valid committed history.
test('V6 DDL admits only matching slot versions and preserves mutual exclusion', async () => {
  const db = rawV6(':memory:');
  try {
    await db.write(s => s.run("INSERT INTO accounts VALUES ('bank','Bank','bank','INR','active')", []));
    const create = (kind: string, journal: number, payload: number) => db.write(s => s.run(
      "INSERT INTO pending_account_create VALUES (1,?,?, 'key','{}',?,'{}','prepared',NULL)", [journal,kind,payload]));
    const lifecycle = () => db.write(s => s.run("INSERT INTO pending_bank_lifecycle VALUES (1,1,1,'life','bank','bank','{}','prepared',NULL)", []));
    await assert.rejects(create('credit-card',2,3)); await assert.rejects(create('credit-card',3,2));
    await assert.rejects(create('cash',3,1)); await assert.rejects(create('bank',2,3));
    await create('credit-card',3,3); await assert.rejects(create('bank',2,2)); await assert.rejects(lifecycle());
    await db.write(s => s.run('DELETE FROM pending_account_create', []));
    await lifecycle(); await assert.rejects(create('credit-card',3,3));
  } finally { await db.close(); }
});

test('V6 Card DDL constrains metadata, owner, receipt and immutable evidence including replacement', async () => fixture(async path => {
  const db = rawV6(path), guarded = v6(path);
  const captured = captureNewCreditCardCreate({ kind: 'credit-card', accountId: 'card', name: 'Card', currency: 'INR',
    creditLimit: '100', availableLimit: { amount: '50', observedAt: '2026-12-09T00:00:00.000Z', source: 'manual-confirmed' },
    billingDay: 1, dueDay: 15, confirmedOpeningDebt: '0', effectiveDate: '2026-12-09', operationKey: 'card-key', opening: null });
  try {
    await db.write(s => s.run("INSERT INTO accounts VALUES ('card','Card','credit-card','INR','active')", []));
    const meta = (currency: string, available: number, dueDay: number) => db.write(s => s.run(
      "INSERT INTO credit_card_metadata VALUES ('card','credit-card',?,10000,?,'2026-12-09T00:00:00.000Z','manual-confirmed',1,?)", [currency,available,dueDay]));
    await assert.rejects(meta('USD',5000,15)); await assert.rejects(meta('INR',10001,15)); await assert.rejects(meta('INR',5000,32));
    await meta('INR',5000,15);
    const receipt = (version: number) => db.write(s => s.run("INSERT INTO account_create_operations VALUES ('card-key',?,?,'card')", [version,captured.canonicalPayload]));
    await assert.rejects(receipt(1)); await assert.rejects(receipt(3));
    await db.write(s => s.run("INSERT INTO pending_account_create VALUES (1,3,'credit-card','card-key',?,3,?,'prepared',NULL)", [captured.json,captured.canonicalPayload]));
    await receipt(3);
    await assert.rejects(db.write(s => s.run("INSERT INTO credit_card_create_evidence VALUES ('card-key','{}')", [])));
    await db.write(s => s.run("INSERT INTO credit_card_create_evidence VALUES ('card-key',?)", [captured.json]));
    for (const sql of ["UPDATE credit_card_metadata SET billing_day=2", "DELETE FROM credit_card_metadata",
      "INSERT OR REPLACE INTO credit_card_metadata SELECT * FROM credit_card_metadata",
      "UPDATE account_create_operations SET canonical_payload='bad'", "DELETE FROM account_create_operations",
      "INSERT OR REPLACE INTO account_create_operations SELECT * FROM account_create_operations",
      "UPDATE credit_card_create_evidence SET command_json='bad'", "DELETE FROM credit_card_create_evidence",
      "INSERT OR REPLACE INTO credit_card_create_evidence SELECT * FROM credit_card_create_evidence"]) {
      await assert.rejects(db.write(s => s.run(sql, [])));
    }
    await db.close();
    await assert.rejects(guarded.initialize()); // no authoritative V6 card/slot reader yet
    assert.equal(await version(db), 6);
  } finally { await db.close(); await guarded.close(); }
}));

test('Guarded V6 rejects tampered schema without repairing the file', async () => fixture(async path => {
  const guarded = v6(path);
  try {
    assert.equal(await version(guarded), 6); await guarded.close();
    const raw = new DatabaseSync(path);
    try { raw.exec('DROP TRIGGER card_evidence_update'); } finally { raw.close(); }
    await assert.rejects(guarded.initialize(), code('unsupported-schema'));
    const retained = new DatabaseSync(path);
    try {
      assert.equal(retained.prepare('PRAGMA user_version').get()?.user_version, 6);
      assert.equal(retained.prepare("SELECT name FROM sqlite_schema WHERE name='card_evidence_update'").get(), undefined);
    } finally { retained.close(); }
  } finally { await guarded.close(); }
}));
