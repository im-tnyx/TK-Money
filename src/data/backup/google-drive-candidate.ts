import { createCloudBackupCoordinator, type CloudJournal, type VerifiedLocalArtifact } from './cloud-coordinator';
import { createGoogleDriveProvider } from './google-drive-provider';
import type { createGoogleDriveAuthorization } from './google-drive-authorization';
import { requireBackupDevelopment, type BackupDevelopmentAdmission } from './development-admission';
import type { DriveHttp } from '../../platform/backup/google-drive-http';
/** One coordinator for both triggers. No UI/TaskManager binding or real provider connection is issued here. */
export function createGoogleDriveBackupCandidate(admission: BackupDevelopmentAdmission, ports: {
  platform: 'android' | 'ios'; journal: CloudJournal; authorization: ReturnType<typeof createGoogleDriveAuthorization>; http: DriveHttp;
  createEncrypted(operationId: string): Promise<VerifiedLocalArtifact>; loadEncrypted(artifactId: string): Promise<VerifiedLocalArtifact>;
  operationId(): Promise<string>; recoverableCustody(): Promise<boolean>; scheduledDue(): Promise<boolean>; now(): string;
  provider?: ReturnType<typeof createGoogleDriveProvider>;
}) {
  requireBackupDevelopment(admission);
  const provider = ports.provider ?? createGoogleDriveProvider(admission, { http: ports.http, credentials: ports.authorization, pending: ports.journal.pending });
  const coordinator = createCloudBackupCoordinator({ ...ports,
    admit: async () => await ports.recoverableCustody() ? ports.authorization.admit() : null,
    reserveRemote: provider.reserveRemote, uploadOnce: provider.uploadOnce, findRemote: provider.findRemote, readRemote: provider.readRemote });
  return Object.freeze({ coordinator, provider });
}
