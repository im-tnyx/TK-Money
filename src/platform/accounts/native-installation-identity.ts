/** Installation continuity only; this is neither device attestation nor owner
 * authorization. A missing identity on an existing database is never repaired. */
export type InstallationIdentityStore = Readonly<{
  read(): Promise<string | null>;
  write(value: string): Promise<void>;
  random(size: number): Promise<Uint8Array>;
}>;

const KEY = 'tkmoney.maintenance.installation.v1';
const ENROLLMENT_KEY = 'tkmoney.maintenance.fresh-enrollment.v1';
const valid = (value: string) => /^[a-f0-9]{32}$/.test(value);
const hex = (bytes: Uint8Array) => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');

export function createInstallationIdentity(port: InstallationIdentityStore) {
  return Object.freeze({
    async verify(expected?: string): Promise<string> {
      const value = await port.read();
      if (!value || !valid(value) || (expected !== undefined && value !== expected)) {
        throw new Error('Installation identity unavailable');
      }
      return value;
    },
    /** Only a separately verified fresh empty installation may issue an ID. */
    async issueFresh(freshEmpty: boolean): Promise<string> {
      if (!freshEmpty || await port.read() !== null) throw new Error('Installation enrollment unavailable');
      const bytes = await port.random(16);
      if (!(bytes instanceof Uint8Array) || bytes.length !== 16) throw new Error('Installation random unavailable');
      const value = hex(bytes);
      if (!valid(value)) throw new Error('Installation random unavailable');
      await port.write(value);
      if (await port.read() !== value) throw new Error('Installation identity readback unavailable');
      return value;
    },
  });
}

export type FreshEnrollment = Readonly<{ installationId: string; databaseId: string }>;
type EnrollmentRecord = FreshEnrollment & Readonly<{ genesisPending?: true }>;
export type FreshEnrollmentPort = Readonly<{
  read(key: string): Promise<string | null>;
  write(key: string, value: string): Promise<void>;
  random(size: number): Promise<Uint8Array>;
}>;
function parseEnrollment(raw: string): EnrollmentRecord {
  const value: unknown = JSON.parse(raw);
  const fields = value && typeof value === 'object' ? Object.keys(value).sort().join(',') : '';
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      (fields !== 'databaseId,installationId' &&
        (fields !== 'databaseId,genesisPending,installationId' || (value as EnrollmentRecord).genesisPending !== true)) ||
      !valid((value as FreshEnrollment).installationId) || !valid((value as FreshEnrollment).databaseId)) {
    throw new Error('Fresh enrollment unavailable');
  }
  return value as EnrollmentRecord;
}
/** A retained marker is written before the installation ID, so interruption
 * can complete the same enrollment. Only the selected owner's empty V0 probe
 * may authorize a new marker; existing nonempty files require this marker. */
export function createFreshEnrollment(port: FreshEnrollmentPort) {
  async function readRecord(): Promise<EnrollmentRecord | null> {
    const raw = await port.read(ENROLLMENT_KEY);
    return raw === null ? null : parseEnrollment(raw);
  }
  const identityOf = ({ installationId, databaseId }: FreshEnrollment): FreshEnrollment => ({ installationId, databaseId });
  async function readMarker(): Promise<FreshEnrollment | null> {
    const record = await readRecord();
    return record && identityOf(record);
  }
  return Object.freeze({
    readMarker,
    async prepareFresh(verifiedEmptyV0: boolean, initialize?: (identity: FreshEnrollment) => Promise<void>): Promise<FreshEnrollment> {
      const retained = await readRecord();
      async function complete(record: EnrollmentRecord) {
        const identity = identityOf(record);
        if (record.genesisPending && verifiedEmptyV0 && initialize) {
          await initialize(identity);
          await port.write(ENROLLMENT_KEY, JSON.stringify(identity));
          if (JSON.stringify(await readRecord()) !== JSON.stringify(identity)) throw new Error('Genesis enrollment readback unavailable');
        }
        return identity;
      }
      if (retained) {
        const installed = await port.read(KEY);
        if (installed === null) {
          await port.write(KEY, retained.installationId);
          if (await port.read(KEY) !== retained.installationId) throw new Error('Installation readback unavailable');
        } else if (installed !== retained.installationId) throw new Error('Installation identity conflict');
        return complete(retained);
      }
      if (!verifiedEmptyV0 || await port.read(KEY) !== null) throw new Error('Fresh enrollment unavailable');
      const installation = await port.random(16), database = await port.random(16);
      if (installation.length !== 16 || database.length !== 16) throw new Error('Identity random unavailable');
      const value: EnrollmentRecord = { installationId: hex(installation), databaseId: hex(database),
        ...(initialize ? { genesisPending: true as const } : {}) };
      await port.write(ENROLLMENT_KEY, JSON.stringify(value));
      if (JSON.stringify(await readRecord()) !== JSON.stringify(value)) throw new Error('Enrollment readback unavailable');
      await port.write(KEY, value.installationId);
      if (await port.read(KEY) !== value.installationId) throw new Error('Installation readback unavailable');
      return complete(value);
    },
    async verify(expected: FreshEnrollment): Promise<boolean> {
      const marker = await readMarker();
      return !!marker && marker.installationId === expected.installationId &&
        marker.databaseId === expected.databaseId && await port.read(KEY) === expected.installationId;
    },
  });
}

/** Existing installed Expo packages; no native read or write on import. */
export async function openNativeInstallationIdentity() {
  const sdk = await import('expo-secure-store');
  const crypto = await import('expo-crypto');
  const options = { keychainService: KEY, keychainAccessible: sdk.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    requireAuthentication: false } as const;
  if (!await sdk.isAvailableAsync()) throw new Error('Installation storage unavailable');
  return createInstallationIdentity({
    read: () => sdk.getItemAsync(KEY, options),
    write: (value: string) => sdk.setItemAsync(KEY, value, options),
    random: (size: number) => crypto.getRandomBytesAsync(size),
  });
}

async function nativeEnrollmentPort(): Promise<FreshEnrollmentPort> {
  const sdk = await import('expo-secure-store');
  const crypto = await import('expo-crypto');
  const options = { keychainService: KEY, keychainAccessible: sdk.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    requireAuthentication: false } as const;
  if (!await sdk.isAvailableAsync()) throw new Error('Installation storage unavailable');
  return {
    read: key => sdk.getItemAsync(key, options),
    write: (key, value) => sdk.setItemAsync(key, value, options),
    random: size => crypto.getRandomBytesAsync(size),
  };
}

/** Never switch an enrolled experience to a newly created file. An unavailable
 * native store or a retained maintenance intent also blocks first creation. */
export async function assertNoRetainedExpoGoInstallation() {
  const port = await nativeEnrollmentPort();
  const { default: storage } = await import('@react-native-async-storage/async-storage');
  if (await port.read(KEY) !== null || await port.read(ENROLLMENT_KEY) !== null ||
      (await storage.getAllKeys()).some(key => key.startsWith('data-maintenance-intent-v1:'))) {
    throw new Error('Retained installation requires its original database');
  }
}

export async function openNativeFreshEnrollment() {
  const enrollment = createFreshEnrollment(await nativeEnrollmentPort());
  return withBackupGenesis(enrollment, async identity => {
    const { openNativeBackupOwnerLifecycle } = await import('../backup/native-lifecycle-status');
    const { preferenceAdmission } = await import('../../data/preferences/preference-admission');
    const claim = await preferenceAdmission.claimMaintenance();
    try { await claim.run(async () => (await openNativeBackupOwnerLifecycle()).initializeFresh(identity, true)); }
    finally { claim.releaseVerified(); }
  });
}

/** A fresh V0 marker carries the original enrollment through a genesis interruption. */
export function withBackupGenesis(enrollment: ReturnType<typeof createFreshEnrollment>,
    initialize: (identity: FreshEnrollment) => Promise<void>) {
  return Object.freeze({ ...enrollment, prepareFresh: (verifiedEmptyV0: boolean) => enrollment.prepareFresh(verifiedEmptyV0, initialize) });
}
