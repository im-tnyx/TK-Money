import assert from 'node:assert/strict';
import test from 'node:test';
import { createBackupOwnerLifecycle } from '../../src/data/backup/owner-lifecycle';
import { createV11DevelopmentAccountComposition } from '../../src/platform/accounts/isolated-account-upgrade-orchestrator';
import { createFreshEnrollment } from '../../src/platform/accounts/native-installation-identity';
import { createMaintenanceIntentStore } from '../../src/data/maintenance/intent-store';
import { BACKUP_PREFERENCE_KEYS } from '../../src/data/backup/preference-keys';
import { defaultCurrencyPreferences } from '../../src/shared/currency/currency-preference';
import { createPreferenceAdmission } from '../../src/data/preferences/preference-admission';
import { createSelectedContentsReset } from '../../src/platform/accounts/native-v10-account-candidate';
import { createResetTargetScratch } from '../../src/platform/backup/native-data-management';
import { createResetHold } from '../../src/data/maintenance/reset-hold';
import { driver, fixture } from '../fixtures/data-backup-financial';

function barrier() {
  let enter!: () => void, leave!: () => void;
  const entered = new Promise<void>(resolve => { enter = resolve; });
  const released = new Promise<void>(resolve => { leave = resolve; });
  return { entered, leave, async wait() { enter(); await released; } };
}
const modes = ['claim', 'runtime', 'between', 'refresh', 'unmount', 'multiple', 'runtime-failure', 'refresh-failure', 'retry-remount', 'settlement-refused', 'startup-settled', 'cold-recovery'] as const;
for (const mode of modes) test('Complete Reset settlement interleaving: ' + mode, () => fixture(async path => {
  const values = new Map<string, string>(), stored = new Map<string, string>();
  const enrollment = createFreshEnrollment({ read: async key => values.get(key) ?? null,
    async write(key, value) { values.set(key, value); }, async random(size) { return new Uint8Array(size).fill(values.size + 1); } });
  let interrupted = false;
  const storage = { getItem: async (key: string) => stored.get(key) ?? null,
    async setItem(key: string, value: string) {
      if (mode === 'cold-recovery' && !interrupted && JSON.parse(value).phase === 'preferences') {
        interrupted = true; throw new Error('Synthetic durable completion interruption');
      }
      stored.set(key, value);
    } };
  const scheduler = () => ({ async reconcile(accountId: string) { return { status: 'retry-required' as const, accountId,
    reason: 'observation' as const, scheduled: 0, cancelled: 0 }; }, async requestPermission() { return { status: 'retry-required' as const }; } });
  const compose = () => createV11DevelopmentAccountComposition(async () => driver(path), work => work('INR'), scheduler,
    () => new Date('2026-12-13T00:00:00.000Z'), async () => enrollment,
    async id => createMaintenanceIntentStore(storage, id).loadIntent());
  let selected = compose();
  let admission = createPreferenceAdmission();
  let startup = admission.beginStartup();
  if (mode === 'startup-settled') startup.releaseVerified();
  const lifecycle = createBackupOwnerLifecycle(storage, async () => ({ provider: 'VERIFIED_ABSENT', backupObligations: 'VERIFIED_ABSENT',
    recoveryObligations: 'VERIFIED_ABSENT', pendingBackup: 'VERIFIED_ABSENT', automaticBackup: 'VERIFIED_ABSENT' }));
  let prefs = BACKUP_PREFERENCE_KEYS.map((key, i) => [key, i === 0 ? JSON.stringify(defaultCurrencyPreferences()) : null] as const);
  let claimCalls = 0, runtimeCalls = 0, preferenceHeld = false, settlements = 0, now = 0, random = 0, root = 0;
  let failed = false;
  const gate = barrier(), secondRefresh = barrier();
  let settled!: () => void;
  const settlementComplete = new Promise<void>(resolve => { settled = resolve; });
  const refreshes = [0, 0, 0];
  const createOwner = () => ({ ...selected,
    async claimMaintenance() {
      claimCalls++; const claim = await selected.claimMaintenance();
      return { ...claim, async release(intent: Parameters<typeof claim.release>[0]) {
        if (mode === 'claim') await gate.wait();
        await claim.release(intent);
        if (mode === 'between') await gate.wait();
      } };
    },
    async releaseMaintenanceRuntime() {
      runtimeCalls++;
      if (mode === 'runtime') await gate.wait();
      if (mode === 'runtime-failure' && !failed) { failed = true; throw new Error('Synthetic runtime interruption'); }
      await selected.releaseMaintenanceRuntime();
    },
  });
  const native = async () => ({ storage, now: () => '2026-12-13T00:00:00.000Z', random: async () => (++random).toString(16).padStart(32, '0'),
    readBackupStatus: lifecycle.status, inventoryEmpty: async () => true, readPreferences: async () => prefs,
    async claimPreferences() {
      const claim = await admission.claimMaintenance(); preferenceHeld = true;
      return { read: async () => prefs, set: async (key: string, value: string) => { prefs = prefs.map(([k,v]) => [k, k === key ? value : v] as const); },
        remove: async (key: string) => { prefs = prefs.map(([k,v]) => [k, k === key ? null : v] as const); }, isCurrent: claim.isCurrent,
        releaseVerified(settle?: () => boolean | void) { claim.releaseVerified(settle); preferenceHeld = false; } };
    },
    scratch: async () => driver(':memory:'), async targetScratch() { return createResetTargetScratch(driver(':memory:')); },
  });
  let reset = createSelectedContentsReset(createOwner(), native);
  let unbind: () => void = () => {};
  const mount = (id: number) => {
    root = id;
    unbind = reset.bindLiveSynchronization(async () => {
      refreshes[id]++; assert.equal(preferenceHeld, true);
      if ((mode === 'refresh' || mode === 'unmount' || mode === 'multiple') && id === 0) await gate.wait();
      if (mode === 'multiple' && id === 1) await secondRefresh.wait();
      if (mode === 'retry-remount' && id === 0) {
        if (refreshes[id] === 1) throw new Error('Synthetic first refresh failure');
        await gate.wait(); throw new Error('Synthetic obsolete refresh rejection');
      }
      if (mode === 'refresh-failure' && !failed) { failed = true; throw new Error('Synthetic refresh interruption'); }
    }, () => {
      if (mode === 'settlement-refused' && !failed) { failed = true; return false; }
      assert.equal(selected.getSnapshot().status, 'runtime'); startup.releaseVerified(); settlements++; settled(); return true;
    })!;
    assert.ok(unbind);
  };
  try {
    assert.equal(await selected.initialize(), true);
    const initial = (await selected.inspectMaintenanceIdentity())!;
    assert.equal(await lifecycle.initializeFresh(initial, true), true);
    mount(0);
    assert.equal(await reset.prepare('reset-app'), true);
    const binding = reset.getBinding()!;
    let tick: (() => void) | undefined, task: Promise<boolean> | undefined;
    const hold = createResetHold({ now: () => now, binding: reset.getBinding, active: () => true, soft() {},
      schedule(callback) { tick = callback; return () => {}; }, confirmed(value) { task = reset.execute(value); } });
    assert.equal(hold.arm(), true); assert.equal(hold.press(1), true);
    for (let i = 0; i < 313; i++) { now += i === 312 ? 8 : 16; tick?.(); }
    if (['claim', 'runtime', 'between', 'refresh', 'unmount', 'multiple'].includes(mode)) {
      await gate.entered;
      await assert.rejects(admission.write(async () => {}));
      assert.equal(settlements, 0);
      unbind(); unbind = () => {};
      if (mode !== 'unmount') mount(1);
      assert.equal(await reset.resume('reset-financial'), false);
      // A mounted provider observing settled startup may try recovery while the
      // original attempt is busy. This cannot consume/replay financial work.
      assert.equal(await reset.resume('reset-app'), false);
      gate.leave();
      if (mode === 'multiple') { await secondRefresh.entered; unbind(); mount(2); secondRefresh.leave(); }
    }
    let result = await task;
    if (mode === 'retry-remount') {
      assert.equal(result, false); await assert.rejects(admission.write(async () => {}));
      const retry = reset.resume('reset-app'); await gate.entered;
      unbind(); mount(1); gate.leave();
      assert.equal(await retry, false);
      await settlementComplete; result = true;
    }
    if (mode === 'unmount' || mode === 'runtime-failure' || mode === 'refresh-failure' || mode === 'settlement-refused') {
      assert.equal(result, false); assert.equal(preferenceHeld, true); assert.equal(settlements, 0);
      await assert.rejects(admission.write(async () => {}));
      assert.equal(await reset.resume('reset-financial'), false);
      if (mode === 'unmount') { mount(1); await settlementComplete; result = true; }
      else result = await reset.resume('reset-app');
    }
    if (mode === 'cold-recovery') {
      assert.equal(result, false); assert.equal(interrupted, true);
      unbind(); unbind = () => {};
      await selected.close();
      admission = createPreferenceAdmission(); startup = admission.beginStartup(); preferenceHeld = false;
      selected = compose(); assert.equal(await selected.initialize(), true);
      assert.equal(selected.getSnapshot().status, 'maintenance-recovery');
      reset = createSelectedContentsReset(createOwner(), native); mount(1);
      result = await reset.resume('reset-app');
    }
    assert.equal(result, true);
    assert.ok(refreshes[root] > 0, 'replacement root must be refreshed before success');
    assert.equal(preferenceHeld, false);
    assert.equal(settlements, 1, 'startup settlement must reach the current root');
    let writes = 0; await admission.write(async () => { writes++; }); assert.equal(writes, 1);
    assert.equal(claimCalls, 1, 'released financial claim must never be reacquired');
    const identity = (await selected.inspectMaintenanceIdentity())!;
    assert.equal(identity.generation, 1); assert.equal(identity.installationId, initial.installationId); assert.equal(identity.databaseId, initial.databaseId);
    assert.equal(identity.lastOperationId, binding.operationId);
    const db = driver(path);
    try { assert.equal((await db.all('SELECT * FROM reset_operation_receipts', [])).length, 1); } finally { await db.close(); }
    await selected.close(); selected = compose(); assert.equal(await selected.initialize(), true);
    assert.equal((await selected.inspectMaintenanceIdentity())?.generation, 1);
  } finally { gate.leave(); secondRefresh.leave(); unbind?.(); await selected.close(); }
}, false));
