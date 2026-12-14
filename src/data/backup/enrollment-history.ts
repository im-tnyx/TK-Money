/** Nonsecret evidence lives outside the protected-key invalidation domain. It cannot authenticate keys or defeat rollback. */
export type EnrollmentInventory = 'verified-empty' | 'retained' | 'unavailable';
export type GenesisEvidence = Readonly<{
  installation: 'confirmed-new-synthetic' | 'reinstall-or-new-device' | 'unknown';
  local: EnrollmentInventory; journal: EnrollmentInventory; remote: EnrollmentInventory;
}>;
export type EnrollmentHistory = Readonly<{
  inspect(): Promise<'first-enrollment' | 'previous-enrollment' | 'recovery-required'>;
  reserve(): Promise<void>;
  recordExisting(): Promise<void>;
}>;
export type EnrollmentHistoryStorage = Readonly<{
  read(): Promise<'absent' | 'started'>;
  /** Atomic insert-if-absent + readback. Never deletes/replaces an existing marker. */
  mark(): Promise<void>;
}>;
export function createEnrollmentHistory(storage: EnrollmentHistoryStorage, evidence: () => Promise<GenesisEvidence>): EnrollmentHistory {
  async function inspect() {
    if (await storage.read() === 'started') return 'previous-enrollment' as const;
    const value = await evidence();
    return value.installation === 'confirmed-new-synthetic' && value.local === 'verified-empty' &&
      value.journal === 'verified-empty' && value.remote === 'verified-empty'
      ? 'first-enrollment' as const : 'recovery-required' as const;
  }
  return Object.freeze({ inspect,
    async reserve() {
      if (await inspect() !== 'first-enrollment') throw new Error('Enrollment history requires recovery');
      await storage.mark(); if (await storage.read() !== 'started') throw new Error('Enrollment history unverified');
    },
    async recordExisting() { await storage.mark(); if (await storage.read() !== 'started') throw new Error('Enrollment history unverified'); },
  });
}
