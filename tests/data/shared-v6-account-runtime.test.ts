import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createAccountSetupSession, updateAccountSetup, type AccountSetupSession } from '../../src/features/accounts/account-setup-session';
import { defaultCurrencyPreferences } from '../../src/shared/currency/currency-preference';
import { creditCardFormContext } from './retained-v3-card-form-fixture';
import { confirmCreditCardOpening, validateCreditCardForm, sharedV6FormContext,
  validateSharedV6Form, type SharedV6FormContext } from '../../src/features/accounts/application/shared-v6-account-form';
import { createSharedV6AccountRuntime } from '../../src/features/accounts/application/shared-v6-account-runtime';
import type { SharedV6AccountRepository } from '../../src/features/accounts/application/shared-v6-account-repository';
import { createIsolatedSharedV6AccountOwner } from '../../src/data/accounts/shared-v6-account-journal';
import { createGuardedCreditCardFixtureDatabase } from '../../src/data/sqlite/account-upgrade';
import type { SqliteDriver, SqliteValue } from '../../src/data/sqlite/database';

const prefs = defaultCurrencyPreferences();
const clock = () => new Date('2026-12-09T08:00:00.000Z');
const observed = '2026-12-09T07:00:00.000Z';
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
    session = updateAccountSetup(session,{type:'card.money',field:'outstandingAmount',value:'25.67',...origin},prefs);
  } else session = updateAccountSetup(session,{type:'amount',group,value:amount,...origin},prefs);
  return session;
}
function cardForm(debt = '25.67', session = setup('credit-card'), revision = 1): SharedV6FormContext {
  const context = creditCardFormContext(session,['INR'],revision,true);
  const confirmation = confirmCreditCardOpening(context,debt,observed); assert.ok(confirmation);
  return { kind: 'credit-card', context: { ...context, confirmation } };
}
const basic = (group:'cash'|'bank',amount='100') => sharedV6FormContext(setup(group,amount),['INR'],1,true);
type Runtime = ReturnType<typeof createSharedV6AccountRuntime>;
function lease(runtime:Runtime, read:()=>SharedV6FormContext) {
  const editor=runtime.attachEditor(read); assert.ok(editor); return editor;
}
async function fixture(work:(path:string)=>Promise<void>) {
  const dir=mkdtempSync(join(tmpdir(),'tk-v6-runtime-'));
  try {
    const path=join(dir,'synthetic.db');
    const migration=createGuardedCreditCardFixtureDatabase(async()=>driver(path));
    try {await migration.initialize();} finally {await migration.close();}
    await work(path);
  } finally {rmSync(dir,{recursive:true,force:true});}
}
const owner=(path:string)=>createIsolatedSharedV6AccountOwner(async()=>driver(path));
async function save(runtime:Runtime, value:SharedV6FormContext) {
  const editor=lease(runtime,()=>value);
  assert.equal(await editor.save(value),true);
  assert.equal(runtime.getSnapshot().editor?.status,'saved');
  assert.equal(editor.release(),true);
}
function counts(path:string) {
  const db=new DatabaseSync(path);
  try{return ['accounts','ledger_events','ledger_entries','account_create_operations','credit_card_metadata','credit_card_create_evidence','pending_account_create','pending_bank_lifecycle']
    .map(table=>Number(db.prepare('SELECT COUNT(*) AS n FROM '+table).get()?.n));}
  finally{db.close();}
}

test('Credit Card form uses exact independent confirmation; blank, missing or inferred zero never admits Save',()=>{
  const session=setup('credit-card'), context=creditCardFormContext(session,['INR'],1,true);
  assert.equal(validateCreditCardForm(context),null);
  for(const debt of ['','-1','0.','1.001','1000.01','10000000',' 0']) assert.equal(confirmCreditCardOpening(context,debt,observed),null);
  assert.equal(confirmCreditCardOpening(context,'0','2026-12-09'),null);
  const confirmed=confirmCreditCardOpening(context,'0',observed); assert.ok(confirmed);
  const zero=validateCreditCardForm({...context,confirmation:confirmed}); assert.ok(zero);
  assert.equal(zero.debtMinorUnits,0); assert.equal(zero.availableLimit,'900');
  const nonzero=validateSharedV6Form(cardForm('25.67')); assert.ok(nonzero?.kind==='credit-card');
  assert.equal(nonzero.debtMinorUnits,2567); assert.equal(nonzero.observedAt,observed);
});
test('Card confirmation is invalidated by raw edits, revision, blocked interaction, group or currency change',()=>{
  const session=setup('credit-card'), context=creditCardFormContext(session,['INR'],1,true);
  const confirmation=confirmCreditCardOpening(context,'12.34',observed); assert.ok(confirmation); assert.ok(context.draft);
  for(const changed of [{...context,editRevision:2},{...context,formRevision:context.formRevision+1},
    {...context,moneyRevision:context.moneyRevision+1},{...context,interactionReady:false},{...context,group:'bank'},
    {...context,allowedCurrencies:['USD']},{...context,draft:{...context.draft,name:'Other'}},
    {...context,draft:{...context.draft,availableLimit:'900.00'}},{...context,draft:{...context.draft,currency:'USD' as const}},
    {...context,draft:{...context.draft,billingDay:2}}]) assert.equal(validateCreditCardForm({...changed,confirmation}),null);
  const picker=updateAccountSetup(session,{type:'card.day.open',field:'dueDay'},prefs);
  assert.equal(validateCreditCardForm(creditCardFormContext(picker,['INR'],1,true,confirmation)),null);
  const rejected=updateAccountSetup(session,{type:'card.money',field:'outstandingAmount',value:'10000000',currency:'INR',formRevision:session.formRevision,moneyRevision:session.moneyRevisions['credit-card']},prefs);
  assert.equal(validateCreditCardForm(creditCardFormContext(rejected,['INR'],1,true,confirmation)),null);
});
test('One V6 runtime saves Card then Cash and Bank, preserves independent limits and explicit zero after restart',async()=>fixture(async path=>{
  const journal=owner(path), runtime=createSharedV6AccountRuntime(journal,clock);
  try {
    assert.equal(await runtime.initialize(),true);
    await save(runtime,cardForm()); await save(runtime,basic('cash','100')); await save(runtime,basic('bank','-12.34'));
    await save(runtime,cardForm('0'));
    const rows=runtime.getSnapshot().rows; assert.ok(rows); assert.equal(rows.length,4);
    const cards=rows.filter(row=>row.account.type==='credit-card');
    assert.deepEqual(cards.map(row=>row.balance.minorUnits).sort((a,b)=>a-b),[-2567,0]);
    for(const row of cards){assert.equal(row.cardMetadata?.availableLimit.amount.minorUnits,90000);
      assert.equal(row.cardMetadata?.availableLimit.observedAt,observed);assert.equal(row.cardDebt?.balancePayable,null);}
    assert.equal(runtime.close(),true);await journal.close();assert.deepEqual(counts(path),[4,3,3,4,2,2,0,0]);
    const next=createSharedV6AccountRuntime(journal,clock);assert.equal(await next.initialize(),true);
    assert.deepEqual(next.getSnapshot().rows,rows);assert.equal(next.close(),true);
  }finally{await journal.close();}
}));
test('Card Save rejects stale confirmation and double action with one editor lease across account groups',async()=>fixture(async path=>{
  const journal=owner(path), runtime=createSharedV6AccountRuntime(journal,clock);
  try{
    await runtime.initialize();const first=cardForm(), changed=cardForm('25.67',setup('credit-card'),2);
    let current=changed;const editor=lease(runtime,()=>current);
    assert.equal(runtime.attachEditor(()=>basic('cash')),null);
    assert.equal(await editor.save(first),true);assert.equal(runtime.getSnapshot().editor?.status,'invalid');
    assert.equal((await journal.inspect()).create.status,'empty');current=first;
    const results=await Promise.all([editor.save(first),editor.save(first)]);assert.deepEqual(results,[true,false]);
    assert.equal(runtime.getSnapshot().editor?.status,'saved');assert.equal(editor.release(),true);
    assert.equal(runtime.getSnapshot().rows?.length,1);assert.equal(runtime.close(),true);
    await journal.close();assert.deepEqual(counts(path),[1,1,1,1,1,1,0,0]);
  }finally{await journal.close();}
}));
test('Known Card commit with refresh mismatch retries only the verified list and never stages twice',async()=>fixture(async path=>{
  const journal=owner(path);let mismatch=false,stages=0,commits=0,acks=0;
  const port:SharedV6AccountRepository={...journal,
    stage:async command=>{stages++;return journal.stage(command);},
    commit:async command=>{commits++;return journal.commit(command);},
    acknowledge:async command=>{acks++;return journal.acknowledge(command);},
    list:async()=>{const rows=await journal.list();return mismatch?rows.map(({cardDebt: _debt,...row})=>row):rows;}};
  const runtime=createSharedV6AccountRuntime(port,clock);
  try{
    await runtime.initialize();const form=cardForm();const editor=lease(runtime,()=>form);mismatch=true;
    await editor.save(form);assert.equal(runtime.getSnapshot().editor?.status,'saved-refresh-failed');
    assert.equal((await journal.inspect()).create.status,'committed');assert.equal(acks,0);
    assert.equal(await editor.save(form),false);mismatch=false;assert.equal(await editor.retryRefresh(),true);
    assert.deepEqual([stages,commits,acks],[1,1,1]);assert.equal(runtime.getSnapshot().editor?.status,'saved');
    assert.equal(editor.release(),true);assert.equal(runtime.close(),true);
    await journal.close();assert.deepEqual(counts(path),[1,1,1,1,1,1,0,0]);
  }finally{await journal.close();}
}));
for(const phase of ['prepared','committed'] as const){
  test('Card restart '+phase+' requires exact explicit recovery, not automatic posting or acknowledgment',async()=>fixture(async path=>{
    const journal=owner(path);
    const runtime=createSharedV6AccountRuntime({...journal,commit:async command=>{
      if(phase==='committed') await journal.commit(command);
      throw Error('Synthetic response loss');
    }},clock);
    try{
      await runtime.initialize();const form=cardForm();const editor=lease(runtime,()=>form);
      await editor.save(form);assert.equal(runtime.getSnapshot().editor?.status,'recovery-required');
      assert.equal(editor.detach(),true);assert.equal(runtime.close(),true);await journal.close();const before=counts(path);
      const recovered=createSharedV6AccountRuntime(journal,clock);await recovered.initialize();
      const pending=recovered.getSnapshot().recovery;assert.ok(pending);assert.equal(pending.status,phase);
      assert.equal(recovered.attachEditor(()=>form),null);assert.equal(await recovered.recover('acknowledge',{...pending}),false);
      await journal.close();assert.deepEqual(counts(path),before);
      if(pending.status==='prepared'){
        assert.equal(await recovered.recover('acknowledge',pending),false);
        assert.equal(await recovered.recover('resume',pending),true);
      }
      const committed=recovered.getSnapshot().recovery;assert.ok(committed);assert.equal(committed.status,'committed');
      assert.equal(await recovered.recover('cancel',committed),false);
      assert.equal(await recovered.recover('acknowledge',committed),true);
      assert.equal(recovered.getSnapshot().status,'ready');assert.equal(recovered.getSnapshot().rows?.length,1);
      assert.equal(recovered.close(),true);await journal.close();assert.deepEqual(counts(path),[1,1,1,1,1,1,0,0]);
    }finally{await journal.close();}
  }));
}
test('Bank lifecycle pending intent blocks Card editor and recovers through the same V6 runtime',async()=>fixture(async path=>{
  const journal=owner(path), runtime=createSharedV6AccountRuntime(journal,clock);
  try{
    await runtime.initialize();await save(runtime,basic('bank','0'));const bank=runtime.getSnapshot().rows?.[0];assert.ok(bank);
    assert.equal(runtime.close(),true);
    const command={kind:'bank.rename' as const,accountId:bank.account.id,expectedRevision:0,operationKey:'rename:bank-test',name:'Renamed'};
    await journal.bankLifecycle.stage(command);await journal.close();
    const next=createSharedV6AccountRuntime(journal,clock);await next.initialize();
    assert.equal(next.getSnapshot().status,'recovering');assert.equal(next.getSnapshot().recovery,null);
    const pending=next.getSnapshot().bankRecovery;assert.ok(pending);assert.equal(pending.status,'prepared');
    assert.equal(next.attachEditor(()=>cardForm()),null);assert.equal(await next.recoverBank('resume',pending),true);
    const committed=next.getSnapshot().bankRecovery;assert.ok(committed);assert.equal(committed.status,'committed');
    assert.equal(await next.recoverBank('acknowledge',committed),true);assert.equal(next.getSnapshot().rows?.[0].account.name,'Renamed');
    await save(next,cardForm());assert.equal(next.close(),true);
  }finally{await journal.close();}
}));

test('Explicit prepared cancellation after an interrupted Card Save clears only intent and allows another group',async()=>fixture(async path=>{
  const journal=owner(path);
  const runtime=createSharedV6AccountRuntime({...journal,commit:async()=>{throw Error('Synthetic pre-commit interruption');}},clock);
  try{
    await runtime.initialize();const form=cardForm();const editor=lease(runtime,()=>form);
    await editor.save(form);assert.equal(editor.detach(),true);
    const unknown=runtime.getSnapshot().recovery;assert.ok(unknown);assert.equal(unknown.status,'unknown');
    assert.equal(await runtime.recover('inspect',unknown),true);
    const prepared=runtime.getSnapshot().recovery;assert.ok(prepared);assert.equal(prepared.status,'prepared');
    assert.equal(await runtime.recover('cancel',prepared),true);
    assert.deepEqual(runtime.getSnapshot().rows,[]);assert.equal(runtime.close(),true);
    await journal.close();assert.deepEqual(counts(path),[0,0,0,0,0,0,0,0]);
    const next=createSharedV6AccountRuntime(journal,clock);await next.initialize();
    await save(next,basic('cash','0'));assert.equal(next.close(),true);
    await journal.close();assert.deepEqual(counts(path),[1,0,0,1,0,0,0,0]);
  }finally{await journal.close();}
}));

test('A changed Card confirmation during preparing observers never reaches Stage',async()=>fixture(async path=>{
  const journal=owner(path);let stages=0;
  const runtime=createSharedV6AccountRuntime({...journal,stage:async command=>{stages++;return journal.stage(command);}},clock);
  try{
    await runtime.initialize();const original=cardForm();let current=original;
    const editor=lease(runtime,()=>current);
    const stop=runtime.subscribe(()=>{
      if(runtime.getSnapshot().editor?.status==='preparing') current=cardForm('0',setup('credit-card'),2);
    });
    try{assert.equal(await editor.save(original),true);}finally{stop();}
    assert.equal(stages,0);assert.equal(runtime.getSnapshot().editor?.status,'invalid');
    assert.equal(editor.release(),true);assert.equal(runtime.close(),true);
    await journal.close();assert.deepEqual(counts(path),[0,0,0,0,0,0,0,0]);
  }finally{await journal.close();}
}));

test('Approved live outstanding-first Card draft never fabricates a legacy manual availability receipt', async () => fixture(async path => {
  const journal=owner(path), runtime=createSharedV6AccountRuntime(journal,clock);
  try {
    await runtime.initialize();
    const current=sharedV6FormContext(setup('credit-card'),['INR'],1,true);
    assert.equal(validateSharedV6Form(current),null);
    const editor=lease(runtime,()=>current);
    assert.equal(await editor.save(current),true);
    assert.equal(runtime.getSnapshot().editor?.status,'invalid');
    assert.equal((await journal.inspect()).create.status,'empty');
    assert.equal(editor.release(),true); assert.equal(runtime.close(),true);
    await journal.close(); assert.deepEqual(counts(path),[0,0,0,0,0,0,0,0]);
  } finally { await journal.close(); }
}));
