import { createMaintenanceCoordinator, financialDigest, type MaintenancePorts, type MaintenanceIntent } from './coordinator';
import { createIsolatedV12ReceiptAdapter, createOwnedV12ReceiptAdapter,
  type OwnedV12MaintenanceSession } from './sqlite-receipt-adapter';
import { captureIsolatedV12FinancialImage, prepareResetImage, replaceIsolatedV12FinancialImage, sameFinancialImage } from './financial-image';
import { applyPreferenceImage, resetPreferencePolicy, verifiedMainCurrency, type PreferencePort } from './preference-policy';
import { defaultAutomaticSettings, type AutomaticSettings } from '../automatic-backup/policy';
import type { PreferenceSnapshot } from '../backup/preference-keys';
import type { ReadSession, SqliteDriver } from '../sqlite/database';
import type { MaintenanceDatabaseIdentity } from './atomic-receipt';
import type { BackupPayload } from '../backup/container';
import type { ResetHoldBinding } from './reset-hold';

type External = Omit<MaintenancePorts, 'currentDigest' | 'receipt' | 'applyOnce' | 'applyPreferences' |
  'verifyComplete' | 'prepareRecoveryBackup' | 'verifyRecoveryBackup'>;
/** Disposable synthetic V12 only. Caller supplies exclusive Stage C ownership,
 * retained intent/notification ports and independent database identity.
 * There is no native opener, backup-first port or UI registration. */
type Options = {
  driver: SqliteDriver;
  scratch(): Promise<SqliteDriver>;
  targetScratch(): Promise<SqliteDriver>;
  readPreferences(): Promise<PreferenceSnapshot>;
  identity: Pick<MaintenanceDatabaseIdentity, 'databaseId' | 'generation'>;
  ports: External;
  at: string;
  retainedTarget?: BackupPayload;
  holdBinding?(): ResetHoldBinding | null;
};
type OwnerBoundOptions = Omit<Options, 'driver'> & { owner: OwnedV12MaintenanceSession };
/** Synthetic effects only. Recovery verification includes unresolved backup
 * obligations and independent recovery of all retained encrypted artifacts.
 * Local disconnection is idempotent with durable state readback. No credential
 * deletion, provider sign-out or remote revocation capability is accepted. */
export type IsolatedCompleteResetLifecycle = Readonly<{
  preferences: PreferencePort;
  recoveryVerified(): Promise<boolean>;
  readAutomatic(): Promise<AutomaticSettings>;
  writeAutomatic(value: AutomaticSettings): Promise<void>;
  stopBackground(): Promise<void>;
  connectionState(): Promise<'connected' | 'disconnected' | 'unknown'>;
  disconnectLocal(): Promise<void>;
}>;

export function createIsolatedContentsReset(options: Options) {
  return createReset(options);
}

export function createIsolatedCompleteReset(options: Options & { complete: IsolatedCompleteResetLifecycle }) {
  return createReset(options, options.complete);
}

/** Synthetic composition test seam for the existing V12/V13 owner's claimed queue.
 * Native identity, durable admission and OS ownership remain separate blockers. */
export function createIsolatedOwnerBoundContentsReset(options: OwnerBoundOptions) {
  return createReset(options);
}

export function createIsolatedOwnerBoundCompleteReset(options: OwnerBoundOptions & { complete: IsolatedCompleteResetLifecycle }) {
  return createReset(options, options.complete);
}

async function createReset(options: Options | OwnerBoundOptions, complete?: IsolatedCompleteResetLifecycle) {
  const kind = complete ? 'reset-app' : 'reset-financial';
  async function requireRecovery() {
    if (complete && !await complete.recoveryVerified()) throw new Error('Independent recovery unavailable');
  }
  await requireRecovery(); // Before scratch preparation or destructive admission.
  const originalPreferences = await options.readPreferences();
  const preferences = resetPreferencePolicy(kind, originalPreferences);
  const canonicalTarget = await prepareResetImage(verifiedMainCurrency(preferences), preferences, options.at, options.targetScratch);
  const target = options.retainedTarget ? structuredClone(options.retainedTarget) : canonicalTarget;
  if (!sameFinancialImage(target.database, canonicalTarget.database) ||
      JSON.stringify(target.preferences) !== JSON.stringify(preferences) || target.createdAt !== options.at) {
    throw new Error('Retained reset target changed');
  }
  const assertPreferences = async () => {
    if (JSON.stringify(await options.readPreferences()) !== JSON.stringify(preferences)) throw new Error('Preferences changed');
  };
  const image = async (session: ReadSession) => {
    if (!complete) await assertPreferences();
    const actual = await captureIsolatedV12FinancialImage(session, preferences, options.at, options.scratch);
    // SQLite commits before preferences. The target binding uses intended
    // preferences, while final completion separately reads the actual keys.
    if (complete && !sameFinancialImage(actual.database, target.database)) {
      return { ...actual, preferences: originalPreferences };
    }
    return actual;
  };
  const operations = {
    async observe(session) { return { ...options.identity, sourceDigest: financialDigest(await image(session)) }; },
    async mutate(session, intent) {
      if (!complete) await assertPreferences();
      else {
        await requireRecovery();
        if (JSON.stringify(await options.readPreferences()) !== JSON.stringify(originalPreferences)) throw new Error('Preferences changed');
      }
      if (intent.kind !== kind || intent.targetDigest !== financialDigest(target)) throw new Error('Reset target mismatch');
      await replaceIsolatedV12FinancialImage(session, target, options.scratch);
    },
    async verifyPost(session) { return sameFinancialImage((await image(session)).database, target.database); },
  } satisfies Parameters<typeof createOwnedV12ReceiptAdapter>[1];
  const adapter = 'owner' in options
    ? createOwnedV12ReceiptAdapter(options.owner, operations)
    : createIsolatedV12ReceiptAdapter({ driver: options.driver, isCurrent: options.ports.isCurrent, ...operations });
  // Reads use the same authoritative owner queue via adapter observations.
  // Receipt reconciliation requires complete target evidence, never digest alone.
  const observe = async (intent: MaintenanceIntent) => adapter.reconcile(intent, {
    ...options.identity, sourceDigest: intent.sourceDigest,
  });
  let source: string | undefined;
  if ('owner' in options) {
    source = financialDigest(await options.owner.read(image));
  } else {
    const original = options.driver;
    // The isolated driver path predates the claimed owner queue.
    await original.exec('PRAGMA foreign_keys = ON');
    await original.exec('BEGIN');
    try { source = financialDigest(await image(original)); await original.exec('COMMIT'); }
    catch (error) { await original.exec('ROLLBACK'); await original.close(); throw error; }
  }
  const ports: MaintenancePorts = {
    ...options.ports,
    ...(options.holdBinding ? { resetHoldBinding: options.holdBinding } : {}),
    async prerequisites() {
      const blockers = await options.ports.prerequisites();
      if (complete && !await complete.recoveryVerified()) return [...blockers, 'Independent recovery unavailable'];
      return blockers;
    },
    async currentDigest() { if (!complete) await assertPreferences(); return source!; },
    async receipt() {
      const intent = await options.ports.loadIntent();
      if (!intent) return { status: 'unknown' };
      const result = await observe(intent);
      if (result === 'committed') {
        source = intent.targetDigest;
        return { status: 'committed', operationId: intent.id, targetDigest: intent.targetDigest };
      }
      return { status: intent.databaseAttempted ? 'unknown' : 'missing' };
    },
    async applyOnce(intent) {
      const result = await adapter.run(intent, { ...options.identity, sourceDigest: intent.sourceDigest });
      if (result !== 'committed' && result !== 'already-committed') throw new Error('Reset outcome uncertain');
      source = intent.targetDigest;
    },
    async applyPreferences() {
      if (complete) {
        const requireOwner = () => {
          if (!options.ports.isCurrent()) throw new Error('Maintenance owner changed');
        };
        requireOwner();
        await requireRecovery();
        await applyPreferenceImage({
          read: complete.preferences.read,
          async set(key, value) { requireOwner(); await complete.preferences.set(key, value); requireOwner(); },
          async remove(key) { requireOwner(); await complete.preferences.remove(key); requireOwner(); },
        }, preferences);
        requireOwner();
        await complete.stopBackground();
        requireOwner();
        const defaults = defaultAutomaticSettings();
        if (JSON.stringify(await complete.readAutomatic()) !== JSON.stringify(defaults)) await complete.writeAutomatic(defaults);
        if (JSON.stringify(await complete.readAutomatic()) !== JSON.stringify(defaults)) throw new Error('Automatic backup Off unverified');
        await requireRecovery();
        requireOwner();
        const state = await complete.connectionState();
        if (state === 'unknown') throw new Error('Connection outcome unknown');
        if (state === 'connected') await complete.disconnectLocal();
        requireOwner();
        if (await complete.connectionState() !== 'disconnected') throw new Error('Local disconnect unverified');
        await requireRecovery();
      }
      await assertPreferences();
    },
    async verifyComplete(intent) {
      await assertPreferences();
      if (await observe(intent) !== 'committed') throw new Error('Reset completion unverified');
      if (complete) {
        await requireRecovery();
        if (JSON.stringify(await complete.readAutomatic()) !== JSON.stringify(defaultAutomaticSettings()) ||
            await complete.connectionState() !== 'disconnected') throw new Error('Fresh setup unverified');
      }
    },
  };
  const coordinator = createMaintenanceCoordinator(ports);
  return Object.freeze({
    get target() { return structuredClone(target); },
    start: (request: { id: string; typed?: string; hold?: unknown }) => coordinator.start({
      ...request, kind, createdAt: options.at, artifactId: null,
    }, target),
    resume: () => coordinator.resume(target),
    close: async () => { if ('close' in adapter && typeof adapter.close === 'function') await adapter.close(); },
  });
}
