import { backupDigest } from './container';
import { MAX_V2_CONTAINER_BYTES } from './v2-contract';

export type CloudProvider = 'google-drive' | 'icloud';
/** Opaque identifiers only; no access token, password, key or financial payload. */
export type CloudAdmission = Readonly<{ provider: CloudProvider; accountId: string; connectionId: string }>;
export type VerifiedLocalArtifact = Readonly<{ id: string; createdAt: string; content: string; digest: string;
  /** Independently authenticate remote bytes and compare the complete decoded captured image. */
  verifyRemote(content: string): Promise<void> }>;
export type CloudReceipt = Readonly<{ provider: CloudProvider; accountId: string; remoteId: string; operationId: string;
  artifactId: string; createdAt: string; verifiedAt: string; bytes: number; digest: string }>;
export type CloudPendingPhase = 'claimed' | 'prepared' | 'reserved' | 'uploading' | 'uncertain' | 'observed';
export type CloudPending = Readonly<{ version: 1; operationId: string; provider: CloudProvider; accountId: string;
  connectionId: string; phase: CloudPendingPhase; artifactId: string | null; digest: string | null;
  createdAt: string | null; remoteId: string | null }>;
/** A production port requires authenticated records, durable atomic compare-and-swap, fenced owner liveness,
 * and atomic schedule admission across foreground/background entry points. AsyncStorage read-then-write is
 * insufficient. No production port is bound yet. */
export type CloudJournal = Readonly<{
  pending(): Promise<CloudPending | null>;
  claim(record: CloudPending): Promise<boolean>;
  advance(expected: CloudPending, next: CloudPending): Promise<void>;
  /** Atomic CAS and (for scheduled work) current due/admission check in the same durable authority. */
  beginUpload(expected: CloudPending, kind: 'manual' | 'scheduled'): Promise<CloudPending | null>;
  abandonBeforeUpload(expected: CloudPending): Promise<void>;
  /** Atomic fenced release only after proving the original owner is inactive. */
  recoverInactiveBeforeUpload(expected: CloudPending): Promise<boolean>;
  complete(expected: CloudPending, receipt: CloudReceipt): Promise<void>;
  latest(admission: CloudAdmission): Promise<CloudReceipt | null>;
}>;
export type CloudBackupState = Readonly<{ busy: boolean;
  phase: 'idle' | 'checking' | 'preparing' | 'uploading' | 'verifying' | 'verified' | 'unavailable' | 'uncertain';
  receipt: CloudReceipt | null }>;
const validId = (value: string) => /^[a-f0-9]{32}$/.test(value);
const validTime = (value: string) => /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;

/** Inactive until approved provider, protected custody/recovery, and durable journal ports are bound. */
export function createCloudBackupCoordinator(ports: {
  platform: 'android' | 'ios';
  /** Includes persisted frequency, due window, native scheduler identity and maintenance admission. */
  scheduledDue(): Promise<boolean>;
  admit(): Promise<CloudAdmission | null>;
  operationId(): Promise<string>;
  journal: CloudJournal;
  /** Must use the existing exclusive V11 owner and verified encrypted local artifact lifecycle. */
  createEncrypted(operationId: string): Promise<VerifiedLocalArtifact>;
  loadEncrypted(artifactId: string): Promise<VerifiedLocalArtifact>;
  /** Exact operation ID must be conditionally created; never retry an ambiguous response. */
  reserveRemote?(admission: CloudAdmission, operationId: string, artifact: VerifiedLocalArtifact): Promise<string>;
  uploadOnce(admission: CloudAdmission, operationId: string, artifact: VerifiedLocalArtifact, remoteId?: string): Promise<string>;
  /** Read-only lookup by exact operation ID for reconciliation, never filename guessing. */
  findRemote(admission: CloudAdmission, operationId: string, remoteId?: string): Promise<string | null>;
  readRemote(admission: CloudAdmission, remoteId: string): Promise<string>;
  now(): string;
}) {
  let state: CloudBackupState = Object.freeze({ busy: false, phase: 'idle', receipt: null });
  let connectionGeneration = 0;
  const listeners = new Set<() => void>();
  function update(patch: Partial<CloudBackupState>) {
    state = Object.freeze({ ...state, ...patch });
    for (const listener of [...listeners]) { try { listener(); } catch { /* observer isolation */ } }
  }
  function supported(value: CloudAdmission | null): value is CloudAdmission {
    return !!value && !!value.accountId && !!value.connectionId &&
      (value.provider === 'google-drive' || (ports.platform === 'ios' && value.provider === 'icloud'));
  }
  function sameAccount(left: CloudAdmission, right: Pick<CloudAdmission, 'provider' | 'accountId'>) {
    return left.provider === right.provider && left.accountId === right.accountId;
  }
  async function sameConnection(expected: CloudAdmission, generation: number) {
    if (connectionGeneration !== generation) throw new Error('Cloud presentation invalidated');
    const current = await ports.admit();
    if (!supported(current) || !sameAccount(current, expected) || current.connectionId !== expected.connectionId)
      throw new Error('Cloud admission changed');
    if (connectionGeneration !== generation) throw new Error('Cloud presentation invalidated');
  }
  function validReceipt(value: CloudReceipt | null, admission: CloudAdmission): value is CloudReceipt {
    return !!value && sameAccount(admission, value) && validId(value.operationId) &&
      validId(value.artifactId) && /^[a-f0-9]{64}$/.test(value.digest) &&
      validTime(value.createdAt) && validTime(value.verifiedAt) &&
      Number.isSafeInteger(value.bytes) && value.bytes > 0 && value.bytes <= MAX_V2_CONTAINER_BYTES &&
      typeof value.remoteId === 'string' && value.remoteId.length > 0 && value.remoteId.length <= 512;
  }
  function validPending(value: CloudPending): boolean {
    return value?.version === 1 && validId(value.operationId) && !!value.accountId && !!value.connectionId &&
      (value.provider === 'google-drive' || value.provider === 'icloud') &&
      ['claimed', 'prepared', 'reserved', 'uploading', 'uncertain', 'observed'].includes(value.phase) &&
      (value.artifactId === null || validId(value.artifactId)) &&
      (value.digest === null || /^[a-f0-9]{64}$/.test(value.digest)) &&
      (value.createdAt === null || validTime(value.createdAt)) &&
      (value.remoteId === null || (typeof value.remoteId === 'string' && value.remoteId.length > 0 && value.remoteId.length <= 512)) &&
      (value.phase === 'claimed' ? value.artifactId === null && value.digest === null &&
        value.createdAt === null && value.remoteId === null :
        value.phase === 'uncertain' ? (value.artifactId === null ? value.digest === null && value.createdAt === null && value.remoteId === null :
          value.digest !== null && value.createdAt !== null) :
          value.artifactId !== null && value.digest !== null && value.createdAt !== null &&
          (['observed', 'reserved'].includes(value.phase) ? value.remoteId !== null : value.phase === 'uploading' || value.remoteId === null));
  }
  function checkedArtifact(artifact: VerifiedLocalArtifact, expected?: CloudPending) {
    if (!validId(artifact.id) || !validTime(artifact.createdAt) || !artifact.content ||
      !Number.isSafeInteger(artifact.content.length) || artifact.content.length > MAX_V2_CONTAINER_BYTES ||
      artifact.digest !== backupDigest(artifact.content) ||
      (expected && (artifact.id !== expected.artifactId || artifact.digest !== expected.digest || artifact.createdAt !== expected.createdAt)))
      throw new Error('Encrypted artifact invalid');
  }
  async function verifiedReceipt(admission: CloudAdmission, generation: number, pending: CloudPending, artifact: VerifiedLocalArtifact,
    remoteId: string): Promise<CloudReceipt> {
    if (typeof remoteId !== 'string' || remoteId.length < 1 || remoteId.length > 512)
      throw new Error('Remote identity missing');
    await sameConnection(admission, generation);
    update({ phase: 'verifying' });
    const downloaded = await ports.readRemote(admission, remoteId);
    if (downloaded !== artifact.content || backupDigest(downloaded) !== artifact.digest) throw new Error('Remote bytes differ');
    await artifact.verifyRemote(downloaded);
    await sameConnection(admission, generation);
    const verifiedAt = ports.now();
    if (!validTime(verifiedAt)) throw new Error('Receipt time unavailable');
    return Object.freeze({ provider: admission.provider, accountId: admission.accountId, remoteId,
      operationId: pending.operationId, artifactId: artifact.id, createdAt: artifact.createdAt,
      verifiedAt, bytes: downloaded.length, digest: artifact.digest });
  }
  async function run(kind: 'manual' | 'scheduled'): Promise<boolean> {
    if (state.busy) return false;
    const generation = connectionGeneration;
    update({ busy: true, phase: 'checking', receipt: null });
    let pending: CloudPending | null = null;
    try {
      // Manual requests do not inspect or wait for the automatic frequency.
      if (kind === 'scheduled' && !await ports.scheduledDue()) { update({ phase: 'idle' }); return false; }
      const admission = await ports.admit();
      if (!supported(admission)) { update({ phase: 'unavailable' }); return false; }
      const operationId = await ports.operationId();
      if (!validId(operationId)) throw new Error('Operation identity unavailable');
      pending = Object.freeze({ version: 1, operationId, provider: admission.provider, accountId: admission.accountId,
        connectionId: admission.connectionId, phase: 'claimed', artifactId: null, digest: null, createdAt: null, remoteId: null });
      if (!await ports.journal.claim(pending)) { pending = null; update({ phase: 'uncertain' }); return false; }
      update({ phase: 'preparing' });
      const artifact = await ports.createEncrypted(operationId);
      checkedArtifact(artifact);
      await artifact.verifyRemote(artifact.content);
      const prepared: CloudPending = Object.freeze({ ...pending, phase: 'prepared', artifactId: artifact.id,
        digest: artifact.digest, createdAt: artifact.createdAt });
      await ports.journal.advance(pending, prepared); pending = prepared;
      await sameConnection(admission, generation);
      if (ports.reserveRemote) {
        const remoteId = await ports.reserveRemote(admission, operationId, artifact);
        if (typeof remoteId !== 'string' || !/^[A-Za-z0-9_-]{1,200}$/.test(remoteId)) throw new Error('Remote identity invalid');
        await sameConnection(admission, generation);
        const reserved: CloudPending = Object.freeze({ ...pending, phase: 'reserved', remoteId });
        await ports.journal.advance(pending, reserved); pending = reserved;
      }
      // The journal owns the atomic schedule/phase boundary; a separate due read would race with Off.
      const uploading = await ports.journal.beginUpload(pending, kind);
      if (!uploading) {
        await ports.journal.abandonBeforeUpload(pending); pending = null; update({ phase: 'idle' }); return false;
      }
      if (!validPending(uploading) || uploading.phase !== 'uploading' ||
        uploading.operationId !== pending.operationId || uploading.provider !== pending.provider ||
        uploading.accountId !== pending.accountId || uploading.connectionId !== pending.connectionId ||
        uploading.artifactId !== pending.artifactId || uploading.digest !== pending.digest ||
        uploading.createdAt !== pending.createdAt || uploading.remoteId !== pending.remoteId) throw new Error('Invalid upload admission');
      pending = uploading;
      await sameConnection(admission, generation);
      update({ phase: 'uploading' });
      const remoteId = await ports.uploadOnce(admission, operationId, artifact, pending.remoteId ?? undefined);
      if (pending.remoteId !== null && pending.remoteId !== remoteId) throw new Error('Remote identity changed');
      const observed: CloudPending = Object.freeze({ ...pending, phase: 'observed', remoteId });
      await ports.journal.advance(pending, observed); pending = observed;
      const receipt = await verifiedReceipt(admission, generation, pending, artifact, remoteId);
      await ports.journal.complete(pending, receipt); pending = null;
      await sameConnection(admission, generation);
      update({ phase: 'verified', receipt });
      return true;
    } catch {
      if (pending) {
        // A lost transition/beginUpload response cannot be classified from the caller's stale local phase.
        // The authoritative journal may be claimed/prepared (safe fenced recovery) or post-boundary (never release).
        try {
          const durable = await ports.journal.pending();
          if (durable && validPending(durable) && durable.operationId === pending.operationId &&
            durable.provider === pending.provider && durable.accountId === pending.accountId) {
            pending = durable;
            if (durable.phase === 'uploading' || durable.phase === 'observed') {
              const uncertain: CloudPending = Object.freeze({ ...durable, phase: 'uncertain' });
              await ports.journal.advance(durable, uncertain); pending = uncertain;
            }
          }
          // Pre-upload authority stays claimed/prepared; post-boundary authority remains non-releasable.
        } catch { /* Unknown authority remains blocked; never release/retry using stale caller state. */ }
      }
      update({ phase: pending ? 'uncertain' : 'unavailable', receipt: null });
      return false;
    } finally { update({ busy: false }); }
  }
  async function inspect() {
    if (state.busy) return;
    const generation = connectionGeneration;
    update({ busy: true, phase: 'checking', receipt: null });
    try {
      const admission = await ports.admit();
      if (!supported(admission)) { update({ phase: 'unavailable' }); return; }
      const pending = await ports.journal.pending();
      const latest = await ports.journal.latest(admission);
      await sameConnection(admission, generation);
      if (pending && !validPending(pending)) throw new Error('Cloud journal invalid');
      if (latest && !validReceipt(latest, admission)) throw new Error('Cloud receipt invalid');
      const receipt = latest;
      update({ receipt, phase: pending ? 'uncertain' : receipt ? 'verified' : 'idle' });
    } catch { update({ receipt: null, phase: 'unavailable' }); }
    finally { update({ busy: false }); }
  }
  async function reconcile(): Promise<boolean> {
    if (state.busy) return false;
    const generation = connectionGeneration;
    update({ busy: true, phase: 'checking', receipt: null });
    let pending: CloudPending | null = null;
    try {
      pending = await ports.journal.pending();
      if (!pending) { update({ phase: 'idle' }); return false; }
      if (!validPending(pending)) throw new Error('Cloud journal invalid');
      const admission = await ports.admit();
      if (!supported(admission) || !sameAccount(admission, pending)) { update({ phase: 'uncertain' }); return false; }
      if (pending.phase === 'claimed' || pending.phase === 'prepared' || pending.phase === 'reserved' || !pending.artifactId) {
        const released = await ports.journal.recoverInactiveBeforeUpload(pending);
        if (released) { pending = null; update({ phase: 'idle' }); return false; }
        update({ phase: 'uncertain' }); return false;
      }
      // Read-only exact-ID reconciliation. An absent object remains uncertain; no blind retry.
      const remoteId = await ports.findRemote(admission, pending.operationId, pending.remoteId ?? undefined);
      if (!remoteId) { update({ phase: 'uncertain' }); return false; }
      const artifact = await ports.loadEncrypted(pending.artifactId);
      checkedArtifact(artifact, pending);
      const observed: CloudPending = Object.freeze({ ...pending, phase: 'observed', remoteId });
      if (pending.phase !== 'observed' || pending.remoteId !== remoteId) {
        await ports.journal.advance(pending, observed); pending = observed;
      }
      const receipt = await verifiedReceipt(admission, generation, pending, artifact, remoteId);
      await ports.journal.complete(pending, receipt); pending = null;
      await sameConnection(admission, generation);
      update({ phase: 'verified', receipt });
      return true;
    } catch { update({ phase: 'uncertain', receipt: null }); return false; }
    finally { update({ busy: false }); }
  }
  return Object.freeze({ getSnapshot: () => state, subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    invalidateConnection: () => { connectionGeneration++; update({ receipt: null, phase: 'unavailable' }); }, inspect, reconcile,
    manual: () => run('manual'), scheduled: () => run('scheduled') });
}
