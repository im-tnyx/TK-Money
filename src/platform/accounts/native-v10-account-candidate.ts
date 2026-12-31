import { createIsolatedOwnerBoundContentsReset, createIsolatedOwnerBoundCompleteReset } from '../../data/maintenance/contents-reset';
import { AUTOMATIC_BACKUP_KEY, defaultAutomaticSettings, parseAutomaticSettings } from '../../data/automatic-backup/policy';
import { readV13Identity } from '../../data/sqlite/maintenance-identity-v13';
import type { MaintenanceReceipt } from '../../data/maintenance/atomic-receipt';
import type { PreferenceSnapshot } from '../../data/backup/preference-keys';
import { reserveResetHold, type ResetHoldBinding } from '../../data/maintenance/reset-hold';
import { openMemoryValidation, openResetTargetScratch } from '../backup/native-data-management';
import { claimNativeMaintenancePreferences } from '../../data/maintenance/native-preference-port';
import { BACKUP_PREFERENCE_KEYS } from '../../data/backup/preference-keys';
import { openVerifiedLocalExpoReminderApi } from '../reminders/native-payment-reminder-scheduler';
import { createSyntheticNativePaymentReminderScheduler } from '../reminders/native-payment-reminder-scheduler';
import { createDeviceReminderContextReader, readDeviceReminderNow } from '../reminders/device-reminder-context';
import { createReservedSyntheticConnectionOpener, getOrCreateSyntheticComposition,
  retireSyntheticV3ForRestart } from '../../data/sqlite/native-database';
import type { SqliteDriver } from '../../data/sqlite/database';
import { createIsolatedV10AccountComposition,
  createV11DevelopmentAccountComposition, V11_REMINDER_STARTUP_POLICY } from './isolated-account-upgrade-orchestrator';
import { withVerifiedInitialMainCurrency } from '../../data/preferences/currency-preference';
import { isIssuedV10RuntimeAdmission, type V10RuntimeAdmission } from './v10-runtime-admission';
import { openNativeFreshEnrollment } from './native-installation-identity';
import { createMaintenanceIntentStore } from '../../data/maintenance/intent-store';
import { claimSelectedNativeNotificationMaintenance } from '../reminders/native-maintenance-notifications';
import { completeResetStatusEligible, unknownBackupStatus, type BackupLifecycleStatus } from '../../data/maintenance/backup-lifecycle-status';
import { readNativeBackupLifecycleStatus } from '../backup/native-lifecycle-status';

// Retained-file candidate and V3 retirement are historical, unselected paths.
// Their versioned reserved capability is separate from the active fresh-file
// development owner below. Retiring V3 still requires a full process restart.
export const retireNativeV3ForRestart = retireSyntheticV3ForRestart;
export function getNativeV10AccountCandidate() {
  if (typeof __DEV__ === 'undefined' || !__DEV__) throw new Error('Synthetic storage is development only');
  return getOrCreateSyntheticComposition('v10', () => {
    let open!: () => Promise<SqliteDriver>;
    const candidate = createIsolatedV10AccountComposition(() => open());
    open = createReservedSyntheticConnectionOpener(candidate, 'v10');
    return candidate;
  });
}

/** Sole owner selected by the native development AccountsProvider. It does not
 * use the retained V3/V10 migration capability. Construction is inert until application startup
 * initialization. The canonical registry rejects both retained modes, including
 * after a close. Switching from a previously selected V3 runtime requires a full restart. */
export function getNativeV10DevelopmentOwner(admission?: V10RuntimeAdmission) {
  const dev = typeof __DEV__ !== 'undefined' && __DEV__;
  if ((!dev && (!isIssuedV10RuntimeAdmission(admission) || admission.kind !== 'expo-go-preview')) ||
      (admission && !isIssuedV10RuntimeAdmission(admission))) throw new Error('Synthetic storage is development only');
  const owner = getOrCreateSyntheticComposition('v10-development', () => {
    let open!: () => Promise<SqliteDriver>;
    const candidate = createV11DevelopmentAccountComposition(() => open(), withVerifiedInitialMainCurrency, repository => {
      if (!admission) throw new Error('Reminder admission unavailable');
      return createSyntheticNativePaymentReminderScheduler(admission.platform,
        createDeviceReminderContextReader(repository.read, 3), readDeviceReminderNow, 60, admission);
    }, undefined, openNativeFreshEnrollment, async databaseId => {
      const { default: AsyncStorage } = await import('@react-native-async-storage/async-storage');
      return createMaintenanceIntentStore(AsyncStorage, databaseId).loadIntent();
    });
    const reset = createSelectedContentsReset(candidate, async () => {
      if (!admission || admission.kind !== 'development' || admission.scopeKey !== null) throw new Error('Dedicated Reset runtime required');
      const [{ applicationId }, { default: Constants }, { default: storage }, crypto] = await Promise.all([
        import('expo-application'), import('expo-constants'), import('@react-native-async-storage/async-storage'), import('expo-crypto')]);
      if (applicationId !== 'com.tanik' || Constants.executionEnvironment === 'storeClient') throw new Error('Dedicated application identity unavailable');
      const notifications = openVerifiedLocalExpoReminderApi(admission.platform, admission);
      return {
        storage, now: () => new Date().toISOString(),
        async random() { return Array.from(await crypto.getRandomBytesAsync(16), x => x.toString(16).padStart(2, '0')).join(''); },
        async inventoryEmpty() { const rows = await notifications.getAllScheduledNotificationsAsync(); return Array.isArray(rows) && rows.length === 0; },
        readPreferences: async () => storage.multiGet([...BACKUP_PREFERENCE_KEYS]),
        readBackupStatus: readNativeBackupLifecycleStatus,
        claimPreferences: () => claimNativeMaintenancePreferences(storage),
        scratch: openMemoryValidation, targetScratch: openResetTargetScratch,
      };
    });
    const selected = Object.freeze({ ...candidate, reset,
      async importCashRecords(): Promise<{ created: number; duplicates: number }> { throw new Error('Import execution is inactive during Part 1'); },
      claimNativeNotificationMaintenance: () => {
        if (!admission) throw new Error('Native maintenance admission unavailable');
        return claimSelectedNativeNotificationMaintenance(candidate, admission.platform, undefined, admission);
      },
    });
    open = createReservedSyntheticConnectionOpener(selected, 'v10-development', admission);
    return selected;
  });
  // A prior owner, including unbounded V11 reminders, can survive Fast Refresh.
  // Never expose or replace it under the bounded-reminder startup contract.
  if (owner.startupPolicy !== V11_REMINDER_STARTUP_POLICY) throw new Error('Fully restart the app for safe startup');
  return owner;
}

/** Selected owner composition only. Complete Reset remains blocked while its
 * authoritative obligation status is unknown; Contents preserves those stores. */
export function createSelectedContentsReset(owner: ReturnType<typeof createV11DevelopmentAccountComposition>,
    load: () => Promise<{
      storage: { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<void> };
      now(): string; random(): Promise<string>; inventoryEmpty(): Promise<boolean>;
      readPreferences(): Promise<PreferenceSnapshot>;
      readBackupStatus?(identity: { installationId: string; databaseId: string }): Promise<BackupLifecycleStatus>;
      claimPreferences(): Promise<Awaited<ReturnType<typeof claimNativeMaintenancePreferences>>>;
      scratch(): Promise<SqliteDriver>;
      targetScratch(id: string): Promise<{ open(): Promise<SqliteDriver>; dispose(): Promise<void> }>;
    }>) {
  let epoch = 0;
  let busy = false, binding: ResetHoldBinding | null = null;
  let heldPreference: Awaited<ReturnType<typeof claimNativeMaintenancePreferences>> | undefined;
  let retainedClaim: Awaited<ReturnType<typeof owner.claimMaintenance>> | Awaited<ReturnType<typeof owner.claimCommittedRecovery>> | undefined;
  const status = Object.freeze({ provider: 'unknown', backupObligations: 'unknown', recoveryObligations: 'unknown', pendingBackup: 'unknown', automaticBackup: 'unknown' });
  let synchronizeLive: (() => Promise<void>) | undefined;
  let nativeStatus: BackupLifecycleStatus = unknownBackupStatus();
  async function execute(hold?: object, recovering = false) {
    if (busy || (!recovering && !binding)) return false;
    if (!recovering && !reserveResetHold(hold, binding!)) return false;
    busy = true;
    const liveSynchronization = synchronizeLive;
    let target: Awaited<ReturnType<Awaited<ReturnType<typeof load>>['targetScratch']>> | undefined;
    try {
      const native = await load();
      if (!await native.inventoryEmpty()) return false;
      const state = owner.getSnapshot();
      const recoveringStartup = state.status === 'maintenance-recovery';
      const identity = recoveringStartup ? null : retainedClaim ? await retainedClaim.read(readV13Identity) : await owner.inspectMaintenanceIdentity();
      const databaseId = recoveringStartup ? state.databaseId : identity?.databaseId;
      if (!databaseId) return false;
      const store = createMaintenanceIntentStore(native.storage, databaseId);
      const pending = await store.loadIntent();
      if (recovering && (!pending || !['reset-financial', 'reset-app'].includes(pending.kind) || pending.databaseAttempted !== true)) return false;
      if (!recovering && (!identity || !binding || binding.databaseId !== identity.databaseId || binding.generation !== identity.generation ||
          (pending && pending.phase !== 'complete'))) return false;
      const operationId = recovering ? pending!.id : binding!.operationId;
      const at = recovering ? pending!.createdAt : native.now();
      const claim = retainedClaim ?? (recoveringStartup ? await owner.claimCommittedRecovery() : await owner.claimMaintenance());
      retainedClaim = claim;
      const preference = heldPreference ?? await native.claimPreferences();
      heldPreference = preference;
      const actual = await claim.read(readV13Identity);
      const receipt = recovering ? await claim.read(session => session.first<MaintenanceReceipt>(
        'SELECT version,status,operationId,scope,kind,databaseId,generation,createdAt,sourceDigest,targetDigest,artifactId FROM reset_operation_receipts WHERE operationId=?', [operationId])) : null;
      const generation = recovering ? receipt?.generation : actual.generation;
      if (generation === undefined) throw new Error('Recovery receipt unavailable');
      target = await native.targetScratch(operationId);
      const current = () => claim.isCurrent() && preference.isCurrent();
      const complete = (recovering ? pending!.kind : binding!.kind) === 'reset-app';
      const eligible = async () => !!native.readBackupStatus && completeResetStatusEligible(await native.readBackupStatus(actual));
      if (complete && !await eligible()) throw new Error('Backup obligations unavailable');
      const options = {
        owner: claim, scratch: native.scratch, targetScratch: target.open,
        readPreferences: preference.read, identity: { databaseId, generation }, at,
        holdBinding: () => binding,
        ports: {
          scope: databaseId, prerequisites: async () => current() && await native.inventoryEmpty() && (!complete || await eligible()) ? [] : ['Native eligibility unavailable'],
          async claimExclusive() { if (!current()) throw new Error('Maintenance claim unavailable'); }, isCurrent: current,
          loadIntent: store.loadIntent, saveIntent: store.saveIntent,
          async cleanupNotifications() { return await native.inventoryEmpty() ? 'verified-clean' : 'uncertain'; },
          async reconcileNotifications() { return await native.inventoryEmpty() ? 'verified' : 'uncertain'; },
          async replaceAndVerifyGeneration() { const intent = await store.loadIntent(); if (!intent) throw new Error('Intent unavailable'); await claim.advance(intent); },
          async releaseVerified() {
            const intent = await store.loadIntent();
            if (!intent || !await native.inventoryEmpty() || JSON.stringify(await preference.read()) !== JSON.stringify(intent.preferences)) throw new Error('Completion unavailable');
            // Refresh mounted subscribers while the existing preference fence is held.
            if (intent.kind === 'reset-app') await liveSynchronization?.();
            await claim.release(intent);
            await owner.releaseMaintenanceRuntime();
            preference.releaseVerified();
            retainedClaim = undefined; heldPreference = undefined;
          },
        },
      } satisfies Parameters<typeof createIsolatedOwnerBoundContentsReset>[0];
      const engine = complete ? await createIsolatedOwnerBoundCompleteReset({ ...options, complete: {
        preferences: preference, recoveryVerified: eligible,
        readAutomatic: async () => parseAutomaticSettings(await native.storage.getItem(AUTOMATIC_BACKUP_KEY)),
        async writeAutomatic(value) {
          if (!current() || !await eligible()) throw new Error('Automatic state unavailable');
          await native.storage.setItem(AUTOMATIC_BACKUP_KEY, JSON.stringify(value));
          if (JSON.stringify(parseAutomaticSettings(await native.storage.getItem(AUTOMATIC_BACKUP_KEY))) !== JSON.stringify(defaultAutomaticSettings())) throw new Error('Automatic state unverified');
        },
        async stopBackground() { if (!current() || !await eligible()) throw new Error('Background state unknown'); },
        connectionState: async () => await eligible() ? 'disconnected' : 'unknown',
        async disconnectLocal() { throw new Error('Connected providers require verified disconnection'); },
      } }) : await createIsolatedOwnerBoundContentsReset(options);
      await target.dispose(); target = undefined;
      try { return recovering ? await engine.resume() : await engine.start({ id: operationId, hold }); }
      finally { await engine.close(); }
    } catch { return false; }
    finally { binding = null; busy = false; try { await target?.dispose(); } catch { /* no success inferred from cleanup failure */ } }
  }
  return Object.freeze({
    bindLiveSynchronization(work: () => Promise<void>) {
      if (synchronizeLive) throw new Error('Live synchronization already bound');
      synchronizeLive = work;
      return () => { if (synchronizeLive === work) synchronizeLive = undefined; };
    },
    getBinding: () => binding,
    getStatus: () => status,
    getNativeStatus: () => ({ ...nativeStatus }),
    invalidate() { epoch++; binding = null; },
    async prepare(kind: 'reset-financial' | 'reset-app') {
      const stamp = ++epoch; binding = null;
      if (busy) return false;
      try {
        const native = await load(), identity = await owner.inspectMaintenanceIdentity();
        if (!identity || !await native.inventoryEmpty()) return false;
        if (kind === 'reset-app') {
          nativeStatus = native.readBackupStatus ? await native.readBackupStatus(identity) : unknownBackupStatus();
          if (!completeResetStatusEligible(nativeStatus)) return false;
        }
        const store = createMaintenanceIntentStore(native.storage, identity.databaseId);
        const pending = await store.loadIntent();
        if (pending && pending.phase !== 'complete') return false;
        const operationId = await native.random(), uiSession = await native.random();
        if (epoch !== stamp || busy) return false;
        binding = Object.freeze({ operationId, uiSession, kind, databaseId: identity.databaseId, generation: identity.generation });
        return true;
      } catch { return false; }
    },
    execute: (hold: object) => execute(hold),
    resume: () => execute(undefined, true),
  });
}
