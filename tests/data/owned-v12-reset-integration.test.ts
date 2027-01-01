import assert from 'node:assert/strict';
import test from 'node:test';
import { createSharedV12ReminderOwner } from '../../src/data/accounts/shared-v11-reminder-owner';
import { createIsolatedOwnerBoundContentsReset, createIsolatedOwnerBoundCompleteReset } from '../../src/data/maintenance/contents-reset';
import { createIsolatedMaintenanceAdmission } from '../../src/data/maintenance/isolated-admission';
import { createMaintenanceIntentStore } from '../../src/data/maintenance/intent-store';
import { createResetHold } from '../../src/data/maintenance/reset-hold';
import { resetPreferencePolicy } from '../../src/data/maintenance/preference-policy';
import { defaultAutomaticSettings } from '../../src/data/automatic-backup/policy';
import { BACKUP_PREFERENCE_KEYS } from '../../src/data/backup/preference-keys';
import { defaultCurrencyPreferences } from '../../src/shared/currency/currency-preference';
import { driver, fixture, seedSix, schema, wallet } from '../fixtures/data-backup-financial';

const at = '2026-12-13T00:00:00.000Z';
const preferences = BACKUP_PREFERENCE_KEYS.map((key, index) =>
  [key, index === 0 ? JSON.stringify(defaultCurrencyPreferences()) : null] as const);

test('synthetic Contents Reset coordinator uses the claimed V12 financial owner queue', () =>
  fixture(async path => {
    await seedSix(path);
    const owner = createSharedV12ReminderOwner(async () => driver(path));
    await owner.initialize();
    const session = await owner.claimMaintenance();
    const admission = createIsolatedMaintenanceAdmission();
    const saved = new Map<string, string>();
    const intentStore = createMaintenanceIntentStore({
      async getItem(key) { return saved.get(key) ?? null; },
      async setItem(key, value) { saved.set(key, value); },
    }, 'owned-v12-fixture');
    const binding = { operationId: 'e'.repeat(32), kind: 'reset-financial' as const,
      uiSession: 'synthetic-ui', databaseId: 'synthetic-owned-reset', generation: 5 };
    const targetPath = path + '.target';
    let released = 0;
    let engine: Awaited<ReturnType<typeof createIsolatedOwnerBoundContentsReset>> | undefined;
    try {
    engine = await createIsolatedOwnerBoundContentsReset({
      owner: session,
      scratch: async () => driver(':memory:'),
      targetScratch: async () => driver(targetPath),
      readPreferences: async () => preferences.map(([key, value]) => [key, value] as const),
      identity: { databaseId: binding.databaseId, generation: binding.generation },
      at, holdBinding: () => binding,
      ports: {
        scope: 'owned-v12-fixture',
        prerequisites: async () => [],
        async claimExclusive() { admission.claimExclusive(); },
        isCurrent: admission.isCurrent,
        async releaseVerified() { admission.releaseVerified(); released++; },
        loadIntent: intentStore.loadIntent, saveIntent: intentStore.saveIntent,
        async cleanupNotifications() { return 'verified-clean' as const; },
        async reconcileNotifications() { return 'verified' as const; },
        async replaceAndVerifyGeneration(id: string) { admission.replaceGeneration(id); },
      },
    });
      let now = 0, tick: (() => void) | undefined, token: unknown;
      const hold = createResetHold({
        now: () => now, binding: () => binding, active: () => true, soft() {},
        schedule(callback) { tick = callback; return () => { tick = undefined; }; },
        confirmed(value) { token = value; },
      });
      hold.arm(); hold.press(1);
      for (let i = 0; i < 313; i++) { now += i === 312 ? 8 : 16; tick?.(); }
      assert.equal(await engine.start({ id: binding.operationId, hold: token }), true);
      assert.equal(released, 1);
      assert.equal((await intentStore.loadIntent())?.phase, 'complete');
      assert.equal(engine.target.database.accountCount, 1);
      await assert.rejects(owner.stage(wallet('blocked-after-reset')));
    } finally { await engine?.close(); await owner.close(); }
    const connection = driver(path);
    try {
      assert.equal(schema(path).version, 12);
      assert.equal((await connection.all('SELECT * FROM accounts', [])).length, 1);
      assert.equal((await connection.all('SELECT * FROM reset_operation_receipts', [])).length, 1);
    } finally { await connection.close(); }
  }));

test('synthetic Complete Reset coordinator uses claimed V12 owner and scoped lifecycle ports', () =>
  fixture(async path => {
    await seedSix(path);
    const owner = createSharedV12ReminderOwner(async () => driver(path));
    await owner.initialize();
    const session = await owner.claimMaintenance();
    const admission = createIsolatedMaintenanceAdmission();
    const saved = new Map<string, string>();
    const intentStore = createMaintenanceIntentStore({
      async getItem(key) { return saved.get(key) ?? null; },
      async setItem(key, value) { saved.set(key, value); },
    }, 'owned-v12-complete-fixture');
    const values = new Map<string, string | null>(preferences);
    const readPreferences = async () => BACKUP_PREFERENCE_KEYS.map(key => [key, values.get(key) ?? null] as const);
    const expected = resetPreferencePolicy('reset-app', preferences);
    const binding = { operationId: 'f'.repeat(32), kind: 'reset-app' as const,
      uiSession: 'synthetic-complete-ui', databaseId: 'synthetic-owned-complete', generation: 6 };
    const targetPath = path + '.complete-target';
    let automatic = { ...defaultAutomaticSettings(), schedule: 'monthly' as const };
    let connected = true, released = 0, stopped = 0;
    let engine: Awaited<ReturnType<typeof createIsolatedOwnerBoundCompleteReset>> | undefined;
    try {
      engine = await createIsolatedOwnerBoundCompleteReset({
        owner: session, scratch: async () => driver(':memory:'),
        targetScratch: async () => driver(targetPath),
        readPreferences, identity: { databaseId: binding.databaseId, generation: binding.generation },
        at, holdBinding: () => binding,
        complete: {
          preferences: {
            read: readPreferences,
            async set(key, value) { values.set(key, value); },
            async remove(key) { values.delete(key); },
          },
          async recoveryVerified() { return true; },
          async readAutomatic() { return automatic; },
          async writeAutomatic(value) { automatic = value as typeof automatic; },
          async stopBackground() { stopped++; },
          async connectionState() { return connected ? 'connected' as const : 'disconnected' as const; },
          async disconnectLocal() { connected = false; },
        },
        ports: {
          scope: 'owned-v12-complete-fixture', prerequisites: async () => [],
          async claimExclusive() { admission.claimExclusive(); },
          isCurrent: admission.isCurrent,
          async releaseVerified() { admission.releaseVerified(); released++; },
          loadIntent: intentStore.loadIntent, saveIntent: intentStore.saveIntent,
          async cleanupNotifications() { return 'verified-clean' as const; },
          async reconcileNotifications() { return 'verified' as const; },
          async replaceAndVerifyGeneration(id: string) { admission.replaceGeneration(id); },
        },
      });
      let now = 0, tick: (() => void) | undefined, token: unknown;
      const hold = createResetHold({
        now: () => now, binding: () => binding, active: () => true, soft() {},
        schedule(callback) { tick = callback; return () => { tick = undefined; }; },
        confirmed(value) { token = value; },
      });
      hold.arm(); hold.press(1);
      for (let i = 0; i < 313; i++) { now += i === 312 ? 8 : 16; tick?.(); }
      assert.equal(await engine.start({ id: binding.operationId, hold: token }), true);
      assert.equal(released, 1);
      assert.equal(stopped, 1);
      assert.equal(connected, false);
      assert.deepEqual(await readPreferences(), expected);
      assert.deepEqual(automatic, defaultAutomaticSettings());
      assert.equal((await intentStore.loadIntent())?.phase, 'complete');
    } finally { await engine?.close(); await owner.close(); }
    const connection = driver(path);
    try {
      assert.equal(schema(path).version, 12);
      assert.equal((await connection.all('SELECT * FROM accounts', [])).length, 1);
      assert.equal((await connection.all('SELECT * FROM reset_operation_receipts', [])).length, 1);
    } finally { await connection.close(); }
  }));
