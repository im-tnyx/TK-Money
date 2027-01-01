import type { NativeGoogleAuthorization } from '../../data/backup/google-drive-authorization';
/** Lazy native boundary: no auth package import in Expo Go or startup. A reviewed SDK bridge is supplied explicitly.
 * The DBR.07B local SDK binding lives in native-google-sdk; native configuration/physical acceptance gates still apply. */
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
