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
export type CloudPendingPhase = 'claimed' | 'prepared' | 'uploading' | 'uncertain' | 'observed';
export type CloudPending = Readonly<{ version: 1; operationId: string; provider: CloudProvider; accountId: string;
  connectionId: string; phase: CloudPendingPhase; artifactId: string | null; digest: string | null;
  createdAt: string | null; remoteId: string | null }>;
/** A production port requires durable atomic compare-and-swap and readback across all foreground/background entry points.
 * AsyncStorage read-then-write is insufficient. No production port is bound yet. */
export type CloudJournal = Readonly<{
  pending(): Promise<CloudPending | null>;
  claim(record: CloudPending): Promise<boolean>;
  advance(expected: CloudPending, next: CloudPending): Promise<void>;
  abandonBeforeUpload(expected: CloudPending): Promise<void>;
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
  uploadOnce(admission: CloudAdmission, operationId: string, artifact: VerifiedLocalArtifact): Promise<string>;
  /** Read-only lookup by exact operation ID for reconciliation, never filename guessing. */
  findRemote(admission: CloudAdmission, operationId: string): Promise<string | null>;
  readRemote(admission: CloudAdmission, remoteId: string): Promise<string>;
  now(): string;
}) {
  let state: CloudBackupState = Object.freeze({ busy: false, phase: 'idle', receipt: null });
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
  async function sameConnection(expected: CloudAdmission) {
    const current = await ports.admit();
    if (!supported(current) || !sameAccount(current, expected) || current.connectionId !== expected.connectionId)
      throw new Error('Cloud admission changed');
  }
  function checkedArtifact(artifact: VerifiedLocalArtifact, expected?: CloudPending) {
    if (!validId(artifact.id) || !validTime(artifact.createdAt) || !artifact.content ||
      !Number.isSafeInteger(artifact.content.length) || artifact.content.length > MAX_V2_CONTAINER_BYTES ||
      artifact.digest !== backupDigest(artifact.content) ||
      (expected && (artifact.id !== expected.artifactId || artifact.digest !== expected.digest || artifact.createdAt !== expected.createdAt)))
      throw new Error('Encrypted artifact invalid');
  }
  async function verifiedReceipt(admission: CloudAdmission, pending: CloudPending, artifact: VerifiedLocalArtifact,
    remoteId: string): Promise<CloudReceipt> {
    if (!remoteId) throw new Error('Remote identity missing');
    await sameConnection(admission);
    update({ phase: 'verifying' });
    const downloaded = await ports.readRemote(admission, remoteId);
    if (downloaded !== artifact.content || backupDigest(downloaded) !== artifact.digest) throw new Error('Remote bytes differ');
    await artifact.verifyRemote(downloaded);
    await sameConnection(admission);
    const verifiedAt = ports.now();
    if (!validTime(verifiedAt)) throw new Error('Receipt time unavailable');
    return Object.freeze({ provider: admission.provider, accountId: admission.accountId, remoteId,
      operationId: pending.operationId, artifactId: artifact.id, createdAt: artifact.createdAt,
      verifiedAt, bytes: downloaded.length, digest: artifact.digest });
  }
  async function run(kind: 'manual' | 'scheduled'): Promise<boolean> {
    if (state.busy) return false;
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
      await sameConnection(admission);
      // If Off arrives before external effects, release this operation. After upload begins, finish verification.
      if (kind === 'scheduled' && !await ports.scheduledDue()) {
        await ports.journal.abandonBeforeUpload(pending); pending = null; update({ phase: 'idle' }); return false;
      }
      await sameConnection(admission);
      const uploading: CloudPending = Object.freeze({ ...pending, phase: 'uploading' });
      await ports.journal.advance(pending, uploading); pending = uploading; // Durable before external upload.
      update({ phase: 'uploading' });
      const remoteId = await ports.uploadOnce(admission, operationId, artifact);
      const observed: CloudPending = Object.freeze({ ...pending, phase: 'observed', remoteId });
      await ports.journal.advance(pending, observed); pending = observed;
      const receipt = await verifiedReceipt(admission, pending, artifact, remoteId);
      await ports.journal.complete(pending, receipt); pending = null;
      update({ phase: 'verified', receipt });
      return true;
    } catch {
      if (pending) {
        // The durable phase may have advanced despite a lost response. Never release or upload again here.
        try { await ports.journal.advance(pending, Object.freeze({ ...pending, phase: 'uncertain' })); } catch { /* preserve durable record */ }
      }
      update({ phase: pending ? 'uncertain' : 'unavailable', receipt: null });
      return false;
    } finally { update({ busy: false }); }
  }
  async function inspect() {
    if (state.busy) return;
    update({ busy: true, phase: 'checking', receipt: null });
    try {
      const admission = await ports.admit();
      if (!supported(admission)) { update({ phase: 'unavailable' }); return; }
      const pending = await ports.journal.pending();
      const latest = await ports.journal.latest(admission);
      await sameConnection(admission);
      const receipt = latest && sameAccount(admission, latest) ? latest : null;
      update({ receipt, phase: pending ? 'uncertain' : receipt ? 'verified' : 'idle' });
    } catch { update({ receipt: null, phase: 'unavailable' }); }
    finally { update({ busy: false }); }
  }
  async function reconcile(): Promise<boolean> {
    if (state.busy) return false;
    update({ busy: true, phase: 'checking', receipt: null });
    let pending: CloudPending | null = null;
    try {
      pending = await ports.journal.pending();
      if (!pending) { update({ phase: 'idle' }); return false; }
      const admission = await ports.admit();
      if (!supported(admission) || !sameAccount(admission, pending)) { update({ phase: 'uncertain' }); return false; }
      if (pending.phase === 'claimed' || pending.phase === 'prepared' || !pending.artifactId) {
        await ports.journal.abandonBeforeUpload(pending); pending = null;
        update({ phase: 'idle' }); return false;
      }
      // Read-only exact-ID reconciliation. An absent object remains uncertain; no blind retry.
      const remoteId = await ports.findRemote(admission, pending.operationId);
      if (!remoteId) { update({ phase: 'uncertain' }); return false; }
      const artifact = await ports.loadEncrypted(pending.artifactId);
      checkedArtifact(artifact, pending);
      const observed: CloudPending = Object.freeze({ ...pending, phase: 'observed', remoteId });
      if (pending.phase !== 'observed' || pending.remoteId !== remoteId) {
        await ports.journal.advance(pending, observed); pending = observed;
      }
      const receipt = await verifiedReceipt(admission, pending, artifact, remoteId);
      await ports.journal.complete(pending, receipt); pending = null;
      update({ phase: 'verified', receipt });
      return true;
    } catch { update({ phase: 'uncertain', receipt: null }); return false; }
    finally { update({ busy: false }); }
  }
  return Object.freeze({ getSnapshot: () => state, subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    invalidateConnection: () => update({ receipt: null, phase: 'unavailable' }), inspect, reconcile,
    manual: () => run('manual'), scheduled: () => run('scheduled') });
}
