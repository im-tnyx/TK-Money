import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createCashRepository } from '../../src/data/accounts/cash-repository';
import { createSqliteDatabase, type SqliteDriver, type SqliteValue } from '../../src/data/sqlite/database';
import type { CashCreateCommand } from '../../src/domain/accounts/cash/create-command';
import type { CashLifecycleCommand } from '../../src/domain/accounts/cash/lifecycle-command';
import type { CashCreateResult, CashRepository } from '../../src/features/accounts/application/cash-repository';
import type { CashFormContext, CashFormValue } from '../../src/features/accounts/groups/cash/cash-form';
import { createCashRuntime } from '../../src/features/accounts/groups/cash/cash-runtime';
import type { CashIdentity } from '../../src/features/accounts/groups/cash/cash-save-controller';

const context: CashFormContext = { group: 'cash', draft: { name: 'Fixture', currency: 'INR', openingAmount: '0' },
  formRevision: 1, moneyRevision: 0, allowedCurrencies: ['INR'], interactionReady: true };
const identity = (value: CashFormValue): CashIdentity => ({ accountId: 'a', operationKey: 'create-a', effectiveDate: '2026-12-07',
  opening: value.minorUnits ? { eventId: 'open-a', entryId: 'entry-a', operationKey: 'opening-a', recordedAt: '2026-12-07T12:00:00.000Z' } : null });
const inputs = { readContext: () => context, prepareIdentity: identity };
const created = { status: 'created', accountId: 'a' } as const;
const row = { account: { id: 'a', type: 'cash', name: 'Fixture', currency: 'INR', status: 'active' }, balance: { currency: 'INR', minorUnits: 0 } } as const;
const archive: CashLifecycleCommand = { kind: 'cash.archive', accountId: 'a', expectedName: 'Fixture' };
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }
function repository(overrides: Partial<CashRepository> = {}): CashRepository {
  return { create: async () => created, list: async () => [row], manage: async () => ({ status: 'stale' }), ...overrides };
}

test('one runtime shares list and admits only one editor; release expires callbacks', async () => {
  let manages = 0;
  const runtime = createCashRuntime(repository({ manage: async () => { manages++; return { status: 'stale' }; } }));
  await runtime.list.refresh();
  const editor = runtime.attachEditor('route-a', inputs)!;
  assert.ok(editor);
  assert.equal(runtime.attachEditor('route-b', inputs), null);
  assert.equal(runtime.attachEditor('route-a', inputs), null);
  assert.equal(await runtime.manage(archive, runtime.list.getSnapshot().revision), false);
  assert.equal(manages, 0);
  assert.equal(await editor.save(context), true);
  assert.equal(editor.getSnapshot()?.status, 'saved');
  assert.ok(editor.canRelease()); assert.ok(editor.release());
  assert.equal(runtime.getEditor(), null); assert.equal(editor.getSnapshot(), null);
  assert.equal(await editor.save(context), false); assert.equal(editor.detach(), false);
  assert.ok(await runtime.manage(archive, runtime.list.getSnapshot().revision)); assert.equal(manages, 1);
  assert.ok(runtime.attachEditor('route-b', inputs));
});

test('detached unused editor is removed; stale observer cannot issue a write', async () => {
  let writes = 0;
  const runtime = createCashRuntime(repository({ create: async () => { writes++; return created; } }));
  const editor = runtime.attachEditor('route-a', inputs)!;
  const off = editor.subscribe(() => { if (editor.getSnapshot()?.status === 'saving') editor.detach(); });
  await editor.save(context); off();
  assert.equal(writes, 0); assert.equal(runtime.getEditor(), null);
  assert.equal(await editor.retrySave(), false);
  assert.ok(runtime.attachEditor('route-b', inputs));
});

test('unresolved write survives detach and same-route reattachment with exact command', async () => {
  const commands: CashCreateCommand[] = [];
  let prepares = 0;
  const runtime = createCashRuntime(repository({ create: async command => { commands.push(command); if (commands.length === 1) throw Error('lost response'); return { status: 'replayed', accountId: 'a' }; } }));
  const editor = runtime.attachEditor('route-a', { ...inputs, prepareIdentity: value => { prepares++; return identity(value); } })!;
  await editor.save(context);
  assert.equal(editor.getSnapshot()?.status, 'retry-required'); assert.equal(editor.release(), false);
  assert.ok(editor.detach()); assert.equal(runtime.getEditor()?.state.status, 'retry-required');
  assert.equal(runtime.attachEditor('route-b', inputs), null);
  assert.equal(await editor.retrySave(), false);
  let live = { ...context, formRevision: 2 };
  const restored = runtime.attachEditor('route-a', { ...inputs, readContext: () => live })!;
  await restored.retrySave(); assert.equal(restored.getSnapshot()?.status, 'retry-blocked'); assert.equal(commands.length, 1);
  live = context; await restored.retrySave();
  assert.equal(commands[0], commands[1]); assert.equal(prepares, 1); assert.equal(restored.getSnapshot()?.status, 'saved');
  assert.ok(restored.release());
});

test('in-flight unmount retains outcome and blocks reattachment until the write settles', async () => {
  const gate = deferred<CashCreateResult>(); let writes = 0;
  const runtime = createCashRuntime(repository({ create: () => { writes++; return gate.promise; } }));
  const editor = runtime.attachEditor('route-a', inputs)!;
  const pending = editor.save(context); assert.equal(writes, 1); assert.equal(editor.release(), false);
  assert.ok(editor.detach()); assert.equal(runtime.attachEditor('route-a', inputs), null);
  gate.resolve(created); await pending;
  assert.equal(runtime.getEditor()?.state.status, 'saved'); assert.equal(runtime.getEditor()?.attached, false);
  assert.equal(runtime.attachEditor('route-b', inputs), null);
  const restored = runtime.attachEditor('route-a', inputs)!;
  assert.equal(await restored.save(context), false); assert.equal(writes, 1); assert.ok(restored.release());
});

test('committed refresh failure survives detach; refresh-only retry cannot create twice', async () => {
  let writes = 0; let reads = 0;
  const runtime = createCashRuntime(repository({ create: async () => { writes++; return created; }, list: async () => { if (++reads === 1) throw Error('read failed'); return [row]; } }));
  const editor = runtime.attachEditor('route-a', inputs)!; await editor.save(context);
  assert.equal(editor.getSnapshot()?.status, 'saved-refresh-failed'); assert.equal(editor.release(), false); assert.ok(editor.detach());
  const restored = runtime.attachEditor('route-a', inputs)!;
  assert.equal(await restored.retrySave(), false); await restored.retryRefresh();
  assert.equal(restored.getSnapshot()?.status, 'saved'); assert.equal(writes, 1); assert.equal(reads, 2); assert.ok(restored.release());
});

test('operation conflict remains retained for explicit reconciliation, not automatic replacement', async () => {
  const runtime = createCashRuntime(repository({ create: async () => ({ status: 'conflict' }) }));
  const editor = runtime.attachEditor('route-a', inputs)!; await editor.save(context);
  assert.equal(editor.getSnapshot()?.status, 'conflict'); assert.equal(editor.release(), false); assert.ok(editor.detach());
  assert.equal(runtime.attachEditor('route-b', inputs), null);
  const restored = runtime.attachEditor('route-a', inputs)!;
  assert.equal(await restored.save(context), false); assert.equal(await restored.retrySave(), false); assert.equal(restored.release(), false);
});

test('queued list or lifecycle work blocks new editor admission', async () => {
  const gate = deferred<readonly [typeof row]>();
  const runtime = createCashRuntime(repository({ list: () => gate.promise }));
  const pending = runtime.list.refresh(); assert.equal(runtime.attachEditor('route-a', inputs), null);
  gate.resolve([row]); await pending;
  const managing = runtime.manage(archive, runtime.list.getSnapshot().revision);
  assert.equal(runtime.attachEditor('route-a', inputs), null); await managing;
  assert.ok(runtime.attachEditor('route-a', inputs));
});

function driver(path: string): SqliteDriver {
  const db = new DatabaseSync(path);
  return { exec: async sql => { db.exec(sql); }, first: async <T>(sql: string, params: readonly SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
    all: async <T>(sql: string, params: readonly SqliteValue[]) => db.prepare(sql).all(...params) as T[],
    run: async (sql, params) => ({ changes: Number(db.prepare(sql).run(...params).changes) }), close: async () => { db.close(); } };
}
test('one real SQLite runtime saves, shares list, manages and reloads persisted history after reopen', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'tk-cash-runtime-'));
  const path = join(directory, 'fixture.db'); const db = createSqliteDatabase(async () => driver(path));
  const runtime = createCashRuntime(createCashRepository(db));
  try {
    const editor = runtime.attachEditor('route-a', inputs)!; await editor.save(context);
    assert.equal(runtime.list.getSnapshot().read.model?.active[0].account.id, 'a'); assert.ok(editor.release());
    assert.ok(await runtime.manage(archive, runtime.list.getSnapshot().revision));
    assert.equal(runtime.list.getSnapshot().read.model?.archived[0].account.id, 'a');
    await db.close();
    const reopened = createCashRuntime(createCashRepository(db)); await reopened.list.refresh();
    assert.equal(reopened.list.getSnapshot().read.model?.active.length, 0);
    assert.equal(reopened.list.getSnapshot().read.model?.archived[0].balance.minorUnits, 0);
  } finally { await db.close(); rmSync(directory, { recursive: true, force: true }); }
});
