import { openNativeBackupCandidate } from './native-backup-candidate';
import { openMemoryValidation } from './native-data-management';
import { validateRestoreImage } from '../../data/maintenance/financial-image';
import { backupDigest } from '../../data/backup/container';
import { openV2Backup, type V2Credential } from '../../data/backup/v2-container';

/** Manual native test-controller entry. Never invoked by the product UI/startup or by host tests.
 * A caller must have separately authorized a disposable binary, physical test account and synthetic dataset. */
export async function openGoogleDriveAcceptance(input: Omit<Parameters<typeof openNativeBackupCandidate>[0], 'genesis'> & {
  providerAcceptanceAuthorized: true;
  installation: 'confirmed-new-synthetic' | 'reinstall-or-new-device' | 'unknown';
}) {
  const diagnostic = (stage: string, outcome: 'reached' | 'completed' | 'rejected' | 'exception') => {
    try { input.privateDiagnostic?.(stage, outcome); } catch { /* Diagnostics cannot affect admission. */ }
  };
  diagnostic('controller_request', 'reached');
  if (input.providerAcceptanceAuthorized !== true || input.syntheticData !== true) {
    diagnostic('controller_request', 'rejected');
    throw new Error('Native provider acceptance not authorized');
  }
  diagnostic('controller_request', 'completed');
  let google: Awaited<ReturnType<Awaited<ReturnType<typeof openNativeBackupCandidate>>['createNativeGoogleDrive']>> | undefined;
  diagnostic('candidate_open', 'reached');
  let candidate: Awaited<ReturnType<typeof openNativeBackupCandidate>>;
  try { candidate = await openNativeBackupCandidate({ ...input, genesis: { installation: input.installation,
    remoteInventory: async () => google ? google.remoteEnrollmentEvidence() : { inventory: 'unavailable', isCurrent: () => false } } }); }
  catch (error) { diagnostic('candidate_open', 'exception'); throw error; }
  diagnostic('candidate_open', 'completed');
  diagnostic('native_google_open', 'reached');
  try { google = await candidate.createNativeGoogleDrive(); }
  catch (error) {
    diagnostic('native_google_open', 'exception');
    diagnostic('candidate_cleanup', 'reached');
    try { await candidate.close(); diagnostic('candidate_cleanup', 'completed'); }
    catch (closeError) { diagnostic('candidate_cleanup', 'exception'); throw closeError; }
    throw error;
  }
  diagnostic('native_google_open', 'completed');
  const binding = google;
  async function account() { const value = await binding.authorization.admit(); if (!value) throw new Error('Verified native account unavailable'); return value; }
  diagnostic('controller_interface', 'reached');
  try {
  const controller = Object.freeze({
    connect: (explicitConsent: boolean) => binding.authorization.connect(explicitConsent),
    async inventory() { return binding.provider.listInventory(await account()); },
    async enroll(mode: 'off' | 'on', confirmPrivately: (code: string) => Promise<string>, password?: string) {
      if (input.installation !== 'confirmed-new-synthetic') throw new Error('Recovery is required before enrollment');
      const enrollment = await candidate.custody.begin(mode, password);
      let entered = '', confirmed = false;
      try {
        entered = await confirmPrivately(enrollment.code); // Private controller, never logs or a new application screen.
        if (!await enrollment.confirm(entered)) throw new Error('Native recovery confirmation failed');
        confirmed = true;
        await candidate.journal.initializeVerifiedEmpty();
        return Object.freeze({ custody: await candidate.custody.inspect(), enrollment: 'confirmed' as const });
      } finally { entered = ''; if (!confirmed) enrollment.cancel(); }
    },
    async manual() {
      const cloud = await binding.coordinator();
      const completed = await cloud.coordinator.manual(), state = cloud.coordinator.getSnapshot();
      return Object.freeze({ completed, phase: state.phase, receipt: state.receipt });
    },
    async reconcile() { const cloud = await binding.coordinator(); return cloud.coordinator.reconcile(); },
    async localPayloadDigest(artifactId: string, credential: V2Credential) {
      if (credential.kind !== 'recovery-code' && credential.kind !== 'password') throw new Error('External recovery credential required');
      const artifact = await candidate.loadArtifact(artifactId);
      const payload = await openV2Backup(artifact.content, credential);
      await validateRestoreImage(payload, openMemoryValidation);
      return backupDigest(JSON.stringify(payload)); // Save this nonsecret comparison receipt before device/key loss.
    },
    async recover(remoteId: string, credential: V2Credential, expectedPayloadDigest: string) {
      if (credential.kind !== 'recovery-code' && credential.kind !== 'password') throw new Error('External recovery credential required');
      if (!/^[a-f0-9]{64}$/.test(expectedPayloadDigest)) throw new Error('Original synthetic payload comparison required');
      const payload = await binding.provider.prepareRecovery(await account(), remoteId, credential);
      await validateRestoreImage(payload, openMemoryValidation); // Same full V11 reconstruction, fixed memory-only SQLite, no active replacement.
      if (backupDigest(JSON.stringify(payload)) !== expectedPayloadDigest) throw new Error('Recovered snapshot differs');
      return Object.freeze({ verified: true, payloadDigest: expectedPayloadDigest, schemaVersion: payload.database.schemaVersion,
        accountCount: payload.database.accountCount, preferencesVerified: true, activeDataReplaced: false });
    },
    async assertLostCustodyRefusesEnrollment() {
      const phase = await candidate.custody.inspect();
      if (phase !== 'recovery-required') throw new Error('Expected retained-history custody loss not observed');
      try { const unexpected = await candidate.custody.begin('off'); unexpected.cancel(); } catch { return Object.freeze({ refused: true, phase }); }
      throw new Error('Replacement enrollment must not be admitted');
    },
    async disconnect(revoke = false) { return binding.authorization.disconnect(revoke); },
    async close() { binding.close(); await candidate.close(); },
  });
  diagnostic('controller_interface', 'completed');
  return controller;
  } catch (error) { diagnostic('controller_interface', 'exception'); throw error; }
}
