import { backupDigest } from './container';

export type CloudProvider = 'google-drive' | 'icloud';
export type CloudAdmission = Readonly<{ provider: CloudProvider; accountId: string; connectionId: string }>;
export type VerifiedLocalArtifact = Readonly<{
  id: string;
  createdAt: string;
  content: string;
  digest: string;
  /** Authenticate remote bytes and compare the complete decoded payload to the captured image. */
  verifyRemote(content: string): Promise<void>;
}>;
export type CloudReceipt = Readonly<{ provider: CloudProvider; accountId: string; remoteId: string;
  artifactId: string; createdAt: string; verifiedAt: string; bytes: number; digest: string }>;
export type CloudBackupState = Readonly<{ busy: boolean; phase: 'idle' | 'checking' | 'preparing' | 'uploading' | 'verifying' | 'verified' | 'unavailable' | 'uncertain';
  receipt: CloudReceipt | null }>;

/** Inactive until an approved native provider, protected credential and recovery adapter is bound. */
export function createCloudBackupCoordinator(ports: {
  platform: 'android' | 'ios';
  scheduledDue(): Promise<boolean>;
  admit(): Promise<CloudAdmission | null>;
  /** Must use the existing exclusive V11 backup owner and authenticated local artifact lifecycle. */
  createEncrypted(): Promise<VerifiedLocalArtifact>;
  /** Must conditionally create by artifact ID; uncertain responses require inspection, never blind retry. */
  uploadOnce(admission: CloudAdmission, artifact: VerifiedLocalArtifact): Promise<string>;
  readRemote(admission: CloudAdmission, remoteId: string): Promise<string>;
  now(): string;
}) {
  let state: CloudBackupState = Object.freeze({ busy: false, phase: 'idle', receipt: null });
  const listeners = new Set<() => void>();
  function update(patch: Partial<CloudBackupState>) {
    state = Object.freeze({ ...state, ...patch });
    for (const listener of [...listeners]) { try { listener(); } catch { /* observer isolation */ } }
  }
  function supported(admission: CloudAdmission | null): admission is CloudAdmission {
    return !!admission && !!admission.accountId && !!admission.connectionId &&
      (admission.provider === 'google-drive' || (ports.platform === 'ios' && admission.provider === 'icloud'));
  }
  async function sameAdmission(expected: CloudAdmission) {
    const current = await ports.admit();
    if (!supported(current) || current.provider !== expected.provider || current.accountId !== expected.accountId ||
      current.connectionId !== expected.connectionId) throw new Error('Cloud admission changed');
  }
  async function run(kind: 'manual' | 'scheduled'): Promise<boolean> {
    if (state.busy || state.phase === 'uncertain') return false;
    update({ busy: true, phase: 'checking' });
    let uploadStarted = false;
    try {
      // The manual path deliberately ignores the automatic frequency.
      if (kind === 'scheduled' && !await ports.scheduledDue()) { update({ phase: 'idle' }); return false; }
      const admission = await ports.admit();
      if (!supported(admission)) { update({ phase: 'unavailable' }); return false; }
      update({ phase: 'preparing' });
      const artifact = await ports.createEncrypted();
      if (!/^[a-f0-9]{32}$/.test(artifact.id) || !artifact.content ||
        artifact.digest !== backupDigest(artifact.content) || !Number.isSafeInteger(artifact.content.length)) throw new Error('Local artifact invalid');
      await sameAdmission(admission);
      update({ phase: 'uploading' });
      uploadStarted = true;
      const remoteId = await ports.uploadOnce(admission, artifact);
      if (!remoteId) throw new Error('Remote identity missing');
      await sameAdmission(admission);
      update({ phase: 'verifying' });
      const downloaded = await ports.readRemote(admission, remoteId);
      if (downloaded !== artifact.content || backupDigest(downloaded) !== artifact.digest) throw new Error('Remote bytes differ');
      await artifact.verifyRemote(downloaded);
      await sameAdmission(admission);
      const verifiedAt = ports.now();
      if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(verifiedAt) ||
        !Number.isFinite(Date.parse(verifiedAt)) || new Date(verifiedAt).toISOString() !== verifiedAt) throw new Error('Receipt time unavailable');
      update({ phase: 'verified', receipt: Object.freeze({ provider: admission.provider, accountId: admission.accountId,
        remoteId, artifactId: artifact.id, createdAt: artifact.createdAt, verifiedAt, bytes: downloaded.length, digest: artifact.digest }) });
      return true;
    } catch {
      // A lost upload response is not a license to upload again or discard local evidence.
      update({ phase: uploadStarted ? 'uncertain' : 'unavailable' });
      return false;
    } finally { update({ busy: false }); }
  }
  return Object.freeze({ getSnapshot: () => state, subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    manual: () => run('manual'), scheduled: () => run('scheduled') });
}
