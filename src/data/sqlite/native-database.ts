import { CASH_JOURNAL_MIGRATIONS } from './cash-journal-migrations';
import { createSqliteDatabase, SqliteFoundationError, type SqliteDriver } from './database';
import { createExpoSqliteOpener, type ExpoSqliteLocation, type ExpoSqliteOpen } from './expo-driver';
import { isExpoGoScopedDatabaseDirectory, isIssuedV10RuntimeAdmission, isScopedExpoGoOwner,
  type V10RuntimeAdmission } from '../../platform/accounts/v10-runtime-admission';
import { readExpoGoLocation, verifyDatabaseList } from '../../platform/accounts/expo-go-storage';
import { assertNoRetainedExpoGoInstallation } from '../../platform/accounts/native-installation-identity';

/** Actual package binding. The locked SDK declaration must satisfy our adapter contract. */
const openNativeDatabase: ExpoSqliteOpen = async (name, options, directory) => {
  const { openDatabaseAsync } = await import('expo-sqlite');
  return openDatabaseAsync(name, options, directory);
};

/** One composition owner supplies an approved private location and owns the manager.
 * Construction neither imports the native runtime nor opens a database. No default
 * location, backup policy, encryption or production activation is implied here.
 */
export function createNativeSqliteDatabase(location: ExpoSqliteLocation) {
  if (location.name === SYNTHETIC_CASH_DATABASE_NAME || location.name === SYNTHETIC_V10_DEVELOPMENT_DATABASE_NAME) {
    throw new SqliteFoundationError('unusable');
  }
  return createSqliteDatabase(createExpoSqliteOpener(openNativeDatabase, location));
}

/** Reserved, unencrypted development-only fixture. Never accept a production location. */
export const SYNTHETIC_CASH_DATABASE_NAME = 'tk-money-c1i-synthetic-cash-v2.db';
/** New synthetic development file; never a retained V3 migration target or production location. */
export const SYNTHETIC_V10_DEVELOPMENT_DATABASE_NAME = 'tk-money-development-accounts-v10.db';

const REGISTRY_KEY = Symbol.for('tk-money.synthetic-cash.native-owner');
type OwnerVersion = 'v3' | 'v10' | 'v10-development';
type Lease = object;
type Registry = Readonly<{
  version: 2;
  admitted(version: OwnerVersion): object | undefined;
  admit(version: OwnerVersion, owner: object): void;
  claim(owner: object): Lease;
  owns(lease: Lease): boolean;
  current(lease: Lease): boolean;
  releasable(lease: Lease): boolean;
  release(lease: Lease): void;
  fail(): void;
  beginV3Retirement(owner: object): void;
  completeV3Retirement(owner: object): void;
}>;

/** Fixed key and guarded version survive module re-evaluation in one JS runtime. */
function registryFor(runtime: object): Registry {
  const existing = Object.getOwnPropertyDescriptor(runtime, REGISTRY_KEY);
  if (existing) {
    const value = existing.value as Partial<Registry> | undefined;
    if (existing.configurable || existing.writable || !value || value.version !== 2 ||
        !Object.isFrozen(value) || typeof value.admitted !== 'function' || typeof value.admit !== 'function' ||
        typeof value.claim !== 'function' || typeof value.owns !== 'function' ||
        typeof value.current !== 'function' || typeof value.releasable !== 'function' ||
        typeof value.release !== 'function' || typeof value.fail !== 'function' ||
        typeof value.beginV3Retirement !== 'function' || typeof value.completeV3Retirement !== 'function') {
      throw new SqliteFoundationError('unusable');
    }
    return value as Registry;
  }
  let mode: OwnerVersion | undefined;
  let composition: object | undefined;
  let active: Lease | undefined;
  let terminal = false;
  let retiring = false;
  const registry: Registry = Object.freeze({
    version: 2 as const,
    admitted(version: OwnerVersion): object | undefined {
      if (terminal || retiring || (mode && mode !== version)) throw new SqliteFoundationError('unusable');
      return composition;
    },
    admit(version: OwnerVersion, owner: object): void {
      if (terminal || retiring || composition || active || mode) throw new SqliteFoundationError('unusable');
      mode = version;
      composition = owner;
    },
    claim(owner: object): Lease {
      if (terminal || retiring || active || !composition || composition !== owner) throw new SqliteFoundationError('unusable');
      return active = Object.freeze({});
    },
    owns(lease: Lease): boolean { return active === lease; },
    current(lease: Lease): boolean { return !terminal && !retiring && active === lease; },
    releasable(lease: Lease): boolean { return !terminal && active === lease; },
    release(lease: Lease): void {
      if (terminal || active !== lease) throw new SqliteFoundationError('unusable');
      active = undefined;
    },
    fail(): void { terminal = true; },
    beginV3Retirement(owner: object): void {
      if (terminal || retiring || mode !== 'v3' || composition !== owner) throw new SqliteFoundationError('unusable');
      retiring = true; // Stop new opens before awaiting owner.close().
    },
    completeV3Retirement(owner: object): void {
      if (!retiring || terminal || active || composition !== owner) throw new SqliteFoundationError('unusable');
      terminal = true; // V10 admission requires a fresh process/runtime.
    },
  });
  try { Object.defineProperty(runtime, REGISTRY_KEY, { value: registry, configurable: false, writable: false }); }
  catch { throw new SqliteFoundationError('unusable'); }
  return registry;
}

/** The registry retains the actual composition across module re-evaluation.
 * Construction is synchronous and must bind its own opener before returning. */
export function getOrCreateSyntheticComposition<T extends object>(version: OwnerVersion, create: () => T): T {
  return getOrCreateComposition(version, create, globalThis);
}

function getOrCreateComposition<T extends object>(version: OwnerVersion, create: () => T, runtime: object): T {
  const registry = registryFor(runtime);
  const existing = registry.admitted(version);
  if (existing) return existing as T;
  try {
    const owner = create();
    if (registry.admitted(version) !== owner) throw new SqliteFoundationError('unusable');
    return owner;
  } catch (error) {
    registry.fail();
    throw error;
  }
}

/** Call only at the approved full-process-restart handoff. Failed or uncertain
 * close latches this runtime; it never admits V10 or retries V3. */
type RetiringV3Owner = Readonly<{ close(): Promise<boolean>; getSnapshot(): { status: string } }>;
export async function retireSyntheticV3ForRestart(owner: RetiringV3Owner): Promise<boolean> {
  return retireV3ForRestart(owner, globalThis);
}

/** Isolated driver fixture only; cannot select the actual native file opener. */
export async function retireIsolatedSyntheticV3ForRestart(owner: RetiringV3Owner, runtime: object): Promise<boolean> {
  return retireV3ForRestart(owner, runtime);
}

async function retireV3ForRestart(owner: RetiringV3Owner, runtime: object): Promise<boolean> {
  let registry: Registry;
  try { registry = registryFor(runtime); registry.beginV3Retirement(owner); }
  catch { return false; }
  try {
    if (!await owner.close() || owner.getSnapshot().status !== 'closed') throw new SqliteFoundationError('unusable');
    registry.completeV3Retirement(owner);
    return true;
  } catch {
    registry.fail();
    return false;
  }
}

/** Runtime lease acquired before native open. Uncertain open, rollback, close
 * or racing close retains terminal ownership. */
export function createProcessExclusiveConnectionOpener(
  open: () => Promise<SqliteDriver>, options: Readonly<{ owner: object; version: OwnerVersion; runtime?: object }>,
): () => Promise<SqliteDriver> {
  const registry = registryFor(options.runtime ?? globalThis);
  registry.admit(options.version, options.owner);
  return async () => {
    const lease = registry.claim(options.owner);
    let raw: SqliteDriver;
    try { raw = await open(); }
    catch { registry.fail(); throw new SqliteFoundationError('unusable'); }
    let closed = false;
    let closing = false;
    let active = 0;
    const live = () => {
      if (closed || closing || !registry.current(lease)) throw new SqliteFoundationError('unusable');
    };
    function perform<T>(operation: () => Promise<T>): Promise<T> {
      try { live(); }
      catch (error) { return Promise.reject(error); }
      active++;
      return Promise.resolve().then(() => { live(); return operation(); }).finally(() => { active--; });
    }
    return Object.freeze<SqliteDriver>({
      exec: sql => perform(async () => {
        try { await raw.exec(sql); }
        catch (error) { if (sql === 'ROLLBACK') registry.fail(); throw error; }
      }),
      first: <T>(sql: string, params: Parameters<SqliteDriver['first']>[1]) => perform(() => raw.first<T>(sql, params)),
      all: <T>(sql: string, params: Parameters<SqliteDriver['all']>[1]) => perform(() => raw.all<T>(sql, params)),
      run: (sql, params) => perform(() => raw.run(sql, params)),
      async close() {
        if (closed) return;
        if (closing || !registry.owns(lease)) throw new SqliteFoundationError('unusable');
        closing = true;
        if (active) { registry.fail(); throw new SqliteFoundationError('unusable'); }
        try { await raw.close(); closed = true; if (registry.releasable(lease)) registry.release(lease); }
        catch { registry.fail(); throw new SqliteFoundationError('unusable'); }
      },
    });
  };
}

/** The raw native opener is reachable only through an admitted composition's
 * private capability. It never creates a manager or claims another owner. */
async function openReservedSyntheticRaw(): Promise<SqliteDriver> {
  const { defaultDatabaseDirectory } = await import('expo-sqlite');
  if (typeof defaultDatabaseDirectory !== 'string' || !defaultDatabaseDirectory.trim()) throw new Error('Synthetic directory unavailable');
  return createExpoSqliteOpener(openNativeDatabase, { name: SYNTHETIC_CASH_DATABASE_NAME, directory: defaultDatabaseDirectory })();
}

const openedExpoGoFiles = new WeakMap<V10RuntimeAdmission, string>();

export async function verifySelectedExpoGoFile(admission: V10RuntimeAdmission) {
  const name = SYNTHETIC_V10_DEVELOPMENT_DATABASE_NAME;
  const { path, file, preview } = await readExpoGoLocation(admission, name);
  return preview && openedExpoGoFiles.get(admission) === path + '/' + name && file.exists && file.size > 0;
}

/** Fixed independent filename, same private SDK directory and canonical runtime lease.
 * No retained-file read, copy, reset, fallback or production location is selected. */
async function openV10DevelopmentSyntheticRaw(admission?: V10RuntimeAdmission): Promise<SqliteDriver> {
  if (isScopedExpoGoOwner(admission)) {
    const name = SYNTHETIC_V10_DEVELOPMENT_DATABASE_NAME;
    const { directory, path, file } = await readExpoGoLocation(admission, name);
    const expected = path + '/' + name;
    const previous = openedExpoGoFiles.get(admission);
    if (previous && (expected !== previous || !file.exists)) throw new SqliteFoundationError('unusable');
    if (!file.exists) await assertNoRetainedExpoGoInstallation();
    const driver = await createExpoSqliteOpener(openNativeDatabase, { name, directory })();
    try {
      verifyDatabaseList(await driver.all('PRAGMA database_list', []), expected);
      if (!file.exists) throw new SqliteFoundationError('unusable');
      openedExpoGoFiles.set(admission, expected);
      return driver;
    } catch (error) { await driver.close(); throw error; }
  }
  const { defaultDatabaseDirectory } = await import('expo-sqlite');
  if (typeof defaultDatabaseDirectory !== 'string' || !defaultDatabaseDirectory.trim()) throw new Error('Synthetic directory unavailable');
  if (admission?.kind === 'expo-go-preview' && (!admission.scopeKey ||
      !isExpoGoScopedDatabaseDirectory(admission.platform, admission.scopeKey, defaultDatabaseDirectory))) {
    throw new SqliteFoundationError('unusable');
  }
  return createExpoSqliteOpener(openNativeDatabase, { name: SYNTHETIC_V10_DEVELOPMENT_DATABASE_NAME, directory: defaultDatabaseDirectory })();
}

export function createReservedSyntheticConnectionOpener(owner: object, version: OwnerVersion, admission?: V10RuntimeAdmission) {
  const dev = typeof __DEV__ !== 'undefined' && __DEV__;
  if (version !== 'v10-development' && admission) throw new SqliteFoundationError('unusable');
  if ((!dev && (version !== 'v10-development' || !isIssuedV10RuntimeAdmission(admission) ||
      admission.kind !== 'expo-go-preview')) || (admission && !isIssuedV10RuntimeAdmission(admission))) {
    throw new Error('Synthetic storage is development only');
  }
  switch (version) {
    case 'v3':
    case 'v10':
      if (!dev || admission) throw new SqliteFoundationError('unusable');
      return createProcessExclusiveConnectionOpener(openReservedSyntheticRaw, { owner, version });
    case 'v10-development':
      return createProcessExclusiveConnectionOpener(() => openV10DevelopmentSyntheticRaw(admission), { owner, version });
    default:
      throw new SqliteFoundationError('unusable');
  }
}

/** Legacy fixture manager requires an already owned opener; it cannot mint an
 * independent capability to the reserved file. */
export function createSyntheticCashDatabase(open: () => Promise<SqliteDriver>) {
  if (typeof __DEV__ === 'undefined' || !__DEV__) throw new Error('Synthetic storage is development only');
  return createSqliteDatabase(open, CASH_JOURNAL_MIGRATIONS);
}
