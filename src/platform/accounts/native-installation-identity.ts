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
export type FreshEnrollmentPort = Readonly<{
  read(key: string): Promise<string | null>;
  write(key: string, value: string): Promise<void>;
  random(size: number): Promise<Uint8Array>;
}>;
function parseEnrollment(raw: string): FreshEnrollment {
  const value: unknown = JSON.parse(raw);
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).sort().join(',') !== 'databaseId,installationId' ||
      !valid((value as FreshEnrollment).installationId) || !valid((value as FreshEnrollment).databaseId)) {
    throw new Error('Fresh enrollment unavailable');
  }
  return value as FreshEnrollment;
}
/** A retained marker is written before the installation ID, so interruption
 * can complete the same enrollment. Only the selected owner's empty V0 probe
 * may authorize a new marker; existing nonempty files require this marker. */
export function createFreshEnrollment(port: FreshEnrollmentPort) {
  async function readMarker(): Promise<FreshEnrollment | null> {
    const raw = await port.read(ENROLLMENT_KEY);
    return raw === null ? null : parseEnrollment(raw);
  }
  return Object.freeze({
    readMarker,
    async prepareFresh(verifiedEmptyV0: boolean): Promise<FreshEnrollment> {
      const retained = await readMarker();
      if (retained) {
        const installed = await port.read(KEY);
        if (installed === null) {
          await port.write(KEY, retained.installationId);
          if (await port.read(KEY) !== retained.installationId) throw new Error('Installation readback unavailable');
        } else if (installed !== retained.installationId) throw new Error('Installation identity conflict');
        return retained;
      }
      if (!verifiedEmptyV0 || await port.read(KEY) !== null) throw new Error('Fresh enrollment unavailable');
      const installation = await port.random(16), database = await port.random(16);
      if (installation.length !== 16 || database.length !== 16) throw new Error('Identity random unavailable');
      const value = { installationId: hex(installation), databaseId: hex(database) };
      await port.write(ENROLLMENT_KEY, JSON.stringify(value));
      if (JSON.stringify(await readMarker()) !== JSON.stringify(value)) throw new Error('Enrollment readback unavailable');
      await port.write(KEY, value.installationId);
      if (await port.read(KEY) !== value.installationId) throw new Error('Installation readback unavailable');
      return value;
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

export async function openNativeFreshEnrollment() {
  const sdk = await import('expo-secure-store');
  const crypto = await import('expo-crypto');
  const options = { keychainService: KEY, keychainAccessible: sdk.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    requireAuthentication: false } as const;
  if (!await sdk.isAvailableAsync()) throw new Error('Installation storage unavailable');
  const enrollment = createFreshEnrollment({
    read: key => sdk.getItemAsync(key, options),
    write: (key, value) => sdk.setItemAsync(key, value, options),
    random: size => crypto.getRandomBytesAsync(size),
  });
  return withBackupGenesis(enrollment, async identity => {
    const { openNativeBackupOwnerLifecycle } = await import('../backup/native-lifecycle-status');
    const { preferenceAdmission } = await import('../../data/preferences/preference-admission');
    const claim = await preferenceAdmission.claimMaintenance();
    try { await claim.run(async () => (await openNativeBackupOwnerLifecycle()).initializeFresh(identity, true)); }
    finally { claim.releaseVerified(); }
  });
}

/** Same selected startup composition; retained enrollment never reissues genesis. */
export function withBackupGenesis(enrollment: ReturnType<typeof createFreshEnrollment>,
    initialize: (identity: FreshEnrollment) => Promise<void>) {
  return Object.freeze({ ...enrollment, async prepareFresh(verifiedEmptyV0: boolean) {
    const isNew = verifiedEmptyV0 && await enrollment.readMarker() === null;
    const identity = await enrollment.prepareFresh(verifiedEmptyV0);
    if (isNew) {
      await initialize(identity);
    }
    return identity;
  } });
}
