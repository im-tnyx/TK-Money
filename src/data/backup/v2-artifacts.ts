import { backupDigest, makeBackupPayload, type BackupPayload } from './container';
import { createVerifiedBackupArtifacts, type BackupFiles } from './artifacts';
import { openV2Backup, sealV2Backup, type V2Roots } from './v2-container';
import { inspectV2StructureForReview, type V2Mode } from './v2-contract';
import { requireBackupDevelopment, type BackupDevelopmentAdmission } from './development-admission';
import type { DatabaseSnapshot } from './snapshot';
import type { PreferenceSnapshot } from './preference-keys';
import type { VerifiedLocalArtifact } from './cloud-coordinator';

/** Admission before/after the owner's exclusive capture. Its own busy flag is expected inside that scope. */
export async function captureDevelopmentBackupPayload(owner: {
  captureBackup<T>(work: (capture: () => Promise<DatabaseSnapshot>) => Promise<T>): Promise<T>;
}, withPreferences: <T>(work: (preferences: PreferenceSnapshot) => Promise<T>) => Promise<T>,
assertAdmission: () => void, now: () => string): Promise<BackupPayload> {
  assertAdmission();
  const payload = await owner.captureBackup(capture => withPreferences(async preferences =>
    makeBackupPayload(await capture(), preferences, now())));
  assertAdmission(); return payload;
}

/** Uses the existing authenticated incomplete/final lifecycle. No cloud effects or UI entry point. */
export function createDevelopmentV2Artifacts(admission: BackupDevelopmentAdmission, files: BackupFiles,
  withRoots: <T>(work: (roots: V2Roots) => Promise<T>) => Promise<T>, random: (size: number) => Promise<Uint8Array>) {
  requireBackupDevelopment(admission);
  function verified(saved: { id: string; createdAt: string; content: string; digest: string }): VerifiedLocalArtifact {
    return Object.freeze({ ...saved, async verifyRemote(raw: string) {
      requireBackupDevelopment(admission);
      if (raw !== saved.content) throw new Error('Remote bytes differ');
      await withRoots(async current => { await openV2Backup(raw, { kind: 'device', ...current.device }); });
    } });
  }
  return Object.freeze({
    async load(artifactId: string): Promise<VerifiedLocalArtifact> {
      requireBackupDevelopment(admission);
      if (!/^[a-f0-9]{32}$/.test(artifactId)) throw new Error('Invalid artifact identity');
      const saved = await withRoots(async roots => {
        const content = await files.read(artifactId, 'final');
        const envelope = inspectV2StructureForReview(content);
        if (envelope.header.backupId !== artifactId) throw new Error('Artifact identity mismatch');
        const payload = await openV2Backup(content, { kind: 'device', ...roots.device });
        return { id: artifactId, createdAt: payload.createdAt, content, digest: backupDigest(content) };
      });
      return verified(saved); // Coordinator also compares the durable pending tuple/digest before reconciliation.
    },
    async create(operationId: string, capture: () => Promise<BackupPayload>): Promise<VerifiedLocalArtifact> {
      requireBackupDevelopment(admission);
      if (!/^[a-f0-9]{32}$/.test(operationId)) throw new Error('Invalid operation identity');
      const saved = await withRoots(async roots => {
        const mode: V2Mode = roots.password ? 'on' : 'off';
        const lifecycle = createVerifiedBackupArtifacts(files, {
          seal: (payload: BackupPayload, _credential: null) => sealV2Backup(payload, mode, roots, random),
          open: (raw: string, _credential: null) => openV2Backup(raw, { kind: 'device', ...roots.device }),
          identity: async raw => inspectV2StructureForReview(raw).header.backupId,
        });
        const receipt = await lifecycle.create(capture, null, () => {});
        const content = await files.read(receipt.id, 'final');
        if (content.length !== receipt.bytes || backupDigest(content) !== receipt.digest) throw new Error('Artifact changed');
        const envelope = inspectV2StructureForReview(content);
        if (envelope.header.backupId !== receipt.id) throw new Error('Artifact identity mismatch');
        // Mapping: operationId identifies one journal/provider attempt; artifactId == authenticated header.backupId == file basename.
        // Remote reconciliation must retain that tuple and digest. No secret is captured by the returned verifier.
        return { id: receipt.id, createdAt: receipt.createdAt, content, digest: receipt.digest };
      });
      return verified(saved);
    },
  });
}
