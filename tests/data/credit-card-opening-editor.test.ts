import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createAccountSetupSession, updateAccountSetup } from '../../src/features/accounts/account-setup-session';
import { defaultCurrencyPreferences } from '../../src/shared/currency/currency-preference';
import type { CreditCardFormContext } from '../../src/features/accounts/application/shared-v6-account-form';
import { creditCardFormContext } from './retained-v3-card-form-fixture';
import { createCreditCardOpeningEditor } from './retained-v3-card-opening-editor-fixture';
import { createSharedV6AccountRuntime } from '../../src/features/accounts/application/shared-v6-account-runtime';
import type { SharedV6AccountRepository } from '../../src/features/accounts/application/shared-v6-account-repository';
import { createIsolatedSharedV6AccountOwner } from '../../src/data/accounts/shared-v6-account-journal';
import { createGuardedCreditCardFixtureDatabase } from '../../src/data/sqlite/account-upgrade';
import type { SqliteDriver, SqliteValue } from '../../src/data/sqlite/database';

const clock = () => new Date('2026-12-09T08:00:00.000Z');
const prefs = defaultCurrencyPreferences();
function context(): CreditCardFormContext {
  let session = updateAccountSetup(createAccountSetupSession(), { type: 'group.select', group: 'credit-card' }, prefs);
  session = updateAccountSetup(session, { type: 'name', group: 'credit-card', formRevision: session.formRevision, value: 'Synthetic Card' }, prefs);
  const origin = { currency: 'INR' as const, formRevision: session.formRevision, moneyRevision: session.moneyRevisions['credit-card'] };
  session = updateAccountSetup(session, { type: 'card.money', field: 'creditLimit', value: '1000', ...origin }, prefs);
  session = updateAccountSetup(session, { type: 'card.money', field: 'outstandingAmount', value: '25.67', ...origin }, prefs);
  return creditCardFormContext(session, ['INR','USD'], 1, true);
}
function driver(path: string): SqliteDriver {
  const db = new DatabaseSync(path);
  return { exec: async sql => { db.exec(sql); },
    first: async <T>(sql: string, params: readonly SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
    all: async <T>(sql: string, params: readonly SqliteValue[]) => db.prepare(sql).all(...params) as T[],
    run: async (sql, params) => ({ changes: Number(db.prepare(sql).run(...params).changes) }), close: async () => { db.close(); } };
}
type Owner = ReturnType<typeof createIsolatedSharedV6AccountOwner>;
type Runtime = ReturnType<typeof createSharedV6AccountRuntime>;
async function fixture(work: (journal: Owner, path: string) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), 'tk-card-opening-editor-'));
  const path = join(dir, 'synthetic.db');
  const migration = createGuardedCreditCardFixtureDatabase(async () => driver(path));
  try {
    await migration.initialize(); await migration.close();
    const journal = createIsolatedSharedV6AccountOwner(async () => driver(path));
    try { await work(journal, path); } finally { await journal.close(); }
  } finally { await migration.close(); rmSync(dir, { recursive: true, force: true }); }
}
function bind(runtime: Runtime, initial = context(), observationClock = clock) {
  let current = initial;
  const editor = createCreditCardOpeningEditor(runtime, () => current, observationClock);
  editor.activate();
  const view = () => editor.view(current);
  return { editor, view, set(value: CreditCardFormContext, synchronize = true) { current = value; if (synchronize) editor.synchronize(); }, get: () => current,
    confirm(debt: string) { assert.equal(editor.edit(view(), debt), true); assert.equal(editor.confirm(view()), true); },
    close() { editor.deactivate(); assert.equal(runtime.close(), true); } };
}
function counts(path: string) {
  const db = new DatabaseSync(path);
  try { return ['accounts','ledger_events','ledger_entries','account_create_operations','credit_card_metadata','credit_card_create_evidence','pending_account_create']
    .map(table => Number(db.prepare('SELECT COUNT(*) AS n FROM ' + table).get()?.n)); }
  finally { db.close(); }
}

test('Opening confirmation is an independent explicit action; blank, rejected and incomplete debt never save', async () => fixture(async (journal, path) => {
  const runtime = createSharedV6AccountRuntime(journal, clock); await runtime.initialize();
  const b = bind(runtime);
  try {
    assert.equal(b.view().debt, ''); assert.equal(b.view().canConfirm, false); assert.equal(b.view().canSave, false);
    assert.equal(await b.editor.save(b.view()), false);
    for (const invalid of ['-1','10000000','1.001',' 0']) {
      assert.equal(b.editor.edit(b.view(), invalid), false); assert.equal(b.view().rejected, true);
      assert.equal(b.editor.confirm(b.view()), false); assert.equal(await b.editor.save(b.view()), false);
    }
    for (const incomplete of ['','0.','1000.01']) {
      assert.equal(b.editor.edit(b.view(), incomplete), true); assert.equal(b.view().canConfirm, false);
      assert.equal(b.editor.confirm(b.view()), false);
    }
    b.confirm('0'); assert.equal(b.view().confirmed, true); assert.equal(b.view().canSave, true);
    assert.equal((await journal.inspect()).create.status, 'empty');
    assert.equal(await b.editor.save(b.view()), true);
    assert.equal(b.editor.isSaved(), true);
    assert.equal(runtime.getSnapshot().rows?.[0].balance.minorUnits, 0);
    assert.equal(runtime.getSnapshot().rows?.[0].cardMetadata?.availableLimit.amount.minorUnits, 90000);
    b.close(); await journal.close(); assert.deepEqual(counts(path), [1,0,0,1,1,1,0]);
  } finally { b.editor.deactivate(); }
}));

test('Rapid same-input edits are admitted, but stale confirmation and Save callbacks are rejected', async () => fixture(async journal => {
  const runtime = createSharedV6AccountRuntime(journal, clock); await runtime.initialize();
  const b = bind(runtime);
  try {
    const input = b.view();
    assert.equal(b.editor.edit(input,'1'),true); assert.equal(b.editor.edit(input,'12'),true);
    assert.equal(b.view().debt,'12'); assert.equal(b.editor.confirm(input),false);
    assert.equal(b.editor.confirm(b.view()),true);
    const oldSave = b.view();
    assert.equal(b.editor.edit(oldSave,'12.00'),true); assert.equal(b.view().canSave,false);
    assert.equal(await b.editor.save(oldSave),false);
    assert.equal(b.editor.confirm(b.view()),true);
    assert.equal(await b.editor.save(b.view()),true);
    assert.equal(runtime.getSnapshot().rows?.[0].balance.minorUnits,-1200);
    b.close();
  } finally { b.editor.deactivate(); }
}));

test('Every parent edit, including a queued/rejected/restored edit, invalidates confirmation', async () => fixture(async journal => {
  const runtime = createSharedV6AccountRuntime(journal, clock); await runtime.initialize();
  const b = bind(runtime);
  try {
    b.confirm('25.67'); const original = b.get(), stale = b.view();
    b.set({...original,editRevision:2},false);
    assert.equal(await b.editor.save(stale),false); assert.equal(b.editor.confirm(stale),false);
    b.editor.synchronize(); assert.equal(b.view().debt,'25.67'); assert.equal(b.view().confirmed,false);
    assert.equal(b.editor.confirm(b.view()),true);
    b.set({...original,editRevision:3,interactionReady:false}); assert.equal(b.view().canSave,false);
    b.set({...original,editRevision:4}); assert.equal(b.view().canSave,false);
    assert.equal(b.editor.confirm(b.view()),true);
    b.set({...original,editRevision:5,draft:{...original.draft!,name:'Changed'}}); assert.equal(b.view().confirmed,false);
    b.set({...original,editRevision:6}); assert.equal(b.view().confirmed,false);
    assert.equal((await journal.inspect()).create.status,'empty');
    b.close();
  } finally { b.editor.deactivate(); }
}));

test('Currency and form lifetime change clear debt and reject old input callbacks', async () => fixture(async journal => {
  const runtime = createSharedV6AccountRuntime(journal, clock); await runtime.initialize();
  const b = bind(runtime);
  try {
    b.confirm('25.67'); const old = b.view(), original = b.get();
    b.set({...original,editRevision:2,moneyRevision:original.moneyRevision+1,
      draft:{...original.draft!,currency:'USD',creditLimit:'1000',availableLimit:'900'}});
    assert.equal(b.view().debt,''); assert.equal(b.view().confirmed,false); assert.notEqual(b.view().inputKey,old.inputKey);
    assert.equal(b.editor.edit(old,'100'),false); assert.equal(await b.editor.save(old),false);
    b.confirm('3'); const oldUsd = b.view();
    b.set({...original,editRevision:3,group:'bank',draft:null});
    b.set({...original,editRevision:4,formRevision:original.formRevision+1});
    assert.equal(b.view().debt,''); assert.equal(b.editor.edit(oldUsd,'7'),false);
    assert.equal(b.view().canConfirm,false); b.close();
  } finally { b.editor.deactivate(); }
}));

test('Observation clock mutation cannot confirm stale details', async () => fixture(async journal => {
  const runtime = createSharedV6AccountRuntime(journal, clock); await runtime.initialize();
  let b: ReturnType<typeof bind>;
  b = bind(runtime,context(),() => { b.set({...b.get(),editRevision:2}); return clock(); });
  try {
    assert.equal(b.editor.edit(b.view(),'5'),true); assert.equal(b.editor.confirm(b.view()),false);
    assert.equal(b.view().confirmed,false); b.close();
  } finally { b.editor.deactivate(); }
}));

test('Same V6 runtime grants one Save lease, locks edits and never duplicates on double Save', async () => fixture(async (journal,path) => {
  const runtime = createSharedV6AccountRuntime(journal,clock); await runtime.initialize();
  const first=bind(runtime), second=bind(runtime);
  try {
    first.confirm('25.67'); second.confirm('12');
    const expected=first.view(), other=second.view();
    const results=await Promise.all([first.editor.save(expected),first.editor.save(expected),second.editor.save(other)]);
    assert.deepEqual(results,[true,false,false]); assert.equal(first.editor.isSaved(),true);
    assert.equal(first.editor.blocksEdits(),true); assert.equal(first.editor.edit(first.view(),'0'),false);
    assert.equal(second.view().canSave,false); assert.equal(runtime.getSnapshot().rows?.[0].balance.minorUnits,-2567);
    assert.equal(runtime.getSnapshot().rows?.[0].cardMetadata?.availableLimit.amount.minorUnits,90000);
    second.editor.deactivate(); first.close(); await journal.close(); assert.deepEqual(counts(path),[1,1,1,1,1,1,0]);
  } finally { first.editor.deactivate(); second.editor.deactivate(); }
}));

test('Known commit refresh failure exposes only refresh retry, not another confirmation or Save', async () => fixture(async (journal,path) => {
  let mismatch=false, stages=0, commits=0, acks=0;
  const port: SharedV6AccountRepository = {...journal,
    stage:async command=>{stages++;return journal.stage(command);},
    commit:async command=>{commits++;return journal.commit(command);},
    acknowledge:async command=>{acks++;return journal.acknowledge(command);},
    list:async()=>{const rows=await journal.list();return mismatch?rows.map(({cardMetadata:_metadata,...row})=>row):rows;}};
  const runtime=createSharedV6AccountRuntime(port,clock); await runtime.initialize();
  const b=bind(runtime);
  try {
    b.confirm('25.67'); mismatch=true;
    assert.equal(await b.editor.save(b.view()),true); assert.equal(b.view().editorStatus,'saved-refresh-failed');
    assert.equal(b.view().canRetryRefresh,true); assert.equal(b.view().canSave,false);
    assert.equal(b.editor.confirm(b.view()),false); assert.equal(await b.editor.save(b.view()),false);
    const retry = b.view();
    assert.equal(await b.editor.retryRefresh({...retry,editorId:999}),false);
    assert.equal(await b.editor.retryRefresh({...retry,canRetryRefresh:false}),false);
    mismatch=false; assert.equal(await b.editor.retryRefresh(retry),true);
    assert.deepEqual([stages,commits,acks],[1,1,1]); assert.equal(b.editor.isSaved(),true);
    b.close(); await journal.close(); assert.deepEqual(counts(path),[1,1,1,1,1,1,0]);
  } finally { b.editor.deactivate(); }
}));

test('Uncertain Save locks binding and detach preserves durable recovery for explicit restart', async () => fixture(async (journal,path) => {
  const runtime=createSharedV6AccountRuntime({...journal,commit:async()=>{throw Error('Synthetic interruption');}},clock); await runtime.initialize();
  const b=bind(runtime);
  try {
    b.confirm('25.67'); const stale=b.view(); await b.editor.save(stale);
    assert.equal(b.view().editorStatus,'recovery-required'); assert.equal(b.editor.blocksEdits(),true);
    assert.equal(await b.editor.save(stale),false); assert.equal(await b.editor.retryRefresh(b.view()),false);
    b.close(); await journal.close(); assert.deepEqual(counts(path),[0,0,0,0,0,0,1]);
    const next=createSharedV6AccountRuntime(journal,clock); await next.initialize();
    const pending=next.getSnapshot().recovery; assert.ok(pending); assert.equal(pending.status,'prepared');
    const disabled=bind(next); assert.equal(disabled.view().canSave,false); assert.equal(disabled.editor.edit(disabled.view(),'0'),false);
    disabled.editor.deactivate(); assert.equal(await next.recover('resume',pending),true);
    const committed=next.getSnapshot().recovery; assert.ok(committed); assert.equal(await next.recover('acknowledge',committed),true);
    assert.equal(next.close(),true); await journal.close(); assert.deepEqual(counts(path),[1,1,1,1,1,1,0]);
  } finally { b.editor.deactivate(); }
}));

test('Unmount and reactivation invalidate callbacks without staging or acknowledging anything', async () => fixture(async journal => {
  const runtime=createSharedV6AccountRuntime(journal,clock); await runtime.initialize();
  const b=bind(runtime);
  try {
    b.confirm('0'); const stale=b.view(); b.editor.deactivate();
    assert.equal(await b.editor.save(stale),false); b.editor.activate();
    assert.equal(b.view().debt,''); assert.equal(b.editor.edit(stale,'5'),false);
    assert.equal(await b.editor.save(stale),false); assert.equal((await journal.inspect()).create.status,'empty');
    b.close();
  } finally { b.editor.deactivate(); }
}));

test('Invalid parent revisions or invalid observation clock cannot admit confirmation', async () => fixture(async journal => {
  const runtime = createSharedV6AccountRuntime(journal,clock); await runtime.initialize();
  const original = context(), b = bind(runtime,original,() => new Date(NaN));
  try {
    for (const value of [{...original,editRevision:-1},{...original,formRevision:NaN},
      {...original,moneyRevision:Number.MAX_SAFE_INTEGER+1}]) {
      b.set(value);
      assert.equal(b.view().canConfirm,false); assert.equal(b.editor.edit(b.view(),'0'),false);
      assert.equal(await b.editor.save(b.view()),false);
    }
    b.set(original);
    assert.equal(b.editor.edit(b.view(),'0'),true); assert.equal(b.view().canConfirm,true);
    assert.equal(b.editor.confirm(b.view()),false); assert.equal(b.view().confirmed,false);
    assert.equal((await journal.inspect()).create.status,'empty'); b.close();
  } finally { b.editor.deactivate(); }
}));
