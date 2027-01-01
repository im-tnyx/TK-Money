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
  privateDiagnostic?: (stage: string, outcome: 'reached' | 'completed' | 'rejected' | 'exception') => void;
  createAuthorization(options: Parameters<typeof createGoogleDriveAuthorization>[2]): ReturnType<typeof createGoogleDriveAuthorization>;
  createCloud(authorization: ReturnType<typeof createGoogleDriveAuthorization>, http: DriveHttp,
    provider: (journal: CloudJournal) => ReturnType<typeof createGoogleDriveProvider>): Promise<ReturnType<typeof createGoogleDriveBackupCandidate>>;
}) {
  const diagnostic = (stage: string, outcome: 'reached' | 'completed' | 'rejected' | 'exception') => {
    try { input.privateDiagnostic?.(stage, outcome); } catch { /* Diagnostics cannot affect admission. */ }
  };
  diagnostic('google_sdk_binding', 'reached');
  let binding: Awaited<ReturnType<typeof loadNativeGoogleSdkBinding>>;
  try { binding = await loadNativeGoogleSdkBinding(input.admission, input.assertWindow, diagnostic); }
  catch (error) { diagnostic('google_sdk_binding', 'exception'); throw error; }
  if (!binding) {
    diagnostic('google_sdk_binding', 'rejected');
    throw new Error('Native Google development configuration/capability unavailable');
  }
  diagnostic('google_sdk_binding', 'completed');
  let stage = 'google_crypto_import';
  try {
    diagnostic(stage, 'reached');
    const { getRandomBytesAsync } = await import('expo-crypto');
    diagnostic(stage, 'completed');
    stage = 'google_authorization'; diagnostic(stage, 'reached');
    const authorization = input.createAuthorization({ client: binding.client, native: binding.native,
      random: getRandomBytesAsync, now: Date.now,
      verifyIdentity: createGoogleIdentityVerifier({ subtle: null, now: Date.now, keys: binding.keys, verifyNative: binding.verifySignature }),
      verifyDrive: token => verifyGoogleDriveAccess(binding.http, token) });
    diagnostic(stage, 'completed');
    let journal: CloudJournal | null = null, cloud: Promise<ReturnType<typeof createGoogleDriveBackupCandidate>> | undefined;
    stage = 'google_provider'; diagnostic(stage, 'reached');
    const provider = createGoogleDriveProvider(input.admission, { http: binding.http, credentials: authorization, pending: async () => journal ? journal.pending() : null });
    diagnostic(stage, 'completed');
    stage = 'google_interface'; diagnostic(stage, 'reached');
    const controller = Object.freeze({ authorization, provider,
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
    diagnostic(stage, 'completed');
    return controller;
  } catch { diagnostic(stage, 'exception'); binding.close(); throw new Error('Native Google development assembly unavailable'); }
}
