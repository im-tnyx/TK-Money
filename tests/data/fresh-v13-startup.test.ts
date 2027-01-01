import { createBackupOwnerLifecycle } from '../../src/data/backup/owner-lifecycle';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createV11DevelopmentAccountComposition } from '../../src/platform/accounts/isolated-account-upgrade-orchestrator';
import { createFreshEnrollment } from '../../src/platform/accounts/native-installation-identity';
import { readV13Identity } from '../../src/data/sqlite/maintenance-identity-v13';
import type { MaintenanceIntent } from '../../src/data/maintenance/coordinator';
import { createMaintenanceIntentStore } from '../../src/data/maintenance/intent-store';
import { BACKUP_PREFERENCE_KEYS } from '../../src/data/backup/preference-keys';
import { defaultCurrencyPreferences } from '../../src/shared/currency/currency-preference';
import { driver, fixture, rows, schema, seedSix } from '../fixtures/data-backup-financial';
import { claimSelectedNativeNotificationMaintenance } from '../../src/platform/reminders/native-maintenance-notifications';
import { PAYMENT_REMINDER_CHANNEL, PAYMENT_REMINDER_DATA_KEY, type ExpoReminderApi } from '../../src/platform/reminders/expo-payment-reminder-port';

const scheduler = () => ({ async reconcile(accountId: string) {
  return { status: 'retry-required' as const, accountId, reason: 'observation' as const, scheduled: 0, cancelled: 0 };
}, async requestPermission() { return { status: 'retry-required' as const }; } });

test('selected development composition reaches bound V13 on fresh V0 and reopens without reissue', () =>
  fixture(async path => {
    const values = new Map<string, string>();
    let randomCalls = 0;
    const enrollment = createFreshEnrollment({
      read: async key => values.get(key) ?? null,
      async write(key, value) { values.set(key, value); },
      async random(size) { randomCalls++; return new Uint8Array(size).fill(randomCalls); },
    });
    const composition = () => createV11DevelopmentAccountComposition(
      async () => driver(path), work => work('INR'), scheduler, () => new Date('2026-12-13T00:00:00.000Z'),
      async () => enrollment, async () => null);
    const first = composition();
    try {
      assert.equal(await first.initialize(), true);
      assert.equal(first.getSnapshot().status, 'runtime');
      assert.equal(schema(path).version, 13);
      assert.equal(randomCalls, 2);
    } finally { await first.close(); }
    const before = rows(path);
    const reopened = composition();
    try {
      assert.equal(await reopened.initialize(), true);
      assert.equal(reopened.getSnapshot().status, 'runtime');
      assert.equal(randomCalls, 2);
      assert.deepEqual(rows(path), before);
    } finally { await reopened.close(); }
    const connection = driver(path);
    try {
      const identity = await readV13Identity(connection);
      assert.equal(identity.installationId, '01'.repeat(16));
      assert.equal(identity.databaseId, '02'.repeat(16));
      assert.equal(identity.generation, 0);
    } finally { await connection.close(); }
    values.clear();
    const missing = composition();
    try { assert.equal(await missing.initialize(), false); }
    finally { await missing.close(); }
    assert.equal(schema(path).version, 13);
  }, false));

test('fresh V13 startup quarantines a discovered pending maintenance intent before runtime', () =>
  fixture(async path => {
    const values = new Map<string, string>();
    const enrollment = createFreshEnrollment({
      read: async key => values.get(key) ?? null,
      async write(key, value) { values.set(key, value); },
      async random(size) { return new Uint8Array(size).fill(7); },
    });
    let pending = false;
    const composition = () => createV11DevelopmentAccountComposition(async () => driver(path),
      work => work('INR'), scheduler, () => new Date('2026-12-13T00:00:00.000Z'),
      async () => enrollment, async () => pending ? ({ id: 'pending' } as MaintenanceIntent) : null);
    const first = composition();
    try { assert.equal(await first.initialize(), true); } finally { await first.close(); }
    pending = true;
    const blocked = composition();
    try { assert.equal(await blocked.initialize(), false); assert.equal(blocked.getSnapshot().status, 'blocked'); }
    finally { await blocked.close(); }
    assert.equal(schema(path).version, 13);
  }, false));

test('selected V13 recovery refuses a valid recorded attempt without an atomic receipt', () =>
  fixture(async path => {
    const values = new Map<string, string>();
    const enrollment = createFreshEnrollment({ read: async key => values.get(key) ?? null,
      async write(key, value) { values.set(key, value); },
      async random(size) { return new Uint8Array(size).fill(values.size + 1); } });
    const composition = (pending: MaintenanceIntent | null) => createV11DevelopmentAccountComposition(
      async () => driver(path), work => work('INR'), scheduler,
      () => new Date('2026-12-13T00:00:00.000Z'), async () => enrollment, async () => pending);
    const first = composition(null);
    try { assert.equal(await first.initialize(), true); } finally { await first.close(); }
    const marker = (await enrollment.readMarker())!;
    const pending: MaintenanceIntent = { version: 1, id: 'a'.repeat(32), scope: marker.databaseId,
      kind: 'reset-financial', phase: 'database', createdAt: '2026-12-13T00:00:00.000Z',
      sourceDigest: '1'.repeat(64), targetDigest: '2'.repeat(64), artifactId: null,
      preferences: BACKUP_PREFERENCE_KEYS.map((key, i) =>
        [key, i === 0 ? JSON.stringify(defaultCurrencyPreferences()) : null] as const),
      databaseAttempted: true };
    const blocked = composition(pending);
    try {
      assert.equal(await blocked.initialize(), false);
      assert.notEqual(blocked.getSnapshot().status, 'runtime');
      assert.equal(blocked.getReminders(), null);
    } finally { await blocked.close(); }
    assert.equal(schema(path).version, 13);
    const connection = driver(path);
    try { assert.deepEqual(await connection.all('SELECT * FROM reset_operation_receipts', []), []); }
    finally { await connection.close(); }
  }, false));

test('selected fresh V13 owner binds empty native reminder inventory to claimed database and fences scheduling', () =>
  fixture(async path => {
    const values = new Map<string, string>();
    const enrollment = createFreshEnrollment({ read: async key => values.get(key) ?? null,
      async write(key, value) { values.set(key, value); },
      async random(size) { return new Uint8Array(size).fill(values.size + 1); } });
    const selected = createV11DevelopmentAccountComposition(async () => driver(path), work => work('INR'),
      scheduler, () => new Date('2026-12-13T00:00:00.000Z'), async () => enrollment, async () => null);
    let scheduled: unknown[] = [], cancelled = 0;
    const api = { async getAllScheduledNotificationsAsync() { return scheduled; },
      async cancelScheduledNotificationAsync() { cancelled++; } } as unknown as ExpoReminderApi;
    try {
      assert.equal(await selected.initialize(), true);
      const bound = await claimSelectedNativeNotificationMaintenance(selected, 'android', api);
      assert.equal(bound.identity.databaseId.length, 32);
      assert.deepEqual(await bound.claim.readOwnedCreditCardIds(), []);
      assert.equal(await bound.cleanup.cleanup(), 'verified-clean');
      scheduled = [{ identifier: 'unknown-card-notification',
        content: { data: { [PAYMENT_REMINDER_DATA_KEY]: { owner: 'payment-reminder-v1', accountId: 'unknown-card',
          occurrenceKey: JSON.stringify(['payment-reminder-v1', 'unknown-card', '2027-01-01', 1, 540]),
          triggerAt: '2027-01-01T00:00:00.000Z' } } },
        trigger: { type: 'date', repeats: false, channelId: PAYMENT_REMINDER_CHANNEL,
          delivery: 'bestEffort', value: Date.parse('2027-01-01T00:00:00.000Z') } }];
      assert.equal(await bound.cleanup.cleanup(), 'uncertain');
      assert.equal(cancelled, 0);
      assert.equal(selected.getReminders(), null);
      await assert.rejects(selected.claimMaintenance());
    } finally { assert.equal(await selected.close(), true); }
  }, false));

test('unmarked legacy V11 remains on supported V12 path without silent V13 enrollment', () =>
  fixture(async path => {
    await seedSix(path);
    const enrollment = createFreshEnrollment({ read: async () => null,
      async write() { throw new Error('legacy identity must not be issued'); },
      async random() { throw new Error('legacy random must not run'); } });
    const current = createV11DevelopmentAccountComposition(async () => driver(path), work => work('INR'),
      scheduler, () => new Date('2026-12-13T00:00:00.000Z'), async () => enrollment, async () => null);
    try { assert.equal(await current.initialize(), true); assert.equal(schema(path).version, 12); }
    finally { await current.close(); }
  }));

test('interrupted fresh enrollment marker resumes same IDs on empty database', () =>
  fixture(async path => {
    const values = new Map<string, string>();
    let failed = false;
    const enrollment = createFreshEnrollment({
      read: async key => values.get(key) ?? null,
      async write(key, value) {
        if (!failed && key === 'tkmoney.maintenance.installation.v1') {
          failed = true; throw new Error('synthetic interruption');
        }
        values.set(key, value);
      },
      async random(size) { return new Uint8Array(size).fill(9); },
    });
    const composition = () => createV11DevelopmentAccountComposition(async () => driver(path),
      work => work('INR'), scheduler, () => new Date('2026-12-13T00:00:00.000Z'), async () => enrollment, async () => null);
    const interrupted = composition();
    try { assert.equal(await interrupted.initialize(), false); assert.equal(schema(path).version, 0); }
    finally { await interrupted.close(); }
    const resumed = composition();
    try { assert.equal(await resumed.initialize(), true); assert.equal(schema(path).version, 13); }
    finally { await resumed.close(); }
  }, false));

import { createSelectedContentsReset } from '../../src/platform/accounts/native-v10-account-candidate';
import { createResetTargetScratch } from '../../src/platform/backup/native-data-management';
import { createResetHold } from '../../src/data/maintenance/reset-hold';

for (const mode of ['expo-contents', 'expo-owner-lost', 'expo-recovery', 'success', 'notifications', 'unknown-native', 'interrupted', 'duplicate', 'complete', 'interrupted-complete', 'stale-complete', 'live-sync-failure', 'registration-replaced', 'release-interrupted', 'scratch-failure', 'expired-hold', 'navigation-interrupted', 'before-attempt', 'attempt-response-lost', 'commit-response-lost'] as const) {
  test('selected product Contents Reset lifecycle: ' + mode, () => fixture(async path => {
    const values = new Map<string, string>();
    const enrollment = createFreshEnrollment({ read: async key => values.get(key) ?? null,
      async write(key, value) { values.set(key, value); }, async random(size) { return new Uint8Array(size).fill(values.size + 1); } });
    const scoped = mode.startsWith('expo-');
    const completeMode = mode === 'complete' || mode === 'interrupted-complete' || mode === 'stale-complete' || mode === 'live-sync-failure' || mode === 'registration-replaced' || mode === 'release-interrupted';
    const stored = new Map<string, string>();
    const storage = { getItem: async (key: string) => stored.get(key) ?? null,
      async setItem(key: string, value: string) { stored.set(key, value); } };
    let blockAbandonment = false, lostCommitResponse = false, writtenReceipt = false;
    const compose = () => createV11DevelopmentAccountComposition(async () => driver(path, {
      afterRun(sql) { if (/INSERT INTO reset_operation_receipts/i.test(sql)) writtenReceipt = true; },
      afterExec(sql) {
        if (mode === 'commit-response-lost' && writtenReceipt && sql === 'COMMIT' && !lostCommitResponse) {
          lostCommitResponse = true;
          throw new Error('Synthetic lost response after commit');
        }
      },
    }), work => work('INR'),
      scheduler, () => new Date('2026-12-13T00:00:00.000Z'), async () => enrollment,
      async databaseId => createMaintenanceIntentStore(storage, databaseId).loadIntent(),
      async intent => {
        if (blockAbandonment) throw new Error('Synthetic notification verification unavailable');
        await createMaintenanceIntentStore(storage, intent.scope).saveIntent({ ...intent, phase: 'abandoned' }, intent);
      });
    let selected = compose();
    let prefs = BACKUP_PREFERENCE_KEYS.map((key, i) => [key, i === 0 ? JSON.stringify(defaultCurrencyPreferences()) : null] as const);
    if (scoped || mode === 'complete' || mode === 'interrupted-complete') {
      prefs = prefs.map(([key,value], i) => [key, i === 0 ? JSON.stringify({ ...defaultCurrencyPreferences(), mainCode: 'USD' }) :
        i === 1 ? 'dark' : i === 2 ? 'glass' : i === 3 ? 'blue' : i === 4 ? 'nunito' : i === 5 ? 'off' :
        JSON.stringify({ version: 1, nextId: 2, groups: [{ id: 'custom-1', name: 'Synthetic' }] })] as const);
    }
    const originalPreferences = structuredClone(prefs);
    let checks = 0;
    let staleStatus = false, now = 0, waitForStatus: Promise<void> | undefined;
    let blurRoute: (() => void) | undefined;
    let random = 0, inventoryCalls = 0, prefHeld = false, disposed = 0, interruption = mode === 'expo-recovery' || mode === 'interrupted' || mode === 'interrupted-complete' || mode === 'commit-response-lost';
    const lifecycle = createBackupOwnerLifecycle(storage, async () => ({ provider: staleStatus ? 'UNKNOWN' : 'VERIFIED_ABSENT',
      backupObligations: 'VERIFIED_ABSENT', recoveryObligations: 'VERIFIED_ABSENT', pendingBackup: 'VERIFIED_ABSENT', automaticBackup: 'VERIFIED_ABSENT' }));
    const native = async () => {
      if (mode === 'unknown-native') throw new Error('Synthetic native capability unavailable');
      return { storage, now: () => '2026-12-13T00:00:00.000Z', random: async () => (++random).toString(16).padStart(32, '0'),
        verifyContentsOwner: scoped ? async (identity: { installationId: string; databaseId: string }) => {
          checks++;
          return !(mode === 'expo-owner-lost' && prefHeld) && await enrollment.verify(identity);
        } : undefined,
        async readBackupStatus(identity: { installationId: string; databaseId: string }) {
          assert.equal(scoped, false, 'a scoped operation must never enter dedicated Complete admission');
          if (completeMode) { await waitForStatus; return lifecycle.status(identity); }
          return { provider: mode === 'success' ? 'VERIFIED_PRESENT' as const : 'UNKNOWN' as const,
          backupObligations: 'UNKNOWN' as const, recoveryObligations: 'UNKNOWN' as const,
          pendingBackup: 'UNKNOWN' as const, automaticBackup: 'UNKNOWN' as const }; },
        async inventoryEmpty() { inventoryCalls++; return mode !== 'notifications' && !blockAbandonment; }, readPreferences: async () => prefs,
        async claimPreferences() {
          if (prefHeld) throw new Error('Duplicate preference claim'); prefHeld = true;
          if (mode === 'expired-hold') now += 16_000;
          if (mode === 'navigation-interrupted') blurRoute?.();
          return { read: async () => prefs, set: async (key: string, value: string) => { prefs = prefs.map(([k,v]) => [k, k === key ? value : v] as const); }, remove: async (key: string) => { prefs = prefs.map(([k,v]) => [k, k === key ? null : v] as const); }, isCurrent: () => prefHeld,
            releaseVerified(settle?: () => boolean | void) { prefHeld = false; try { if (settle?.() === false) throw new Error('Synthetic settlement incomplete'); } catch (error) { prefHeld = true; throw error; } } };
        },
        scratch: async () => driver(':memory:'), async targetScratch() {
          if (mode === 'scratch-failure') throw new Error('Synthetic scratch initialization failure');
          const scope = createResetTargetScratch(driver(':memory:'));
          return { open: scope.open, async dispose() { await scope.dispose(); disposed++; } };
        },
      };
    };
    try {
      assert.equal(await selected.initialize(), true);
      if (completeMode) assert.equal(await lifecycle.initializeFresh((await selected.inspectMaintenanceIdentity())!, true), true);
      let failRelease = mode === 'release-interrupted';
      const selectedOwner = { ...selected, async claimMaintenance() {
        const claim = await selected.claimMaintenance();
        return { ...claim, async release(intent: Parameters<typeof claim.release>[0]) {
          if (failRelease) { failRelease = false; throw new Error('Synthetic release interruption'); }
          return claim.release(intent);
        } };
      } };
      let reset = createSelectedContentsReset(selectedOwner, native);
      const priorBinding = reset.bindLiveSynchronization(async () => { throw new Error('Unfocused binding used'); }); priorBinding!();
      let syncCalls = 0;
      let unbind = () => {};
      const synchronize = async () => {
        syncCalls++; assert.equal(prefHeld, true);
        assert.equal(JSON.parse(prefs[0][1]!).mainCode, 'INR');
        if (mode === 'live-sync-failure' && syncCalls === 1) throw new Error('Synthetic live synchronization failure');
        if (mode === 'registration-replaced' && syncCalls === 1) {
          unbind();
          unbind = reset.bindLiveSynchronization(synchronize)!;
        }
      };
      if (completeMode) {
        const cleanup = reset.bindLiveSynchronization(synchronize)!;
        assert.equal(reset.bindLiveSynchronization(synchronize), null);
        cleanup();
        unbind = reset.bindLiveSynchronization(synchronize)!;
        assert.ok(unbind);
        cleanup(); // StrictMode setup/cleanup/setup must not revoke the replacement.
      }
      if (mode === 'stale-complete') {
        let release!: () => void;
        waitForStatus = new Promise<void>(resolve => { release = resolve; });
        const old = reset.prepare('reset-app');
        assert.equal(await reset.prepare('reset-financial'), true);
        release(); waitForStatus = undefined;
        assert.equal(await old, false);
        assert.equal(reset.getNativeStatus().provider, 'UNKNOWN');
        assert.equal(reset.getBinding()?.kind, 'reset-financial');
      }
      if (!completeMode) {
        reset.bindLiveSynchronization(async () => {});
        assert.equal(await reset.prepare('reset-app'), false);
        assert.equal(reset.getStatus().provider, 'unknown');
      }
      const ready = await reset.prepare(completeMode ? 'reset-app' : 'reset-financial');
      if (mode === 'notifications' || mode === 'unknown-native') { assert.equal(ready, false); return; }
      assert.equal(ready, true);
      const binding = reset.getBinding()!;
      let tick: (() => void) | undefined, task: Promise<boolean> | undefined;
      const hold = createResetHold({ now: () => now, binding: reset.getBinding, active: () => true, soft() {},
        schedule(callback) { tick = callback; return () => { tick = undefined; }; },
        confirmed(value) {
          if (mode === 'expo-recovery' || mode === 'interrupted' || mode === 'interrupted-complete') {
            const original = storage.setItem;
            const interruptedPhase = mode === 'interrupted-complete' ? 'preferences' : 'generation';
            storage.setItem = async (key, raw) => { if (JSON.parse(raw).phase === interruptedPhase) throw new Error('Synthetic interrupted reconcile'); await original(key, raw); };
          }
          if (mode === 'before-attempt' || mode === 'attempt-response-lost') {
            const save = storage.setItem;
            storage.setItem = async (key, raw) => {
              if (JSON.parse(raw).databaseAttempted !== true) return save(key, raw);
              if (mode === 'attempt-response-lost') await save(key, raw);
              blockAbandonment = true;
              throw new Error('Synthetic interrupted attempt persistence');
            };
          }
          if (mode === 'stale-complete') staleStatus = true;
          task = reset.execute(value);
          if (mode === 'duplicate') void reset.execute(value).then(result => assert.equal(result, false));
        } });
      blurRoute = () => { reset.invalidate(); hold.invalidate(); };
      assert.equal(hold.arm(), true); assert.equal(hold.press(1), true);
      for (let i = 0; i < 313; i++) { now += i === 312 ? 8 : 16; tick?.(); }
      if (mode === 'before-attempt' || mode === 'attempt-response-lost') {
        assert.equal(await task, false);
        assert.equal(prefHeld, true);
        const store = createMaintenanceIntentStore(storage, binding.databaseId);
        assert.equal((await store.loadIntent())?.databaseAttempted, mode === 'attempt-response-lost');
        const before = rows(path);
        for (const canVerify of [false, true, true]) {
          await selected.close();
          selected = compose(); blockAbandonment = !canVerify;
          const shouldOpen: boolean = canVerify && mode === 'before-attempt';
          assert.equal(await selected.initialize(), shouldOpen);
          if (shouldOpen) {
            assert.equal((await selected.inspectMaintenanceIdentity())?.generation, 0);
            assert.equal((await store.loadIntent())?.phase, 'abandoned');
          }
        }
        assert.deepEqual(rows(path), before);
        assert.equal(writtenReceipt, false);
        return;
      }
      if (mode === 'expo-owner-lost' || mode === 'stale-complete' || mode === 'scratch-failure' || mode === 'expired-hold' || mode === 'navigation-interrupted') {
        assert.equal(await task, false);
        assert.equal(prefHeld, false);
        assert.equal((await selected.inspectMaintenanceIdentity())?.generation, 0);
        assert.equal(await reset.prepare('reset-financial'), true);
        const check = driver(path);
        try { assert.equal((await check.all('SELECT * FROM reset_operation_receipts', [])).length, 0); } finally { await check.close(); }
        return;
      }
      if (mode === 'live-sync-failure' || mode === 'release-interrupted') {
        assert.equal(await task, false);
        assert.equal(prefHeld, true);
        const check = driver(path);
        let receipts;
        try { receipts = await check.all('SELECT * FROM reset_operation_receipts', []); assert.equal(receipts.length, 1); } finally { await check.close(); }
        assert.equal(reset.getRetryKind(), 'reset-app');
        let replacementSettled: Promise<void> | undefined;
        if (mode === 'release-interrupted') {
          unbind();
          replacementSettled = new Promise<void>(resolve => {
            unbind = reset.bindLiveSynchronization(synchronize, resolve)!;
          });
        }
        assert.equal(await reset.resume('reset-financial'), false);
        if (replacementSettled) await replacementSettled;
        else assert.equal(await reset.resume('reset-app'), true);
        const after = driver(path);
        try { assert.deepEqual(await after.all('SELECT * FROM reset_operation_receipts', []), receipts); } finally { await after.close(); }
        assert.equal(syncCalls, mode === 'release-interrupted' ? 1 : 2);
      } else assert.equal(await task, !interruption);
      if (mode === 'commit-response-lost') assert.equal(lostCommitResponse, true);
      assert.equal(disposed, 1);
      if (interruption) {
        await selected.close(); prefHeld = false; interruption = false;
        storage.setItem = async (key, raw) => { stored.set(key, raw); };
        selected = compose(); assert.equal(await selected.initialize(), true);
        assert.equal(selected.getSnapshot().status, 'maintenance-recovery');
        reset = createSelectedContentsReset(selected, native);
        if (!completeMode) reset.bindLiveSynchronization(async () => {});
        if (completeMode) {
          assert.equal(JSON.parse(prefs[0][1]!).mainCode, 'USD');
          assert.equal(syncCalls, 0);
          reset.bindLiveSynchronization(synchronize);
        }
        if (scoped) assert.equal(await reset.resume('reset-app'), false);
        assert.equal(await reset.resume(), true);
      }
      assert.equal(selected.getSnapshot().status, 'runtime');
      const identity = await selected.inspectMaintenanceIdentity();
      assert.equal(identity?.generation, 1);
      assert.equal(identity?.lastOperationId, binding.operationId);
      assert.equal(prefHeld, false);
      if (completeMode) {
        assert.equal(syncCalls, mode === 'live-sync-failure' || mode === 'registration-replaced' ? 2 : 1);
        assert.equal(JSON.parse(prefs[0][1]!).mainCode, 'INR');
        assert.deepEqual(prefs.slice(1).map(row => row[1]), ['system', 'solid', 'green', 'system', 'on', JSON.stringify({ version: 1, nextId: 1, groups: [] })]);
      }
      if (scoped) {
        assert.deepEqual(prefs, originalPreferences);
        assert.equal(await enrollment.verify(identity!), true);
        assert.ok(checks >= 6);
      }
      assert.ok(inventoryCalls >= 4);
      await selected.close();
      selected = compose();
      assert.equal(await selected.initialize(), true);
      assert.equal(selected.getSnapshot().status, 'runtime');
      assert.equal((await selected.inspectMaintenanceIdentity())?.generation, 1);
      assert.equal(await createSelectedContentsReset(selected, native).resume(), false);
      assert.equal((await selected.inspectMaintenanceIdentity())?.generation, 1);
      const db = driver(path);
      try {
        assert.equal((await db.all('SELECT * FROM reset_operation_receipts', [])).length, 1);
        assert.equal((await db.all('SELECT * FROM accounts', [])).length, 1);
      } finally { await db.close(); }
    } finally { await selected.close(); }
  }, false));
}

test('operation scratch retains one memory DB, refuses concurrent/stale borrowers and closes once', async () => {
  const underlying = driver(':memory:'); let closes = 0;
  const scratch = createResetTargetScratch({ ...underlying, async close() { closes++; await underlying.close(); } });
  const first = await scratch.open();
  await first.exec('CREATE TABLE scratch_probe (value INTEGER)');
  await first.run('INSERT INTO scratch_probe VALUES (?)', [7]);
  await assert.rejects(scratch.open()); await assert.rejects(scratch.dispose());
  await first.close();
  assert.throws(() => first.all('SELECT * FROM scratch_probe', []));
  const second = await scratch.open();
  assert.equal((await second.first<{ value: number }>('SELECT value FROM scratch_probe', []))?.value, 7);
  await second.close(); await scratch.dispose(); await scratch.dispose();
  assert.equal(closes, 1); await assert.rejects(scratch.open());
});

import { restrictPartOneManagement } from '../../src/platform/backup/native-data-management';
import { createDataManagementSession } from '../../src/data/maintenance/management-session';

test('Part 1 selected management rejects all deferred actions before any native capability', async () => {
  let effects = 0;
  const effect = async (): Promise<never> => { effects++; throw new Error('Deferred native effect must not run'); };
  const native = createDataManagementSession({ unavailableReason: () => null,
    capture: effect, readArtifact: effect, validateImage: effect, exportFile: effect,
    saveFile: effect, pickBackup: effect, pickImport: effect, listLocalBackups: effect, importRecords: effect });
  const selected = restrictPartOneManagement(native);
  assert.equal(selected.executionAvailable, false);
  assert.equal(await selected.exportRecords(true, 'json'), false);
  assert.equal(await selected.pickBackup(), null);
  assert.equal(await selected.inspectRestore('a'.repeat(32)), null);
  assert.equal(await selected.previewRestore('a'.repeat(32), 'synthetic-password'), false);
  assert.equal(await selected.copyBackup('a'.repeat(32), 'synthetic-password'), false);
  assert.equal(await selected.saveImportSample(), false);
  assert.equal(await selected.prepareImport(), false);
  assert.equal(await selected.confirmImport(true, { accounts: 1, duplicates: 0, items: [], format: 'json' }), false);
  await selected.inspectLocalBackups();
  assert.equal(effects, 0);
  assert.equal(selected.inspectStorage, native.inspectStorage);
  assert.equal(selected.getSnapshot, native.getSnapshot);
  assert.equal(selected.getSnapshot().busy, false);
});

import { getLocalBackupSession } from '../../src/platform/backup/native-local-backup';
import { resolveV10RuntimeAdmission } from '../../src/platform/accounts/v10-runtime-admission';
test('Part 1 native Backup rejects creation with zero capture or native setup effects', async () => {
  let effects = 0;
  const owner = { async captureBackup<T>(): Promise<T> { effects++; throw new Error('Capture must not run'); },
    backupUnavailableReason: () => null, subscribe: () => () => {} };
  const admission = resolveV10RuntimeAdmission({ platform: 'android', dev: true,
    executionEnvironment: 'standalone', appOwnership: null, expoVersion: null, manifestRuntimeVersion: null,
    owner: null, slug: null, projectId: null, previewMarker: null, scopeKey: null });
  assert.ok(admission);
  const session = getLocalBackupSession(owner, admission);
  assert.equal(await session.create('synthetic-test-password', 'synthetic-test-password'), false);
  assert.equal(effects, 0);
  assert.match(session.getSnapshot().error ?? session.getSnapshot().phase, /inactive|unavailable|not/i);
});
