import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createSharedAccountJournal, createSharedV4AccountJournal, createSharedV5AccountJournal } from '../../src/data/accounts/shared-account-journal';
import { createBankLifecycleJournal } from '../../src/data/accounts/bank-lifecycle-journal';
import type { BankLifecycleJournal } from '../../src/features/accounts/application/bank-lifecycle-journal';
import type { BankLifecycleCommand } from '../../src/domain/accounts/bank/lifecycle-command';
import { createGuardedSharedAccountDatabase, createGuardedSharedV4AccountDatabase, createGuardedSharedV5AccountDatabase } from '../../src/data/sqlite/account-upgrade';
import type { createSqliteDatabase, SqliteDriver, SqliteValue } from '../../src/data/sqlite/database';
import { createAccountSetupSession, updateAccountSetup, type AccountSetupSession } from '../../src/features/accounts/account-setup-session';
import { sharedFormContext, validateSharedForm, type SharedFormContext } from '../../src/features/accounts/application/shared-account-form';
import type { SharedAccountRepository } from '../../src/features/accounts/application/shared-account-repository';
import { createSharedAccountRuntime } from '../../src/features/accounts/application/shared-account-runtime';
import { createSharedCashManagementView } from '../../src/features/accounts/application/shared-cash-management-view';
import { createSyntheticSharedIdentityFactory } from '../../src/features/accounts/application/synthetic-shared-identity';
import { defaultCurrencyPreferences } from '../../src/shared/currency/currency-preference';

function driver(): SqliteDriver {
  const db = new DatabaseSync(':memory:');
  return { exec: async sql => { db.exec(sql); }, first: async <T>(sql: string, params: readonly SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
    all: async <T>(sql: string, params: readonly SqliteValue[]) => db.prepare(sql).all(...params) as T[],
    run: async (sql, params) => ({ changes: Number(db.prepare(sql).run(...params).changes) }), close: async () => { db.close(); } };
}
const clock = () => new Date('2026-12-08T08:00:00.000Z');
const prefs = defaultCurrencyPreferences();
function setup(group: 'cash' | 'bank', openingAmount = '', withModes = group === 'bank'): AccountSetupSession {
  let session = updateAccountSetup(createAccountSetupSession(), { type: 'group.select', group }, prefs);
  session = updateAccountSetup(session, { type: 'name', group, formRevision: session.formRevision, value: 'Synthetic ' + group }, prefs);
  session = updateAccountSetup(session, { type: 'amount', group, currency: 'INR', formRevision: session.formRevision,
    moneyRevision: session.moneyRevisions[group], value: openingAmount }, prefs);
  if (withModes) {
    for (const kind of ['upi', 'debitCard'] as const) {
      session = updateAccountSetup(session, { type: 'mode', action: { type: 'open' } }, prefs);
      const key = session.bankModes.editor!.key;
      session = updateAccountSetup(session, { type: 'mode', action: { type: 'kind', key, value: kind } }, prefs);
      session = updateAccountSetup(session, { type: 'mode', action: { type: 'name', key, value: 'Synthetic Mode' } }, prefs);
      session = updateAccountSetup(session, { type: 'mode', action: { type: 'apply', key } }, prefs);
    }
  }
  return session;
}
const form = (session: AccountSetupSession, revision = 1) => sharedFormContext(session, ['INR'], revision, true);
const bank = (amount = '-12.34') => form(setup('bank', amount));
const cash = (amount = '12.50') => form(setup('cash', amount));
type Database = ReturnType<typeof createSqliteDatabase>;
const counts = (db: Database) => db.read(async s => Promise.all(
  ['accounts', 'ledger_events', 'ledger_entries', 'account_create_operations', 'bank_payment_modes', 'bank_create_evidence', 'pending_account_create'].map(async table =>
    (await s.first<{ n: number }>('SELECT count(*) AS n FROM ' + table, []))!.n)));
const emptyCounts = [0, 0, 0, 0, 0, 0, 0];
function fixture(wrap: (port: SharedAccountRepository) => SharedAccountRepository = port => port, version: 3 | 4 = 3) {
  const db = version === 4 ? createGuardedSharedV4AccountDatabase(async () => driver()) : createGuardedSharedAccountDatabase(async () => driver());
  const journal: SharedAccountRepository = version === 4 ? createSharedV4AccountJournal(db) : createSharedAccountJournal(db);
  const runtime = createSharedAccountRuntime(wrap(journal), clock);
  return { db, journal, runtime };
}
type Runtime = ReturnType<typeof createSharedAccountRuntime>;
function lease(runtime: Runtime, read: () => SharedFormContext) {
  const attached = runtime.attachEditor(read);
  assert.ok(attached);
  return attached;
}

test('shared form adapter validates real Bank and Cash drafts; only exact blank defaults to zero', () => {
  const context = bank();
  const result = validateSharedForm(context);
  assert.ok(result);
  assert.equal(result.minorUnits, -1234);
  assert.deepEqual(result.appliedModes.map(mode => mode.kind), ['upi', 'debitCard']);
  assert.equal(validateSharedForm(bank(''))?.minorUnits, 0);
  assert.equal(validateSharedForm(cash(''))?.minorUnits, 0);
  const base = setup('bank', '-1.00');
  const sheet = updateAccountSetup(base, { type: 'mode', action: { type: 'open' } }, prefs);
  assert.equal(validateSharedForm(form(sheet)), null);
  assert.equal(validateSharedForm(form({ ...base, pickerOpen: true })), null);
  assert.equal(validateSharedForm(form({ ...base, moneyInputErrors: { bank: ['openingAmount'] } })), null);
  for (const invalid of [
    { ...context, interactionReady: false }, { ...context, allowedCurrencies: [] },
    { ...context, draft: { ...context.draft!, openingAmount: ' ' } },
    { ...cash(), draft: { ...cash().draft!, openingAmount: '-1' } },
    { ...context, appliedModes: [context.appliedModes[0], context.appliedModes[0]] },
    { ...context, group: 'wallet' }, { ...context, editRevision: -1 },
  ]) assert.equal(validateSharedForm(invalid), null);
});

test('synthetic identities capture one clock, use stable persisted mode IDs and keep cash/bank namespaces distinct', () => {
  let reads = 0;
  const factory = createSyntheticSharedIdentityFactory(() => { reads++; return clock(); });
  const value = validateSharedForm(bank())!;
  const first = factory.prepare(value);
  const second = factory.prepare(value);
  const zero = factory.prepare(validateSharedForm(cash(''))!);
  assert.equal(reads, 3);
  assert.equal(first.kind, 'bank');
  assert.equal(second.kind, 'bank');
  if (first.kind !== 'bank' || second.kind !== 'bank') throw new Error('Expected Bank');
  assert.notEqual(first.accountId, second.accountId);
  assert.match(first.accountId, /^account:synthetic-c3d:bank:/);
  assert.match(zero.accountId, /^account:synthetic-c3d:cash:/);
  assert.equal(zero.opening, null);
  assert.deepEqual(first.paymentModes.map(mode => mode.kind), ['upi', 'debitCard']);
  assert.equal(new Set(first.paymentModes.map(mode => mode.id)).size, 2);
  assert.ok(first.paymentModes.every(mode => !second.paymentModes.some(other => other.id === mode.id)));
  assert.ok(Object.isFrozen(first) && Object.isFrozen(first.opening) && Object.isFrozen(first.paymentModes));
});

test('one application runtime saves real Bank form and Cash form through isolated shared SQLite and acknowledges verified list', async () => {
  const { db, journal, runtime } = fixture();
  try {
    assert.equal(await runtime.initialize(), true);
    for (const context of [bank(), cash(''), bank('0.00')]) {
      const editor = lease(runtime, () => context);
      assert.equal(await editor.save(context), true);
      const result = runtime.getSnapshot();
      assert.equal(result.editor?.status, 'saved');
      const row = result.rows?.find(item => item.account.id === result.editor?.accountId);
      assert.ok(row);
      assert.equal(row.balance.minorUnits, validateSharedForm(context)?.minorUnits);
      assert.equal(row.paymentModes.length, context.appliedModes.length);
      assert.deepEqual(await journal.inspect(), { status: 'empty' });
      assert.equal(await editor.save(context), false);
      assert.equal(editor.release(), true);
    }
    assert.deepEqual(await counts(db), [3, 1, 1, 3, 4, 2, 0]);
  } finally { await db.close(); }
});

test('stale mode order, revisions, blocked overlays and detached callbacks cannot stage any write', async () => {
  const { db, runtime } = fixture();
  try {
    await runtime.initialize();
    const rendered = bank();
    let current = { ...rendered, appliedModes: [...rendered.appliedModes].reverse() } as SharedFormContext;
    const editor = lease(runtime, () => current);
    assert.equal(runtime.attachEditor(() => cash()), null);
    assert.equal(await editor.save(rendered), true);
    assert.equal(runtime.getSnapshot().editor?.status, 'invalid');
    current = { ...rendered, editRevision: rendered.editRevision + 1 };
    assert.equal(await editor.save(rendered), true);
    current = { ...rendered, interactionReady: false };
    assert.equal(await editor.save(rendered), true);
    assert.equal(editor.detach(), true);
    current = rendered;
    assert.equal(await editor.save(rendered), false);
    assert.deepEqual(await counts(db), emptyCounts);
  } finally { await db.close(); }
});

test('double tap and mid-save detach cannot start another editor or duplicate the confirmed write', async () => {
  let release!: () => void;
  const hold = new Promise<void>(resolve => { release = resolve; });
  let stages = 0;
  const { db, runtime } = fixture(port => ({ ...port, async stage(command) {
    stages++; await hold; return port.stage(command);
  } }));
  try {
    await runtime.initialize();
    const context = bank();
    const editor = lease(runtime, () => context);
    const saving = editor.save(context);
    assert.equal(stages, 1);
    assert.equal(await editor.save(context), false);
    assert.equal(editor.detach(), true);
    assert.equal(runtime.attachEditor(() => cash()), null);
    release();
    assert.equal(await saving, true);
    assert.equal(runtime.getSnapshot().editor, null);
    assert.equal(runtime.getSnapshot().status, 'ready');
    assert.equal(stages, 1);
    assert.deepEqual(await counts(db), [1,1,1,1,2,1,0]);
  } finally { release(); await db.close(); }
});

test('uncertain commit uses explicit inspection, resume and acknowledgement, never a new Save', async () => {
  let fail = true;
  const { db, runtime } = fixture(port => ({ ...port, async commit(command) {
    if (fail) { fail = false; throw new Error('Fixture interrupted'); }
    return port.commit(command);
  } }));
  try {
    await runtime.initialize();
    const context = bank(); const editor = lease(runtime, () => context);
    await editor.save(context);
    assert.equal(runtime.getSnapshot().editor?.status, 'recovery-required');
    assert.deepEqual(await counts(db), [0,0,0,0,0,0,1]);
    assert.equal(await editor.save(context), false);
    editor.detach();
    const unknown = runtime.getSnapshot().recovery!;
    assert.equal(await runtime.recover('resume', unknown), false);
    assert.equal(await runtime.recover('inspect', unknown), true);
    const prepared = runtime.getSnapshot().recovery!;
    assert.equal(prepared.status, 'prepared');
    assert.equal(await runtime.recover('resume', prepared), true);
    assert.equal(await runtime.recover('resume', prepared), false);
    const committed = runtime.getSnapshot().recovery!;
    assert.equal(committed.status, 'committed');
    assert.deepEqual(await counts(db), [1,1,1,1,2,1,1]);
    assert.equal(await runtime.recover('acknowledge', committed), true);
    assert.equal(runtime.getSnapshot().status, 'ready');
    assert.deepEqual(await counts(db), [1,1,1,1,2,1,0]);
  } finally { await db.close(); }
});

test('known commit with failed refresh retries only list and acknowledgement', async () => {
  let failList = false; let stages = 0; let commits = 0; let acknowledgements = 0;
  const { db, runtime } = fixture(port => ({ ...port, async stage(command) { stages++; return port.stage(command); },
    async commit(command) { commits++; const result = await port.commit(command); failList = true; return result; },
    async list() { if (failList) { failList = false; throw new Error('Fixture read failure'); } return port.list(); },
    async acknowledge(command) { acknowledgements++; return port.acknowledge(command); },
  }));
  try {
    await runtime.initialize();
    const context = bank(); const editor = lease(runtime, () => context);
    await editor.save(context);
    assert.equal(runtime.getSnapshot().editor?.status, 'saved-refresh-failed');
    assert.deepEqual(await counts(db), [1,1,1,1,2,1,1]);
    assert.equal(acknowledgements, 0);
    assert.equal(await editor.save(context), false);
    assert.equal(await editor.retryRefresh(), true);
    assert.equal(runtime.getSnapshot().editor?.status, 'saved');
    assert.deepEqual([stages, commits, acknowledgements], [1,1,1]);
    assert.deepEqual(await counts(db), [1,1,1,1,2,1,0]);
    assert.equal(editor.release(), true);
  } finally { await db.close(); }
});

test('lost acknowledgement response reconciles original saved result without resubmission', async () => {
  const { db, runtime } = fixture(port => ({ ...port, async acknowledge(command) {
    await port.acknowledge(command); throw new Error('Fixture lost response');
  } }));
  try {
    await runtime.initialize(); const context = bank(); const editor = lease(runtime, () => context);
    await editor.save(context);
    assert.equal(runtime.getSnapshot().editor?.status, 'recovery-required');
    assert.equal(await editor.retryRefresh(), false);
    editor.detach();
    const recovery = runtime.getSnapshot().recovery!;
    assert.equal(await runtime.recover('inspect', recovery), true);
    assert.equal(runtime.getSnapshot().rows?.length, 1);
    assert.deepEqual(await counts(db), [1,1,1,1,2,1,0]);
  } finally { await db.close(); }
});

test('startup observes a prepared command without posting; explicit cancel preserves no financial rows', async () => {
  const { db, runtime, journal } = fixture();
  try {
    const command = createSyntheticSharedIdentityFactory(clock).prepare(validateSharedForm(bank())!);
    await journal.stage(command);
    assert.equal(await runtime.initialize(), true);
    assert.equal(runtime.getSnapshot().status, 'recovering');
    assert.equal(runtime.attachEditor(() => cash()), null);
    assert.deepEqual(await counts(db), [0,0,0,0,0,0,1]);
    const recovery = runtime.getSnapshot().recovery!;
    assert.equal(await runtime.recover('acknowledge', recovery), false);
    assert.equal(await runtime.recover('cancel', recovery), true);
    assert.deepEqual(await counts(db), emptyCounts);
    assert.equal(runtime.getSnapshot().status, 'ready');
  } finally { await db.close(); }
});

test('Cash management remains gated by current revision and sole editor; Bank management not admitted', async () => {
  const { db, runtime } = fixture();
  try {
    await runtime.initialize();
    const context = cash(''); const editor = lease(runtime, () => context);
    await editor.save(context);
    const snapshot = runtime.getSnapshot();
    const row = snapshot.rows![0];
    const command = { kind: 'cash.rename' as const, accountId: row.account.id, expectedName: row.account.name, name: 'Renamed' };
    assert.equal(await runtime.manageCash(command, snapshot.revision), false);
    editor.release();
    assert.equal(await runtime.manageCash(command, snapshot.revision - 1), false);
    assert.equal(await runtime.manageCash(command, snapshot.revision), true);
    assert.equal(runtime.getSnapshot().rows?.[0].account.name, 'Renamed');
    assert.equal(await runtime.manageCash({ kind: 'cash.archive', accountId: row.account.id, expectedName: 'Renamed' }, runtime.getSnapshot().revision), true);
    assert.equal(runtime.getSnapshot().rows?.[0].account.status, 'archived');
  } finally { await db.close(); }
});


test('existing shared runtime saves real forms through isolated V4 with the same exclusive editor lease and verified acknowledgement', async () => {
  const { db, journal, runtime } = fixture(port => port, 4);
  try {
    assert.equal(await runtime.initialize(), true);
    for (const context of [cash(''), bank('-12.34'), bank('')]) {
      const editor = lease(runtime, () => context);
      assert.equal(runtime.attachEditor(() => context), null);
      const saving = editor.save(context);
      assert.equal(await editor.save(context), false);
      assert.equal(await saving, true);
      const state = runtime.getSnapshot();
      assert.equal(state.editor?.status, 'saved');
      const row = state.rows?.find(item => item.account.id === state.editor?.accountId);
      assert.ok(row);
      assert.equal(row.balance.minorUnits, validateSharedForm(context)?.minorUnits);
      assert.equal(row.bankRevision, context.group === 'bank' ? 0 : undefined);
      assert.deepEqual(await journal.inspect(), { status: 'empty' });
      assert.equal(editor.release(), true);
    }
    assert.deepEqual(await counts(db), [3,1,1,3,4,2,0]);
    assert.equal((await db.read(s => s.first<{ n: number }>('SELECT count(*) AS n FROM bank_mode_identities', [])))?.n, 4);
  } finally { await db.close(); }
});

test('existing V4 creation runtime retains explicit recovery after uncertain commit and blocks another lease', async () => {
  let fail = true;
  const { db, runtime, journal } = fixture(port => ({ ...port, async commit(command) {
    if (fail) { fail = false; throw new Error('Synthetic interruption'); }
    return port.commit(command);
  } }), 4);
  try {
    await runtime.initialize();
    const context = bank();
    const editor = lease(runtime, () => context);
    assert.equal(await editor.save(context), true);
    assert.equal(runtime.getSnapshot().editor?.status, 'recovery-required');
    assert.equal(editor.detach(), true);
    assert.equal(runtime.attachEditor(() => cash()), null);
    const unknown = runtime.getSnapshot().recovery;
    assert.ok(unknown);
    assert.equal(await runtime.recover('inspect', unknown), true);
    const prepared = runtime.getSnapshot().recovery;
    assert.equal(prepared?.status, 'prepared');
    if (!prepared || prepared.status !== 'prepared') throw new Error('Expected prepared V4');
    assert.equal(await runtime.recover('resume', prepared), true);
    const committed = runtime.getSnapshot().recovery;
    assert.equal(committed?.status, 'committed');
    if (!committed || committed.status !== 'committed') throw new Error('Expected committed V4');
    assert.equal(await runtime.recover('acknowledge', committed), true);
    assert.equal(runtime.getSnapshot().status, 'ready');
    assert.deepEqual(await journal.inspect(), { status: 'empty' });
    assert.deepEqual(await counts(db), [1,1,1,1,2,1,0]);
  } finally { await db.close(); }
});


function v5Fixture(wrap: (port: BankLifecycleJournal) => BankLifecycleJournal = port => port) {
  const db = createGuardedSharedV5AccountDatabase(async () => driver());
  const creates = createSharedV5AccountJournal(db);
  const lifecycle = createBankLifecycleJournal(db);
  const runtime = createSharedAccountRuntime(creates, clock, wrap(lifecycle));
  return { db, creates, lifecycle, runtime };
}
async function v5Bank(runtime: Runtime): Promise<BankLifecycleCommand> {
  await runtime.initialize();
  const context = bank('');
  const editor = lease(runtime, () => context);
  await editor.save(context);
  const id = runtime.getSnapshot().editor?.accountId;
  assert.ok(id); assert.equal(editor.release(), true);
  return { kind: 'bank.rename', accountId: id, operationKey: 'lifecycle:rename', expectedRevision: 0, name: 'Renamed' };
}

test('shared V5 runtime uses one lease, rejects stale/double lifecycle and publishes only verified acknowledged rows', async () => {
  let release!: () => void;
  const hold = new Promise<void>(resolve => { release = resolve; });
  const { db, runtime, lifecycle } = v5Fixture(port => ({ ...port, async commit(command) { await hold; return port.commit(command); } }));
  try {
    const command = await v5Bank(runtime);
    const revision = runtime.getSnapshot().revision;
    const editor = lease(runtime, () => cash());
    assert.equal(await runtime.manageBank(command, revision), false);
    assert.equal(editor.release(), true);
    assert.equal(await runtime.manageBank(command, revision - 1), false);
    const writing = runtime.manageBank(command, revision);
    assert.equal(await runtime.manageBank(command, revision), false);
    assert.equal(runtime.attachEditor(() => cash()), null);
    assert.equal(runtime.getSnapshot().busy, true);
    release(); assert.equal(await writing, true);
    const state = runtime.getSnapshot();
    assert.equal(state.status, 'ready');
    assert.equal(state.rows?.[0].account.name, 'Renamed');
    assert.equal(state.rows?.[0].bankRevision, 1);
    assert.deepEqual(state.bankManagement, { status: 'settled', outcome: 'updated' });
    assert.deepEqual(await lifecycle.inspect(), { status: 'empty' });
    assert.equal(await runtime.manageBank(command, state.revision), false);
  } finally { release(); await db.close(); }
});

test('V5 runtime explicit inspection and resume preserve staged lifecycle command and never allow another editor', async () => {
  let fail = true;
  const { db, runtime, lifecycle } = v5Fixture(port => ({ ...port, async commit(command) {
    if (fail) { fail = false; throw new Error('Synthetic interruption'); }
    return port.commit(command);
  } }));
  try {
    const command = await v5Bank(runtime);
    assert.equal(await runtime.manageBank(command, runtime.getSnapshot().revision), true);
    assert.equal(runtime.getSnapshot().status, 'recovering');
    assert.equal(runtime.getSnapshot().bankRecovery?.status, 'unknown');
    assert.equal(runtime.attachEditor(() => cash()), null);
    const unknown = runtime.getSnapshot().bankRecovery!;
    assert.equal(await runtime.recoverBank('resume', unknown), false);
    assert.equal(await runtime.recoverBank('inspect', unknown), true);
    const prepared = runtime.getSnapshot().bankRecovery!;
    assert.equal(prepared.status, 'prepared');
    assert.equal(await runtime.recoverBank('resume', prepared), true);
    const committed = runtime.getSnapshot().bankRecovery!;
    assert.equal(committed.status, 'committed');
    assert.equal(await runtime.recoverBank('acknowledge', committed), true);
    assert.equal(runtime.getSnapshot().status, 'ready');
    assert.equal(runtime.getSnapshot().rows?.[0].account.name, 'Renamed');
    assert.deepEqual(await lifecycle.inspect(), { status: 'empty' });
  } finally { await db.close(); }
});

test('new shared runtime observes retained committed lifecycle without automatic acknowledgment', async () => {
  const { db, creates, lifecycle, runtime } = v5Fixture();
  try {
    const command = await v5Bank(runtime);
    await lifecycle.stage(command); await lifecycle.commit(command);
    assert.equal(runtime.close(), true);
    const reopened = createSharedAccountRuntime(creates, clock, lifecycle);
    assert.equal(await reopened.initialize(), true);
    const pending = reopened.getSnapshot().bankRecovery;
    assert.equal(pending?.status, 'committed');
    assert.equal(reopened.getSnapshot().status, 'recovering');
    assert.equal(reopened.getSnapshot().rows, null);
    assert.equal(reopened.attachEditor(() => cash()), null);
    assert.equal((await lifecycle.inspect()).status, 'committed');
    assert.ok(pending);
    assert.equal(await reopened.recoverBank('acknowledge', pending), true);
    assert.equal(reopened.getSnapshot().rows?.[0].account.name, 'Renamed');
    assert.equal(reopened.getSnapshot().status, 'ready');
  } finally { await db.close(); }
});


test('saved V5 mode actions use owner-generated Add identity, exact Edit/Delete identity and one shared admission gate', async () => {
  const { db, runtime, lifecycle } = v5Fixture();
  try {
    const command = await v5Bank(runtime);
    const initial = runtime.getSnapshot();
    const original = initial.rows![0];
    const add = { kind: 'bank.mode.add' as const, accountId: command.accountId, expectedRevision: 0,
      mode: { name: 'Extra Card', kind: 'debitCard' as const } };
    const writing = runtime.manageBankPaymentMode(add, initial.revision);
    assert.equal(await runtime.manageBankPaymentMode(add, initial.revision), false);
    assert.equal(await writing, true);
    const added = runtime.getSnapshot();
    const row = added.rows![0];
    assert.equal(row.bankRevision, 1);
    assert.deepEqual(row.paymentModes.slice(0, -1), original.paymentModes);
    const newMode = row.paymentModes.at(-1)!;
    assert.equal(newMode.name, 'Extra Card');
    assert.ok(newMode.id.startsWith('mode:lifecycle:synthetic-c3f5:'));
    assert.equal(await runtime.manageBankPaymentMode(add, initial.revision), false);
    assert.equal(await runtime.manageBankPaymentMode({ kind: 'bank.mode.edit', accountId: command.accountId,
      expectedRevision: 1, mode: { id: newMode.id, name: 'Changed', kind: 'upi' } }, added.revision), true);
    const edited = runtime.getSnapshot();
    assert.deepEqual(edited.rows![0].paymentModes.at(-1), { id: newMode.id, name: 'Changed', kind: 'upi' });
    assert.equal(await runtime.manageBankPaymentMode({ kind: 'bank.mode.delete', accountId: command.accountId,
      expectedRevision: 2, modeId: newMode.id }, edited.revision), true);
    const deleted = runtime.getSnapshot().rows![0];
    assert.equal(deleted.bankRevision, 3);
    assert.deepEqual(deleted.paymentModes, original.paymentModes);
    assert.deepEqual(deleted.balance, original.balance);
    assert.deepEqual(deleted.account, original.account);
    assert.deepEqual(await lifecycle.inspect(), { status: 'empty' });
    assert.equal((await db.read(s => s.first<{ n: number }>('SELECT count(*) AS n FROM bank_lifecycle_operations', [])))?.n, 3);
    assert.equal((await db.read(s => s.first<{ n: number }>('SELECT count(*) AS n FROM bank_mode_identities', [])))?.n, 3);
  } finally { await db.close(); }
});

test('saved mode runtime refuses V3 and stale/missing/full/foreign intent before opening recovery', async () => {
  const legacy = fixture();
  const v5 = v5Fixture();
  try {
    const command = await v5Bank(v5.runtime);
    const current = v5.runtime.getSnapshot();
    const base = { accountId: command.accountId, expectedRevision: 0 };
    const deletion = { ...base, kind: 'bank.mode.delete' as const, modeId: 'missing' };
    assert.equal(await legacy.runtime.manageBankPaymentMode(deletion, 0), false);
    assert.equal(await v5.runtime.manageBankPaymentMode(deletion, current.revision), false);
    const injected = { ...base, kind: 'bank.mode.add' as const, mode: { id: 'caller-id', name: 'Card', kind: 'debitCard' as const } };
    assert.equal(await v5.runtime.manageBankPaymentMode(injected, current.revision), false);
    assert.equal(await v5.runtime.manageBankPaymentMode({ ...base, kind: 'bank.mode.delete', modeId: current.rows![0].paymentModes[0].id }, current.revision - 1), false);
    assert.deepEqual(await v5.lifecycle.inspect(), { status: 'empty' });
    assert.equal(v5.runtime.getSnapshot(), current);
  } finally { await legacy.db.close(); await v5.db.close(); }
});

test('C8c3e shared Cash projection never caches a failed row validation with its previous model', async () => {
  const { db, runtime } = fixture();
  try {
    assert.equal(await runtime.initialize(), true);
    const context = cash(), editor = lease(runtime, () => context);
    assert.equal(await editor.save(context), true);
    assert.equal(editor.release(), true);
    let shown = runtime.getSnapshot();
    const valid = shown.rows?.[0]; assert.ok(valid);
    const view = createSharedCashManagementView({ ...runtime, getSnapshot: () => shown });
    const before = view.list.getSnapshot();
    assert.equal(before.read.status, 'ready');
    assert.equal(before.read.model?.active[0].account.id, valid.account.id);
    shown = { ...shown, revision: shown.revision + 1, rows: [valid, valid] };
    assert.throws(() => view.list.getSnapshot(), /Invalid Cash row/);
    assert.throws(() => view.list.getSnapshot(), /Invalid Cash row/);
    shown = { ...shown, revision: shown.revision + 1, rows: [{ ...valid, account: { ...valid.account, name: 'Reverified Cash' } }] };
    const after = view.list.getSnapshot();
    assert.equal(after.read.status, 'ready');
    assert.equal(after.read.model?.active[0].account.name, 'Reverified Cash');
    assert.equal(after.revision, shown.revision);
    assert.notEqual(after, before); assert.equal(view.list.getSnapshot(), after);
    assert.equal(before.read.model?.active[0].account.name, valid.account.name);
  } finally { await db.close(); }
});
