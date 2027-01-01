import assert from 'node:assert/strict';
import test from 'node:test';
import { createSharedV12ReminderOwner, createSharedV13ReminderOwner } from '../../src/data/accounts/shared-v11-reminder-owner';
import { migrateOwnedV12Identity, readV13Identity, advanceV13Generation } from '../../src/data/sqlite/maintenance-identity-v13';
import { createIsolatedOwnerBoundContentsReset, createIsolatedOwnerBoundCompleteReset } from '../../src/data/maintenance/contents-reset';
import { createIsolatedMaintenanceAdmission } from '../../src/data/maintenance/isolated-admission';
import { createMaintenanceIntentStore } from '../../src/data/maintenance/intent-store';
import type { MaintenanceIntent } from '../../src/data/maintenance/coordinator';
import { maintenanceReceipt } from '../../src/data/maintenance/atomic-receipt';
import { createResetHold } from '../../src/data/maintenance/reset-hold';
import { BACKUP_PREFERENCE_KEYS } from '../../src/data/backup/preference-keys';
import { resetPreferencePolicy } from '../../src/data/maintenance/preference-policy';
import { defaultAutomaticSettings } from '../../src/data/automatic-backup/policy';
import { defaultCurrencyPreferences } from '../../src/shared/currency/currency-preference';
import { createFreshEnrollment } from '../../src/platform/accounts/native-installation-identity';
import { createV11DevelopmentAccountComposition } from '../../src/platform/accounts/isolated-account-upgrade-orchestrator';
import { getIntegratedAccountStatus } from '../../src/features/accounts/account-recovery-presentation';
import { bank, cash, driver, fixture, seedSix, schema } from '../fixtures/data-backup-financial';

test('claimed V13 Contents Reset retains identity, records one receipt and advances generation', () =>
  fixture(async path => {
    const marker = new Map<string, string>();
    let randomCalls = 0;
    const enrollment = createFreshEnrollment({ read: async key => marker.get(key) ?? null,
      async write(key, value) { marker.set(key, value); },
      async random(size) { randomCalls++; return new Uint8Array(size).fill(randomCalls === 1 ? 0xaa : 0xbb); } });
    const scheduler = () => ({ async reconcile(accountId: string) {
      return { status: 'retry-required' as const, accountId, reason: 'observation' as const, scheduled: 0, cancelled: 0 };
    }, async requestPermission() { return { status: 'retry-required' as const }; } });
    let snapshotQueries = 0;
    const selected = (abandon?: (intent: MaintenanceIntent) => Promise<void>) => createV11DevelopmentAccountComposition(async () => {
      const db = driver(path);
      return { ...db, first: (sql, args) => {
        if (sql.startsWith('SELECT COUNT(*) n, COALESCE(SUM(')) {
          snapshotQueries++;
          throw new Error('Synthetic database exceeds local backup limit');
        }
        return db.first(sql, args);
      } };
    }, work => work('INR'),
      scheduler, () => new Date('2026-12-01T00:00:00.000Z'), async () => enrollment,
      async () => intentStore.loadIntent(), abandon);
    const initial = createV11DevelopmentAccountComposition(async () => driver(path), work => work('INR'),
      scheduler, () => new Date('2026-12-01T00:00:00.000Z'), async () => enrollment, async () => null);
    try { assert.equal(await initial.initialize(), true); } finally { await initial.close(); }
    const identity = (await enrollment.readMarker())!;
    assert.equal(schema(path).version, 13);
    const owner = createSharedV13ReminderOwner(async () => driver(path), identity);
    await owner.initialize();
    const claim = await owner.claimMaintenance();
    const admission = createIsolatedMaintenanceAdmission();
    const prefs = BACKUP_PREFERENCE_KEYS.map((key, i) =>
      [key, i === 0 ? JSON.stringify(defaultCurrencyPreferences()) : null] as const);
    const saved = new Map<string, string>();
    const intentStore = createMaintenanceIntentStore({
      async getItem(key) { return saved.get(key) ?? null; },
      async setItem(key, value) { saved.set(key, value); },
    }, identity.databaseId);
    const binding = { operationId: 'c'.repeat(32), kind: 'reset-financial' as const,
      uiSession: 'synthetic-v13-ui', databaseId: identity.databaseId, generation: 0 };
    let engine: Awaited<ReturnType<typeof createIsolatedOwnerBoundContentsReset>> | undefined;
    try {
      engine = await createIsolatedOwnerBoundContentsReset({
        owner: claim, scratch: async () => driver(':memory:'), targetScratch: async () => driver(path + '.target'),
        readPreferences: async () => prefs.map(([key, value]) => [key, value] as const),
        identity: { databaseId: identity.databaseId, generation: 0 }, at: '2026-12-13T00:00:00.000Z',
        holdBinding: () => binding,
        ports: {
          scope: identity.databaseId, prerequisites: async () => [],
          async claimExclusive() { admission.claimExclusive(); },
          isCurrent: admission.isCurrent,
          async releaseVerified() { admission.releaseVerified(); },
          loadIntent: intentStore.loadIntent, saveIntent: intentStore.saveIntent,
          async cleanupNotifications() { return 'verified-clean' as const; },
          async reconcileNotifications() { return 'verified' as const; },
          async replaceAndVerifyGeneration(id) {
            const intent = await intentStore.loadIntent();
            assert.equal(intent?.id, id);
            const receipt = maintenanceReceipt(intent!, { databaseId: identity.databaseId, generation: 0,
              sourceDigest: intent!.sourceDigest });
            const updated = await claim.write(session => advanceV13Generation(session,
              { ...identity, generation: 0, lastOperationId: null }, receipt));
            assert.equal(updated.generation, 1);
          },
        },
      });
      let now = 0, tick: (() => void) | undefined, token: unknown;
      const hold = createResetHold({ now: () => now, binding: () => binding, active: () => true, soft() {},
        schedule(callback) { tick = callback; return () => { tick = undefined; }; },
        confirmed(value) { token = value; } });
      hold.arm(); hold.press(1);
      for (let i = 0; i < 313; i++) { now += i === 312 ? 8 : 16; tick?.(); }
      assert.equal(await engine.start({ id: binding.operationId, hold: token }), true);
      assert.equal((await intentStore.loadIntent())?.phase, 'complete');
      assert.equal(engine.target.database.accountCount, 1);
      assert.equal(engine.target.database.schemaVersion, 11);
    } finally { await engine?.close(); await owner.close(); }
    const recovering = selected();
    try {
      const [firstStart, duplicateStart] = await Promise.all([recovering.initialize(), recovering.initialize()]);
      assert.equal(firstStart, true);
      assert.equal(duplicateStart, false);
      const state = recovering.getSnapshot();
      assert.equal(state.status, 'runtime');
      assert.equal(getIntegratedAccountStatus(state).entryAllowed, true);
      assert.equal((await recovering.inspectMaintenanceIdentity())?.generation, 1);
      assert.equal(await recovering.inspectMaintenanceRecovery(state), null);
    } finally { await recovering.close(); }
    const originalIntent = (await intentStore.loadIntent())!;
    const bankCreate = bank();
    for (const phase of ['prepared', 'committed'] as const) {
      const ordinary = createSharedV13ReminderOwner(async () => driver(path), identity, originalIntent);
      const createCash = cash();
      const command = { ...createCash, accountId: 'cash-' + phase, operationKey: 'create:cash-' + phase,
        opening: { ...createCash.opening!, eventId: 'event:cash-' + phase, entryId: 'entry:cash-' + phase,
          operationKey: 'opening:cash-' + phase } };
      try {
        await ordinary.initialize();
        await ordinary.admitCompletedMaintenance();
        assert.equal((await ordinary.stage(command)).status, 'prepared');
        if (phase === 'committed') assert.equal((await ordinary.commit(command)).status, 'committed');
      } finally { await ordinary.close(); }
      const afterCash = selected();
      try {
        assert.equal(await afterCash.initialize(), true);
        const state = afterCash.getSnapshot();
        if (state.status !== 'runtime') assert.fail('Cash recovery runtime unavailable');
        assert.equal(state.value.recovery?.status, phase);
        if (phase === 'prepared') assert.equal(await state.runtime.recover('resume', state.value.recovery!), true);
        assert.equal(await state.runtime.recover('acknowledge', state.runtime.getSnapshot().recovery!), true);
        assert.equal(state.runtime.getSnapshot().rows?.some(row => row.account.id === command.accountId), true);
      } finally { await afterCash.close(); }

      const bankOwner = createSharedV13ReminderOwner(async () => driver(path), identity, originalIntent);
      const rename = { kind: 'bank.rename' as const, accountId: bankCreate.accountId, expectedRevision: phase === 'prepared' ? 0 : 1,
        operationKey: 'rename:' + phase, name: 'Bank ' + phase };
      try {
        await bankOwner.initialize();
        await bankOwner.admitCompletedMaintenance();
        if (phase === 'prepared') {
          assert.equal((await bankOwner.stage(bankCreate)).status, 'prepared');
          assert.equal((await bankOwner.commit(bankCreate)).status, 'committed');
          await bankOwner.list(); await bankOwner.acknowledge(bankCreate);
        }
        assert.equal((await bankOwner.bankLifecycle.stage(rename)).status, 'prepared');
        if (phase === 'committed') assert.equal((await bankOwner.bankLifecycle.commit(rename)).status, 'committed');
      } finally { await bankOwner.close(); }
      const afterBank = selected();
      try {
        assert.equal(await afterBank.initialize(), true);
        const state = afterBank.getSnapshot();
        if (state.status !== 'runtime') assert.fail('Bank recovery runtime unavailable');
        assert.equal(state.value.bankRecovery?.status, phase);
        if (phase === 'prepared') assert.equal(await state.runtime.recoverBank('resume', state.value.bankRecovery!), true);
        assert.equal(await state.runtime.recoverBank('acknowledge', state.runtime.getSnapshot().bankRecovery!), true);
        assert.equal(state.runtime.getSnapshot().rows?.some(row => row.account.name === rename.name), true);
      } finally { await afterBank.close(); }
    }
    assert.equal(snapshotQueries, 0);
    const repeat = { ...originalIntent, id: 'b'.repeat(32), phase: 'database' as const, databaseAttempted: false };
    await intentStore.saveIntent(repeat, originalIntent);
    const abandoned = selected(async pending => {
      assert.deepEqual(pending, repeat);
      await intentStore.saveIntent({ ...pending, phase: 'abandoned' }, pending);
    });
    try {
      assert.equal(await abandoned.initialize(), true);
      assert.equal((await abandoned.inspectMaintenanceIdentity())?.lastOperationId, originalIntent.id);
    } finally { await abandoned.close(); }
    const abandonedRecord = (await intentStore.loadIntent())!;
    assert.equal(abandonedRecord.phase, 'abandoned');
    await intentStore.saveIntent(originalIntent, abandonedRecord);
    const inconsistentPhase = { ...originalIntent, phase: 'database' as const };
    await intentStore.saveIntent(inconsistentPhase, originalIntent);
    const stalePhase = selected();
    try { assert.equal(await stalePhase.initialize(), false); }
    finally { await stalePhase.close(); }
    await intentStore.saveIntent({ ...inconsistentPhase, targetDigest: '0'.repeat(64) }, inconsistentPhase);
    const conflicting = selected();
    try {
      assert.equal(await conflicting.initialize(), false);
      assert.notEqual(conflicting.getSnapshot().status, 'runtime');
    } finally { await conflicting.close(); }
    const connection = driver(path);
    try {
      assert.equal(schema(path).version, 13);
      const actual = await readV13Identity(connection);
      assert.deepEqual(actual, { ...identity, generation: 1, lastOperationId: binding.operationId });
      assert.equal((await connection.all('SELECT * FROM accounts', [])).length, 4);
      const receipts = await connection.all<{ operationId: string; generation: number }>('SELECT operationId,generation FROM reset_operation_receipts', []);
      assert.deepEqual(receipts.map(row => ({ ...row })), [{ operationId: binding.operationId, generation: 0 }]);
    } finally { await connection.close(); }
  }, false));

test('claimed V13 Complete Reset keeps identity and receipt while verifying scoped lifecycle', () =>
  fixture(async path => {
    await seedSix(path);
    const prior = createSharedV12ReminderOwner(async () => driver(path));
    try { await prior.initialize(); } finally { await prior.close(); }
    const identity = { installationId: 'd'.repeat(32), databaseId: 'e'.repeat(32) };
    await migrateOwnedV12Identity(driver(path), identity);
    const owner = createSharedV13ReminderOwner(async () => driver(path), identity);
    await owner.initialize();
    const claim = await owner.claimMaintenance();
    const admission = createIsolatedMaintenanceAdmission();
    const prefs = BACKUP_PREFERENCE_KEYS.map((key, i) =>
      [key, i === 0 ? JSON.stringify(defaultCurrencyPreferences()) : null] as const);
    const values = new Map<string, string | null>(prefs);
    const readPreferences = async () => BACKUP_PREFERENCE_KEYS.map(key => [key, values.get(key) ?? null] as const);
    const saved = new Map<string, string>();
    const intentStore = createMaintenanceIntentStore({
      async getItem(key) { return saved.get(key) ?? null; },
      async setItem(key, value) { saved.set(key, value); },
    }, identity.databaseId);
    const binding = { operationId: 'f'.repeat(32), kind: 'reset-app' as const,
      uiSession: 'synthetic-v13-complete', databaseId: identity.databaseId, generation: 0 };
    let connected = true, automatic = { ...defaultAutomaticSettings(), schedule: 'monthly' as const };
    let engine: Awaited<ReturnType<typeof createIsolatedOwnerBoundCompleteReset>> | undefined;
    try {
      engine = await createIsolatedOwnerBoundCompleteReset({
        owner: claim, scratch: async () => driver(':memory:'), targetScratch: async () => driver(path + '.complete-target'),
        readPreferences, identity: { databaseId: identity.databaseId, generation: 0 },
        at: '2026-12-13T00:00:00.000Z', holdBinding: () => binding,
        complete: {
          preferences: { read: readPreferences,
            async set(key, value) { values.set(key, value); },
            async remove(key) { values.delete(key); } },
          async recoveryVerified() { return true; },
          async readAutomatic() { return automatic; },
          async writeAutomatic(value) { automatic = value as typeof automatic; },
          async stopBackground() {},
          async connectionState() { return connected ? 'connected' as const : 'disconnected' as const; },
          async disconnectLocal() { connected = false; },
        },
        ports: {
          scope: identity.databaseId, prerequisites: async () => [],
          async claimExclusive() { admission.claimExclusive(); }, isCurrent: admission.isCurrent,
          async releaseVerified() { admission.releaseVerified(); },
          loadIntent: intentStore.loadIntent, saveIntent: intentStore.saveIntent,
          async cleanupNotifications() { return 'verified-clean' as const; },
          async reconcileNotifications() { return 'verified' as const; },
          async replaceAndVerifyGeneration(id) {
            const intent = await intentStore.loadIntent(); assert.equal(intent?.id, id);
            const receipt = maintenanceReceipt(intent!, { databaseId: identity.databaseId, generation: 0,
              sourceDigest: intent!.sourceDigest });
            await claim.write(session => advanceV13Generation(session,
              { ...identity, generation: 0, lastOperationId: null }, receipt));
          },
        },
      });
      let now = 0, tick: (() => void) | undefined, token: unknown;
      const hold = createResetHold({ now: () => now, binding: () => binding, active: () => true, soft() {},
        schedule(callback) { tick = callback; return () => { tick = undefined; }; },
        confirmed(value) { token = value; } });
      hold.arm(); hold.press(1);
      for (let i = 0; i < 313; i++) { now += i === 312 ? 8 : 16; tick?.(); }
      assert.equal(await engine.start({ id: binding.operationId, hold: token }), true);
      assert.deepEqual(await readPreferences(), resetPreferencePolicy('reset-app', prefs));
      assert.deepEqual(automatic, defaultAutomaticSettings());
      assert.equal(connected, false);
      assert.equal(engine.target.database.schemaVersion, 11);
    } finally { await engine?.close(); await owner.close(); }
    const connection = driver(path);
    try {
      assert.equal(schema(path).version, 13);
      assert.deepEqual(await readV13Identity(connection),
        { ...identity, generation: 1, lastOperationId: binding.operationId });
      assert.equal((await connection.all('SELECT * FROM accounts', [])).length, 1);
      assert.equal((await connection.all('SELECT * FROM reset_operation_receipts', [])).length, 1);
    } finally { await connection.close(); }
  }));

test('selected startup quarantines a committed unadvanced V13 receipt without another mutation', () =>
  fixture(async path => {
    const marker = new Map<string, string>();
    let random = 0;
    const enrollment = createFreshEnrollment({ read: async key => marker.get(key) ?? null,
      async write(key, value) { marker.set(key, value); },
      async random(size) { return new Uint8Array(size).fill(++random); } });
    const scheduler = () => ({ async reconcile(accountId: string) {
      return { status: 'retry-required' as const, accountId, reason: 'observation' as const, scheduled: 0, cancelled: 0 };
    }, async requestPermission() { return { status: 'retry-required' as const }; } });
    const composition = (pending: () => Promise<MaintenanceIntent | null>) =>
      createV11DevelopmentAccountComposition(async () => driver(path), work => work('INR'), scheduler,
        () => new Date('2026-12-01T00:00:00.000Z'), async () => enrollment, async () => pending());
    const initial = createV11DevelopmentAccountComposition(async () => driver(path), work => work('INR'), scheduler,
      () => new Date('2026-12-01T00:00:00.000Z'), async () => enrollment, async () => null);
    try { assert.equal(await initial.initialize(), true); } finally { await initial.close(); }
    const identity = (await enrollment.readMarker())!;
    const owner = createSharedV13ReminderOwner(async () => driver(path), identity);
    await owner.initialize();
    const claim = await owner.claimMaintenance();
    const admission = createIsolatedMaintenanceAdmission();
    const prefs = BACKUP_PREFERENCE_KEYS.map((key, i) =>
      [key, i === 0 ? JSON.stringify(defaultCurrencyPreferences()) : null] as const);
    const saved = new Map<string, string>();
    const intentStore = createMaintenanceIntentStore({
      async getItem(key) { return saved.get(key) ?? null; },
      async setItem(key, value) { saved.set(key, value); },
    }, identity.databaseId);
    const binding = { operationId: '9'.repeat(32), kind: 'reset-financial' as const,
      uiSession: 'interrupted-v13-ui', databaseId: identity.databaseId, generation: 0 };
    let engine: Awaited<ReturnType<typeof createIsolatedOwnerBoundContentsReset>> | undefined;
    try {
      engine = await createIsolatedOwnerBoundContentsReset({
        owner: claim, scratch: async () => driver(':memory:'), targetScratch: async () => driver(path + '.interrupted-target'),
        readPreferences: async () => prefs.map(([key, value]) => [key, value] as const),
        identity: { databaseId: identity.databaseId, generation: 0 },
        at: '2026-12-13T00:00:00.000Z', holdBinding: () => binding,
        ports: {
          scope: identity.databaseId, prerequisites: async () => [],
          async claimExclusive() { admission.claimExclusive(); }, isCurrent: admission.isCurrent,
          async releaseVerified() { throw new Error('Unverified release'); },
          loadIntent: intentStore.loadIntent, saveIntent: intentStore.saveIntent,
          async cleanupNotifications() { return 'verified-clean' as const; },
          async reconcileNotifications() { throw new Error('Synthetic interruption after financial commit'); },
          async replaceAndVerifyGeneration() { throw new Error('Generation must not advance'); },
        },
      });
      let now = 0, tick: (() => void) | undefined, token: unknown;
      const hold = createResetHold({ now: () => now, binding: () => binding, active: () => true, soft() {},
        schedule(callback) { tick = callback; return () => { tick = undefined; }; },
        confirmed(value) { token = value; } });
      hold.arm(); hold.press(1);
      for (let i = 0; i < 313; i++) { now += i === 312 ? 8 : 16; tick?.(); }
      assert.equal(await engine.start({ id: binding.operationId, hold: token }), false);
      assert.equal((await intentStore.loadIntent())?.phase, 'reconcile');
    } finally { await engine?.close(); await owner.close(); }
    const before = driver(path);
    let receiptCount: number;
    try { receiptCount = (await before.all('SELECT * FROM reset_operation_receipts', [])).length; }
    finally { await before.close(); }
    assert.equal(receiptCount, 1);
    const selected = composition(intentStore.loadIntent);
    try {
      assert.equal(await selected.initialize(), true);
      const state = selected.getSnapshot();
      assert.equal(state.status, 'maintenance-recovery');
      if (state.status !== 'maintenance-recovery') throw new Error('Recovery admission unavailable');
      assert.equal(state.advanced, false);
      assert.equal(state.phase, 'reconcile');
      assert.equal(selected.getReminders(), null);
    } finally { await selected.close(); }
    const after = driver(path);
    try {
      assert.equal((await after.all('SELECT * FROM reset_operation_receipts', [])).length, receiptCount);
      assert.deepEqual(await readV13Identity(after), { ...identity, generation: 0, lastOperationId: null });
    } finally { await after.close(); }
  }, false));
