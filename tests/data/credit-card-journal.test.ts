import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createIsolatedV6CreditCardJournalOwner } from '../../src/data/accounts/credit-card-journal';
import { createSharedV5AccountJournal, type SharedCreateCommand } from '../../src/data/accounts/shared-account-journal';
import { createBankLifecycleJournal } from '../../src/data/accounts/bank-lifecycle-journal';
import { createGuardedCreditCardFixtureDatabase, createGuardedSharedV5AccountDatabase } from '../../src/data/sqlite/account-upgrade';
import { CREDIT_CARD_MIGRATIONS } from '../../src/data/sqlite/credit-card-migrations';
import { createSqliteDatabase, SqliteFoundationError, type SqliteDriver, type SqliteValue } from '../../src/data/sqlite/database';
import { captureCreditCardCreateSnapshot } from '../../src/domain/accounts/credit-card/create-codec';
import type { CreditCardCreateCommand } from '../../src/domain/accounts/credit-card/create-command';

const date = '2026-12-09', at = '2026-12-09T00:00:00.000Z';
type Faults = { afterRun?: (sql: string) => void; afterExec?: (sql: string) => void };
function driver(path: string, faults: Faults = {}): SqliteDriver {
  const db = new DatabaseSync(path);
  return { exec: async sql => { db.exec(sql); faults.afterExec?.(sql); },
    first: async <T>(sql: string, params: readonly SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
    all: async <T>(sql: string, params: readonly SqliteValue[]) => db.prepare(sql).all(...params) as T[],
    run: async (sql, params) => {
      const changes = Number(db.prepare(sql).run(...params).changes);
      faults.afterRun?.(sql); return { changes };
    }, close: async () => { db.close(); } };
}
const owner = (path: string, faults: Faults = {}) => createIsolatedV6CreditCardJournalOwner(async () => driver(path, faults));
const raw = (path: string) => createSqliteDatabase(async () => driver(path), CREDIT_CARD_MIGRATIONS);
const code = (expected: string) => (error: unknown) => error instanceof SqliteFoundationError && error.code === expected;
const tables = ['accounts','ledger_events','ledger_entries','account_create_operations','bank_payment_modes','bank_create_evidence',
  'bank_lifecycle_operations','bank_mode_identities','credit_card_metadata','credit_card_create_evidence','pending_account_create','pending_bank_lifecycle'];
// Separate raw inspection is fixture-only; call after the exclusive owner closes.
function rows(path: string) {
  const db = new DatabaseSync(path);
  try { return tables.map(table => db.prepare('SELECT * FROM ' + table + ' ORDER BY 1').all()); }
  finally { db.close(); }
}
async function migrate(path: string) {
  const db = createGuardedCreditCardFixtureDatabase(async () => driver(path));
  try { await db.initialize(); } finally { await db.close(); }
}
async function fixture(work: (path: string) => Promise<void>, initialize = true) {
  const dir = mkdtempSync(join(tmpdir(), 'tk-card-v6-journal-'));
  try { const path = join(dir, 'synthetic.db'); if (initialize) await migrate(path); await work(path); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}
function card(id = 'card', debt = '25.67', currency: CreditCardCreateCommand['currency'] = 'INR'): CreditCardCreateCommand {
  return { kind: 'credit-card', accountId: id, name: id, currency, creditLimit: '1000',
    availableLimit: { amount: '900', observedAt: at, source: 'manual-confirmed' }, confirmedOpeningDebt: debt,
    billingDay: 31, dueDay: 15, effectiveDate: date, operationKey: 'create:' + id,
    opening: debt === '0' ? null : { eventId: 'event:' + id, entryId: 'entry:' + id, operationKey: 'opening:' + id, recordedAt: at } };
}
const cash: SharedCreateCommand = { kind: 'cash', accountId: 'cash', name: 'Cash', currency: 'INR', openingAmount: '100',
  effectiveDate: date, operationKey: 'create:cash', opening: { eventId: 'event:cash', entryId: 'entry:cash', operationKey: 'opening:cash', recordedAt: at } };
const bank: SharedCreateCommand = { kind: 'bank', accountId: 'bank', name: 'Bank', currency: 'INR', openingAmount: '-12.34',
  effectiveDate: date, operationKey: 'create:bank', opening: { eventId: 'event:bank', entryId: 'entry:bank', operationKey: 'opening:bank', recordedAt: at },
  paymentModes: [{ id: 'bank:upi', name: 'Daily', kind: 'upi' }] };
async function populateBasic(path: string) {
  const old = createGuardedSharedV5AccountDatabase(async () => driver(path));
  try {
    const journal = createSharedV5AccountJournal(old);
    for (const command of [cash, bank]) {
      await journal.stage(command); await journal.commit(command); await journal.list(); await journal.acknowledge(command);
    }
    const life = createBankLifecycleJournal(old);
    const rename = { kind: 'bank.rename', accountId: 'bank', operationKey: 'rename:bank', expectedRevision: 0, name: 'Renamed' } as const;
    await life.stage(rename); await life.commit(rename); await journal.list(); await life.acknowledge(rename);
  } finally { await old.close(); }
  await migrate(path);
}
async function save(journal: ReturnType<typeof owner>, command: CreditCardCreateCommand) {
  await journal.stage(command); await journal.commit(command); await journal.list(); await journal.acknowledge(command);
}

test('Card journal explicit Stage, restart Inspect, Resume, list, Acknowledge and acknowledged replay preserve mixed evidence', async () => fixture(async path => {
  await populateBasic(path);
  const journal = owner(path), command = card();
  const canonical = captureCreditCardCreateSnapshot(command).command;
  const prepared = { status: 'prepared', command: canonical };
  const committed = { status: 'committed', command: canonical, accountId: 'card' };
  try {
    const legacy = await journal.list(); await journal.close(); const before = rows(path);
    assert.deepEqual(await journal.inspect(), { status: 'empty' });
    assert.deepEqual(await journal.stage(command), prepared);
    assert.deepEqual(await journal.stage(command), prepared);
    assert.deepEqual(await journal.list(), legacy);
    await journal.close();
    const staged = rows(path);
    assert.deepEqual(staged.slice(0,10),before.slice(0,10)); assert.equal(staged[10].length,1);
    await journal.initialize(); assert.deepEqual(await journal.inspect(),prepared); await journal.close();
    assert.deepEqual(rows(path),staged); // no automatic resume
    assert.deepEqual(await journal.resume(canonical),committed);
    const list = await journal.list();
    assert.deepEqual(list.filter(row => row.account.id !== 'card'),legacy);
    const saved = list.find(row => row.account.id === 'card');
    assert.deepEqual(saved?.balance,{ currency:'INR',minorUnits:-2567 });
    assert.deepEqual(saved?.cardDebt,{ outstanding:{currency:'INR',minorUnits:2567},balancePayable:null });
    assert.equal(saved?.cardMetadata?.availableLimit.amount.minorUnits,90000);
    await journal.close(); const materialized = rows(path);
    assert.deepEqual(await journal.inspect(),committed);
    assert.deepEqual(await journal.resume(command),committed);
    await journal.close(); assert.deepEqual(rows(path),materialized);
    await journal.list(); await journal.acknowledge(command);
    assert.deepEqual(await journal.inspect(),{status:'empty'}); await journal.close();
    const cleared = rows(path);
    assert.deepEqual(cleared.slice(0,10),materialized.slice(0,10)); assert.equal(cleared[10].length,0);
    assert.deepEqual(await journal.stage({...command,creditLimit:'1000.00'}),{status:'replayed',accountId:'card'});
    await journal.close(); assert.deepEqual(rows(path),cleared);
  } finally { await journal.close(); }
},false));

test('Cancel is prepared-only; Acknowledge is committed-only; stale commands cannot clear another intent', async () => fixture(async path => {
  const journal = owner(path), a = card(), b = card('other','0');
  try {
    await assert.rejects(journal.resume(a)); await assert.rejects(journal.cancel(a)); await assert.rejects(journal.acknowledge(a));
    await journal.stage(a); await journal.close(); const prepared = rows(path);
    await assert.rejects(journal.acknowledge(a)); await assert.rejects(journal.cancel(b)); await assert.rejects(journal.stage(b));
    await journal.close(); assert.deepEqual(rows(path),prepared);
    await journal.cancel(a); assert.deepEqual(await journal.list(),[]); await journal.close();
    assert.ok(rows(path).every(table => table.length === 0));
    await journal.stage(b); await assert.rejects(journal.cancel(a)); await journal.commit(b); await journal.list();
    await assert.rejects(journal.cancel(b)); await assert.rejects(journal.acknowledge(a));
    await journal.acknowledge(b); assert.equal((await journal.list()).length,1);
    await journal.close(); assert.equal(rows(path)[1].length,0);
  } finally { await journal.close(); }
}));

test('Exact acknowledged replay never accepts changed metadata, operation or identities and does not reopen the slot', async () => fixture(async path => {
  const journal = owner(path), command = card();
  try {
    await save(journal,command); await journal.close(); const before = rows(path);
    const opening = command.opening; assert.ok(opening);
    for (const changed of [{...command,name:'Changed'},{...command,accountId:'replacement'},
      {...command,opening:{...opening,eventId:'replacement'}},{...command,availableLimit:{...command.availableLimit,amount:'901'}},
      {...command,operationKey:'new-key'}]) await assert.rejects(journal.stage(changed));
    await assert.rejects(journal.commit(command)); // an acknowledged retry is stage/replay, not a new commit
    assert.deepEqual(await journal.stage(command),{status:'replayed',accountId:'card'});
    await journal.close(); assert.deepEqual(rows(path),before);
  } finally { await journal.close(); }
}));

test('New-write caps reject before staging; exact historical replay/recovery remains structural', async () => fixture(async path => {
  const journal = owner(path), db = raw(path);
  const historical = {...card(),creditLimit:'90071992547409.91',confirmedOpeningDebt:'90071992547409.91'};
  try {
    await assert.rejects(journal.stage(historical));
    await assert.rejects(journal.stage({...card(),confirmedOpeningDebt:''}));
    assert.deepEqual(await journal.inspect(),{status:'empty'}); await journal.close();
    // Synthetic retained intent under a hypothetical prior policy, not today's stage API.
    const value = captureCreditCardCreateSnapshot(historical);
    await db.write(s => s.run("INSERT INTO pending_account_create VALUES (1,3,'credit-card',?,?,3,?,'prepared',NULL)",
      [value.command.operationKey,value.json,value.canonicalPayload]));
    await db.close();
    assert.equal((await journal.stage(historical)).status,'prepared');
    await journal.resume(value.command); await journal.list(); await journal.acknowledge(value.command);
    assert.deepEqual(await journal.stage(historical),{status:'replayed',accountId:'card'});
    await assert.rejects(journal.stage(card('overflow','0.01')));
    assert.deepEqual(await journal.inspect(),{status:'empty'});
  } finally { await db.close(); await journal.close(); }
}));

test('Stage snapshots caller data before the queued operation and duplicate actions remain serialized', async () => fixture(async path => {
  const journal = owner(path), original = card(); assert.ok(original.opening);
  const mutable = {...original,opening:{...original.opening},availableLimit:{...original.availableLimit}};
  try {
    const first = journal.stage(mutable); mutable.name = 'Changed'; mutable.opening.eventId = 'changed'; mutable.availableLimit.amount = '0';
    const prepared = await first; assert.equal(prepared.status,'prepared');
    const duplicate = await journal.stage(original); assert.deepEqual(duplicate,prepared);
    const committed = await Promise.all([journal.commit(original),journal.resume(original)]);
    assert.deepEqual(committed[0],committed[1]); await journal.list(); await journal.acknowledge(original);
    const listed = await journal.list();
    assert.equal(listed.length,1); assert.equal(listed[0].account.name,'card');
    assert.equal(listed[0].cardMetadata?.availableLimit.amount.minorUnits,90000);
    await journal.close(); assert.equal(rows(path)[1].length,1);
  } finally { await journal.close(); }
}));

for (const kind of ['cash','bank','lifecycle'] as const) {
  test('Card journal refuses occupied ' + kind + ' lane without clearing or admitting writes', async () => fixture(async path => {
    await populateBasic(path);
    const db = raw(path), journal = owner(path);
    try {
      if (kind === 'lifecycle') await db.write(s => s.run("INSERT INTO pending_bank_lifecycle VALUES (1,1,1,'pending','bank','bank','{}','prepared',NULL)", []));
      else await db.write(s => s.run("INSERT INTO pending_account_create VALUES (1,2,?,'pending','{}',?,'{}','prepared',NULL)", [kind,kind === 'cash' ? 1 : 2]));
      await db.close(); const before = rows(path);
      await assert.rejects(journal.initialize()); await assert.rejects(journal.inspect()); await assert.rejects(journal.stage(card()));
      await journal.close(); assert.deepEqual(rows(path),before);
    } finally { await db.close(); await journal.close(); }
  },false));
}

test('Global Cash/Bank receipt, ledger and lifecycle keys block new Card staging without pending intent', async () => fixture(async path => {
  await populateBasic(path);
  const journal = owner(path), command = card(); assert.ok(command.opening);
  const before = rows(path);
  try {
    for (const input of [{...command,accountId:'cash'}, {...command,operationKey:'create:bank'},
      {...command,operationKey:'opening:cash'}, {...command,operationKey:'rename:bank'},
      {...command,opening:{...command.opening,operationKey:'create:cash'}},
      {...command,opening:{...command.opening,operationKey:'rename:bank'}},
      {...command,opening:{...command.opening,eventId:'event:cash'}},
      {...command,opening:{...command.opening,entryId:'entry:bank'}}]) await assert.rejects(journal.stage(input));
    assert.deepEqual(await journal.inspect(),{status:'empty'}); await journal.close(); assert.deepEqual(rows(path),before);
  } finally { await journal.close(); }
},false));

for (const failure of ['INSERT INTO pending_account_create','INSERT INTO credit_card_create_evidence','DELETE FROM pending_account_create'] as const) {
  test('Journal statement failure rolls back ' + failure + ' and retains exact prior phase', async () => fixture(async path => {
    let armed = false, hit = false;
    const journal = owner(path,{afterRun(sql) { if (armed && sql.startsWith(failure)) { hit = true; throw Error('Synthetic interruption'); } }});
    const command = card();
    try {
      if (failure !== 'INSERT INTO pending_account_create') await journal.stage(command);
      if (failure === 'DELETE FROM pending_account_create') { await journal.commit(command); await journal.list(); }
      await journal.close(); const before = rows(path);
      armed = true;
      const operation = failure === 'INSERT INTO pending_account_create' ? journal.stage(command) :
        failure === 'DELETE FROM pending_account_create' ? journal.acknowledge(command) : journal.commit(command);
      await assert.rejects(operation); armed = false; assert.ok(hit);
      await journal.close(); assert.deepEqual(rows(path),before);
      if (failure === 'INSERT INTO pending_account_create') await journal.stage(command);
      if (failure !== 'DELETE FROM pending_account_create') await journal.resume(command);
      await journal.list(); await journal.acknowledge(command);
      assert.deepEqual(await journal.inspect(),{status:'empty'}); assert.equal((await journal.list()).length,1);
    } finally { await journal.close(); }
  }));
}

for (const phase of ['stage','commit','acknowledge'] as const) {
  test('Lost ' + phase + ' COMMIT response requires a new owner and explicit recovery/replay', async () => fixture(async path => {
    let armed = false, hit = false;
    const journal = owner(path,{afterExec(sql) { if (armed && sql === 'COMMIT') { hit = true; throw Error('Synthetic response loss'); } }});
    const command = card(), recovered = owner(path);
    try {
      await journal.initialize();
      if (phase !== 'stage') await journal.stage(command);
      if (phase === 'acknowledge') { await journal.commit(command); await journal.list(); }
      armed = true;
      const operation = phase === 'stage' ? journal.stage(command) : phase === 'commit' ? journal.commit(command) : journal.acknowledge(command);
      await assert.rejects(operation,code('rollback')); assert.ok(hit);
      await assert.rejects(journal.initialize(),code('unusable')); await journal.close();
      const before = rows(path);
      const state = await recovered.inspect();
      assert.equal(state.status, phase === 'stage' ? 'prepared' : phase === 'commit' ? 'committed' : 'empty');
      await recovered.close(); assert.deepEqual(rows(path),before);
      if (phase !== 'acknowledge') { await recovered.resume(command); await recovered.list(); await recovered.acknowledge(command); }
      assert.deepEqual(await recovered.stage(command),{status:'replayed',accountId:'card'});
      await recovered.close();
      const after = rows(path); assert.equal(after[0].length,1); assert.equal(after[1].length,1);
      assert.equal(after[3].length,1); assert.equal(after[10].length,0);
    } finally { await journal.close(); await recovered.close(); }
  }));
}

test('Malformed retained slot blocks inspection, list and all actions without repair', async () => fixture(async path => {
  const journal = owner(path), db = raw(path), command = card();
  try {
    await journal.stage(command); await journal.close();
    await db.write(s => s.run("UPDATE pending_account_create SET canonical_payload='{}'", [])); await db.close();
    const before = rows(path);
    await assert.rejects(journal.inspect()); await assert.rejects(journal.list()); await assert.rejects(journal.resume(command));
    await assert.rejects(journal.cancel(command)); await assert.rejects(journal.acknowledge(command));
    await journal.close(); assert.deepEqual(rows(path),before);
  } finally { await db.close(); await journal.close(); }
}));

test('Isolated journal owner never upgrades V5 or repairs a modified V6 schema', async () => fixture(async path => {
  const old = createGuardedSharedV5AccountDatabase(async () => driver(path)), journal = owner(path);
  try {
    await old.initialize(); await old.close();
    await assert.rejects(journal.initialize(),code('unsupported-schema')); await journal.close();
    await old.initialize(); await old.close(); await migrate(path);
    assert.deepEqual(await journal.inspect(),{status:'empty'});
    // Verify schema on each transaction, not just at initialization.
    await journal.close();
    const db = new DatabaseSync(path);
    try { db.exec('DROP TRIGGER card_evidence_update'); } finally { db.close(); }
    await assert.rejects(journal.stage(card()),code('unsupported-schema'));
    const retained = new DatabaseSync(path);
    try { assert.equal(retained.prepare("SELECT name FROM sqlite_schema WHERE name='card_evidence_update'").get(),undefined); }
    finally { retained.close(); }
  } finally { await old.close(); await journal.close(); }
},false));
