import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createAccountSetupSession, updateAccountSetup, type AccountSetupSession } from '../../src/features/accounts/account-setup-session';
import { defaultCurrencyPreferences } from '../../src/shared/currency/currency-preference';
import { createSharedV7AccountRuntime, sharedV7FormContext, validateSharedV7Form, type SharedV7FormContext } from '../../src/features/accounts/application/shared-v7-account-runtime';
import type { SharedV7AccountRepository } from '../../src/features/accounts/application/shared-v6-account-repository';
import { createIsolatedSharedV7AccountOwner } from '../../src/data/accounts/shared-v6-account-journal';
import { createGuardedOutstandingCardFixtureDatabase } from '../../src/data/sqlite/account-upgrade';
import type { SqliteDriver, SqliteValue } from '../../src/data/sqlite/database';

const prefs = defaultCurrencyPreferences();
const clock = () => new Date('2026-12-09T08:00:00.000Z');
import { buildAccountDetail } from '../../src/features/accounts/account-detail-model';
import { formatAccountAmount } from '../../src/features/accounts/account-overview';
function driver(path: string): SqliteDriver {
  const db = new DatabaseSync(path);
  return { exec: async sql => { db.exec(sql); },
    first: async <T>(sql: string, params: readonly SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
    all: async <T>(sql: string, params: readonly SqliteValue[]) => db.prepare(sql).all(...params) as T[],
    run: async (sql, params) => ({ changes: Number(db.prepare(sql).run(...params).changes) }), close: async () => { db.close(); } };
}
function setup(group: 'cash' | 'bank' | 'credit-card', amount = '100'): AccountSetupSession {
  let session = updateAccountSetup(createAccountSetupSession(), {type:'group.select',group},prefs);
  session = updateAccountSetup(session,{type:'name',group,formRevision:session.formRevision,value:'Synthetic '+group},prefs);
  const origin = {currency:'INR' as const,formRevision:session.formRevision,moneyRevision:session.moneyRevisions[group]};
  if (group === 'credit-card') {
    session = updateAccountSetup(session,{type:'card.money',field:'creditLimit',value:'1000',...origin},prefs);
    session = updateAccountSetup(session,{type:'card.money',field:'outstandingAmount',value:amount,...origin},prefs);
  } else session = updateAccountSetup(session,{type:'amount',group,value:amount,...origin},prefs);
  return session;
}
function cardForm(debt = '25.67', session = setup('credit-card',debt), revision = 1): SharedV7FormContext {
  return sharedV7FormContext(session,['INR'],revision,true);
}
const basic = (group:'cash'|'bank',amount='100') => sharedV7FormContext(setup(group,amount),['INR'],1,true);
type Runtime = ReturnType<typeof createSharedV7AccountRuntime>;
function lease(runtime:Runtime, read:()=>SharedV7FormContext) {
  const editor=runtime.attachEditor(read); assert.ok(editor); return editor;
}
async function fixture(work:(path:string)=>Promise<void>) {
  const dir=mkdtempSync(join(tmpdir(),'tk-v7-runtime-'));
  try {
    const path=join(dir,'synthetic.db');
    const migration=createGuardedOutstandingCardFixtureDatabase(async()=>driver(path));
    try {await migration.initialize();} finally {await migration.close();}
    await work(path);
  } finally {rmSync(dir,{recursive:true,force:true});}
}
const owner=(path:string)=>createIsolatedSharedV7AccountOwner(async()=>driver(path));
async function save(runtime:Runtime, value:SharedV7FormContext) {
  const editor=lease(runtime,()=>value);
  assert.equal(await editor.save(value),true);
  assert.equal(runtime.getSnapshot().editor?.status,'saved');
  assert.equal(editor.release(),true);
}
function counts(path:string) {
  const db=new DatabaseSync(path);
  try{return ['accounts','ledger_events','ledger_entries','account_create_operations','credit_card_outstanding_metadata','credit_card_outstanding_create_evidence','pending_account_create','pending_bank_lifecycle']
    .map(table=>Number(db.prepare('SELECT COUNT(*) AS n FROM '+table).get()?.n));}
  finally{db.close();}
}


test('Actual outstanding-first draft saves directly, verified list and detail reconcile after restart',async()=>fixture(async path=>{
  const journal=owner(path), runtime=createSharedV7AccountRuntime(journal,clock);
  try{
    assert.equal(await runtime.initialize(),true);
    await save(runtime,cardForm('25.67'));await save(runtime,basic('cash','100'));await save(runtime,basic('bank','-12.34'));
    await save(runtime,cardForm('0'));
    const view=runtime.getSnapshot(), rows=view.rows;assert.ok(rows);
    const cards=rows.filter(row=>row.account.type==='credit-card');
    assert.deepEqual(cards.map(row=>row.balance.minorUnits).sort((a,b)=>a-b),[-2567,0]);
    const card=cards.find(row=>row.balance.minorUnits<0);assert.ok(card);
    assert.equal(card.cardMetadata,undefined);
    assert.equal(card.cardLimitUsage?.availableLimit.minorUnits,97433);
    assert.equal(card.cardLimitUsage?.utilizationBasisPoints,257);
    const overview=runtime.getOverview(prefs);assert.ok(overview);
    const group=overview.groups.find(g=>g.id==='credit-card');assert.ok(group);
    assert.equal(group.totals[0].creditColumns?.payable,null);
    const fmt=(minorUnits:number)=>formatAccountAmount({currency:'INR',minorUnits},prefs);
    assert.equal(group.totals[0].creditColumns?.outstanding.amount,fmt(2567));
    assert.equal(overview.summaries[0].liabilities,fmt(3801));
    assert.equal(overview.summaries[0].netWorth,fmt(6199));
    const history=await runtime.readHistory(card.account.id,view.revision);assert.ok(history);
    assert.equal(history.movements.length,1);assert.equal(history.movements[0].money.minorUnits,-2567);
    const detail=buildAccountDetail(card.account.id,history,money=>formatAccountAmount(money,prefs));
    assert.equal(detail.balance,fmt(-2567));assert.equal(detail.deposit,fmt(0));assert.equal(detail.withdraw,fmt(2567));
    assert.equal(detail.creditCard?.outstanding,fmt(2567));assert.equal(detail.creditCard?.amountDue,null);
    assert.deepEqual(history.cardTerms,{creditLimit:card.outstandingCardMetadata!.creditLimit,dueDay:card.outstandingCardMetadata!.dueDay,billingDay:card.outstandingCardMetadata!.billingDay});
    assert.equal(detail.days[0].rows[0].label,'Opening Balance');
    const zero=cards.find(row=>row.balance.minorUnits===0);assert.ok(zero);
    assert.deepEqual((await runtime.readHistory(zero.account.id,view.revision))?.movements,[]);
    assert.equal(await runtime.readHistory('missing',view.revision),null);
    assert.equal(runtime.close(),true);await journal.close();assert.deepEqual(counts(path),[4,3,3,4,2,2,0,0]);
    const next=createSharedV7AccountRuntime(journal,clock);await next.initialize();
    assert.deepEqual(next.getOverview(prefs),overview);assert.deepEqual(next.getSnapshot().rows,rows);assert.equal(next.close(),true);
  }finally{await journal.close();}
}));
test('Blank or invalid outstanding, stale revisions and duplicate Save do not stage another command',async()=>fixture(async path=>{
  const journal=owner(path),runtime=createSharedV7AccountRuntime(journal,clock);
  try{
    await runtime.initialize();
    for(const amount of ['','0.','1000.01','-1','1.001']) assert.equal(validateSharedV7Form(cardForm(amount)),null);
    const first=cardForm();let current=cardForm('25.67',setup('credit-card','25.67'),2);
    const editor=lease(runtime,()=>current);assert.equal(runtime.attachEditor(()=>basic('cash')),null);
    assert.equal(runtime.getOverview(prefs),null);
    assert.equal(await editor.save(first),true);assert.equal(runtime.getSnapshot().editor?.status,'invalid');
    assert.equal((await journal.inspect()).create.status,'empty');current=first;
    assert.deepEqual(await Promise.all([editor.save(first),editor.save(first)]),[true,false]);
    assert.equal(runtime.getSnapshot().editor?.status,'saved');assert.equal(editor.release(),true);
    assert.equal(runtime.getSnapshot().rows?.length,1);assert.equal(runtime.close(),true);
    await journal.close();assert.deepEqual(counts(path),[1,1,1,1,1,1,0,0]);
  }finally{await journal.close();}
}));
test('New Card live origin is rechecked after preparing observer; rejected edit never reaches Stage',async()=>fixture(async path=>{
  const journal=owner(path);let stages=0;
  const runtime=createSharedV7AccountRuntime({...journal,stage:async command=>{stages++;return journal.stage(command);}},clock);
  try{
    await runtime.initialize();const original=cardForm();let current=original;
    const editor=lease(runtime,()=>current);
    const stop=runtime.subscribe(()=>{if(runtime.getSnapshot().editor?.status==='preparing') current=cardForm('25.67',setup('credit-card','25.67'),2);});
    try{await editor.save(original);}finally{stop();}
    assert.equal(stages,0);assert.equal(runtime.getSnapshot().editor?.status,'invalid');
    assert.equal(editor.release(),true);assert.equal(runtime.close(),true);
  }finally{await journal.close();}
}));
test('Known commit with invalid calculated list retries only read, then acknowledges once',async()=>fixture(async path=>{
  const journal=owner(path);let mismatch=false,stages=0,commits=0,acks=0;
  const port:SharedV7AccountRepository={...journal,stage:async c=>{stages++;return journal.stage(c);},
    commit:async c=>{commits++;return journal.commit(c);},acknowledge:async c=>{acks++;return journal.acknowledge(c);},
    list:async()=>{const rows=await journal.list();return mismatch?rows.map(({cardLimitUsage:_usage,...row})=>row):rows;}};
  const runtime=createSharedV7AccountRuntime(port,clock);
  try{
    await runtime.initialize();const form=cardForm(),editor=lease(runtime,()=>form);mismatch=true;
    await editor.save(form);assert.equal(runtime.getSnapshot().editor?.status,'saved-refresh-failed');
    assert.equal(runtime.getOverview(prefs),null);assert.equal(acks,0);
    assert.equal((await journal.inspect()).create.status,'committed');assert.equal(await editor.save(form),false);
    mismatch=false;assert.equal(await editor.retryRefresh(),true);assert.deepEqual([stages,commits,acks],[1,1,1]);
    assert.equal(editor.release(),true);assert.ok(runtime.getOverview(prefs));assert.equal(runtime.close(),true);
  }finally{await journal.close();}
}));
for(const phase of ['prepared','committed'] as const){
  test('V7 runtime restart '+phase+' requires explicit exact recovery before list/detail',async()=>fixture(async path=>{
    const journal=owner(path), runtime=createSharedV7AccountRuntime({...journal,commit:async command=>{
      if(phase==='committed') await journal.commit(command);throw Error('Synthetic interruption');
    }},clock);
    try{
      await runtime.initialize();const form=cardForm(),editor=lease(runtime,()=>form);await editor.save(form);
      assert.equal(runtime.getSnapshot().editor?.status,'recovery-required');assert.equal(editor.detach(),true);
      assert.equal(runtime.close(),true);await journal.close();const before=counts(path);
      const next=createSharedV7AccountRuntime(journal,clock);await next.initialize();
      const pending=next.getSnapshot().recovery;assert.ok(pending);assert.equal(pending.status,phase);
      assert.equal(next.getOverview(prefs),null);assert.equal(next.attachEditor(()=>form),null);
      assert.equal(await next.recover('acknowledge',{...pending}),false);
      await journal.close();assert.deepEqual(counts(path),before);
      if(pending.status==='prepared')assert.equal(await next.recover('resume',pending),true);
      const committed=next.getSnapshot().recovery;assert.ok(committed);assert.equal(committed.status,'committed');
      if(committed.status!=='committed')throw Error('Expected committed recovery');
      assert.equal(await next.readHistory(committed.accountId,next.getSnapshot().revision),null);
      assert.equal(await next.recover('cancel',committed),false);
      assert.equal(await next.recover('acknowledge',committed),true);
      assert.ok(next.getOverview(prefs));assert.ok(await next.readHistory(committed.accountId,next.getSnapshot().revision));
      assert.equal(next.close(),true);await journal.close();assert.deepEqual(counts(path),[1,1,1,1,1,1,0,0]);
    }finally{await journal.close();}
  }));
}
test('Prepared cancellation permits next group without any Card receipt',async()=>fixture(async path=>{
  const journal=owner(path),runtime=createSharedV7AccountRuntime({...journal,commit:async()=>{throw Error('Synthetic interruption');}},clock);
  try{
    await runtime.initialize();const form=cardForm(),editor=lease(runtime,()=>form);
    await editor.save(form);assert.equal(editor.detach(),true);
    const unknown=runtime.getSnapshot().recovery;assert.ok(unknown);assert.equal(await runtime.recover('inspect',unknown),true);
    const prepared=runtime.getSnapshot().recovery;assert.ok(prepared);assert.equal(prepared.status,'prepared');
    assert.equal(await runtime.recover('cancel',prepared),true);assert.deepEqual(runtime.getSnapshot().rows,[]);
    assert.equal(runtime.close(),true);await journal.close();assert.deepEqual(counts(path),[0,0,0,0,0,0,0,0]);
    const next=createSharedV7AccountRuntime(journal,clock);await next.initialize();await save(next,basic('cash','0'));assert.equal(next.close(),true);
  }finally{await journal.close();}
}));
test('Bank lifecycle recovery blocks Card form and verified list on the same V7 runtime',async()=>fixture(async path=>{
  const journal=owner(path),runtime=createSharedV7AccountRuntime(journal,clock);
  try{
    await runtime.initialize();await save(runtime,basic('bank','0'));
    const bank=runtime.getSnapshot().rows?.[0];assert.ok(bank);assert.equal(runtime.close(),true);
    await journal.bankLifecycle.stage({kind:'bank.rename',accountId:bank.account.id,expectedRevision:0,operationKey:'rename:v7-test',name:'Renamed'});
    await journal.close();const next=createSharedV7AccountRuntime(journal,clock);await next.initialize();
    const pending=next.getSnapshot().bankRecovery;assert.ok(pending);assert.equal(next.getOverview(prefs),null);
    assert.equal(next.attachEditor(()=>cardForm()),null);assert.equal(await next.recoverBank('resume',pending),true);
    const committed=next.getSnapshot().bankRecovery;assert.ok(committed);assert.equal(await next.recoverBank('acknowledge',committed),true);
    assert.equal(next.getSnapshot().rows?.[0].account.name,'Renamed');await save(next,cardForm());assert.equal(next.close(),true);
  }finally{await journal.close();}
}));
test('Detail read discarded on revision change and blocks while an editor owns runtime',async()=>fixture(async path=>{
  const journal=owner(path);let pause=false;let release:()=>void=()=>{}, entered:()=>void=()=>{};
  const reading=new Promise<void>(resolve=>{entered=resolve;});
  const runtime=createSharedV7AccountRuntime({...journal,readHistory:async id=>{
    const history=await journal.readHistory(id);
    if(pause)await new Promise<void>(resolve=>{release=resolve;entered();});return history;
  }},clock);
  try{
    await runtime.initialize();await save(runtime,cardForm());
    const view=runtime.getSnapshot(), row=view.rows?.[0];assert.ok(row);
    assert.equal(await runtime.readHistory(row.account.id,view.revision-1),null);
    const editor=lease(runtime,()=>cardForm());assert.equal(await runtime.readHistory(row.account.id,view.revision),null);assert.equal(editor.release(),true);
    pause=true;const pending=runtime.readHistory(row.account.id,view.revision);
    await reading;await runtime.refresh();release();assert.equal(await pending,null);
    assert.equal(runtime.close(),true);
  }finally{release();await journal.close();}
}));
