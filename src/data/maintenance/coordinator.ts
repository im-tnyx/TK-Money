import { backupDigest, validateBackupPayload, type BackupPayload } from '../backup/container';
import { verifyPreferenceSnapshot, type MaintenanceKind } from './preference-policy';
import type { PreferenceSnapshot } from '../backup/preference-keys';
import { consumeResetHold, resetHoldReady, type ResetHoldBinding } from './reset-hold';

export const MAINTENANCE_PHASES = ['intent', 'notifications', 'database', 'preferences', 'reconcile', 'generation', 'verify', 'complete'] as const;
type Phase = typeof MAINTENANCE_PHASES[number] | 'abandoned';
export type MaintenanceIntent = Readonly<{ version: 1; id: string; scope: string; kind: MaintenanceKind; phase: Phase;
  createdAt: string; sourceDigest: string; targetDigest: string; artifactId: string | null; preferences: PreferenceSnapshot;
  databaseAttempted?: boolean }>;
export const financialDigest = (payload: BackupPayload) => backupDigest(JSON.stringify({ tables: payload.database.tables, preferences: payload.preferences }));
export function validateMaintenanceIntent(value: unknown): asserts value is MaintenanceIntent {
  const x = value as MaintenanceIntent;
  if (!x || !['artifactId,createdAt,id,kind,phase,preferences,scope,sourceDigest,targetDigest,version',
      'artifactId,createdAt,databaseAttempted,id,kind,phase,preferences,scope,sourceDigest,targetDigest,version']
      .includes(Object.keys(x).sort().join(',')) || (x.databaseAttempted !== undefined && typeof x.databaseAttempted !== 'boolean') || x.version !== 1 ||
      !/^[a-f0-9]{32}$/.test(x.id) || typeof x.scope !== 'string' || !x.scope || x.scope.length > 1024 ||
      !['restore', 'reset-financial', 'reset-app'].includes(x.kind) || (x.phase !== 'abandoned' && !MAINTENANCE_PHASES.includes(x.phase)) ||
      typeof x.createdAt !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(x.createdAt) || !Number.isFinite(Date.parse(x.createdAt)) || new Date(x.createdAt).toISOString() !== x.createdAt ||
      !/^[a-f0-9]{64}$/.test(x.sourceDigest) || !/^[a-f0-9]{64}$/.test(x.targetDigest) ||
      (x.artifactId !== null && !/^[a-f0-9]{32}$/.test(x.artifactId)) || (x.kind === 'restore' && x.artifactId === null)) throw new Error('Maintenance intent unavailable');
  verifyPreferenceSnapshot(x.preferences);
  if (JSON.stringify(x).length > 65536) throw new Error('Maintenance intent too large');
  if (x.phase === 'abandoned' && !isUnattemptedReset(x)) throw new Error('Invalid abandoned maintenance');
}
/** Only the selected Reset path has observation-only notification preparation. */
export function isUnattemptedReset(intent: MaintenanceIntent): boolean {
  return (intent.kind === 'reset-financial' || intent.kind === 'reset-app') &&
    intent.artifactId === null && intent.databaseAttempted === false &&
    (intent.phase === 'intent' || intent.phase === 'notifications' || intent.phase === 'database' || intent.phase === 'abandoned');
}
export function isTerminalMaintenance(intent: MaintenanceIntent): boolean {
  return intent.phase === 'complete' || intent.phase === 'abandoned';
}
type Receipt = Readonly<{ status: 'missing' | 'unknown' }> | Readonly<{ status: 'committed'; operationId: string; targetDigest: string }>;
export type MaintenancePorts = Readonly<{
  scope: string;
  prerequisites(): Promise<readonly string[]>; // Authoritative, never UI readiness.
  claimExclusive(): Promise<void>; // Must block financial/reminder/preference admission, including on restart.
  releaseVerified(): Promise<void>;
  isCurrent(): boolean; // Lease/generation checked independently of UI and retained callbacks.
  resetHoldBinding?(): ResetHoldBinding | null; // Authoritative isolated session binding, not UI assertions.
  loadIntent(): Promise<MaintenanceIntent | null>;
  saveIntent(intent: MaintenanceIntent, expected: MaintenanceIntent | null): Promise<void>; // Durable compare-and-set; no reset owns this store.
  currentDigest(): Promise<string>;
  prepareRecoveryBackup?(sourceDigest: string): Promise<{ id: string; sourceDigest: string }>;
  verifyRecoveryBackup?(id: string): Promise<string>; // Authentication + full reconstruction, returns captured source digest.
  cleanupNotifications(intent: MaintenanceIntent): Promise<'verified-clean' | 'uncertain'>;
  receipt(id: string): Promise<Receipt>; // Atomic identity in same financial transaction, not an AsyncStorage receipt.
  applyOnce(intent: MaintenanceIntent, payload: BackupPayload): Promise<void>;
  applyPreferences(preferences: PreferenceSnapshot): Promise<void>;
  reconcileNotifications(intent: MaintenanceIntent): Promise<'verified' | 'uncertain'>;
  replaceAndVerifyGeneration(id: string): Promise<void>; // Idempotent by operation ID; revoke all old capabilities.
  verifyComplete(intent: MaintenanceIntent, payload: BackupPayload): Promise<void>;
}>;
/** Recoverable protocol; SQLite/preferences/OS effects are separate systems.
 * This is not a native capability issuer. No live destructive adapter is wired
 * while its receipt/isolation/generation prerequisites remain unresolved. */
export function createMaintenanceCoordinator(ports: MaintenancePorts) {
  let running = false, held = false;
  async function claim() {
    const blockers = await ports.prerequisites(); if (blockers.length) throw new Error('Maintenance prerequisites unresolved');
    if (!held) { await ports.claimExclusive(); held = true; }
    const rechecked = await ports.prerequisites(); if (rechecked.length) throw new Error('Maintenance admission changed');
  }
  function requireCurrent() { if (!held || !ports.isCurrent()) throw new Error('Stale maintenance owner'); }
  async function readIntent() {
    const intent = await ports.loadIntent();
    if (intent) { validateMaintenanceIntent(intent); if (intent.scope !== ports.scope) throw new Error('Maintenance scope mismatch'); }
    return intent;
  }
  async function persist(next: MaintenanceIntent, expected: MaintenanceIntent | null) {
    requireCurrent(); validateMaintenanceIntent(next); await ports.saveIntent(next, expected);
    if (JSON.stringify(await readIntent()) !== JSON.stringify(next)) throw new Error('Maintenance intent readback uncertain');
  }
  async function drive(initial: MaintenanceIntent, payload: BackupPayload): Promise<void> {
    if (initial.phase === 'abandoned') throw new Error('Maintenance was abandoned');
    validateBackupPayload(payload);
    if (financialDigest(payload) !== initial.targetDigest || JSON.stringify(payload.preferences) !== JSON.stringify(initial.preferences)) throw new Error('Maintenance target changed');
    requireCurrent(); let intent = initial;
    async function next(phase: Phase) { const value = { ...intent, phase }; await persist(value, intent); intent = value; }
    if (intent.phase === 'intent') {
      if (await ports.currentDigest() !== intent.sourceDigest) throw new Error('Financial source changed');
      await next('notifications'); // Persist before the first native effect.
    }
    if (intent.phase === 'notifications') {
      if (await ports.cleanupNotifications(intent) !== 'verified-clean') throw new Error('Notification cleanup uncertain');
      await next('database');
    }
    if (intent.phase === 'database') {
      requireCurrent(); const before = await ports.receipt(intent.id);
      if (before.status === 'unknown') throw new Error('Financial commit uncertain');
      if (before.status === 'missing') {
        // A persisted attempt with missing evidence is ambiguous, including after
        // a lost COMMIT response. Older intents lack this marker and fail closed.
        if (intent.databaseAttempted !== false) throw new Error('Financial attempt outcome unknown');
        if (await ports.currentDigest() !== intent.sourceDigest) throw new Error('Financial source changed');
        if (intent.kind !== 'restore' && intent.artifactId !== null) {
          if (!ports.verifyRecoveryBackup || await ports.verifyRecoveryBackup(intent.artifactId) !== intent.sourceDigest) throw new Error('Recovery backup not restorable');
        }
        await persist({ ...intent, databaseAttempted: true }, intent);
        intent = { ...intent, databaseAttempted: true };
        requireCurrent(); await ports.applyOnce(intent, payload); // One attempt; lost response stops, resume inspects receipt.
      }
      const receipt = await ports.receipt(intent.id);
      if (receipt.status !== 'committed' || receipt.operationId !== intent.id || receipt.targetDigest !== intent.targetDigest) throw new Error('Financial receipt unverifiable');
      await next('preferences');
    }
    if (intent.phase === 'preferences') { requireCurrent(); await ports.applyPreferences(intent.preferences); await next('reconcile'); }
    if (intent.phase === 'reconcile') {
      requireCurrent(); if (await ports.reconcileNotifications(intent) !== 'verified') throw new Error('Reminder reconciliation uncertain');
      await next('generation');
    }
    if (intent.phase === 'generation') { requireCurrent(); await ports.replaceAndVerifyGeneration(intent.id); await next('verify'); }
    if (intent.phase === 'verify') {
      requireCurrent(); await ports.verifyComplete(intent, payload);
      const receipt = await ports.receipt(intent.id);
      if (receipt.status !== 'committed' || receipt.operationId !== intent.id || receipt.targetDigest !== intent.targetDigest) {
        throw new Error('Financial receipt unverifiable');
      }
      await next('complete');
    }
    // A previously completed durable record still needs independent verification.
    if (intent.phase === 'complete') {
      requireCurrent(); await ports.verifyComplete(intent, payload);
      const receipt = await ports.receipt(intent.id);
      if (receipt.status !== 'committed' || receipt.operationId !== intent.id || receipt.targetDigest !== intent.targetDigest) {
        throw new Error('Financial receipt unverifiable');
      }
      await ports.releaseVerified(); held = false;
    }
  }
  return Object.freeze({
    async start(request: { id: string; kind: MaintenanceKind; typed?: string; hold?: unknown; createdAt: string; artifactId: string | null; backupFirst?: boolean }, payload: BackupPayload) {
      const holdPath = request.kind !== 'restore';
      if (holdPath && !ports.resetHoldBinding) return false;
      if (holdPath) {
        const expected = ports.resetHoldBinding!();
        if (!expected || expected.kind !== request.kind || expected.operationId !== request.id ||
            !resetHoldReady(request.hold, expected)) return false;
      }
      if (running || (!holdPath && request.typed !== (request.kind === 'restore' ? 'RESTORE' : 'RESET'))) return false;
      running = true;
      try {
        validateBackupPayload(payload); await claim();
        if (holdPath) {
          const expected = ports.resetHoldBinding!();
          if (!expected || expected.kind !== request.kind || expected.operationId !== request.id ||
              !consumeResetHold(request.hold, expected)) throw new Error('Reset hold confirmation unavailable');
        }
        const previous = await readIntent();
        if (previous && !isTerminalMaintenance(previous)) throw new Error('Resume the pending maintenance operation');
        if (previous?.id === request.id) throw new Error('Operation identity already used');
        const sourceDigest = await ports.currentDigest();
        let artifactId = request.artifactId;
        if (request.backupFirst) {
          if (request.kind === 'restore' || !ports.prepareRecoveryBackup || !ports.verifyRecoveryBackup) throw new Error('Back up and reset unavailable');
          const recovery = await ports.prepareRecoveryBackup(sourceDigest); requireCurrent();
          if (recovery.sourceDigest !== sourceDigest || await ports.verifyRecoveryBackup(recovery.id) !== sourceDigest) throw new Error('Recovery backup not verified');
          artifactId = recovery.id;
        }
        const intent: MaintenanceIntent = { version: 1, id: request.id, scope: ports.scope, kind: request.kind, phase: 'intent',
          createdAt: request.createdAt, sourceDigest, targetDigest: financialDigest(payload), artifactId,
          preferences: payload.preferences.map(([key, value]) => [key, value] as const), databaseAttempted: false };
        await persist(intent, previous); await drive(intent, payload); return true;
      } catch { return false; } // Admission remains held; never claim success or blindly retry.
      finally { running = false; }
    },
    async resume(payload: BackupPayload) {
      if (running) return false; running = true;
      try { await claim(); const intent = await readIntent(); if (!intent) throw new Error('No pending maintenance'); await drive(intent, payload); return true; }
      catch { return false; } finally { running = false; }
    },
  });
}
