import { openV2Backup, deriveV2PasswordRoot } from '../../data/backup/v2-container';
import { backupDigest } from '../../data/backup/container';
import type { openNativeBackupCandidate } from './native-backup-candidate';

/** Executable native harness, explicitly invoked with an already admitted synthetic candidate.
 * No UI, logging, screenshots, provider calls, enrollment-code return, or production binding. */
export async function validateNativeBackupCandidate(candidate: Awaited<ReturnType<typeof openNativeBackupCandidate>>) {
  if (await candidate.custody.inspect() !== 'unconfigured') throw new Error('Use a fresh isolated synthetic installation');
  let code = '';
  const salt = new Uint8Array(16).fill(19);
  let derived: Uint8Array | undefined;
  try {
    const enrollment = await candidate.custody.begin('off'); code = enrollment.code;
    if (!await enrollment.confirm(code) || enrollment.code !== '') throw new Error('Native enrollment verification failed');
    const artifact = await candidate.createArtifact('7'.repeat(32));
    const recovered = await openV2Backup(artifact.content, { kind: 'recovery-code', code });
    // Recovery invocation uses only the code, no original device keys. Physical cross-device transfer is a separate step.
    if (backupDigest(JSON.stringify(recovered)).length !== 64) throw new Error('Native recovery validation failed');
    await artifact.verifyRemote(artifact.content);
    await candidate.journal.initializeVerifiedEmpty();
    const runtime = await candidate.journal.fenceRuntime();
    if (await runtime.journal.pending() !== null) throw new Error('Synthetic journal not empty');
    const started = performance.now();
    derived = await deriveV2PasswordRoot('synthetic KDF benchmark words', salt);
    const kdfMilliseconds = performance.now() - started;
    return Object.freeze({ status: 'completed' as const,
      artifactId: artifact.id, bytes: artifact.content.length, schemaVersion: recovered.database.schemaVersion,
      accountCount: recovered.database.accountCount, kdfMilliseconds,
      peakMemory: 'NOT_MEASURED' as const, physicalCrossDevice: 'NOT_RUN' as const });
  } finally { code = ''; salt.fill(0); derived?.fill(0); }
}
