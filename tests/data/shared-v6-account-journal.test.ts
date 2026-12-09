import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createIsolatedSharedV6AccountOwner, type SharedV6CreateCommand } from '../../src/data/accounts/shared-v6-account-journal';
import { createSharedV5AccountJournal } from '../../src/data/accounts/shared-account-journal';
import { createGuardedCreditCardFixtureDatabase, createGuardedSharedV5AccountDatabase } from '../../src/data/sqlite/account-upgrade';
import { SqliteFoundationError, type SqliteDriver, type SqliteValue } from '../../src/data/sqlite/database';
import type { CashCreateCommand } from '../../src/domain/accounts/cash/create-command';
import type { BankCreateCommand } from '../../src/domain/accounts/bank/create-command';
import type { CreditCardCreateCommand } from '../../src/domain/accounts/credit-card/create-command';
import type { BankLifecycleCommand } from '../../src/domain/accounts/bank/lifecycle-command';
import { createBankLifecycleJournal } from '../../src/data/accounts/bank-lifecycle-journal';

const date = '2026-12-09', at = '2026-12-09T00:00:00.000Z';
type Faults = { afterRun?: (sql: string) => void; afterExec?: (sql: string) => void };
function driver(path: string, faults: Faults = {}): SqliteDriver {
  const db = new DatabaseSync(path);
  return { exec: async sql => { db.exec(sql); faults.afterExec?.(sql); },
    first: async <T>(sql: string, params: readonly SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
    all: async <T>(sql: string, params: readonly SqliteValue[]) => db.prepare(sql).all(...params) as T[],
    run: async (sql, params) => { const changes = Number(db.prepare(sql).run(...params).changes); faults.afterRun?.(sql); return { changes }; },
    close: async () => { db.close(); } };
}
const owner = (path: string, faults: Faults = {}) => createIsolatedSharedV6AccountOwner(async () => driver(path, faults));
type Owner = ReturnType<typeof owner>;
async function migrate(path: string) {
  const db = createGuardedCreditCardFixtureDatabase(async () => driver(path));
  try { await db.initialize(); } finally { await db.close(); }
}
async function fixture(work: (path: string) => Promise<void>, initialize = true) {
  const dir = mkdtempSync(join(tmpdir(), 'tk-shared-v6-'));
  try { const path = join(dir, 'synthetic.db'); if (initialize) await migrate(path); await work(path); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}
const tables = ['accounts','ledger_events','ledger_entries','account_create_operations','bank_payment_modes','bank_create_evidence',
  'bank_lifecycle_operations','bank_mode_identities','credit_card_metadata','credit_card_create_evidence','pending_account_create','pending_bank_lifecycle'];
// V5 has every retained basic table and both slots, but no Card tables yet.
// Never skip a missing expected table: select the exact version's inventory.
const legacyTables = tables.filter(table => table !== 'credit_card_metadata' && table !== 'credit_card_create_evidence');
function rows(path: string, selected: readonly string[] = tables) {
  const db = new DatabaseSync(path);
  try { return selected.map(table => db.prepare('SELECT * FROM ' + table + ' ORDER BY 1').all()); }
  finally { db.close(); }
}
const common = (id: string, amount: string) => ({ accountId:id, name:id, currency:'INR' as const, effectiveDate:date, operationKey:'create:'+id,
  opening: amount === '0' ? null : {eventId:'event:'+id,entryId:'entry:'+id,operationKey:'opening:'+id,recordedAt:at} });
const cash = (id='cash',amount='100'): CashCreateCommand => ({...common(id,amount),kind:'cash',openingAmount:amount});
const bank = (id='bank',amount='-12.34'): BankCreateCommand => ({...common(id,amount),kind:'bank',openingAmount:amount,
  paymentModes:[{id:id+':upi',name:'Daily',kind:'upi'}]});
const card = (id='card',amount='25.67'): CreditCardCreateCommand => ({...common(id,amount),kind:'credit-card',confirmedOpeningDebt:amount,
  creditLimit:'1000',availableLimit:{amount:'900',observedAt:at,source:'manual-confirmed'},billingDay:31,dueDay:15});
const rename = (id='bank',revision=0): BankLifecycleCommand => ({kind:'bank.rename',accountId:id,expectedRevision:revision,operationKey:'rename:'+id,name:'Renamed'});
async function save(journal: Owner, command: SharedV6CreateCommand) {
  assert.equal((await journal.stage(command)).status,'prepared'); assert.equal((await journal.commit(command)).status,'committed');
  await journal.list(); await journal.acknowledge(command);
}
async function change(journal: Owner, command: BankLifecycleCommand) {
  assert.equal((await journal.bankLifecycle.stage(command)).status,'prepared');
  assert.equal((await journal.bankLifecycle.commit(command)).status,'committed');
  await journal.list(); await journal.bankLifecycle.acknowledge(command);
}
const code = (expected: string) => (error: unknown) => error instanceof SqliteFoundationError && error.code === expected;

test('Unified owner migrates only through the guarded fixture and saves Cash and Bank AFTER populated Card', async () => fixture(async path => {
  const old = createGuardedSharedV5AccountDatabase(async () => driver(path));
  const journal = owner(path);
  try {
    const prior = createSharedV5AccountJournal(old), lifecycle = createBankLifecycleJournal(old);
    await prior.stage(bank('legacy')); await prior.commit(bank('legacy')); await prior.list(); await prior.acknowledge(bank('legacy'));
    await lifecycle.stage(rename('legacy')); await lifecycle.commit(rename('legacy')); await prior.list(); await lifecycle.acknowledge(rename('legacy'));
    await old.close(); const legacy = rows(path, legacyTables);
    await assert.rejects(journal.initialize(),code('unsupported-schema'));
    assert.deepEqual(rows(path, legacyTables), legacy);
    await migrate(path);
    // Verify every legacy row and both slots immediately after migration,
    // before any new create can obscure a migration regression.
    assert.deepEqual(rows(path, legacyTables), legacy);
    assert.deepEqual(rows(path, ['credit_card_metadata','credit_card_create_evidence']), [[],[]]);
    await save(journal,card()); await save(journal,cash()); await save(journal,bank());
    await save(journal,card('zero','0'));
    const list = await journal.list();
    assert.deepEqual(list.map(row=>[row.account.id,row.balance.minorUnits]),[['bank',-1234],['card',-2567],['cash',10000],['legacy',-1234],['zero',0]]);
    assert.equal(list.find(row=>row.account.id==='legacy')?.account.name,'Renamed');
    assert.equal(list.find(row=>row.account.id==='legacy')?.bankRevision,1);
    assert.equal(list.find(row=>row.account.id==='card')?.cardDebt?.outstanding.minorUnits,2567);
    assert.equal(list.find(row=>row.account.id==='zero')?.cardDebt?.balancePayable,null);
    await journal.close(); const after=rows(path);
    for (let i=0;i<8;i++) for (const item of legacy[i]) assert.ok(after[i].some(row=>JSON.stringify(row)===JSON.stringify(item)));
    assert.deepEqual(await journal.list(),list);
  } finally { await old.close(); await journal.close(); }
},false));

for (const command of [cash(),bank(),card()]) {
  test('Unified exact prepared and committed restart recovery: '+command.kind, async () => fixture(async path => {
    const journal=owner(path);
    try {
      const prepared=await journal.stage(command); assert.equal(prepared.status,'prepared');
      assert.deepEqual(await journal.list(),[]); await journal.close(); const before=rows(path);
      assert.deepEqual((await journal.inspect()).create,prepared); await journal.close(); assert.deepEqual(rows(path),before);
      await assert.rejects(journal.acknowledge(command));
      const committed=await journal.resume(command); assert.equal(committed.status,'committed');
      assert.equal((await journal.list()).length,1); await journal.close(); const saved=rows(path);
      assert.deepEqual((await journal.inspect()).create,committed); assert.deepEqual(await journal.resume(command),committed);
      await assert.rejects(journal.cancel(command)); await journal.close(); assert.deepEqual(rows(path),saved);
      await journal.list(); await journal.acknowledge(command); assert.equal((await journal.inspect()).create.status,'empty');
      await journal.close(); assert.deepEqual(rows(path).slice(0,10),saved.slice(0,10));
    } finally { await journal.close(); }
  }));
}
test('Shared slot blocks other account lanes and Bank lifecycle; cancel only matches exact prepared intent', async () => fixture(async path => {
  const journal=owner(path);
  try {
    await save(journal,bank()); await save(journal,cash());
    const command=card(), other=cash('other');
    await journal.stage(command); await journal.close(); const before=rows(path);
    for (const input of [other,bank('other'),card('other')]) {
      await assert.rejects(journal.stage(input)); await assert.rejects(journal.commit(input)); await assert.rejects(journal.cancel(input));
    }
    await assert.rejects(journal.bankLifecycle.stage(rename()));
    await assert.rejects(journal.manageCash({kind:'cash.rename',accountId:'cash',expectedName:'cash',name:'Changed'}));
    await journal.close(); assert.deepEqual(rows(path),before);
    await journal.cancel(command); await save(journal,other);
    assert.equal((await journal.list()).length,3);
  } finally { await journal.close(); }
}));

test('Bank lifecycle with Card history preserves receipt replay, mode identity and exact revision across restart', async () => fixture(async path => {
  const journal=owner(path);
  try {
    await save(journal,card()); await save(journal,bank('bank','0')); await save(journal,cash('cash','0'));
    const intent=rename(); const prepared=await journal.bankLifecycle.stage(intent); assert.equal(prepared.status,'prepared');
    await journal.close(); const before=rows(path);
    assert.deepEqual((await journal.inspect()).bankLifecycle,prepared);
    await assert.rejects(journal.stage(card('blocked')));
    await assert.rejects(journal.manageCash({kind:'cash.archive',accountId:'cash',expectedName:'cash'}));
    await journal.close(); assert.deepEqual(rows(path),before);
    const committed=await journal.bankLifecycle.commit(intent); assert.equal(committed.status,'committed');
    await journal.close(); assert.deepEqual((await journal.inspect()).bankLifecycle,committed);
    await journal.list(); await journal.bankLifecycle.acknowledge(intent);
    assert.deepEqual(await journal.bankLifecycle.stage(intent),{status:'replayed'});
    await change(journal,{kind:'bank.mode.add',accountId:'bank',operationKey:'mode:add',expectedRevision:1,mode:{id:'debit',kind:'debitCard',name:'Card'}});
    await change(journal,{kind:'bank.mode.edit',accountId:'bank',operationKey:'mode:edit',expectedRevision:2,mode:{id:'debit',kind:'debitCard',name:'Edited'}});
    await change(journal,{kind:'bank.mode.delete',accountId:'bank',operationKey:'mode:delete',expectedRevision:3,modeId:'debit'});
    assert.deepEqual(await journal.bankLifecycle.stage({kind:'bank.mode.add',accountId:'bank',operationKey:'mode:reuse',expectedRevision:4,mode:{id:'debit',kind:'debitCard',name:'Again'}}),{status:'blocked',reason:'duplicate-mode'});
    await change(journal,{kind:'bank.archive',accountId:'bank',operationKey:'archive:bank',expectedRevision:4});
    assert.equal((await journal.list()).find(row=>row.account.id==='bank')?.bankRevision,5);
    assert.equal((await journal.list()).find(row=>row.account.id==='bank')?.account.status,'archived');
    assert.equal((await journal.list()).find(row=>row.account.id==='card')?.balance.minorUnits,-2567);
    assert.equal((await journal.manageCash({kind:'cash.rename',accountId:'cash',expectedName:'cash',name:'Changed'})).status,'updated');
    assert.equal((await journal.manageCash({kind:'cash.archive',accountId:'cash',expectedName:'Changed'})).status,'updated');
    const list=await journal.list(); await journal.close(); assert.deepEqual(await journal.list(),list);
  } finally { await journal.close(); }
}));

test('Preserve Bank semantic acknowledged replay, Cash legacy refusal and exact Card replay', async () => fixture(async path => {
  const journal=owner(path);
  try {
    await save(journal,cash()); await save(journal,bank()); await save(journal,card());
    await journal.close(); const before=rows(path);
    await assert.rejects(journal.stage(cash()));
    const original=bank(); const replacement=bank('replacement');
    assert.deepEqual(await journal.stage({...replacement,name:original.name,operationKey:original.operationKey}),{status:'replayed',accountId:'bank'});
    assert.deepEqual(await journal.stage(card()),{status:'replayed',accountId:'card'});
    await assert.rejects(journal.stage({...card(),name:'Changed'}));
    await assert.rejects(journal.stage({...card('replacement'),name:'card',operationKey:'create:card'}));
    await journal.close(); assert.deepEqual(rows(path),before);
  } finally { await journal.close(); }
}));

test('Mixed V6 admission rejects global account, event, entry, receipt and lifecycle collisions before staging', async () => fixture(async path => {
  const journal=owner(path);
  try {
    await save(journal,card()); await save(journal,bank()); await change(journal,rename());
    const candidate=cash('next'); assert.ok(candidate.opening);
    for (const input of [{...candidate,accountId:'card'}, {...candidate,operationKey:'create:card'},
      {...candidate,operationKey:'opening:card'}, {...candidate,operationKey:'rename:bank'},
      {...candidate,opening:{...candidate.opening,eventId:'event:card'}},
      {...candidate,opening:{...candidate.opening,entryId:'entry:card'}},
      {...candidate,opening:{...candidate.opening,operationKey:'create:card'}},
      {...candidate,opening:{...candidate.opening,operationKey:'rename:bank'}},
      {...bank('other'),paymentModes:[{id:'bank:upi',name:'Duplicate',kind:'upi' as const}]}]) await assert.rejects(journal.stage(input));
    assert.equal((await journal.inspect()).create.status,'empty');
    assert.equal((await journal.list()).length,2);
  } finally { await journal.close(); }
}));

for (const command of [cash(),bank(),card()]) {
  test('Unified statement rollback and exact retry for '+command.kind, async () => fixture(async path => {
    let armed=false, hit=false;
    const journal=owner(path,{afterRun(sql){if(armed&&sql.startsWith('UPDATE pending_account_create SET phase=')){hit=true;throw Error('Synthetic interruption');}}});
    try {
      await journal.stage(command); await journal.close(); const before=rows(path);
      armed=true; await assert.rejects(journal.commit(command)); armed=false; assert.ok(hit);
      await journal.close(); assert.deepEqual(rows(path),before);
      assert.equal((await journal.inspect()).create.status,'prepared');
      await journal.resume(command); await journal.list(); await journal.acknowledge(command);
      assert.equal((await journal.list()).length,1);
    } finally { await journal.close(); }
  }));
}

test('Bank lifecycle lost commit response is recovered by a new unified owner with Card evidence intact', async () => fixture(async path => {
  let armed=false, hit=false;
  const journal=owner(path,{afterExec(sql){if(armed&&sql==='COMMIT'){hit=true;throw Error('Synthetic response loss');}}}), recovered=owner(path);
  try {
    await save(journal,card()); await save(journal,bank()); await journal.bankLifecycle.stage(rename());
    armed=true; await assert.rejects(journal.bankLifecycle.commit(rename()),code('rollback')); assert.ok(hit);
    await assert.rejects(journal.initialize(),code('unusable')); await journal.close();
    const before=rows(path); assert.equal((await recovered.inspect()).bankLifecycle.status,'committed');
    await recovered.bankLifecycle.commit(rename()); await recovered.close(); assert.deepEqual(rows(path),before);
    await recovered.list(); await recovered.bankLifecycle.acknowledge(rename());
    assert.equal((await recovered.list()).find(row=>row.account.id==='bank')?.bankRevision,1);
  } finally { await journal.close(); await recovered.close(); }
}));

test('New raw caps and cross-lane simultaneous stages remain fail closed', async () => fixture(async path => {
  const journal=owner(path);
  try {
    await assert.rejects(journal.stage({...cash(),openingAmount:'10000000'}));
    await assert.rejects(journal.stage({...bank(),openingAmount:'-10000000'}));
    await assert.rejects(journal.stage({...card(),creditLimit:'10000000'}));
    const results=await Promise.allSettled([journal.stage(cash()),journal.stage(bank()),journal.stage(card())]);
    assert.equal(results.filter(result=>result.status==='fulfilled').length,1);
    const staged=(await journal.inspect()).create; assert.equal(staged.status,'prepared');
    if(staged.status==='prepared') await journal.cancel(staged.command);
    assert.deepEqual(await journal.list(),[]);
  } finally { await journal.close(); }
}));

test('Corrupt retained basic slot is rejected without repair', async () => fixture(async path => {
  const journal=owner(path);
  try {
    await journal.stage(bank()); await journal.close();
    const db=new DatabaseSync(path);
    try { db.exec("UPDATE pending_account_create SET canonical_payload='{}'"); } finally { db.close(); }
    const before=rows(path);
    await assert.rejects(journal.inspect()); await assert.rejects(journal.list()); await assert.rejects(journal.cancel(bank()));
    await journal.close(); assert.deepEqual(rows(path),before);
  } finally { await journal.close(); }
}));

test('Unified owner checks exact schema on every action including Bank lifecycle', async () => fixture(async path => {
  const journal=owner(path);
  try {
    await save(journal,bank()); await save(journal,card());
    await journal.close();
    const db=new DatabaseSync(path);
    try { db.exec('DROP TRIGGER card_evidence_update'); } finally { db.close(); }
    const before=rows(path);
    await assert.rejects(journal.inspect(),code('unsupported-schema'));
    await assert.rejects(journal.stage(cash()),code('unsupported-schema'));
    await assert.rejects(journal.bankLifecycle.stage(rename()),code('unsupported-schema'));
    await journal.close(); assert.deepEqual(rows(path),before);
    const retained=new DatabaseSync(path);
    try { assert.equal(retained.prepare("SELECT name FROM sqlite_schema WHERE name='card_evidence_update'").get(),undefined); }
    finally { retained.close(); }
  } finally { await journal.close(); }
}));
