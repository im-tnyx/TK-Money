import assert from 'node:assert/strict';
import { existsSync, readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createSqliteDatabase, type SqliteDriver, type SqliteValue } from '../../src/data/sqlite/database';
import type { CashFormContext } from '../../src/features/accounts/groups/cash/cash-form';
import { createAccountsRoot } from '../../src/platform/accounts/accounts-root';

function driver(path = ':memory:'): SqliteDriver {
  const db = new DatabaseSync(path);
  return { exec: async sql => { db.exec(sql); }, first: async <T>(sql: string, params: readonly SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
    all: async <T>(sql: string, params: readonly SqliteValue[]) => db.prepare(sql).all(...params) as T[],
    run: async (sql, params) => ({ changes: Number(db.prepare(sql).run(...params).changes) }), close: async () => { db.close(); } };
}
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }
const context: CashFormContext = { group: 'cash', draft: { name: 'Fixture', currency: 'INR', openingAmount: '0' },
  formRevision: 1, moneyRevision: 0, allowedCurrencies: ['INR'], interactionReady: true };
const inputs = { readContext: () => context, prepareIdentity: () => ({ accountId: 'a', operationKey: 'create-a', effectiveDate: '2026-12-07', opening: null }) };
function ready(root: ReturnType<typeof createAccountsRoot>) {
  const state = root.getSnapshot(); assert.equal(state.status, 'ready'); assert.ok(state.runtime); return state.runtime;
}

// Delivery 03: storage exists only as an unselected runtime. Restore the
// original provider-mount contract from frozen PR #31 at Delivery 04, when
// that provider is delivered, and reconcile this transitional assertion.
test('Delivery 03 root leaves Account storage unregistered and preview Save disabled', () => {
  const layout = readFileSync('src/app/_layout.tsx', 'utf8');
  assert.equal(existsSync('src/platform/accounts/accounts-provider.tsx'), false);
  assert.equal(existsSync('src/app/account-detail.tsx'), false);
  assert.equal((layout.match(/<AccountsProvider\b/g) ?? []).length, 0);
  assert.match(layout, /<CurrencyProvider><AppStack \/><\/CurrencyProvider>/);

  // Active Account routes still compose only the existing preview consumers.
  const entrypoints = [
    ['src/app/(tabs)/account.tsx', /<AccountScreen \{\.\.\.useAccountTab\(\)\} \/>/],
    ['src/app/(tabs)/more/manage-accounts.tsx', /<ManageAccountsScreen \{\.\.\.useManageAccounts\(\)\} \/>/],
    ['src/app/add-account.tsx', /<AddAccountScreen \{\.\.\.model\} \/>/],
  ] as const;
  for (const [path, expected] of entrypoints) assert.match(readFileSync(path, 'utf8'), expected, path);

  const previewFiles = [
    'src/app/_layout.tsx', ...entrypoints.map(([path]) => path),
    'src/features/accounts/use-account-tab.ts',
    'src/features/accounts/use-manage-accounts.ts',
    'src/features/accounts/use-add-account.ts',
    'src/features/accounts/account-screen.tsx',
    'src/features/accounts/manage-accounts-screen.tsx',
    'src/features/accounts/add-account-screen.tsx',
  ];
  const storageActivation = /\b(?:AccountsProvider|AccountsContext|useAccountsRoot|useSyntheticAccountsRoot|createAccountsRoot|createNativeAccountsOwner|createNativeSqliteDatabase|getNativeSyntheticAccountsOwner|getNativeV10AccountCandidate|getNativeV10DevelopmentOwner|createIntegratedAccountScreenAdapter|openSyntheticAccountsConnection|openDatabaseAsync)\b|platform\/accounts\/|data\/(?:accounts|sqlite)\/|expo-sqlite/;
  for (const path of previewFiles) assert.doesNotMatch(readFileSync(path, 'utf8'), storageActivation, path);

  const controller = readFileSync('src/features/accounts/use-add-account.ts', 'utf8');
  assert.match(controller, /saveAction: \{ label: 'Save', icon: 'save' as const, accessibilityLabel: 'Save Account', disabled: true, onPress: \(\) => \{\} \}/);
  // The isolated factory and its independent development-only/no-open tests
  // remain delivered; the application must not import or select it yet.
  assert.equal(existsSync('src/platform/accounts/native-v10-account-candidate.ts'), true);
});

test('blocked root cannot initialize or expose a runtime', async () => {
  const root = createAccountsRoot(null);
  assert.deepEqual(root.getSnapshot(), { status: 'blocked', runtime: null });
  assert.equal(await root.initialize(), false);
  assert.equal(await root.close(), true); assert.equal(await root.initialize(), false);
});

test('construction is lazy; concurrent and reentrant initialization shares one manager and first read', async () => {
  const gate = deferred<SqliteDriver>(); let factories = 0; let opens = 0; let reads = 0;
  const root = createAccountsRoot(() => { factories++; return createSqliteDatabase(async () => {
    opens++; const base = await gate.promise;
    return { ...base, all: async <T>(sql: string, params: readonly SqliteValue[]) => { if (sql.startsWith('SELECT id,name,type')) reads++; return base.all<T>(sql, params); } };
  }); });
  const seen: string[] = []; let reentrant: Promise<boolean> | undefined;
  root.subscribe(() => { throw Error('observer'); });
  const unsubscribe = root.subscribe(() => { seen.push(root.getSnapshot().status); if (root.getSnapshot().status === 'initializing') reentrant = root.initialize(); });
  assert.equal(factories, 0); const first = root.initialize(); assert.equal(first, root.initialize()); assert.equal(first, reentrant);
  assert.equal(root.getSnapshot().runtime, null); assert.equal(await root.close(), false);
  gate.resolve(driver()); assert.equal(await first, true); assert.equal(factories, 1); assert.equal(opens, 1); assert.equal(reads, 1);
  const runtime = ready(root); assert.equal(runtime.list.getSnapshot().read.status, 'empty');
  assert.equal(await root.initialize(), true); assert.equal(ready(root), runtime); assert.deepEqual(seen, ['initializing', 'ready']);
  unsubscribe(); assert.equal(await root.close(), true);
});

test('initialization failure is redacted and retry uses same manager without destructive reset', async () => {
  let factories = 0; let opens = 0;
  const root = createAccountsRoot(() => { factories++; return createSqliteDatabase(async () => { if (++opens === 1) throw Error('private path'); return driver(); }); });
  assert.equal(await root.initialize(), false); assert.deepEqual(root.getSnapshot(), { status: 'error', runtime: null });
  assert.equal(await root.initialize(), true); assert.equal(factories, 1); assert.equal(opens, 2);
  assert.equal(ready(root).list.getSnapshot().read.status, 'empty'); assert.equal(await root.close(), true);
});

test('invalid read prevents ready publication, preserves database, and permits explicit retry', async () => {
  const database = createSqliteDatabase(async () => driver());
  await database.write(s => s.run('INSERT INTO accounts VALUES (?,?,?,?,?)', ['bad', 'Fixture', 'credit-card', 'INR', 'active']));
  const root = createAccountsRoot(() => database);
  try {
    assert.equal(await root.initialize(), false); assert.equal(root.getSnapshot().runtime, null);
    const row = await database.read(s => s.first<{ type: string }>('SELECT type FROM accounts WHERE id=?', ['bad'])); assert.equal(row?.type, 'credit-card');
    // Synthetic fixture repair only; owner never deletes or repairs data automatically.
    await database.write(s => s.run('DELETE FROM accounts WHERE id=?', ['bad']));
    assert.equal(await root.initialize(), true); assert.equal(ready(root).list.getSnapshot().read.status, 'empty');
  } finally { await root.close(); }
});

test('close refuses active editor or pending list work and revokes stale runtime access', async () => {
  let opens = 0; const db = createSqliteDatabase(async () => { opens++; return driver(); });
  const root = createAccountsRoot(() => db); await root.initialize(); const runtime = ready(root);
  const editor = runtime.attachEditor('route-a', inputs)!; assert.ok(editor);
  assert.equal(await root.close(), false); assert.ok(editor.release());
  const pending = runtime.list.refresh(); assert.equal(await root.close(), false); await pending;
  const first = root.close(); assert.equal(root.getSnapshot().status, 'closing'); assert.equal(first, root.close()); assert.equal(await first, true);
  assert.equal(await root.initialize(), false); await assert.rejects(runtime.list.refresh(), /Cash list refresh failed/);
  const stale = runtime.attachEditor('route-b', inputs)!; assert.ok(stale); await stale.save(context);
  assert.equal(stale.getSnapshot()?.status, 'retry-required'); assert.equal(opens, 1);
});

test('close failure is terminal and never reopens the manager', async () => {
  let opens = 0; const db = createSqliteDatabase(async () => { opens++; const base = driver(); return { ...base, close: async () => { await base.close(); throw Error('private detail'); } }; });
  const root = createAccountsRoot(() => db); await root.initialize(); const runtime = ready(root);
  assert.equal(await root.close(), false); assert.deepEqual(root.getSnapshot(), { status: 'close-error', runtime: null });
  assert.equal(await root.close(), false); assert.equal(await root.initialize(), false); await assert.rejects(runtime.list.refresh()); assert.equal(opens, 1);
});

test('real file SQLite root composes Cash Save and shares committed state across reopen', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tk-accounts-root-')); const path = join(dir, 'fixture.db');
  const openRoot = () => createAccountsRoot(() => createSqliteDatabase(async () => driver(path)));
  const root = openRoot(); let reopened: ReturnType<typeof openRoot> | undefined;
  try {
    await root.initialize(); const runtime = ready(root); const editor = runtime.attachEditor('route-a', inputs)!;
    await editor.save(context); assert.equal(editor.getSnapshot()?.status, 'saved'); assert.ok(editor.release());
    assert.equal(ready(root).list.getSnapshot().read.model?.active[0].account.id, 'a'); assert.equal(await root.close(), true);
    reopened = openRoot(); await reopened.initialize(); assert.equal(ready(reopened).list.getSnapshot().read.model?.active[0].account.id, 'a');
  } finally { await root.close(); await reopened?.close(); rmSync(dir, { recursive: true, force: true }); }
});
