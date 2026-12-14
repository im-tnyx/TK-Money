import type { NativeGoogleAuthorization } from '../../data/backup/google-drive-authorization';
/** Lazy native boundary: no auth package import in Expo Go or startup. A reviewed SDK bridge is supplied explicitly.
 * Modern SDK selection/configuration and its no-resolution refresh shim require owner approval before installation. */
export async function loadNativeGoogleAuthorization(input: {
  development: boolean; executionEnvironment: unknown; platform: string;
  load?: () => Promise<NativeGoogleAuthorization | null>;
}): Promise<NativeGoogleAuthorization | null> {
  if (!input.development || !['android', 'ios'].includes(input.platform) || input.executionEnvironment === 'storeClient' || !input.load) return null;
  try {
    const sdk = await input.load();
    return sdk && ['configuration', 'authenticate', 'authorizeDrive', 'currentAccount', 'signOut', 'revokeAccess'].every(k =>
      typeof (sdk as unknown as Record<string, unknown>)[k] === 'function') ? sdk : null;
  } catch { return null; }
}
