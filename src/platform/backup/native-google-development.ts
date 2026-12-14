import { createGoogleDriveAuthorization } from '../../data/backup/google-drive-authorization';
import { createGoogleIdentityVerifier } from '../../data/backup/google-identity-verifier';
import { createGoogleDriveProvider, verifyGoogleDriveAccess } from '../../data/backup/google-drive-provider';
import type { createGoogleDriveBackupCandidate } from '../../data/backup/google-drive-candidate';
import type { BackupDevelopmentAdmission } from '../../data/backup/development-admission';
import type { CloudJournal } from '../../data/backup/cloud-coordinator';
import type { DriveHttp } from './google-drive-http';
import { loadNativeGoogleSdkBinding } from './native-google-sdk';
import type { RemoteEnrollmentEvidence } from '../../data/backup/enrollment-history';

/** Explicit native/synthetic assembly. The same provider performs pre-enrollment discovery and later coordinator work. */
export async function openNativeGoogleDriveDevelopment(input: {
  admission: BackupDevelopmentAdmission; assertWindow(): void;
  createAuthorization(options: Parameters<typeof createGoogleDriveAuthorization>[2]): ReturnType<typeof createGoogleDriveAuthorization>;
  createCloud(authorization: ReturnType<typeof createGoogleDriveAuthorization>, http: DriveHttp,
    provider: (journal: CloudJournal) => ReturnType<typeof createGoogleDriveProvider>): Promise<ReturnType<typeof createGoogleDriveBackupCandidate>>;
}) {
  const binding = await loadNativeGoogleSdkBinding(input.admission, input.assertWindow);
  if (!binding) throw new Error('Native Google development configuration/capability unavailable');
  try {
    const { getRandomBytesAsync } = await import('expo-crypto');
    const authorization = input.createAuthorization({ client: binding.client, native: binding.native,
      random: getRandomBytesAsync, now: Date.now,
      verifyIdentity: createGoogleIdentityVerifier({ subtle: null, now: Date.now, keys: binding.keys, verifyNative: binding.verifySignature }),
      verifyDrive: token => verifyGoogleDriveAccess(binding.http, token) });
    let journal: CloudJournal | null = null, cloud: Promise<ReturnType<typeof createGoogleDriveBackupCandidate>> | undefined;
    const provider = createGoogleDriveProvider(input.admission, { http: binding.http, credentials: authorization, pending: async () => journal ? journal.pending() : null });
    return Object.freeze({ authorization, provider,
      async remoteEnrollmentEvidence(): Promise<RemoteEnrollmentEvidence> {
        const account = await authorization.admit(); if (!account) return { inventory: 'unavailable' as const, isCurrent: () => false };
        const items = await provider.listInventory(account), snapshot = authorization.getSnapshot();
        return { inventory: items.length ? 'retained' as const : 'verified-empty' as const,
          isCurrent: (): boolean => { try { const current = authorization.getSnapshot(); return current.status === 'connected' && current.connection === snapshot.connection &&
            binding.native.currentAccount() === account.accountId; } catch { return false; } } };
      },
      async coordinator() {
        input.assertWindow();
        if (!cloud) {
          cloud = input.createCloud(authorization, binding.http, active => { journal = active; return provider; });
          try { return await cloud; } catch (error) { cloud = undefined; journal = null; throw error; }
        }
        return cloud;
      },
      close() { authorization.invalidate(); binding.close(); },
    });
  } catch { binding.close(); throw new Error('Native Google development assembly unavailable'); }
}
