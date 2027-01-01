import assert from 'node:assert/strict';
import test from 'node:test';
import { createIsolatedResetUi } from '../../src/features/settings/reset-integration';
import { createResetHold } from '../../src/data/maintenance/reset-hold';
import { driver, fixture, seedSix, schema, rows } from '../fixtures/data-backup-financial';
import { migrateDisposableV11ToV12 } from '../../src/data/sqlite/account-upgrade';
import { createIsolatedContentsReset } from '../../src/data/maintenance/contents-reset';
import { createIsolatedMaintenanceAdmission } from '../../src/data/maintenance/isolated-admission';
import { createMaintenanceIntentStore } from '../../src/data/maintenance/intent-store';
import { createOwnedNotificationCleanup } from '../../src/data/maintenance/owned-notifications';
import { BACKUP_PREFERENCE_KEYS } from '../../src/data/backup/preference-keys';
import { defaultCurrencyPreferences } from '../../src/shared/currency/currency-preference';
import type { SqliteDriver } from '../../src/data/sqlite/database';
const at = '2026-12-13T00:00:00.000Z';
const prefs = BACKUP_PREFERENCE_KEYS.map((key, i) => [key, i === 0 ?
  JSON.stringify({ ...defaultCurrencyPreferences(), mainCode: 'USD', subCodes: ['INR'] }) :
  i === 6 ? '{"version":1,"nextId":2,"groups":[{"id":"custom-1","name":"Travel"}]}' : i % 2 ? null : 'raw non-default'] as const);

for (const fault of ['none', 'mutation', 'receipt', 'commit', 'lost', 'notifications', 'generation'] as const) {
  test('DBR04 real SQLite six-group reset and preservation, fault=' + fault, () => fixture(async path => {
    await seedSix(path);
    await migrateDisposableV11ToV12({ kind: 'disposable-synthetic', maintenance: 'idle', driver: driver(path) });
    const history = driver(path);
    try {
      await history.run("INSERT INTO reset_operation_receipts VALUES (1,'committed',?,'old-scope','reset-financial','synthetic-dbr04',2,?,?,?,NULL)",
        ['b'.repeat(32), at, 'b'.repeat(64), 'c'.repeat(64)]);
    } finally { await history.close(); }
    const priorSchema = schema(path), before = rows(path);
    const values = new Map<string, string>([['backup-artifact', 'encrypted-fixture'], ['automatic', 'on-but-suspended'],
      ['cloud', 'connected-fixture'], ['custody', 'preserve-fixture']]);
    const preserved = new Map(values);
    const store = createMaintenanceIntentStore({
      async getItem(key) { return values.get(key) ?? null; },
      async setItem(key, value) { values.set(key, value); },
    }, 'dbr04-fixture');
    const gate = createIsolatedMaintenanceAdmission(), stale = gate.capability();
    let owned = [{ id: 'old-reminder', scope: 'dbr04-fixture', owner: 'tk-money-payment-reminder-v1' as const }];
    const foreign = ['other-app'], cancelled: string[] = [];
    let armed = true, released = 0, mutations = 0, targetId = 0;
    const notifications = createOwnedNotificationCleanup('dbr04-fixture', {
      async inventory() { return { status: 'verified' as const, scope: 'dbr04-fixture', owned: [...owned] }; },
      async cancel(id) { cancelled.push(id); owned = []; },
    });
    const open = () => {
      const base = driver(path);
      return { ...base,
        async exec(sql: string) {
          if (armed && fault === 'commit' && sql === 'COMMIT' && mutations) throw Error('commit failed');
          await base.exec(sql);
          if (armed && fault === 'lost' && sql === 'COMMIT' && mutations) { armed = false; throw Error('commit reply lost'); }
        },
        async run(sql, params) {
          if (sql.startsWith('DELETE FROM "accounts"')) {
            mutations++;
            if (armed && fault === 'mutation') throw Error('mutation failure');
          }
          if (armed && fault === 'receipt' && sql.startsWith('INSERT INTO reset_operation_receipts')) throw Error('receipt failure');
          return base.run(sql, params);
        },
      } satisfies SqliteDriver;
    };
    const binding = { operationId: 'a'.repeat(32), kind: 'reset-financial' as const,
      uiSession: 'isolated-hold-session', databaseId: 'synthetic-dbr04', generation: 3 };
    const options = () => ({
      holdBinding: () => binding,
      driver: open(), scratch: async () => driver(':memory:'),
      targetScratch: (() => { const targetPath = path + '.target-' + targetId++; return async () => driver(targetPath); })(), at,
      readPreferences: async () => prefs.map(([key, raw]) => [key, raw] as const),
      identity: { databaseId: 'synthetic-dbr04', generation: 3 },
      ports: {
        scope: 'dbr04-fixture', prerequisites: async () => [],
        async claimExclusive() { gate.claimExclusive(); },
        isCurrent: gate.isCurrent,
        async releaseVerified() { gate.releaseVerified(); released++; },
        loadIntent: store.loadIntent, saveIntent: store.saveIntent,
        async cleanupNotifications() { return notifications.cleanup(); },
        async reconcileNotifications() {
          if (armed && fault === 'notifications') { armed = false; throw Error('notification readback lost'); }
          return notifications.verifyClean();
        },
        async replaceAndVerifyGeneration(id: string) {
          gate.replaceGeneration(id);
          if (armed && fault === 'generation') { armed = false; throw Error('generation readback lost'); }
        },
      },
    });
    let engine = await createIsolatedContentsReset(options());
    try {
      assert.equal(engine.target.database.accountCount, 1);
      assert.deepEqual(engine.target.preferences, prefs);
      let now = 0, tick: (() => void) | undefined;
      const ui = createIsolatedResetUi({
        kind: 'reset-financial', engine, loadIntent: store.loadIntent, available: () => true, holdBinding: () => binding,
        now: () => now, schedule(callback) { tick = callback; return () => { tick = undefined; }; },
      });
      assert.equal(ui.getSnapshot().stage, 'preview');
      assert.equal(await ui.submit({ id: 'a'.repeat(32), typed: '' }), false);
      assert.equal(await engine.start({ id: binding.operationId, typed: 'RESET' }), false);
      let running!: Promise<boolean>, holdTick: (() => void) | undefined;
      const hold = createResetHold({
        now: () => now, binding: () => binding, active: () => true, soft() {},
        schedule(callback) { holdTick = callback; return () => { holdTick = undefined; }; },
        confirmed(token) { running = ui.holdConfirmed(token); },
      });
      hold.arm(); hold.press(1);
      for (let i = 0; i < 313; i++) { now += i === 312 ? 8 : 16; holdTick?.(); }
      assert.equal(await ui.submit({ id: 'c'.repeat(32), typed: 'RESET' }), false);
      const result = await running;
      assert.equal(ui.getSnapshot().stage, result ? 'verified-complete' : 'pending-recovery');
      assert.equal(result, fault === 'none');
      if (['lost', 'notifications', 'generation'].includes(fault)) {
        // Reuse the exact authorized target across recovery.
        if (fault === 'lost') {
          const retainedTarget = engine.target;
          await engine.close();
          engine = await createIsolatedContentsReset({ ...options(), retainedTarget });
        }
        assert.equal(await engine.resume(), true);
      }
      if (['mutation', 'receipt', 'commit'].includes(fault)) {
        assert.equal(released, 0);
        assert.equal((await store.loadIntent())?.databaseAttempted, true);
        assert.equal(await engine.resume(), false);
        assert.deepEqual(rows(path), before);
      } else {
        assert.equal(released, 1);
        assert.equal(mutations, 1);
        const connection = driver(path);
        try {
          const accounts = await connection.all<{ type: string; currency: string; status: string }>('SELECT * FROM accounts', []);
          assert.equal(accounts.length, 1);
          assert.equal(accounts[0].type, 'cash'); assert.equal(accounts[0].currency, 'USD');
          for (const table of ['ledger_entries','ledger_events','payment_reminder_preferences','investment_create_evidence',
            'loan_create_evidence','bank_create_evidence','wallet_create_evidence','pending_account_create','pending_bank_lifecycle']) {
            assert.equal(await connection.first('SELECT 1 FROM ' + table, []), null);
          }
          assert.equal((await connection.all('SELECT * FROM account_create_operations', [])).length, 1);
          assert.equal((await connection.all('SELECT * FROM reset_operation_receipts', [])).length, 2);
          assert.equal((await connection.first<{ operationId: string }>('SELECT operationId FROM reset_operation_receipts WHERE generation=2', []))?.operationId, 'b'.repeat(32));
          assert.equal(await connection.first('PRAGMA foreign_key_check', []), null);
        } finally { await connection.close(); }
        await assert.rejects(stale.run(async check => check()));
        assert.equal(await engine.start({ id: 'a'.repeat(32), typed: 'RESET' }), false);
      }
      assert.deepEqual(schema(path), priorSchema);
      for (const [key, value] of preserved) assert.equal(values.get(key), value);
      assert.deepEqual(foreign, ['other-app']);
      assert.deepEqual(cancelled, ['old-reminder']);
    } finally { await engine.close(); }
  }));
}

test('DBR04 corrupt currency fails before opening or mutating financial database', async () => {
  let opened = false;
  await assert.rejects(createIsolatedContentsReset({
    get driver(): SqliteDriver { opened = true; throw Error('must not access'); },
    scratch: async () => { throw Error('must not open'); }, targetScratch: async () => { throw Error('must not open'); },
    readPreferences: async () => BACKUP_PREFERENCE_KEYS.map(key => [key, 'corrupt'] as const),
    identity: { databaseId: 'synthetic', generation: 1 }, at,
    ports: {} as never,
  }));
  assert.equal(opened, false);
});
