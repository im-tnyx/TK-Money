import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createIsolatedSharedV6AccountOwner, createIsolatedSharedV7AccountOwner,
  createIsolatedSharedV8AccountOwner, type SharedV8CreateCommand } from '../../src/data/accounts/shared-v6-account-journal';
import { createGuardedCreditCardFixtureDatabase, createGuardedOutstandingCardFixtureDatabase, createGuardedWalletFixtureDatabase } from '../../src/data/sqlite/account-upgrade';
import { WALLET_MIGRATIONS } from '../../src/data/sqlite/wallet-migrations';
import { verifyWalletV8Schema } from '../../src/data/sqlite/account-upgrade';
import { PAYMENT_REMINDER_SCHEMA_SQL } from '../../src/data/sqlite/payment-reminder-schema';
import { createV8HistoryReminderTargetVerifier } from '../../src/data/reminders/shared-account-reminder-target';
import { loadVerifiedV8SharedHistory } from '../../src/data/accounts/shared-storage-evidence';
import { createPaymentReminderRepository } from '../../src/data/reminders/payment-reminder-repository';
import { DEFAULT_REMINDER_RULES } from '../../src/domain/reminders/payment-reminder';
import { createPaymentReminderService } from '../../src/features/accounts/application/payment-reminder-service';
import { createPaymentReminderScheduler } from '../../src/platform/reminders/payment-reminder-scheduler';
import type { PendingNotification } from '../../src/domain/reminders/notification-reconciliation';
import type { ReadSession } from '../../src/data/sqlite/database';
import { OUTSTANDING_CARD_MIGRATIONS } from '../../src/data/sqlite/outstanding-card-migrations';
import { createSqliteDatabase, SqliteFoundationError, type SqliteDriver, type SqliteValue } from '../../src/data/sqlite/database';
import type { CashCreateCommand } from '../../src/domain/accounts/cash/create-command';
import type { BankCreateCommand } from '../../src/domain/accounts/bank/create-command';
import type { CreditCardCreateCommand } from '../../src/domain/accounts/credit-card/create-command';
import { captureCreditCardCreateSnapshot } from '../../src/domain/accounts/credit-card/create-codec';
import type { CreditCardOutstandingCreateCommand } from '../../src/domain/accounts/credit-card/outstanding-create-codec';
import { captureOutstandingCreditCardCreateSnapshot } from '../../src/domain/accounts/credit-card/outstanding-create-codec';
import { captureWalletCreateSnapshot, type WalletCreateCommand } from '../../src/domain/accounts/wallet/create-codec';
import type { BankLifecycleCommand } from '../../src/domain/accounts/bank/lifecycle-command';

const date='2026-12-09', at='2026-12-09T00:00:00.000Z';
type Faults = { afterRun?: (sql:string)=>void; afterExec?: (sql:string)=>void };
function driver(path:string,faults:Faults={}):SqliteDriver {
  const db=new DatabaseSync(path);
  return { exec:async sql=>{db.exec(sql);faults.afterExec?.(sql);},
    first:async <T>(sql:string,params:readonly SqliteValue[])=>(db.prepare(sql).get(...params)??null) as T|null,
    all:async <T>(sql:string,params:readonly SqliteValue[])=>db.prepare(sql).all(...params) as T[],
    run:async(sql,params)=>{const changes=Number(db.prepare(sql).run(...params).changes);faults.afterRun?.(sql);return {changes};},
    close:async()=>{db.close();} };
}
const owner=(path:string,faults:Faults={})=>createIsolatedSharedV8AccountOwner(async()=>driver(path,faults));
type Owner=ReturnType<typeof owner>;
const code=(expected:string)=>(error:unknown)=>error instanceof SqliteFoundationError&&error.code===expected;
const tables=['accounts','ledger_events','ledger_entries','account_create_operations','bank_payment_modes','bank_create_evidence',
  'bank_lifecycle_operations','bank_mode_identities','credit_card_metadata','credit_card_create_evidence',
  'credit_card_outstanding_metadata','credit_card_outstanding_create_evidence','wallet_create_evidence','pending_account_create','pending_bank_lifecycle'];
function rows(path:string,selected:readonly string[]=tables) {
  const db=new DatabaseSync(path);
  try{return selected.map(t=>db.prepare('SELECT * FROM '+t+' ORDER BY 1').all());}finally{db.close();}
}
async function migrate(path:string) {
  const db=createGuardedWalletFixtureDatabase(async()=>driver(path));
  try{await db.initialize();}finally{await db.close();}
}
async function fixture(work:(path:string)=>Promise<void>,fresh=true) {
  const dir=mkdtempSync(join(tmpdir(),'tk-shared-v8-'));
  try{const path=join(dir,'synthetic.db');if(fresh)await migrate(path);await work(path);}
  finally{rmSync(dir,{recursive:true,force:true});}
}
const common=(id:string,amount:string)=>({accountId:id,name:id,currency:'INR' as const,effectiveDate:date,operationKey:'create:'+id,
  opening:amount==='0'?null:{eventId:'event:'+id,entryId:'entry:'+id,operationKey:'opening:'+id,recordedAt:at}});
const cash=(id='cash',amount='100'):CashCreateCommand=>({...common(id,amount),kind:'cash',openingAmount:amount});
const bank=(id='bank',amount='-12.34'):BankCreateCommand=>({...common(id,amount),kind:'bank',openingAmount:amount,
  paymentModes:[{id:id+':upi',kind:'upi',name:'Daily'}]});
const card=(id='card',amount='7500'):CreditCardOutstandingCreateCommand=>({...common(id,amount),kind:'credit-card',
  payloadVersion:4,creditLimit:'50000',outstandingAmount:amount,billingDay:1,dueDay:15});
const legacy=(id='legacy'):CreditCardCreateCommand=>({...common(id,'25.67'),kind:'credit-card',creditLimit:'1000',
  availableLimit:{amount:'900',observedAt:at,source:'manual-confirmed'},confirmedOpeningDebt:'25.67',billingDay:31,dueDay:15});
const rename:BankLifecycleCommand={kind:'bank.rename',accountId:'bank',expectedRevision:0,operationKey:'rename:bank',name:'Renamed'};
const wallet=(id='wallet',amount='25.67'):WalletCreateCommand=>({...common(id,amount),kind:'wallet',payloadVersion:5,openingAmount:amount});
const oldOwner=(path:string)=>createIsolatedSharedV7AccountOwner(async()=>driver(path));
const oldTables=tables.filter(table=>table!=='wallet_create_evidence');
function schema(path:string) {
  const db=new DatabaseSync(path);
  try{return {version:db.prepare('PRAGMA user_version').get()?.user_version,
    objects:db.prepare('SELECT name,type,sql FROM sqlite_schema ORDER BY name').all()};}finally{db.close();}
}
async function prepareV7(path:string) {
  const initial=createGuardedCreditCardFixtureDatabase(async()=>driver(path));
  try{await initial.initialize();}finally{await initial.close();}
  const v6=createIsolatedSharedV6AccountOwner(async()=>driver(path));
  try{await v6.stage(legacy());await v6.commit(legacy());await v6.list();await v6.acknowledge(legacy());}
  finally{await v6.close();}
  const v7=createGuardedOutstandingCardFixtureDatabase(async()=>driver(path));
  try{await v7.initialize();}finally{await v7.close();}
  const old=oldOwner(path);
  try{
    for(const command of [cash(),bank(),card()]){
      await old.stage(command);await old.commit(command);await old.list();await old.acknowledge(command);
    }
    await old.bankLifecycle.stage(rename);await old.bankLifecycle.commit(rename);await old.list();await old.bankLifecycle.acknowledge(rename);
  }finally{await old.close();}
}
async function save(journal:Owner,command:SharedV8CreateCommand) {
  assert.equal((await journal.stage(command)).status,'prepared');assert.equal((await journal.commit(command)).status,'committed');
  await journal.list();await journal.acknowledge(command);
}

test('Fresh V8 retains V1-V7 migrations and reopens an empty verified owner',async()=>fixture(async path=>{
  assert.deepEqual(WALLET_MIGRATIONS.slice(0,7),OUTSTANDING_CARD_MIGRATIONS);
  const before=schema(path);assert.equal(before.version,8);assert.ok(rows(path).every(row=>row.length===0));
  await migrate(path);assert.deepEqual(schema(path),before);
  const journal=owner(path);
  try{assert.deepEqual(await journal.list(),[]);assert.equal((await journal.inspect()).create.status,'empty');}
  finally{await journal.close();}
}));
test('Populated V7 upgrades without rewriting records or any old trigger; all four groups still save and list',async()=>fixture(async path=>{
  await prepareV7(path);
  const before=rows(path,oldTables), prior=schema(path);
  const current=owner(path),old=oldOwner(path);
  try{
    await assert.rejects(current.initialize(),code('unsupported-schema'));
    await migrate(path);
    assert.deepEqual(rows(path,oldTables),before);assert.equal(schema(path).version,8);
    const after=schema(path);
    for(const trigger of prior.objects.filter(row=>row.type==='trigger'))assert.ok(after.objects.some(row=>JSON.stringify(row)===JSON.stringify(trigger)));
    assert.deepEqual(await current.stage(legacy()),{status:'replayed',accountId:'legacy'});
    assert.deepEqual(await current.stage(card()),{status:'replayed',accountId:'card'});
    await assert.rejects(current.stage(legacy('new-manual')));
    await save(current,wallet());await save(current,wallet('zero','0'));
    await save(current,cash('cash2','50'));await save(current,bank('bank2','0'));await save(current,card('card2','100'));
    const list=await current.list(), w=list.find(row=>row.account.id==='wallet');assert.ok(w);
    assert.deepEqual(w,{account:{id:'wallet',name:'wallet',type:'wallet',currency:'INR',status:'active'},
      balance:{currency:'INR',minorUnits:2567},paymentModes:[]});
    assert.equal(list.find(row=>row.account.id==='zero')?.balance.minorUnits,0);
    assert.equal(list.find(row=>row.account.id==='card2')?.cardLimitUsage?.availableLimit.minorUnits,4990000);
    assert.equal(list.find(row=>row.account.id==='bank')?.account.name,'Renamed');
    assert.deepEqual((await current.readHistory('wallet'))?.movements.map(x=>[x.kind,x.money.minorUnits]),[['opening',2567]]);
    assert.deepEqual((await current.readHistory('zero'))?.movements,[]);
    assert.equal((await current.manageCash({kind:'cash.rename',accountId:'wallet',expectedName:'wallet',name:'Wrong'})).status,'wrong-type');
    assert.equal((await current.manageCash({kind:'cash.rename',accountId:'cash2',expectedName:'cash2',name:'Cash changed'})).status,'updated');
    const bank2=list.find(row=>row.account.id==='bank2');assert.ok(bank2);
    const rename2:BankLifecycleCommand={kind:'bank.rename',accountId:'bank2',expectedRevision:0,operationKey:'rename:bank2',name:'Bank changed'};
    await current.bankLifecycle.stage(rename2);await current.bankLifecycle.commit(rename2);await current.list();await current.bankLifecycle.acknowledge(rename2);
    await current.close();const retained=rows(path,oldTables);
    for(let i=0;i<before.length;i++)for(const item of before[i])assert.ok(retained[i].some(r=>JSON.stringify(r)===JSON.stringify(item)));
    await assert.rejects(old.initialize(),code('unsupported-schema'));
    assert.equal((await current.list()).length,9);
  }finally{await current.close();await old.close();}
},false));

for(const lane of ['create','lifecycle'] as const)for(const phase of ['prepared','committed'] as const){
  test('V8 migration refuses occupied V7 '+lane+' '+phase+' and preserves exact recovery',async()=>fixture(async path=>{
    await prepareV7(path);const old=oldOwner(path),command=card('pending');
    const intent:BankLifecycleCommand={...rename,expectedRevision:1,operationKey:'rename:again',name:'Again'};
    try{
      if(lane==='create'){await old.stage(command);if(phase==='committed')await old.commit(command);}
      else{await old.bankLifecycle.stage(intent);if(phase==='committed')await old.bankLifecycle.commit(intent);}
      await old.close();const before=rows(path,oldTables),prior=schema(path);
      await assert.rejects(migrate(path),code('migration-pending'));
      const raw=createSqliteDatabase(async()=>driver(path),WALLET_MIGRATIONS);
      try{await assert.rejects(raw.initialize());}finally{await raw.close();}
      assert.deepEqual(rows(path,oldTables),before);assert.deepEqual(schema(path),prior);
      if(lane==='create'){
        assert.equal((await old.inspect()).create.status,phase);
        if(phase==='prepared')await old.cancel(command);else{await old.list();await old.acknowledge(command);}
      }else{
        assert.equal((await old.inspect()).bankLifecycle.status,phase);
        if(phase==='prepared')await old.bankLifecycle.cancel(intent);else{await old.list();await old.bankLifecycle.acknowledge(intent);}
      }
      await old.close();const resolved=rows(path,oldTables);await migrate(path);assert.deepEqual(rows(path,oldTables),resolved);
    }finally{await old.close();}
  },false));
}
test('Post-DDL failure rolls back V8 schema, version and retained records',async()=>fixture(async path=>{
  await prepareV7(path);const before=rows(path,oldTables), prior=schema(path);
  const faulty=createGuardedWalletFixtureDatabase(async()=>driver(path,{afterExec:sql=>{
    if(sql.includes('CREATE TABLE wallet_create_evidence'))throw Error('Synthetic migration interruption');
  }}));
  try{await assert.rejects(faulty.initialize(),code('transaction'));assert.deepEqual(rows(path,oldTables),before);assert.deepEqual(schema(path),prior);}
  finally{await faulty.close();}
},false));
for(const command of [wallet(),wallet('zero','0')]){
  test('Wallet exact prepared and committed restart '+command.accountId,async()=>fixture(async path=>{
    const journal=owner(path);
    try{
      const prepared=await journal.stage(command);assert.equal(prepared.status,'prepared');await journal.close();
      const before=rows(path);assert.deepEqual((await journal.inspect()).create,prepared);assert.deepEqual(await journal.list(),[]);
      await assert.rejects(journal.acknowledge(command));assert.equal(await journal.readHistory(command.accountId).then(()=>false,()=>true),true);
      await journal.close();assert.deepEqual(rows(path),before);
      const committed=await journal.resume(command);assert.equal(committed.status,'committed');await journal.close();const saved=rows(path);
      assert.deepEqual((await journal.inspect()).create,committed);assert.deepEqual(await journal.resume(command),committed);
      await assert.rejects(journal.cancel(command));await journal.list();await journal.acknowledge(command);await journal.close();
      assert.deepEqual(rows(path).slice(0,13),saved.slice(0,13));assert.deepEqual(rows(path).slice(13),[[],[]]);
      assert.deepEqual(await journal.stage(command),{status:'replayed',accountId:command.accountId});
      assert.equal((await journal.readHistory(command.accountId))?.balance.minorUnits,command.opening?2567:0);
    }finally{await journal.close();}
  }));
}
test('Wallet exact replay, cross-version conflicts, key and entry collisions, no duplicate rows',async()=>fixture(async path=>{
  const journal=owner(path),command=wallet();
  try{
    await save(journal,command);await journal.close();const before=rows(path);
    assert.deepEqual(await journal.stage({...command,openingAmount:'025.67'}),{status:'replayed',accountId:'wallet'});
    for(const changed of [{...command,openingAmount:'25.68'},{...command,accountId:'other'},
      {...command,opening:{...command.opening!,eventId:'other'}},{...cash('other'),operationKey:command.operationKey},
      {...bank('other'),operationKey:command.opening!.operationKey},
      {...card('other'),opening:{...card('other').opening!,entryId:command.opening!.entryId}},
      {...wallet('other'),opening:{...wallet('other').opening!,operationKey:command.operationKey}}]){
      await assert.rejects(journal.stage(changed));
    }
    await journal.close();assert.deepEqual(rows(path),before);
  }finally{await journal.close();}
}));
test('Wallet singleton excludes Cash/Bank/Card and Bank lifecycle; exact cancel leaves no Wallet receipt',async()=>fixture(async path=>{
  const journal=owner(path),command=wallet();
  try{
    await save(journal,bank());await journal.stage(command);await journal.close();const before=rows(path);
    for(const other of [cash(),bank('other'),card(),wallet('other')]){
      await assert.rejects(journal.stage(other));await assert.rejects(journal.resume(other));await assert.rejects(journal.cancel(other));
    }
    await assert.rejects(journal.bankLifecycle.stage(rename));
    await journal.close();assert.deepEqual(rows(path),before);
    await journal.cancel(command);await journal.close();assert.deepEqual(rows(path).slice(0,13),before.slice(0,13));
    await journal.bankLifecycle.stage(rename);await assert.rejects(journal.stage(command));await journal.bankLifecycle.cancel(rename);
    await save(journal,command);assert.equal((await journal.list()).length,2);
  }finally{await journal.close();}
}));
for(const statement of ['INSERT INTO accounts','INSERT INTO ledger_events','INSERT INTO ledger_entries',
    'INSERT INTO account_create_operations','INSERT INTO wallet_create_evidence','UPDATE pending_account_create SET phase'] as const){
  test('Wallet atomic rollback after '+statement,async()=>fixture(async path=>{
    const command=wallet(),initial=owner(path);await initial.stage(command);await initial.close();const before=rows(path);
    let fired=false;const faulty=owner(path,{afterRun:sql=>{if(sql.startsWith(statement)){fired=true;throw Error('Synthetic interruption');}}});
    try{await assert.rejects(faulty.commit(command));assert.equal(fired,true);await faulty.close();assert.deepEqual(rows(path),before);}
    finally{await faulty.close();}
    const next=owner(path);
    try{assert.equal((await next.inspect()).create.status,'prepared');await next.resume(command);await next.list();await next.acknowledge(command);
      await next.close();assert.deepEqual(rows(path).map(r=>r.length),[1,1,1,1,0,0,0,0,0,0,0,0,1,0,0]);}
    finally{await next.close();}
  }));
}
test('Lost Wallet commit response recovers exactly one committed result, never a replacement Save',async()=>fixture(async path=>{
  const command=wallet(),initial=owner(path);await initial.stage(command);await initial.close();
  let armed=false,fired=false;
  const faulty=owner(path,{afterExec:sql=>{if(armed&&sql==='COMMIT'){fired=true;throw Error('Lost response');}}});
  try{await faulty.initialize();armed=true;await assert.rejects(faulty.commit(command));assert.equal(fired,true);}finally{await faulty.close();}
  const next=owner(path);
  try{assert.equal((await next.inspect()).create.status,'committed');await next.resume(command);await next.list();await next.acknowledge(command);
    await next.close();assert.deepEqual(rows(path).map(r=>r.length),[1,1,1,1,0,0,0,0,0,0,0,0,1,0,0]);}
  finally{await next.close();}
}));
test('Retained Wallet structural admission survives product-cap change without readmitting new writes',async()=>fixture(async path=>{
  const command={...wallet(),name:'x'.repeat(31),openingAmount:'10000000'},journal=owner(path);
  try{
    await assert.rejects(journal.stage(command));await journal.close();
    const value=captureWalletCreateSnapshot(command),db=new DatabaseSync(path);
    try{db.prepare("INSERT INTO pending_account_create VALUES (1,5,'wallet',?,?,5,?,'prepared',NULL)").run(command.operationKey,value.json,value.canonicalPayload);}
    finally{db.close();}
    assert.equal((await journal.inspect()).create.status,'prepared');await journal.resume(command);await journal.list();await journal.acknowledge(command);
    assert.equal((await journal.list())[0].balance.minorUnits,1000000000);
  }finally{await journal.close();}
}));
test('SQL Wallet guards reject mismatched versions, replacement and premature commit; evidence is immutable',async()=>fixture(async path=>{
  const journal=owner(path),command=wallet();
  await journal.stage(command);await journal.close();
  const raw=createSqliteDatabase(async()=>driver(path),WALLET_MIGRATIONS);
  try{
    for(const sql of ["INSERT OR REPLACE INTO pending_account_create VALUES (1,2,'cash','other','{}',1,'{}','prepared',NULL)",
      "UPDATE pending_account_create SET command_json='{}'","UPDATE pending_account_create SET phase='committed',result_account_id='missing'"]){
      await assert.rejects(raw.write(s=>s.run(sql,[])));
    }
    await raw.close();await journal.resume(command);await journal.list();await journal.acknowledge(command);await journal.close();
    for(const sql of ["UPDATE wallet_create_evidence SET command_json='{}'","DELETE FROM wallet_create_evidence",
      "INSERT OR REPLACE INTO wallet_create_evidence VALUES ('create:wallet','{}')",
      "UPDATE account_create_operations SET payload_version=1 WHERE result_account_id='wallet'",
      "DELETE FROM account_create_operations WHERE result_account_id='wallet'",
      "INSERT OR REPLACE INTO account_create_operations VALUES ('create:wallet',1,'{}','wallet')",
      "INSERT INTO pending_account_create VALUES (1,4,'wallet','other','{}',5,'{}','prepared',NULL)",
      "INSERT INTO pending_account_create VALUES (1,5,'bank','other','{}',5,'{}','prepared',NULL)"]){
      await assert.rejects(raw.write(s=>s.run(sql,[])));
    }
    await raw.close();assert.equal((await journal.list()).length,1);
  }finally{await raw.close();await journal.close();}
}));
for(const corruption of ['ledger','account','orphan','evidence','noncanonical','movement'] as const){
  test('V8 refuses '+corruption+' without repair or replacing intent',async()=>fixture(async path=>{
    const journal=owner(path),command=wallet();
    if(corruption==='noncanonical'){
      const value=captureWalletCreateSnapshot(command),db=new DatabaseSync(path);
      try{db.prepare("INSERT INTO pending_account_create VALUES (1,5,'wallet',?,?,5,?,'prepared',NULL)").run(command.operationKey,value.json+' ',value.canonicalPayload);}
      finally{db.close();}
    }else{
      await save(journal,command);await journal.close();const db=new DatabaseSync(path);
      try{
        if(corruption==='ledger')db.exec("UPDATE ledger_entries SET minor_units=2568 WHERE account_id='wallet'");
        if(corruption==='account')db.exec("UPDATE accounts SET name='Changed' WHERE id='wallet'");
        if(corruption==='orphan')db.exec("INSERT INTO accounts VALUES ('orphan','Orphan','wallet','INR','active')");
        if(corruption==='evidence')db.exec('DROP TRIGGER wallet_evidence_update');
        if(corruption==='movement')db.exec("INSERT INTO ledger_events(id,kind,effective_date,recorded_at,operation_key) VALUES ('extra','income','2026-12-09','2026-12-09T00:00:00.000Z','extra-key'); INSERT INTO ledger_entries VALUES ('extra-entry','extra','wallet','INR',1)");
      }finally{db.close();}
    }
    const before=rows(path),prior=schema(path);
    try{await assert.rejects(journal.inspect());await assert.rejects(journal.stage(command));await assert.rejects(journal.list());
      await journal.close();assert.deepEqual(rows(path),before);assert.deepEqual(schema(path),prior);}
    finally{await journal.close();}
  }));
}


// Reminder integration is intentionally tested on an isolated extension of a
// real, populated V8 fixture. The test-only version below is NOT a reserved
// account migration version and is never exported to the application.
const verifyV8ReminderTarget = createV8HistoryReminderTargetVerifier(verifyWalletV8Schema);
const reminderCommand = (accountId='card', expectedRevision=0, operationKey='reminder:1') => ({
  payloadVersion:1, accountId, expectedRevision, expectedDueDay:15, operationKey, rules:DEFAULT_REMINDER_RULES,
});
async function prepareReminderV8(path:string) {
  await prepareV7(path);await migrate(path);
  const journal=owner(path);
  try{await save(journal,wallet());await save(journal,{...card('second-card'),dueDay:27});}
  finally{await journal.close();}
}
function reminderExtensionFixture(path:string) {
  const original=schema(path);
  assert.equal(original.version,8);
  const expected=original.objects.filter(row=>!String(row.name).startsWith('sqlite_')).map(row=>({
    name:String(row.name),type:String(row.type),sql:String(row.sql),
  }));
  expected.push({name:'payment_reminder_preferences',type:'table',sql:PAYMENT_REMINDER_SCHEMA_SQL.slice(0,-1)});
  expected.sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0);
  const testVersion=9;
  async function verifyFixtureSchema(session:ReadSession) {
    assert.equal((await session.first<{user_version:number}>('PRAGMA user_version',[]))?.user_version,testVersion);
    const actual=await session.all<{name:string;type:string;sql:string}>(
      "SELECT name,type,sql FROM sqlite_schema WHERE substr(name,1,7)<>'sqlite_' ORDER BY name",[]);
    assert.deepEqual(actual.map(row=>({...row})),expected);
    assert.equal(await session.first('PRAGMA foreign_key_check',[]),null);
    assert.deepEqual((await session.all<{quick_check:string}>('PRAGMA quick_check',[])).map(row=>row.quick_check),['ok']);
  }
  const verifyTarget=createV8HistoryReminderTargetVerifier(verifyFixtureSchema);
  const open=()=>createSqliteDatabase(async()=>driver(path),[...WALLET_MIGRATIONS,{version:testVersion,sql:PAYMENT_REMINDER_SCHEMA_SQL}],{
    async beforeMigrations(session,version) {
      if(version===8){await verifyV8ReminderTarget(session,'missing');return;}
      assert.equal(version,testVersion);await verifyTarget(session,'missing');
    },
    async afterMigrations(session,version) {
      assert.equal(version,testVersion);await verifyTarget(session,'missing');
    },
  });
  return {open,verifyTarget};
}

test('Reminder target resolves both verified Card receipt formats on exact V8, not a raw metadata lookup',async()=>fixture(async path=>{
  await prepareReminderV8(path);
  const before=rows(path),prior=schema(path);
  const database=createSqliteDatabase(async()=>driver(path),WALLET_MIGRATIONS);
  try{
    const targets=await database.write(async session=>{
      const results=[];
      for(const id of ['card','legacy','second-card','cash','bank','wallet','missing'])results.push(await verifyV8ReminderTarget(session,id));
      return results;
    });
    assert.deepEqual(targets.map(target=>target?.dueDay??null),[15,15,27,null,null,null,null]);
    assert.equal(targets[0]?.account.id,'card');assert.equal(targets[1]?.account.id,'legacy');
    assert.ok(Object.isFrozen(targets[0]));
    // Old V8 must not be treated as having a persisted reminder table.
    await assert.rejects(createPaymentReminderRepository(database,verifyV8ReminderTarget).read('card'));
  }finally{await database.close();}
  assert.deepEqual(rows(path),before);assert.deepEqual(schema(path),prior);
},false));

for(const lane of ['create','lifecycle'] as const)for(const phase of ['prepared','committed'] as const){
  test('Reminder evidence admission refuses occupied '+lane+' '+phase+' without implicit recovery',async()=>fixture(async path=>{
    await prepareReminderV8(path);
    const journal=owner(path),command=wallet('reminder-pending');
    const lifecycle:BankLifecycleCommand={...rename,expectedRevision:1,operationKey:'reminder-pending-bank',name:'Pending rename'};
    try{
      if(lane==='create'){await journal.stage(command);if(phase==='committed')await journal.commit(command);}
      else{await journal.bankLifecycle.stage(lifecycle);if(phase==='committed')await journal.bankLifecycle.commit(lifecycle);}
      await journal.close();
      const before=rows(path),prior=schema(path);
      const database=createSqliteDatabase(async()=>driver(path),WALLET_MIGRATIONS);
      try{await assert.rejects(database.write(session=>verifyV8ReminderTarget(session,'card')));}
      finally{await database.close();}
      const extension=reminderExtensionFixture(path),candidate=extension.open();
      try{await assert.rejects(candidate.initialize());}finally{await candidate.close();}
      assert.deepEqual(rows(path),before);assert.deepEqual(schema(path),prior);
      const state=await journal.inspect();
      if(lane==='create'){
        assert.equal(state.create.status,phase);
        if(phase==='prepared')await journal.cancel(command);
        else{await journal.list();await journal.acknowledge(command);}
      }else{
        assert.equal(state.bankLifecycle.status,phase);
        if(phase==='prepared')await journal.bankLifecycle.cancel(lifecycle);
        else{await journal.list();await journal.bankLifecycle.acknowledge(lifecycle);}
      }
      await journal.close();
      const ready=createSqliteDatabase(async()=>driver(path),WALLET_MIGRATIONS);
      try{assert.equal((await ready.write(session=>verifyV8ReminderTarget(session,'card')))?.dueDay,15);}
      finally{await ready.close();}
    }finally{await journal.close();}
  },false));
}

for(const corruption of ['schema','unrelated-ledger'] as const){
  test('Reminder target fails closed on '+corruption+' in mixed V8 history',async()=>fixture(async path=>{
    await prepareReminderV8(path);
    const raw=new DatabaseSync(path);
    try{
      if(corruption==='schema')raw.exec('CREATE TABLE unexpected_reminder_test (id TEXT PRIMARY KEY) STRICT');
      else raw.exec("UPDATE ledger_entries SET minor_units=2568 WHERE account_id='wallet'");
    }finally{raw.close();}
    const before=rows(path),prior=schema(path),database=createSqliteDatabase(async()=>driver(path),WALLET_MIGRATIONS);
    try{await assert.rejects(database.write(session=>verifyV8ReminderTarget(session,'card')));}
    finally{await database.close();}
    assert.deepEqual(rows(path),before);assert.deepEqual(schema(path),prior);
  },false));
}

test('Reminder repository and service persist on one exact-schema extended mixed fixture; restart and disable leave financial rows unchanged',async()=>fixture(async path=>{
  await prepareReminderV8(path);
  const before=rows(path),prior=schema(path);
  const extension=reminderExtensionFixture(path);
  let database=extension.open();
  const pending:PendingNotification[]=[{owner:'other',notificationId:'foreign'}];
  let sequence=0,lostResponse=true;
  const compose=()=>{
    const repository=createPaymentReminderRepository(database,extension.verifyTarget);
    const scheduler=createPaymentReminderScheduler({
      async observe(accountId){
        return {preference:await repository.read(accountId),permission:'granted',firstDueMonth:'2027-01',monthCount:1,
          after:{date:'2026-12-31',minutes:0},now:'2026-12-31T00:00:00.000Z',pending:[...pending],
          resolveTrigger:({date,minutes})=>date+'T'+String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0')+':00.000Z'};
      },
      async readPermission(){return 'granted';},
      async requestPermission(){throw Error('Unexpected permission prompt');},
      async schedule(request){
        const notificationId='reminder-native-'+(++sequence);pending.push({...request,notificationId});
        if(lostResponse)throw Error('Synthetic lost native response');
        return notificationId;
      },
      async cancel(id){
        const index=pending.findIndex(row=>row.notificationId===id);
        if(index<0)throw Error('Unexpected cancellation');
        pending.splice(index,1);
      },
    },30);
    return {repository,service:createPaymentReminderService(repository,scheduler)};
  };
  try{
    await database.initialize();
    // The ordinary V8 history entry point must still reject the extended
    // physical version, even though its financial history is compatible.
    await assert.rejects(database.write(loadVerifiedV8SharedHistory));
    let current=compose();
    for(const id of ['cash','bank','wallet','missing'])assert.deepEqual(await current.service.load(id),{status:'unavailable',accountId:id});
    const wrongDue=await current.service.save(reminderCommand('second-card'));
    assert.equal(wrongDue.status,'save-unconfirmed');assert.equal(pending.length,1);
    const first=await current.service.save(reminderCommand());
    assert.equal(first.status,'confirmed');assert.equal(first.preferences.revision,1);
    assert.deepEqual(first.scheduling,{status:'retry-required',reason:'scheduler'});
    assert.equal(pending.length,2);
    await database.close();
    assert.deepEqual(rows(path),before);
    const extended=schema(path);
    assert.equal(extended.version,9);
    for(const object of prior.objects)assert.ok(extended.objects.some(row=>JSON.stringify(row)===JSON.stringify(object)));
    const old=owner(path);
    try{await assert.rejects(old.initialize(),code('unsupported-schema'));}
    finally{await old.close();}
    database=extension.open();current=compose();lostResponse=false;
    const recovered=await current.service.reconcile('card');
    assert.equal(recovered.status,'observed');
    assert.deepEqual(recovered.scheduling,{status:'reconciled',permission:'granted',pending:2,deferred:0,unresolved:0,expired:0});
    assert.equal(sequence,2);assert.equal((await current.repository.read('card')).revision,1);
    assert.equal((await current.repository.read('legacy')).rules,null);
    const disabled=await current.service.save({...reminderCommand('card',1,'reminder:disable'),rules:[]});
    assert.equal(disabled.status,'confirmed');assert.equal(disabled.preferences.revision,2);
    assert.deepEqual(pending,[{owner:'other',notificationId:'foreign'}]);
    await database.close();assert.deepEqual(rows(path),before);
    assert.deepEqual(schema(path),extended);
    assert.equal(rows(path,['payment_reminder_preferences'])[0].length,1);
  }finally{await database.close();}
},false));

test('Exact extended fixture rejects additional reminder schema objects and leaves stored preference intact',async()=>fixture(async path=>{
  await prepareReminderV8(path);
  const extension=reminderExtensionFixture(path),database=extension.open();
  try{
    await database.initialize();
    const reminders=createPaymentReminderRepository(database,extension.verifyTarget);
    assert.equal((await reminders.save(reminderCommand())).status,'saved');
  }finally{await database.close();}
  const raw=new DatabaseSync(path);
  try{raw.exec('CREATE INDEX unexpected_reminder_index ON payment_reminder_preferences(revision)');}
  finally{raw.close();}
  const before=rows(path,[...tables,'payment_reminder_preferences']),prior=schema(path);
  const reopened=extension.open();
  try{await assert.rejects(reopened.initialize());}finally{await reopened.close();}
  assert.deepEqual(rows(path,[...tables,'payment_reminder_preferences']),before);
  assert.deepEqual(schema(path),prior);
},false));
