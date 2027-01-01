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
import { createReservedSyntheticConnectionOpener, getOrCreateSyntheticComposition, verifySelectedExpoGoFile,
  retireSyntheticV3ForRestart } from '../../data/sqlite/native-database';
import type { SqliteDriver } from '../../data/sqlite/database';
import { createIsolatedV10AccountComposition,
  createV11DevelopmentAccountComposition, V11_REMINDER_STARTUP_POLICY } from './isolated-account-upgrade-orchestrator';
import { withVerifiedInitialMainCurrency } from '../../data/preferences/currency-preference';
import { isExpoGoContentsCandidate, isIssuedV10RuntimeAdmission, isScopedExpoGoOwner,
  type V10RuntimeAdmission } from './v10-runtime-admission';
import { openNativeFreshEnrollment, type FreshEnrollment } from './native-installation-identity';
import { createMaintenanceIntentStore } from '../../data/maintenance/intent-store';
import { isTerminalMaintenance, isUnattemptedReset, type MaintenanceIntent } from '../../data/maintenance/coordinator';
import { claimSelectedNativeNotificationMaintenance } from '../reminders/native-maintenance-notifications';
import { completeResetStatusEligible, unknownBackupStatus, type BackupLifecycleStatus } from '../../data/maintenance/backup-lifecycle-status';
import { readNativeBackupLifecycleStatus } from '../backup/native-lifecycle-status';

// Retained-file candidate and V3 retirement are historical, unselected paths.
// Their versioned reserved capability is separate from the active fresh-file
// development owner below. Retiring V3 still requires a full process restart.
export const retireNativeV3ForRestart = retireSyntheticV3ForRestart;

async function verifiedResetInventory(admission?: V10RuntimeAdmission) {
  if (!isIssuedV10RuntimeAdmission(admission)) throw new Error('Reset admission unavailable');
  if (isScopedExpoGoOwner(admission)) {
    if (!isExpoGoContentsCandidate(admission) || !await verifySelectedExpoGoFile(admission)) {
      throw new Error('Scoped Reset owner unavailable');
    }
  } else {
    if (admission.kind !== 'development' || admission.scopeKey !== null) throw new Error('Dedicated Reset runtime required');
    const [{ applicationId }, { default: Constants }] = await Promise.all([import('expo-application'), import('expo-constants')]);
    if (applicationId !== 'com.tanik' || Constants.executionEnvironment === 'storeClient') throw new Error('Dedicated application identity unavailable');
  }
  const notifications = openVerifiedLocalExpoReminderApi(admission.platform, admission);
  return async () => {
    const rows = await notifications.getAllScheduledNotificationsAsync();
    return Array.isArray(rows) && rows.length === 0;
  };
}

/** Read only. A public manifest, a missing marker or a matching database ID
 * alone can never authorize cleanup of the selected file. */
async function verifyExpoGoEnrollment(admission: V10RuntimeAdmission, expected: Pick<FreshEnrollment, 'databaseId'> & Partial<FreshEnrollment>) {
  if (!isExpoGoContentsCandidate(admission) || !await verifySelectedExpoGoFile(admission)) return false;
  const enrollment = await openNativeFreshEnrollment();
  const marker = await enrollment.readMarker();
  return !!marker && expected.databaseId === marker.databaseId &&
    (expected.installationId === undefined || expected.installationId === marker.installationId) && await enrollment.verify(marker);
}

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
    }, async intent => {
      const [{ default: storage }, inventoryEmpty] = await Promise.all([
        import('@react-native-async-storage/async-storage'), verifiedResetInventory(admission)]);
      const preference = await claimNativeMaintenancePreferences(storage);
      try {
        if (isScopedExpoGoOwner(admission) && (intent.kind !== 'reset-financial' ||
            !await verifyExpoGoEnrollment(admission, { databaseId: intent.scope }))) throw new Error('Reset owner unavailable');
        if (!await inventoryEmpty()) throw new Error('Notification inventory uncertain');
        await createMaintenanceIntentStore(storage, intent.scope).saveIntent({ ...intent, phase: 'abandoned' }, intent);
      } finally { preference.releaseVerified(); }
    });
    const reset = createSelectedContentsReset(candidate, async () => {
      const [inventoryEmpty, { default: storage }, crypto] = await Promise.all([
        verifiedResetInventory(admission), import('@react-native-async-storage/async-storage'), import('expo-crypto')]);
      return {
        storage, now: () => new Date().toISOString(),
        async random() { return Array.from(await crypto.getRandomBytesAsync(16), x => x.toString(16).padStart(2, '0')).join(''); },
        inventoryEmpty,
        readPreferences: async () => storage.multiGet([...BACKUP_PREFERENCE_KEYS]),
        ...(isScopedExpoGoOwner(admission)
          ? { verifyContentsOwner: (identity: FreshEnrollment) => verifyExpoGoEnrollment(admission, identity) }
          : { readBackupStatus: readNativeBackupLifecycleStatus }),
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
      /** When present, this runtime supports Contents Reset only. */
      verifyContentsOwner?(identity: FreshEnrollment): Promise<boolean>;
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
  let synchronization: { work: () => Promise<void>; settled?: () => boolean | void } | undefined;
  // Durable completion can outlive a mounted root. Keep released financial
  // capabilities separate from the remaining process-owned admission settlement.
  let settlement: {
    operationId: string; kind: ResetHoldBinding['kind'];
    claim: NonNullable<typeof retainedClaim>; preference: NonNullable<typeof heldPreference>;
    claimState: 'held' | 'released' | 'uncertain'; runtimeReleased: boolean;
    intent: Parameters<NonNullable<typeof retainedClaim>['release']>[0];
  } | undefined;
  let continuationRequested = false;
  async function finishSettlement(): Promise<boolean> {
    const pending = settlement;
    if (!pending || pending.claimState === 'uncertain') return false;
    try {
      if (pending.claimState === 'held') {
        try { await pending.claim.release(pending.intent); }
        catch (error) {
          // A lost release response is not permission to reuse a released claim.
          if (!pending.claim.isCurrent()) pending.claimState = 'uncertain';
          throw error;
        }
        pending.claimState = 'released';
      }
      if (!pending.runtimeReleased) {
        await owner.releaseMaintenanceRuntime();
        pending.runtimeReleased = true;
      }
      // Every async release has settled. Refresh only the current registration;
      // replacement during refresh requires its own refresh before admission.
      while (true) {
        const registration = synchronization;
        if (!registration) return false;
        if (pending.kind === 'reset-app') await registration.work();
        if (synchronization !== registration) continue;
        pending.preference.releaseVerified(() => {
          if (synchronization !== registration || registration.settled?.() === false ||
              synchronization !== registration) return false;
          owner.settleMaintenanceRuntime();
          return true;
        });
        // No await separates current-root verification and both fence releases.
        retainedClaim = undefined; heldPreference = undefined;
        retryKind = undefined; settlement = undefined;
        return true;
      }
    } catch { return false; }
  }
  function requestContinuation() {
    if (!settlement || !synchronization) return;
    if (busy) { continuationRequested = true; return; }
    void execute(undefined, true, settlement.kind);
  }
  let retryKind: ResetHoldBinding['kind'] | undefined;
  let nativeStatus: BackupLifecycleStatus = unknownBackupStatus();
  async function execute(hold?: object, recovering = false, expectedKind?: ResetHoldBinding['kind']) {
    if (busy) {
      if (recovering && settlement && (!expectedKind || expectedKind === settlement.kind)) continuationRequested = true;
      return false;
    }
    if (settlement) {
      if (!recovering || (expectedKind && expectedKind !== settlement.kind)) return false;
      busy = true;
      try { return await finishSettlement(); }
      finally {
        busy = false;
        if (continuationRequested) { continuationRequested = false; requestContinuation(); }
      }
    }
    if (!recovering && !binding) return false;
    if (!recovering && !reserveResetHold(hold, binding!)) return false;
    const issued = binding;
    busy = true;
    let target: Awaited<ReturnType<Awaited<ReturnType<typeof load>>['targetScratch']>> | undefined;
    let releaseUnstarted: (() => Promise<void>) | undefined;
    try {
      const native = await load();
      if (!await native.inventoryEmpty()) return false;
      const state = owner.getSnapshot();
      const recoveringStartup = state.status === 'maintenance-recovery';
      if (recovering && !recoveringStartup && !retainedClaim) return false;
      const identity = recoveringStartup ? null : retainedClaim ? await retainedClaim.read(readV13Identity) : await owner.inspectMaintenanceIdentity();
      const databaseId = recoveringStartup ? state.databaseId : identity?.databaseId;
      if (!databaseId) return false;
      const store = createMaintenanceIntentStore(native.storage, databaseId);
      const pending = await store.loadIntent();
      if (recovering && (!pending || pending.kind === 'restore' || pending.databaseAttempted !== true)) return false;
      if (native.verifyContentsOwner && (recovering ? pending?.kind : issued?.kind) !== 'reset-financial') return false;
      if (native.verifyContentsOwner && identity && !await native.verifyContentsOwner(identity)) return false;
      if (expectedKind && pending?.kind !== expectedKind) return false;
      if (recovering && pending && pending.kind !== 'restore') retryKind = pending.kind;
      if (!recovering && (!identity || !issued || binding !== issued || issued.databaseId !== identity.databaseId || issued.generation !== identity.generation ||
          (pending && !isTerminalMaintenance(pending)))) return false;
      const operationId = recovering ? pending!.id : issued!.operationId;
      const at = recovering ? pending!.createdAt : native.now();
      const claim = retainedClaim ?? (recoveringStartup ? await owner.claimCommittedRecovery() : await owner.claimMaintenance());
      retainedClaim = claim;
      const cancelUnstarted = 'cancelUnstarted' in claim ? claim.cancelUnstarted : undefined;
      if (!recovering && typeof cancelUnstarted === 'function') {
        releaseUnstarted = async () => {
          const observed = await store.loadIntent();
          const unchanged = JSON.stringify(observed) === JSON.stringify(pending);
          if (!unchanged && (!observed || observed.id !== operationId || !isUnattemptedReset(observed))) return;
          await cancelUnstarted(unchanged ? null : observed, async () => {
            if (JSON.stringify(await store.loadIntent()) !== JSON.stringify(observed)) throw new Error('Maintenance intent changed');
            if (!unchanged && observed && observed.phase !== 'abandoned') {
              if (native.verifyContentsOwner && (observed.kind !== 'reset-financial' ||
                  !identity || !await native.verifyContentsOwner(identity))) throw new Error('Reset owner unavailable');
              if (!await native.inventoryEmpty()) throw new Error('Notification inventory uncertain');
              await store.saveIntent({ ...observed, phase: 'abandoned' }, observed);
            }
          });
          heldPreference?.releaseVerified();
          retainedClaim = undefined;
          heldPreference = undefined;
        };
      }
      const preference = heldPreference ?? await native.claimPreferences();
      heldPreference = preference;
      const actual = await claim.read(readV13Identity);
      const inventoryEmpty = async () => (!native.verifyContentsOwner ||
        (actual.databaseId === databaseId && await native.verifyContentsOwner(actual))) && await native.inventoryEmpty();
      if (native.verifyContentsOwner && !await inventoryEmpty()) throw new Error('Reset owner changed');
      const receipt = recovering ? await claim.read(session => session.first<MaintenanceReceipt>(
        'SELECT version,status,operationId,scope,kind,databaseId,generation,createdAt,sourceDigest,targetDigest,artifactId FROM reset_operation_receipts WHERE operationId=?', [operationId])) : null;
      const generation = recovering ? receipt?.generation : actual.generation;
      if (generation === undefined) throw new Error('Recovery receipt unavailable');
      target = await native.targetScratch(operationId);
      const current = () => claim.isCurrent() && preference.isCurrent();
      const complete = (recovering ? pending!.kind : issued!.kind) === 'reset-app';
      const registration = synchronization;
      const live = () => !!registration && synchronization === registration;
      if (complete && !registration) throw new Error('Live preference owner unavailable');
      const eligible = async () => !!native.readBackupStatus && completeResetStatusEligible(await native.readBackupStatus(actual));
      if (complete && !await eligible()) throw new Error('Backup obligations unavailable');
      const options = {
        owner: claim, scratch: native.scratch, targetScratch: target.open,
        readPreferences: preference.read, identity: { databaseId, generation }, at,
        holdBinding: () => binding,
        ports: {
          scope: databaseId, prerequisites: async () => current() && await inventoryEmpty() &&
            (!complete || await eligible() && live()) ? [] : ['Native eligibility unavailable'],
          async claimExclusive() { if (!current()) throw new Error('Maintenance claim unavailable'); }, isCurrent: current,
          loadIntent: store.loadIntent, saveIntent: store.saveIntent,
          async cleanupNotifications() { return await inventoryEmpty() ? 'verified-clean' : 'uncertain'; },
          async reconcileNotifications() { return await inventoryEmpty() ? 'verified' : 'uncertain'; },
          async replaceAndVerifyGeneration() { const intent = await store.loadIntent(); if (!intent) throw new Error('Intent unavailable'); await claim.advance(intent); },
          async releaseVerified() {
            const intent = await store.loadIntent();
            if (!intent || !await inventoryEmpty() || JSON.stringify(await preference.read()) !== JSON.stringify(intent.preferences)) throw new Error('Completion unavailable');
            settlement = { operationId, kind: intent.kind as ResetHoldBinding['kind'],
              claim, preference, claimState: 'held', runtimeReleased: false, intent };
            retryKind = settlement.kind;
            if (!await finishSettlement()) throw new Error('Admission settlement pending');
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
      try {
        await target.dispose(); target = undefined;
        const ok = recovering ? await engine.resume() : await engine.start({ id: operationId, hold });
        if (!ok) {
          const observed = await store.loadIntent();
          if (observed?.id === operationId && observed.databaseAttempted === true) {
            retryKind = complete ? 'reset-app' : 'reset-financial';
          }
        }
        return ok;
      }
      finally { await engine.close(); }
    } catch { return false; }
    finally {
      try { await target?.dispose(); } catch { /* Dispose only operation scratch. */ }
      if (retainedClaim && releaseUnstarted && !settlement) {
        try { await releaseUnstarted(); } catch { /* Keep quarantine on uncertainty. */ }
      }
      binding = null;
      busy = false;
      if (continuationRequested) { continuationRequested = false; requestContinuation(); }
    }
  }
  return Object.freeze({
    bindLiveSynchronization(work: () => Promise<void>, settled?: () => boolean | void) {
      if (synchronization) return null;
      const registration = { work, settled };
      synchronization = registration;
      requestContinuation();
      return () => { if (synchronization === registration) synchronization = undefined; };
    },
    getBinding: () => binding,
    getRetryKind: () => retryKind,
    getStatus: () => status,
    getNativeStatus: () => ({ ...nativeStatus }),
    invalidate() { epoch++; binding = null; },
    async prepare(kind: 'reset-financial' | 'reset-app') {
      const stamp = ++epoch; binding = null;
      if (busy || settlement) return false;
      if (kind === 'reset-app') nativeStatus = unknownBackupStatus();
      try {
        const native = await load(), identity = await owner.inspectMaintenanceIdentity();
        if (!identity || !await native.inventoryEmpty()) return false;
        if (native.verifyContentsOwner && (kind !== 'reset-financial' || !await native.verifyContentsOwner(identity))) return false;
        if (kind === 'reset-app') {
          const observed = native.readBackupStatus ? await native.readBackupStatus(identity) : unknownBackupStatus();
          if (epoch !== stamp || busy) return false;
          nativeStatus = observed;
          if (!completeResetStatusEligible(nativeStatus)) return false;
        }
        const store = createMaintenanceIntentStore(native.storage, identity.databaseId);
        const pending = await store.loadIntent();
        if (pending && !isTerminalMaintenance(pending)) return false;
        const operationId = await native.random(), uiSession = await native.random();
        if (epoch !== stamp || busy) return false;
        binding = Object.freeze({ operationId, uiSession, kind, databaseId: identity.databaseId, generation: identity.generation });
        return true;
      } catch { return false; }
    },
    execute: (hold: object) => execute(hold),
    resume: (kind?: ResetHoldBinding['kind']) => execute(undefined, true, kind),
  });
}
