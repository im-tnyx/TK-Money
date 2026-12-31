import assert from 'node:assert/strict';
import test from 'node:test';
import columns from '../../src/data/backup/columns.json';
import { makeBackupPayload } from '../../src/data/backup/container';
import { paymentReminderBackupSchema } from '../../src/data/sqlite/account-upgrade';
import { BACKUP_PREFERENCE_KEYS } from '../../src/data/backup/preference-keys';
import { financialDigest, validateMaintenanceIntent, MAINTENANCE_PHASES, type MaintenanceIntent, type MaintenancePorts } from '../../src/data/maintenance/coordinator';
import { createMaintenanceCoordinator } from '../fixtures/reset-confirmation';
import { createMaintenanceIntentStore } from '../../src/data/maintenance/intent-store';
import { createOwnedNotificationCleanup } from '../../src/data/maintenance/owned-notifications';
const target = makeBackupPayload({ schemaVersion: 11, schema: paymentReminderBackupSchema(), accountCount: 0, databaseBytes: 0,
  tables: Object.entries(columns).map(([name, columns]) => ({ name, columns, rows: [] })) }, BACKUP_PREFERENCE_KEYS.map(k => [k, null]), '2026-12-13T00:00:00.000Z');
const request = { id: 'a'.repeat(32), kind: 'reset-financial' as const, typed: 'RESET', createdAt: target.createdAt, artifactId: null };
/** Persistent synthetic port state survives coordinator replacement. Atomic
 * receipt/OS/generation contracts are fault-injected here, NOT native evidence. */
function fixture() {
  const values = new Map<string, string>([['previous-backup', 'preserve encrypted artifact']]);
  const store = createMaintenanceIntentStore({ async getItem(k) { return values.get(k) ?? null; }, async setItem(k, v) { values.set(k, v); } }, 'synthetic-scope');
  let applied = 0, released = 0, claimed = 0, generations = 0, source = 'b'.repeat(64), current = false;
  let receipt: Awaited<ReturnType<MaintenancePorts['receipt']>> = { status: 'missing' };
  let failAt = '', after = false, interrupted = false, blockers: string[] = [];
  const events: string[] = [];
  const fault = (phase: string) => { if (failAt === phase && !interrupted) { interrupted = true; throw Error('simulated process interruption'); } };
  const ports: MaintenancePorts = {
    scope: 'synthetic-scope', prerequisites: async () => blockers,
    async claimExclusive() { claimed++; current = true; }, isCurrent: () => current,
    async releaseVerified() { released++; current = false; events.push('release'); },
    loadIntent: store.loadIntent,
    async saveIntent(intent, expected) { if (!after) fault(intent.phase); await store.saveIntent(intent, expected); if (after) fault(intent.phase); },
    currentDigest: async () => source,
    async cleanupNotifications() { events.push('cleanup'); return 'verified-clean'; },
    async receipt() { return receipt; },
    async applyOnce(intent, payload) { events.push('apply'); applied++; receipt = { status: 'committed', operationId: intent.id, targetDigest: financialDigest(payload) }; source = financialDigest(payload); fault('commit-response'); },
    async applyPreferences() { events.push('preferences'); fault('preference-response'); },
    async reconcileNotifications() { events.push('reconcile'); fault('reconcile-response'); return 'verified'; },
    async replaceAndVerifyGeneration() { if (!generations) generations++; events.push('generation'); fault('generation-response'); },
    async verifyComplete(intent, payload) { events.push('verify'); assert.equal(intent.targetDigest, financialDigest(payload)); assert.equal(source, intent.targetDigest); fault('verify-response'); },
  };
  return { ports, store, values, events, counters: () => ({ applied, released, claimed, generations }),
    interrupt(phase: string, afterWrite = false) { failAt = phase; after = afterWrite; },
    loseLease() { current = false; }, block() { blockers = ['native isolation unresolved']; },
    unknownReceipt() { receipt = { status: 'unknown' }; }, wrongReceipt() { receipt = { status: 'committed', operationId: 'other', targetDigest: 'f'.repeat(64) }; } };
}

test('maintenance requires explicit typed confirmation and authoritative native prerequisites before claiming or writing', async () => {
  const f = fixture(), c = createMaintenanceCoordinator(f.ports);
  assert.equal(await c.start({ ...request, typed: 'reset' }, target), false); assert.equal(f.counters().claimed, 0);
  f.block(); assert.equal(await c.start(request, target), false); assert.equal(await f.store.loadIntent(), null); assert.equal(f.counters().claimed, 0);
});

test('single exclusive maintenance lifecycle verifies before releasing and preserves existing encrypted backups', async () => {
  const f = fixture(), c = createMaintenanceCoordinator(f.ports); assert.equal(await c.start(request, target), true);
  assert.equal((await f.store.loadIntent())?.phase, 'complete'); assert.deepEqual(f.counters(), { applied: 1, released: 1, claimed: 1, generations: 1 });
  assert.deepEqual(f.events, ['cleanup', 'apply', 'preferences', 'reconcile', 'generation', 'verify', 'verify', 'release']);
  assert.equal(f.values.get('previous-backup'), 'preserve encrypted artifact');
  assert.equal(await c.start(request, target), false); assert.equal(f.counters().applied, 1);
});

for (const phase of MAINTENANCE_PHASES.filter(p => p !== 'intent')) for (const after of [false, true]) test('restart recovery at ' + phase + (after ? ' after durable write' : ' before durable write') + ' never repeats an acknowledged financial commit', async () => {
  const f = fixture(); f.interrupt(phase, after); const first = createMaintenanceCoordinator(f.ports);
  assert.equal(await first.start(request, target), false); assert.equal(f.counters().released, 0);
  const restarted = createMaintenanceCoordinator(f.ports); assert.equal(await restarted.resume(target), true);
  assert.equal(f.counters().applied, 1); assert.equal(f.counters().generations, 1); assert.equal(f.counters().released, 1);
});

for (const phase of ['commit-response', 'preference-response', 'reconcile-response', 'generation-response', 'verify-response']) test('lost ' + phase + ' is recovered by durable identity/readback with one financial commit', async () => {
  const f = fixture(); f.interrupt(phase); assert.equal(await createMaintenanceCoordinator(f.ports).start(request, target), false);
  assert.equal(await createMaintenanceCoordinator(f.ports).resume(target), true); assert.equal(f.counters().applied, 1); assert.equal(f.counters().released, 1);
});

test('unknown or mismatched commit receipt never retries SQL or applies preferences', async () => {
  for (const state of ['unknown', 'wrong']) {
    const f = fixture(); f.interrupt('database', true); assert.equal(await createMaintenanceCoordinator(f.ports).start(request, target), false);
    if (state === 'unknown') f.unknownReceipt(); else f.wrongReceipt();
    assert.equal(await createMaintenanceCoordinator(f.ports).resume(target), false); assert.equal(f.counters().applied, 0);
    assert.ok(!f.events.includes('preferences')); assert.equal(f.counters().released, 0);
  }
});

test('duplicate requests, concurrent Save gate and stale owner cannot race a maintenance effect', async () => {
  const f = fixture(); let release!: () => void, entered!: () => void;
  const wait = new Promise<void>(r => { release = r; }), ready = new Promise<void>(r => { entered = r; });
  const c = createMaintenanceCoordinator({ ...f.ports, cleanupNotifications: async () => { entered(); await wait; return 'verified-clean'; } });
  const run = c.start(request, target); await ready; assert.equal(f.ports.isCurrent(), true); // Owner lease holds mutation admission.
  assert.equal(await c.start(request, target), false); f.loseLease(); release(); assert.equal(await run, false); assert.equal(f.counters().applied, 0);
});

test('resume rejects changed target, foreign scope, malformed intent and lost intent responses without releasing admission', async () => {
  const f = fixture(); f.interrupt('notifications', true); assert.equal(await createMaintenanceCoordinator(f.ports).start(request, target), false);
  const other = { ...target, preferences: target.preferences.map(([k]) => [k, 'changed'] as const) };
  assert.equal(await createMaintenanceCoordinator(f.ports).resume(other), false); assert.equal(f.counters().applied, 0);
  const intent = (await f.store.loadIntent())!; assert.throws(() => validateMaintenanceIntent({ ...intent, password: 'must never persist' }));
  const foreign = createMaintenanceCoordinator({ ...f.ports, scope: 'unrelated-host' }); assert.equal(await foreign.resume(target), false);
});

test('durable intent uses a separate scoped key and survives seven-preference reset without touching another scope', async () => {
  const f = fixture(); f.interrupt('database', true); await createMaintenanceCoordinator(f.ports).start(request, target);
  for (const key of BACKUP_PREFERENCE_KEYS) f.values.delete(key);
  assert.equal((await f.store.loadIntent())?.phase, 'database');
  const another = createMaintenanceIntentStore({ async getItem(k) { return f.values.get(k) ?? null; }, async setItem(k, v) { f.values.set(k, v); } }, 'other-scope');
  assert.equal(await another.loadIntent(), null); const intent = (await f.store.loadIntent())!;
  await assert.rejects(another.saveIntent(intent, null));
  await assert.rejects(f.store.saveIntent(intent, null)); // CAS rejects stale writer.
});

test('verified owned notification cleanup cancels only the supplied isolated ownership set and verifies absence', async () => {
  const owned = [{ id: 'owned-1', scope: 'scope', owner: 'tk-money-payment-reminder-v1' as const }], unrelated = ['other-host'];
  const cancelled: string[] = []; const cleanup = createOwnedNotificationCleanup('scope', { async inventory() { return { status: 'verified', scope: 'scope', owned: [...owned] }; },
    async cancel(id) { cancelled.push(id); owned.splice(owned.findIndex(n => n.id === id), 1); } });
  assert.equal(await cleanup.cleanup(), 'verified-clean'); assert.deepEqual(cancelled, ['owned-1']); assert.deepEqual(unrelated, ['other-host']);
});

for (const failure of ['unsupported', 'foreign', 'lost-cancel', 'uncertain-readback']) test('notification ' + failure + ' refuses cleanup or quarantines uncertain outcomes without blind retry', async () => {
  let observations = 0, cancellations = 0;
  const cleanup = createOwnedNotificationCleanup('scope', { async inventory() {
    observations++; if (failure === 'unsupported') throw Error('unsupported');
    return { status: 'verified', scope: failure === 'foreign' ? 'other-host' : 'scope', owned: [{ id: 'owned', scope: 'scope', owner: 'tk-money-payment-reminder-v1' }] };
  }, async cancel() { cancellations++; if (failure === 'lost-cancel') throw Error('lost response'); } });
  assert.equal(await cleanup.cleanup(), 'uncertain'); const prior = [observations, cancellations];
  assert.equal(await cleanup.cleanup(), 'uncertain'); assert.deepEqual([observations, cancellations], prior);
  if (failure === 'unsupported' || failure === 'foreign') assert.equal(cancellations, 0);
});

test('Back up & reset cannot delete until encrypted backup and full restoration readiness are independently verified', async () => {
  for (const verified of [false, true]) {
    const f = fixture(); let backups = 0, rechecks = 0;
    const c = createMaintenanceCoordinator({ ...f.ports,
      async prepareRecoveryBackup(sourceDigest) { backups++; return { id: 'c'.repeat(32), sourceDigest }; },
      async verifyRecoveryBackup() { rechecks++; if (!verified) throw Error('backup authentication/reconstruction failed'); return 'b'.repeat(64); } });
    assert.equal(await c.start({ ...request, backupFirst: true }, target), verified);
    assert.equal(backups, 1); assert.equal(f.counters().applied, verified ? 1 : 0);
    if (verified) { assert.equal(rechecks, 2); assert.equal((await f.store.loadIntent())?.artifactId, 'c'.repeat(32)); }
  }
});

test('durable database attempt marker blocks a missing receipt after ambiguous dispatch', async () => {
  const f = fixture();
  const ports = { ...f.ports, async applyOnce() { throw Error('uncertain dispatch'); } };
  assert.equal(await createMaintenanceCoordinator(ports).start(request, target), false);
  assert.equal((await f.store.loadIntent())?.databaseAttempted, true);
  assert.equal((await f.store.loadIntent())?.phase, 'database');
  assert.equal(await createMaintenanceCoordinator(ports).resume(target), false);
  assert.equal(f.counters().applied, 0);
  assert.equal(f.counters().released, 0);
  const saved = await f.store.loadIntent();
  assert.throws(() => validateMaintenanceIntent({ ...saved, databaseAttempted: 'yes' }));
});

test('legacy database intent without attempt evidence cannot repeat mutation', async () => {
  const f = fixture();
  f.interrupt('database', true);
  assert.equal(await createMaintenanceCoordinator(f.ports).start(request, target), false);
  const previous = (await f.store.loadIntent())!;
  const { databaseAttempted: _unused, ...legacy } = previous;
  await f.store.saveIntent(legacy, previous);
  assert.equal(await createMaintenanceCoordinator(f.ports).resume(target), false);
  assert.equal(f.counters().applied, 0);
});

test('final verification requires receipt again before admission release', async () => {
  const f = fixture(); let reads = 0;
  const ports = { ...f.ports, async receipt(id: string) {
    reads++;
    return reads >= 3 ? { status: 'unknown' as const } : f.ports.receipt(id);
  } };
  assert.equal(await createMaintenanceCoordinator(ports).start(request, target), false);
  assert.equal(f.counters().released, 0);
  assert.equal((await f.store.loadIntent())?.phase, 'verify');
});

test('owned notification reconciliation needs independently clean verified inventory', async () => {
  let owned = [{ id: 'owned', scope: 'scope', owner: 'tk-money-payment-reminder-v1' as const }];
  const unrelated = ['foreign'];
  const cleanup = createOwnedNotificationCleanup('scope', {
    async inventory() { return { status: 'verified' as const, scope: 'scope', owned: [...owned] }; },
    async cancel(id) { assert.equal(id, 'owned'); owned = []; },
  });
  assert.equal(await cleanup.verifyClean(), 'uncertain');
  assert.equal(await cleanup.cleanup(), 'verified-clean');
  assert.equal(await cleanup.verifyClean(), 'verified');
  assert.deepEqual(unrelated, ['foreign']);
});
