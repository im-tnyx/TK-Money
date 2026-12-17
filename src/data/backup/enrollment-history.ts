/** Nonsecret evidence lives outside the protected-key invalidation domain. It cannot authenticate keys or defeat rollback. */
export type EnrollmentInventory = 'verified-empty' | 'retained' | 'unavailable';
export type RemoteEnrollmentEvidence = Readonly<{ inventory: EnrollmentInventory; isCurrent(): boolean }>;
export type GenesisEvidence = Readonly<{
  installation: 'confirmed-new-synthetic' | 'reinstall-or-new-device' | 'unknown';
  local: EnrollmentInventory; journal: EnrollmentInventory; remote: EnrollmentInventory;
  current?: () => boolean;
}>;
export type EnrollmentProof = Readonly<object>;
export type EnrollmentHistory = Readonly<{
  /** Remote authorization may acquire protected storage: prepare OUTSIDE the custody lock. */
  prepare(): Promise<EnrollmentProof>;
  inspect(proof?: EnrollmentProof): Promise<'first-enrollment' | 'previous-enrollment' | 'recovery-required'>;
  reserve(proof?: EnrollmentProof): Promise<void>;
  recordExisting(): Promise<void>;
}>;
export type EnrollmentHistoryStorage = Readonly<{
  read(): Promise<'absent' | 'started'>;
  /** Atomic insert/readback; genesis also rechecks local/journal inventory under its durable lock. */
  mark(kind: 'genesis' | 'existing'): Promise<void>;
}>;
export function createEnrollmentHistory(storage: EnrollmentHistoryStorage, evidence: () => Promise<GenesisEvidence>, now = Date.now): EnrollmentHistory {
  const proofs = new WeakMap<EnrollmentProof, { evidence: GenesisEvidence | null; at: number }>();
  async function prepare() {
    const proof = Object.freeze({});
    // Existing history requires no remote credential access (including after total custody loss).
    const value = await storage.read() === 'started' ? null : await evidence();
    proofs.set(proof, { evidence: value, at: now() }); return proof;
  }
  function valid(proof: EnrollmentProof) {
    const row = proofs.get(proof), at = now();
    if (!row || !row.evidence || !Number.isSafeInteger(at) || at < row.at || at - row.at > 30_000) return false;
    const value = row.evidence;
    return value.installation === 'confirmed-new-synthetic' && value.local === 'verified-empty' &&
      value.journal === 'verified-empty' && value.remote === 'verified-empty' && (value.current ? value.current() === true : true);
  }
  async function inspect(proof?: EnrollmentProof) {
    if (await storage.read() === 'started') return 'previous-enrollment' as const;
    return valid(proof ?? await prepare()) ? 'first-enrollment' as const : 'recovery-required' as const;
  }
  return Object.freeze({ prepare, inspect,
    async reserve(supplied?: EnrollmentProof) {
      const proof = supplied ?? await prepare();
      if (await inspect(proof) !== 'first-enrollment') throw new Error('Enrollment history requires recovery');
      await storage.mark('genesis'); if (!valid(proof) || await storage.read() !== 'started') throw new Error('Enrollment history unverified');
      proofs.delete(proof); // A successful reservation is single-use; marker blocks replay across runtimes.
    },
    async recordExisting() { await storage.mark('existing'); if (await storage.read() !== 'started') throw new Error('Enrollment history unverified'); },
  });
}
