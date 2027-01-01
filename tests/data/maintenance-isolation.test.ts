import assert from 'node:assert/strict';
import test from 'node:test';
import { createIsolatedMaintenanceAdmission } from '../../src/data/maintenance/isolated-admission';
import { driver, fixture, seedSix } from '../fixtures/data-backup-financial';
import { migrateDisposableV11ToV12, paymentReminderBackupSchema } from '../../src/data/sqlite/account-upgrade';
import { createIsolatedV12ReceiptAdapter } from '../../src/data/maintenance/sqlite-receipt-adapter';
import { financialDigest, type MaintenancePorts } from '../../src/data/maintenance/coordinator';
import { createMaintenanceCoordinator } from '../fixtures/reset-confirmation';
import { createMaintenanceIntentStore } from '../../src/data/maintenance/intent-store';
import { createOwnedNotificationCleanup } from '../../src/data/maintenance/owned-notifications';
import { makeBackupPayload } from '../../src/data/backup/container';
import columns from '../../src/data/backup/columns.json';
import { BACKUP_PREFERENCE_KEYS } from '../../src/data/backup/preference-keys';
import type { ReadSession, SqliteDriver } from '../../src/data/sqlite/database';

test('isolated owner rejects financial, reminder, preference and backup writers while maintenance is held', async () => {
  const gate = createIsolatedMaintenanceAdmission();
  const financial = gate.capability(), reminder = gate.capability(), preference = gate.capability(), backup = gate.capability();
  gate.claimExclusive();
  for (const writer of [financial, reminder, preference, backup]) {
    await assert.rejects(writer.run(async check => { check(); }));
  }
  assert.equal(gate.isCurrent(), true);
  gate.releaseVerified();
  assert.equal(gate.isCurrent(), false);
  await financial.run(async check => check());
});

test('active financial callback blocks exclusive claim and drains before admission', async () => {
  const gate = createIsolatedMaintenanceAdmission();
  let entered!: () => void, leave!: () => void;
  const ready = new Promise<void>(resolve => { entered = resolve; });
  const wait = new Promise<void>(resolve => { leave = resolve; });
  const running = gate.capability().run(async check => { entered(); await wait; check(); });
  await ready;
  assert.equal(gate.active(), 1);
  assert.throws(() => gate.claimExclusive());
  leave(); await running;
  gate.claimExclusive();
  assert.equal(gate.isCurrent(), true);
});

test('retained editor and callback capabilities fail after generation replacement', async () => {
  const gate = createIsolatedMaintenanceAdmission();
  const editor = gate.capability(), callback = gate.capability(), operation = 'a'.repeat(32);
  gate.claimExclusive();
  assert.equal(gate.replaceGeneration(operation), 1);
  assert.equal(gate.replaceGeneration(operation), 1);
  assert.throws(() => gate.replaceGeneration('b'.repeat(32)));
  gate.releaseVerified();
  await assert.rejects(editor.run(async check => check()));
  await assert.rejects(callback.run(async check => check()));
  await gate.capability().run(async check => check());
});

test('async callback checks current generation at mutation boundary', async () => {
  const gate = createIsolatedMaintenanceAdmission();
  const stale = gate.capability();
  let entered!: () => void, leave!: () => void;
  const ready = new Promise<void>(resolve => { entered = resolve; });
  const wait = new Promise<void>(resolve => { leave = resolve; });
  let mutations = 0;
  const pending = stale.run(async check => {
    entered(); await wait; check(); mutations++;
  });
  await ready;
  assert.throws(() => gate.claimExclusive());
  leave(); await pending;
  gate.claimExclusive();
  gate.replaceGeneration('c'.repeat(32));
  gate.releaseVerified();
  await assert.rejects(stale.run(async check => { check(); mutations++; }));
  assert.equal(mutations, 1);
});

test('duplicate maintenance claim cannot create an ordinary writer capability', async () => {
  const gate = createIsolatedMaintenanceAdmission();
  gate.claimExclusive();
  gate.claimExclusive();
  await assert.rejects(gate.capability().run(async check => check()));
  assert.equal(gate.isCurrent(), true);
});

for (const responseLost of [false, true]) test('coordinator and Stage B SQLite receipt recover with one mutation, responseLost=' + responseLost,
  () => fixture(async path => {
    await seedSix(path);
    await migrateDisposableV11ToV12({ kind: 'disposable-synthetic', maintenance: 'idle', driver: driver(path) });
    const source = 'b'.repeat(64), gate = createIsolatedMaintenanceAdmission();
    const setup = driver(path);
    try { await setup.run("UPDATE accounts SET name=? WHERE id='cash'", [source]); } finally { await setup.close(); }
    const target = makeBackupPayload({ schemaVersion: 11, schema: paymentReminderBackupSchema(),
      accountCount: 0, databaseBytes: 0,
      tables: Object.entries(columns).map(([name, fields]) => ({ name, columns: fields, rows: [] })) },
    BACKUP_PREFERENCE_KEYS.map(key => [key, null]), '2026-12-13T00:00:00.000Z');
    const targetDigest = financialDigest(target);
    const values = new Map<string, string>([['backup', 'preserve']]);
    const store = createMaintenanceIntentStore({
      async getItem(key) { return values.get(key) ?? null; },
      async setItem(key, value) { values.set(key, value); },
    }, 'isolated-stage-c');
    let owned = [{ id: 'owned-reminder', scope: 'isolated-stage-c', owner: 'tk-money-payment-reminder-v1' as const }];
    const foreign = ['foreign-notification'], cancellations: string[] = [];
    const notifications = createOwnedNotificationCleanup('isolated-stage-c', {
      async inventory() { return { status: 'verified' as const, scope: 'isolated-stage-c', owned: [...owned] }; },
      async cancel(id) { cancellations.push(id); owned = owned.filter(n => n.id !== id); },
    });
    const observedName = async (session: ReadSession) =>
      (await session.first<{ name: string }>("SELECT name FROM accounts WHERE id='cash'", []))?.name;
    let mutations = 0, released = 0, lost = false;
    let adapter!: ReturnType<typeof createIsolatedV12ReceiptAdapter>;
    function bind(connection: SqliteDriver) {
      adapter = createIsolatedV12ReceiptAdapter({
        driver: connection, isCurrent: gate.isCurrent,
        async observe(session) { return { databaseId: 'stage-c-fixture', generation: 3,
          sourceDigest: await observedName(session) ?? '' }; },
        async mutate(session, intent) {
          mutations++;
          assert.equal((await session.run("UPDATE accounts SET name=? WHERE id='cash'", [intent.targetDigest])).changes, 1);
        },
        async verifyPost(session, intent) { return await observedName(session) === intent.targetDigest; },
      });
    }
    const identity = { databaseId: 'stage-c-fixture', generation: 3, sourceDigest: source };
    const base = driver(path);
    bind({ ...base, async exec(sql) {
      await base.exec(sql);
      if (sql === 'COMMIT' && lost) { lost = false; throw Error('commit response lost'); }
    } });
    await adapter.initialize();
    lost = responseLost;
    const ports: MaintenancePorts = {
      scope: 'isolated-stage-c', prerequisites: async () => [],
      claimExclusive: async () => gate.claimExclusive(), isCurrent: gate.isCurrent,
      async releaseVerified() { gate.releaseVerified(); released++; },
      loadIntent: store.loadIntent, saveIntent: store.saveIntent,
      async currentDigest() {
        const connection = driver(path);
        try { return await observedName(connection) ?? ''; } finally { await connection.close(); }
      },
      async cleanupNotifications() { return notifications.cleanup(); },
      async receipt() {
        const intent = await store.loadIntent();
        if (!intent) return { status: 'unknown' };
        const connection = driver(path);
        let stored: unknown;
        try { stored = await connection.first('SELECT * FROM reset_operation_receipts WHERE operationId=?', [intent.id]); }
        finally { await connection.close(); }
        if (!stored) return { status: 'missing' };
        return await adapter.reconcile(intent, identity) === 'committed'
          ? { status: 'committed', operationId: intent.id, targetDigest: intent.targetDigest } : { status: 'unknown' };
      },
      async applyOnce(intent) {
        const result = await adapter.run(intent, identity);
        if (result !== 'committed') throw Error('Atomic outcome uncertain');
      },
      async applyPreferences(preferences) { assert.deepEqual(preferences, target.preferences); },
      async reconcileNotifications() { return notifications.verifyClean(); },
      async replaceAndVerifyGeneration(id) { gate.replaceGeneration(id); },
      async verifyComplete(intent) {
        assert.equal(intent.targetDigest, targetDigest);
        assert.equal(await ports.currentDigest(), targetDigest);
        assert.equal(await notifications.verifyClean(), 'verified');
        assert.deepEqual(foreign, ['foreign-notification']);
      },
    };
    const request = { id: 'a'.repeat(32), kind: 'reset-financial' as const, typed: 'RESET',
      createdAt: target.createdAt, artifactId: null };
    const stale = gate.capability();
    const first = await createMaintenanceCoordinator(ports).start(request, target);
    assert.equal(first, !responseLost);
    if (responseLost) {
      assert.equal(released, 0);
      assert.equal((await store.loadIntent())?.databaseAttempted, true);
      await adapter.close();
      bind(driver(path));
      assert.equal(await createMaintenanceCoordinator(ports).resume(target), true);
    }
    assert.equal(mutations, 1);
    assert.equal(released, 1);
    assert.equal(gate.generation(), 1);
    assert.deepEqual(cancellations, ['owned-reminder']);
    assert.deepEqual(foreign, ['foreign-notification']);
    assert.equal(values.get('backup'), 'preserve');
    await assert.rejects(stale.run(async check => check()));
    await adapter.close();
  }));
