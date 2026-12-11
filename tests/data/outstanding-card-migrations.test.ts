import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createIsolatedSharedV6AccountOwner, type SharedV6CreateCommand } from '../../src/data/accounts/shared-v6-account-journal';
import { createGuardedCreditCardFixtureDatabase, createGuardedOutstandingCardFixtureDatabase,
  createGuardedOutstandingCardHistoryReader } from '../../src/data/sqlite/account-upgrade';
import { CREDIT_CARD_MIGRATIONS } from '../../src/data/sqlite/credit-card-migrations';
import { OUTSTANDING_CARD_MIGRATIONS } from '../../src/data/sqlite/outstanding-card-migrations';
import { createSqliteDatabase, SqliteFoundationError, type SqliteDriver, type SqliteValue, type WriteSession } from '../../src/data/sqlite/database';
import { loadVerifiedV7SharedHistory } from '../../src/data/accounts/shared-storage-evidence';
import { captureNewOutstandingCreditCardCreate, type CreditCardOutstandingCreateCommand } from '../../src/domain/accounts/credit-card/outstanding-create-codec';
import type { CreditCardCreateCommand } from '../../src/domain/accounts/credit-card/create-command';
import type { BankLifecycleCommand } from '../../src/domain/accounts/bank/lifecycle-command';
import { projectCreditCardLimitUsage } from '../../src/domain/accounts/credit-card/limit-usage';

const date = '2026-12-09', at = '2026-12-09T00:00:00.000Z';
function driver(path: string, afterExec?: (sql: string) => void): SqliteDriver {
  const db = new DatabaseSync(path);
  return { exec: async sql => { db.exec(sql); afterExec?.(sql); },
    first: async <T>(sql: string, params: readonly SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
    all: async <T>(sql: string, params: readonly SqliteValue[]) => db.prepare(sql).all(...params) as T[],
    run: async (sql, params) => ({ changes: Number(db.prepare(sql).run(...params).changes) }), close: async () => { db.close(); } };
}
const v6 = (path: string) => createIsolatedSharedV6AccountOwner(async () => driver(path));
const v7 = (path: string, fault?: (sql: string) => void) => createGuardedOutstandingCardFixtureDatabase(async () => driver(path, fault));
const rawV7 = (path: string) => createSqliteDatabase(async () => driver(path), OUTSTANDING_CARD_MIGRATIONS);
const reader = (path: string) => createGuardedOutstandingCardHistoryReader(async () => driver(path));
const code = (expected: string) => (error: unknown) => error instanceof SqliteFoundationError && error.code === expected;
const tables = ['accounts','ledger_events','ledger_entries','account_create_operations','bank_payment_modes','bank_create_evidence',
  'bank_lifecycle_operations','bank_mode_identities','credit_card_metadata','credit_card_create_evidence','pending_account_create','pending_bank_lifecycle'];
function inspectFile(path: string, extended = false) {
  const db = new DatabaseSync(path);
  try {
    return { version: db.prepare('PRAGMA user_version').get()?.user_version,
      schema: db.prepare('SELECT name,type,sql FROM sqlite_schema ORDER BY name').all(),
      rows: [...tables,...(extended ? ['credit_card_outstanding_metadata','credit_card_outstanding_create_evidence'] : [])]
        .map(table => db.prepare('SELECT * FROM ' + table + ' ORDER BY 1').all()) };
  } finally { db.close(); }
}
async function fixture(work: (path: string) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), 'tk-card-v7-'));
  try { await work(join(dir, 'synthetic.db')); } finally { rmSync(dir, { recursive: true, force: true }); }
}
const common = (id: string, debt: string) => ({ accountId:id, name:id, currency:'INR' as const, effectiveDate:date,
  operationKey:'create:'+id, opening:debt === '0' ? null : {eventId:'event:'+id,entryId:'entry:'+id,operationKey:'opening:'+id,recordedAt:at} });
const legacy = (id='legacy',debt='25.67'): CreditCardCreateCommand => ({...common(id,debt),kind:'credit-card',
  creditLimit:'1000',availableLimit:{amount:'900',observedAt:at,source:'manual-confirmed'},confirmedOpeningDebt:debt,billingDay:31,dueDay:15});
const card = (id='card',debt='7500'): CreditCardOutstandingCreateCommand => ({...common(id,debt),kind:'credit-card',payloadVersion:4,
  creditLimit:'50000',outstandingAmount:debt,billingDay:1,dueDay:15});
const bank: SharedV6CreateCommand = {...common('bank','-12.34'),kind:'bank',openingAmount:'-12.34',
  paymentModes:[{id:'bank:upi',name:'Daily',kind:'upi'}]};
const cash: SharedV6CreateCommand = {...common('cash','100'),kind:'cash',openingAmount:'100'};
const rename: BankLifecycleCommand = {kind:'bank.rename',accountId:'bank',expectedRevision:0,operationKey:'rename:bank',name:'Renamed'};
async function populateV6(path: string) {
  const initial = createGuardedCreditCardFixtureDatabase(async () => driver(path));
  try { await initial.initialize(); } finally { await initial.close(); }
  const old = v6(path);
  try {
    for (const command of [cash,bank,legacy(),legacy('legacy-zero','0')]) {
      await old.stage(command); await old.commit(command); await old.list(); await old.acknowledge(command);
    }
  } finally { await old.close(); }
}
async function migrate(path: string) {
  const db = v7(path);
  try { await db.initialize(); } finally { await db.close(); }
}
async function insert(s: WriteSession, sql: string, params: readonly SqliteValue[]) {
  assert.equal((await s.run(sql,params)).changes,1);
}
/** Test-only raw committed fixture. NOT an application writer or admission
 * path. The real dispatcher must verify intent, collisions, postflight/replay. */
async function seedV4(s: WriteSession, input: CreditCardOutstandingCreateCommand, acknowledge = true) {
  const value = captureNewOutstandingCreditCardCreate(input), {account,metadata,opening} = value.plan;
  await insert(s,"INSERT INTO pending_account_create VALUES (1,4,'credit-card',?,?,4,?,'prepared',NULL)",
    [input.operationKey,value.json,value.canonicalPayload]);
  await insert(s,'INSERT INTO accounts(id,name,type,currency,status) VALUES (?,?,?,?,?)',
    [account.id,account.name,account.type,account.currency,account.status]);
  await insert(s,'INSERT INTO credit_card_outstanding_metadata VALUES (?,?,?,?,?,?)',
    [account.id,account.type,account.currency,metadata.creditLimit.minorUnits,metadata.billingDay,metadata.dueDay]);
  if (opening) {
    const h = opening.header;
    await insert(s,'INSERT INTO ledger_events(id,kind,effective_date,recorded_at,operation_key) VALUES (?,?,?,?,?)',
      [h.id,h.kind,h.effectiveDate,h.recordedAt,h.operationKey]);
    for (const e of opening.entries) await insert(s,'INSERT INTO ledger_entries(id,event_id,account_id,currency,minor_units) VALUES (?,?,?,?,?)',
      [e.id,e.eventId,e.accountId,e.money.currency,e.money.minorUnits]);
  }
  await insert(s,'INSERT INTO account_create_operations VALUES (?,?,?,?)',
    [input.operationKey,4,value.canonicalPayload,account.id]);
  await insert(s,'INSERT INTO credit_card_outstanding_create_evidence VALUES (?,?)',[input.operationKey,value.json]);
  await insert(s,"UPDATE pending_account_create SET phase='committed',result_account_id=? WHERE slot_id=1",[account.id]);
  if (acknowledge) await insert(s,'DELETE FROM pending_account_create WHERE slot_id=1',[]);
  return value;
}

test('Fresh V7 migration retains V1-V6 bytes, exact schema and idle reopen', async () => fixture(async path => {
  assert.deepEqual(OUTSTANDING_CARD_MIGRATIONS.slice(0,6),CREDIT_CARD_MIGRATIONS);
  await migrate(path); const before=inspectFile(path,true);
  assert.equal(before.version,7); assert.ok(before.rows.every(row=>row.length===0));
  await migrate(path); assert.deepEqual(inspectFile(path,true),before);
  const read=reader(path);
  try { assert.deepEqual((await read.readHistory()).history.accounts,[]); }
  finally { await read.close(); }
}));

test('Populated V6 migration preserves all legacy rows and unchanged Bank trigger SQL; v3 and v4 mixed history verify exactly', async () => fixture(async path => {
  await populateV6(path);
  const old=v6(path);
  try {
    await old.bankLifecycle.stage(rename); await old.bankLifecycle.commit(rename); await old.list(); await old.bankLifecycle.acknowledge(rename);
  } finally { await old.close(); }
  const before=inspectFile(path); await migrate(path); const after=inspectFile(path,true);
  assert.deepEqual(after.rows.slice(0,12),before.rows);
  assert.equal(after.version,7); assert.deepEqual(after.rows.slice(12),[[],[]]);
  for (const row of before.schema.filter(row=>row.type==='trigger' && !String(row.name).startsWith('card_receipt_'))) {
    assert.ok(after.schema.some(candidate=>JSON.stringify(candidate)===JSON.stringify(row)));
  }
  const raw=rawV7(path);
  try { await raw.write(async s=>{ await seedV4(s,card()); await seedV4(s,card('zero','0')); }); }
  finally { await raw.close(); }
  const read=reader(path);
  try {
    const verified=await read.readHistory();
    assert.equal(verified.cardSnapshots.size,2); assert.equal(verified.outstandingCardSnapshots.size,2);
    assert.equal(verified.cardSnapshots.get('legacy')?.plan.metadata.availableLimit.amount.minorUnits,90000);
    assert.equal(verified.lifecycleSnapshots.get('bank')?.revision,1);
    assert.equal(verified.lifecycleSnapshots.get('bank')?.account.name,'Renamed');
    assert.deepEqual(verified.projection.accounts.map(x=>[x.accountId,x.balance.minorUnits]),
      [['bank',-1234],['card',-750000],['cash',10000],['legacy',-2567],['legacy-zero',0],['zero',0]]);
    const current=verified.outstandingCardSnapshots.get('card'); assert.ok(current);
    assert.deepEqual(projectCreditCardLimitUsage(current.plan.metadata.creditLimit,{currency:'INR',minorUnits:750000}),
      {availableLimit:{currency:'INR',minorUnits:4250000},utilizationBasisPoints:1500});
    assert.equal(verified.outstandingCardSnapshots.get('zero')?.plan.opening,null);
    assert.equal(verified.projection.currencies[0].income.minorUnits,0);
    assert.equal(verified.projection.currencies[0].expense.minorUnits,0);
  } finally { await read.close(); }
  const retained=inspectFile(path,true); await migrate(path); assert.deepEqual(inspectFile(path,true),retained);
  await assert.rejects(old.initialize(),code('unsupported-schema')); await old.close();
}));

for (const lane of ['create','lifecycle'] as const) {
  for (const phase of ['prepared','committed'] as const) {
    test('Guarded and raw V7 reject occupied V6 '+lane+' '+phase+' without discarding recovery', async () => fixture(async path => {
      await populateV6(path); const old=v6(path), next=v7(path), raw=rawV7(path), pending=legacy('pending');
      try {
        if(lane==='create') { await old.stage(pending); if(phase==='committed') await old.commit(pending); }
        else { await old.bankLifecycle.stage(rename); if(phase==='committed') await old.bankLifecycle.commit(rename); }
        await old.close(); const before=inspectFile(path);
        await assert.rejects(next.initialize(),code('migration-pending'));
        await assert.rejects(raw.initialize()); assert.deepEqual(inspectFile(path),before);
        if(lane==='create') {
          assert.equal((await old.inspect()).create.status,phase);
          if(phase==='prepared') await old.cancel(pending); else {await old.list();await old.acknowledge(pending);}
        } else {
          assert.equal((await old.inspect()).bankLifecycle.status,phase);
          if(phase==='prepared') await old.bankLifecycle.cancel(rename); else {await old.list();await old.bankLifecycle.acknowledge(rename);}
        }
        await old.close(); const resolved=inspectFile(path);
        await next.initialize(); await next.close();
        assert.deepEqual(inspectFile(path,true).rows.slice(0,12),resolved.rows);
      } finally {await old.close();await next.close();await raw.close();}
    }));
  }
}

test('V7 post-DDL fault rolls back prior schema, version and all records', async () => fixture(async path => {
  await populateV6(path); const before=inspectFile(path);
  const next=v7(path,sql=>{if(sql.includes('CREATE TABLE credit_card_outstanding_metadata')) throw Error('Synthetic DDL interruption');});
  try {await assert.rejects(next.initialize(),code('transaction')); assert.deepEqual(inspectFile(path),before);}
  finally {await next.close();}
}));

test('Guarded V7 refuses unsupported prior version without upgrading', async () => fixture(async path => {
  const old=createSqliteDatabase(async()=>driver(path),CREDIT_CARD_MIGRATIONS.slice(0,5));
  const next=v7(path);
  try {
    await old.initialize();await old.close();
    await assert.rejects(next.initialize(),code('unsupported-schema'));
    const db=new DatabaseSync(path);
    try {assert.equal(db.prepare('PRAGMA user_version').get()?.user_version,5);}
    finally {db.close();}
  } finally {await old.close();await next.close();}
}));

test('Guarded V7 rejects corrupt V6 mixed ledger and leaves original bytes unchanged', async () => fixture(async path => {
  await populateV6(path);
  const db=new DatabaseSync(path);
  try {db.exec("UPDATE ledger_entries SET minor_units=-2568 WHERE account_id='legacy'");}
  finally {db.close();}
  const before=inspectFile(path), next=v7(path);
  try {await assert.rejects(next.initialize());assert.deepEqual(inspectFile(path),before);}
  finally {await next.close();}
}));

test('V7 SQL rejects wrong version pairs, cross-lane replacement and premature commit', async () => fixture(async path => {
  await migrate(path);const db=rawV7(path), value=captureNewOutstandingCreditCardCreate(card());
  try {
    for (const [kind,j,p] of [['cash',4,4],['bank',4,4],['credit-card',3,4],['credit-card',4,3],['credit-card',4,5]] as const) {
      await assert.rejects(db.write(s=>s.run("INSERT INTO pending_account_create VALUES (1,?,?,?, '{}',?, '{}','prepared',NULL)",[j,kind,'wrong',p])));
    }
    await db.write(s=>insert(s,"INSERT INTO pending_account_create VALUES (1,4,'credit-card',?,?,4,?,'prepared',NULL)",
      [value.command.operationKey,value.json,value.canonicalPayload]));
    await assert.rejects(db.write(s=>s.run("INSERT OR REPLACE INTO pending_account_create VALUES (1,2,'cash','replacement','{}',1,'{}','prepared',NULL)",[])));
    await assert.rejects(db.write(s=>s.run("UPDATE pending_account_create SET command_json='{}'",[])));
    await assert.rejects(db.write(s=>s.run("UPDATE pending_account_create SET phase='committed',result_account_id='missing'",[])));
    await db.write(s=>insert(s,'DELETE FROM pending_account_create',[]));
    await db.write(s=>seedV4(s,card(),false));
    await assert.rejects(db.write(s=>s.run("UPDATE pending_account_create SET phase='prepared',result_account_id=NULL",[])));
    await db.write(s=>insert(s,'DELETE FROM pending_account_create',[]));
    const verified=await db.write(loadVerifiedV7SharedHistory);assert.equal(verified.outstandingCardSnapshots.size,1);
  } finally {await db.close();}
}));

test('V7 metadata, evidence and receipt guards reject updates, deletion, replacement and lane overlap', async () => fixture(async path => {
  await populateV6(path);await migrate(path);const db=rawV7(path);
  try {
    await db.write(s=>seedV4(s,card()));
    for (const sql of ["UPDATE credit_card_outstanding_metadata SET billing_day=2","DELETE FROM credit_card_outstanding_metadata",
      "INSERT OR REPLACE INTO credit_card_outstanding_metadata VALUES ('card','credit-card','INR',100,1,15)",
      "UPDATE credit_card_outstanding_create_evidence SET command_json='{}'","DELETE FROM credit_card_outstanding_create_evidence",
      "INSERT OR REPLACE INTO credit_card_outstanding_create_evidence VALUES ('create:card','{}')",
      "UPDATE account_create_operations SET payload_version=3 WHERE result_account_id='card'",
      "DELETE FROM account_create_operations WHERE result_account_id='card'",
      "INSERT OR REPLACE INTO account_create_operations VALUES ('create:card',1,'{}','cash')",
      "INSERT OR REPLACE INTO account_create_operations VALUES ('create:legacy',4,'{}','card')",
      "INSERT INTO credit_card_metadata VALUES ('card','credit-card','INR',5000000,4250000,'2026-12-09T00:00:00.000Z','manual-confirmed',1,15)",
      "INSERT INTO credit_card_outstanding_metadata VALUES ('legacy','credit-card','INR',100,1,15)"]) {
      await assert.rejects(db.write(s=>s.run(sql,[])));
    }
    assert.equal((await db.write(loadVerifiedV7SharedHistory)).outstandingCardSnapshots.size,1);
  } finally {await db.close();}
}));

for (const corruption of ['ledger','account','extra-account','pending','schema'] as const) {
  test('V7 idle reader rejects '+corruption+' corruption or incomplete intent without repair', async () => fixture(async path => {
    await migrate(path);const raw=rawV7(path);
    try {await raw.write(s=>seedV4(s,card(),corruption!=='pending'));}finally{await raw.close();}
    const db=new DatabaseSync(path);
    try {
      if(corruption==='ledger') db.exec("UPDATE ledger_entries SET minor_units=-750001 WHERE account_id='card'");
      if(corruption==='account') db.exec("UPDATE accounts SET name='Changed' WHERE id='card'");
      if(corruption==='extra-account') db.exec("INSERT INTO accounts VALUES ('orphan','Orphan','wallet','INR','active')");
      if(corruption==='schema') db.exec('DROP TRIGGER card_outstanding_evidence_update');
    } finally {db.close();}
    const before=inspectFile(path,true), read=reader(path), next=v7(path);
    try {await assert.rejects(read.readHistory());await assert.rejects(next.initialize());assert.deepEqual(inspectFile(path,true),before);}
    finally {await read.close();await next.close();}
  }));
}
