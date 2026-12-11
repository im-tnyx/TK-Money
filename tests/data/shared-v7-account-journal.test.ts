import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createIsolatedSharedV6AccountOwner, createIsolatedSharedV7AccountOwner,
  type SharedV7CreateCommand } from '../../src/data/accounts/shared-v6-account-journal';
import { createGuardedCreditCardFixtureDatabase, createGuardedOutstandingCardFixtureDatabase } from '../../src/data/sqlite/account-upgrade';
import { SqliteFoundationError, type SqliteDriver, type SqliteValue } from '../../src/data/sqlite/database';
import type { CashCreateCommand } from '../../src/domain/accounts/cash/create-command';
import type { BankCreateCommand } from '../../src/domain/accounts/bank/create-command';
import type { CreditCardCreateCommand } from '../../src/domain/accounts/credit-card/create-command';
import { captureCreditCardCreateSnapshot } from '../../src/domain/accounts/credit-card/create-codec';
import type { CreditCardOutstandingCreateCommand } from '../../src/domain/accounts/credit-card/outstanding-create-codec';
import { captureOutstandingCreditCardCreateSnapshot } from '../../src/domain/accounts/credit-card/outstanding-create-codec';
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
const owner=(path:string,faults:Faults={})=>createIsolatedSharedV7AccountOwner(async()=>driver(path,faults));
type Owner=ReturnType<typeof owner>;
const code=(expected:string)=>(error:unknown)=>error instanceof SqliteFoundationError&&error.code===expected;
const tables=['accounts','ledger_events','ledger_entries','account_create_operations','bank_payment_modes','bank_create_evidence',
  'bank_lifecycle_operations','bank_mode_identities','credit_card_metadata','credit_card_create_evidence',
  'credit_card_outstanding_metadata','credit_card_outstanding_create_evidence','pending_account_create','pending_bank_lifecycle'];
function rows(path:string,selected:readonly string[]=tables) {
  const db=new DatabaseSync(path);
  try{return selected.map(t=>db.prepare('SELECT * FROM '+t+' ORDER BY 1').all());}finally{db.close();}
}
async function migrate(path:string) {
  const db=createGuardedOutstandingCardFixtureDatabase(async()=>driver(path));
  try{await db.initialize();}finally{await db.close();}
}
async function fixture(work:(path:string)=>Promise<void>,fresh=true) {
  const dir=mkdtempSync(join(tmpdir(),'tk-shared-v7-'));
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
async function save(journal:Owner,command:SharedV7CreateCommand) {
  assert.equal((await journal.stage(command)).status,'prepared');assert.equal((await journal.commit(command)).status,'committed');
  await journal.list();await journal.acknowledge(command);
}
test('V7 saves all three groups after retained V6 Card; exact old replay, new v4 calculated list and no manual observation',async()=>fixture(async path=>{
  const initial=createGuardedCreditCardFixtureDatabase(async()=>driver(path));
  try{await initial.initialize();}finally{await initial.close();}
  const old=createIsolatedSharedV6AccountOwner(async()=>driver(path)), current=owner(path);
  try{
    const retained=legacy();await old.stage(retained);await old.commit(retained);await old.list();await old.acknowledge(retained);await old.close();
    const oldTables=tables.filter(t=>!t.startsWith('credit_card_outstanding'));
    const before=rows(path,oldTables);
    await assert.rejects(current.initialize(),code('unsupported-schema'));
    await migrate(path);assert.deepEqual(rows(path,oldTables),before);
    assert.deepEqual(await current.stage(retained),{status:'replayed',accountId:'legacy'});
    await assert.rejects(current.stage(legacy('new-manual')));
    await save(current,card());await save(current,cash());await save(current,bank());await save(current,card('zero','0'));
    const list=await current.list(), row=list.find(r=>r.account.id==='card');assert.ok(row);
    assert.equal(row.balance.minorUnits,-750000);assert.equal(row.cardMetadata,undefined);
    assert.deepEqual(row.outstandingCardMetadata,{creditLimit:{currency:'INR',minorUnits:5000000},billingDay:1,dueDay:15});
    assert.deepEqual(row.cardLimitUsage,{availableLimit:{currency:'INR',minorUnits:4250000},utilizationBasisPoints:1500});
    assert.deepEqual(row.cardDebt,{outstanding:{currency:'INR',minorUnits:750000},balancePayable:null});
    assert.equal(list.find(r=>r.account.id==='zero')?.cardDebt?.outstanding.minorUnits,0);
    assert.equal(list.find(r=>r.account.id==='legacy')?.cardMetadata?.availableLimit.amount.minorUnits,90000);
    assert.equal(list.find(r=>r.account.id==='legacy')?.outstandingCardMetadata,undefined);
    assert.deepEqual(list.map(r=>[r.account.id,r.balance.minorUnits]),[['bank',-1234],['card',-750000],['cash',10000],['legacy',-2567],['zero',0]]);
    await current.close();const after=rows(path,oldTables);
    for(let i=0;i<before.length;i++)for(const item of before[i])assert.ok(after[i].some(r=>JSON.stringify(r)===JSON.stringify(item)));
    assert.deepEqual(await current.list(),list);
  }finally{await old.close();await current.close();}
},false));

for(const command of [card(),card('zero','0'),cash(),bank()]){
  test('V7 exact prepared/committed restart '+command.accountId,async()=>fixture(async path=>{
    const journal=owner(path);
    try{
      const prepared=await journal.stage(command);assert.equal(prepared.status,'prepared');await journal.close();
      const before=rows(path);assert.deepEqual((await journal.inspect()).create,prepared);assert.deepEqual(await journal.list(),[]);
      await assert.rejects(journal.acknowledge(command));await journal.close();assert.deepEqual(rows(path),before);
      const committed=await journal.resume(command);assert.equal(committed.status,'committed');await journal.close();const saved=rows(path);
      assert.deepEqual((await journal.inspect()).create,committed);assert.deepEqual(await journal.resume(command),committed);
      await assert.rejects(journal.cancel(command));await journal.close();assert.deepEqual(rows(path),saved);
      await journal.list();await journal.acknowledge(command);await journal.close();
      assert.deepEqual(rows(path).slice(0,12),saved.slice(0,12));assert.deepEqual(rows(path).slice(12),[[],[]]);
    }finally{await journal.close();}
  }));
}
test('Exact v4 replay does not duplicate; changed facts, generated IDs, other versions and global key collisions fail',async()=>fixture(async path=>{
  const journal=owner(path),command=card();
  try{
    await save(journal,command);await journal.close();const before=rows(path);
    assert.deepEqual(await journal.stage({...command,outstandingAmount:'7500.00'}),{status:'replayed',accountId:'card'});
    for(const changed of [{...command,outstandingAmount:'7501'},{...command,accountId:'other'},{...command,opening:{...command.opening!,eventId:'other'}},
      {...legacy(),operationKey:command.operationKey}, {...cash('other'),operationKey:command.operationKey},
      {...bank('other'),operationKey:command.opening!.operationKey},
      {...card('other'),opening:{...card('other').opening!,entryId:command.opening!.entryId}}]){
      await assert.rejects(journal.stage(changed));
    }
    await journal.close();assert.deepEqual(rows(path),before);
  }finally{await journal.close();}
}));
test('One V7 singleton blocks every other lane and metadata action; exact cancel preserves prior accounts',async()=>fixture(async path=>{
  const journal=owner(path),pending=card();
  try{
    await save(journal,cash());await save(journal,bank());await journal.stage(pending);
    await journal.close();const before=rows(path);
    for(const other of [cash('other'),bank('other'),card('other')]){
      await assert.rejects(journal.stage(other));await assert.rejects(journal.resume(other));await assert.rejects(journal.cancel(other));
    }
    await assert.rejects(journal.bankLifecycle.stage(rename));
    await assert.rejects(journal.manageCash({kind:'cash.rename',accountId:'cash',expectedName:'cash',name:'Changed'}));
    await journal.close();assert.deepEqual(rows(path),before);
    await journal.cancel(pending);await journal.close();assert.deepEqual(rows(path).slice(0,12),before.slice(0,12));
    await journal.bankLifecycle.stage(rename);await assert.rejects(journal.stage(pending));
    await journal.bankLifecycle.commit(rename);await journal.list();await journal.bankLifecycle.acknowledge(rename);
    await save(journal,pending);
    assert.equal((await journal.manageCash({kind:'cash.rename',accountId:'cash',expectedName:'cash',name:'Changed'})).status,'updated');
    await journal.close();const list=await journal.list();
    assert.equal(list.find(r=>r.account.id==='bank')?.bankRevision,1);assert.equal(list.find(r=>r.account.id==='cash')?.account.name,'Changed');
  }finally{await journal.close();}
}));

for(const statement of ['INSERT INTO accounts','INSERT INTO credit_card_outstanding_metadata','INSERT INTO ledger_events',
    'INSERT INTO ledger_entries','INSERT INTO account_create_operations','INSERT INTO credit_card_outstanding_create_evidence','UPDATE pending_account_create SET phase'] as const){
  test('V4 atomic commit rolls back after '+statement,async()=>fixture(async path=>{
    const command=card(), initial=owner(path);await initial.stage(command);await initial.close();const before=rows(path);
    let fired=false;const faulty=owner(path,{afterRun:sql=>{if(sql.startsWith(statement)){fired=true;throw Error('Synthetic interruption');}}});
    try{await assert.rejects(faulty.commit(command));assert.equal(fired,true);await faulty.close();assert.deepEqual(rows(path),before);}
    finally{await faulty.close();}
    const next=owner(path);
    try{assert.equal((await next.inspect()).create.status,'prepared');await next.resume(command);await next.list();await next.acknowledge(command);
      await next.close();assert.deepEqual(rows(path).map(r=>r.length),[1,1,1,1,0,0,0,0,0,0,1,1,0,0]);}
    finally{await next.close();}
  }));
}
test('Lost commit response leaves one committed v4 intent for explicit recovery',async()=>fixture(async path=>{
  const command=card(), journal=owner(path);await journal.stage(command);await journal.close();
  let armed=false,fired=false;
  const faulty=owner(path,{afterExec:sql=>{if(armed&&sql==='COMMIT'){fired=true;throw Error('Synthetic lost response');}}});
  try{await faulty.initialize();armed=true;await assert.rejects(faulty.commit(command));assert.equal(fired,true);}
  finally{await faulty.close();}
  const next=owner(path);
  try{const recovered=(await next.inspect()).create;assert.equal(recovered.status,'committed');await next.resume(command);
    await next.list();await next.acknowledge(command);await next.close();assert.deepEqual(rows(path).map(r=>r.length),[1,1,1,1,0,0,0,0,0,0,1,1,0,0]);}
  finally{await next.close();}
}));
test('V7 rejects changed schema with prepared intent without repair',async()=>fixture(async path=>{
  const journal=owner(path);
  try{
    await journal.stage(card());await journal.close();
    const db=new DatabaseSync(path);
    // Deliberate fault injection bypasses the intent guard; do not repair.
    try{db.exec('DROP TRIGGER card_outstanding_pending_update_guard');}finally{db.close();}
    const before=rows(path);await assert.rejects(journal.inspect(),code('unsupported-schema'));
    await assert.rejects(journal.resume(card()),code('unsupported-schema'));await journal.close();assert.deepEqual(rows(path),before);
  }finally{await journal.close();}
}));
test('V7 structural retained v4 prepared evidence does not reapply current product caps',async()=>fixture(async path=>{
  const command={...card(),name:'x'.repeat(31),creditLimit:'10000000',outstandingAmount:'10000000'};
  const journal=owner(path);
  try{
    await assert.rejects(journal.stage(command));await journal.close();
    const snapshot=captureOutstandingCreditCardCreateSnapshot(command), db=new DatabaseSync(path);
    try{db.prepare("INSERT INTO pending_account_create VALUES (1,4,'credit-card',?,?,4,?,'prepared',NULL)").run(command.operationKey,snapshot.json,snapshot.canonicalPayload);}
    finally{db.close();}
    assert.equal((await journal.inspect()).create.status,'prepared');await journal.resume(command);await journal.list();await journal.acknowledge(command);
    assert.equal((await journal.list())[0].balance.minorUnits,-1000000000);
  }finally{await journal.close();}
}));

test('V7 refuses a raw legacy v3 pending intent without clearing or translating it',async()=>fixture(async path=>{
  const command=legacy(), snapshot=captureCreditCardCreateSnapshot(command);
  const db=new DatabaseSync(path);
  try{db.prepare("INSERT INTO pending_account_create VALUES (1,3,'credit-card',?,?,3,?,'prepared',NULL)").run(command.operationKey,snapshot.json,snapshot.canonicalPayload);}
  finally{db.close();}
  const before=rows(path),journal=owner(path);
  try{
    await assert.rejects(journal.inspect());await assert.rejects(journal.resume(command));
    await assert.rejects(journal.cancel(command));await journal.close();assert.deepEqual(rows(path),before);
  }finally{await journal.close();}
}));
test('V7 refuses a noncanonical raw v4 prepared intent without clearing or committing it',async()=>fixture(async path=>{
  const command=card(),snapshot=captureOutstandingCreditCardCreateSnapshot(command);
  const db=new DatabaseSync(path);
  try{db.prepare("INSERT INTO pending_account_create VALUES (1,4,'credit-card',?,?,4,?,'prepared',NULL)").run(command.operationKey,snapshot.json+' ',snapshot.canonicalPayload);}
  finally{db.close();}
  const before=rows(path),journal=owner(path);
  try{
    await assert.rejects(journal.inspect());await assert.rejects(journal.stage(command));
    await assert.rejects(journal.resume(command));await assert.rejects(journal.cancel(command));
    await journal.close();assert.deepEqual(rows(path),before);
  }finally{await journal.close();}
}));
