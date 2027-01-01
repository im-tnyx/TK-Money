import type * as SecureStore from 'expo-secure-store';
import { CustodyError, type ProtectedStore } from '../../data/backup/protected-custody';

export type NativeSecureStore = Pick<typeof SecureStore, 'getItemAsync' | 'setItemAsync' | 'isAvailableAsync' | 'WHEN_PASSCODE_SET_THIS_DEVICE_ONLY'>;
/** Native-shaped adapter is host-testable without importing React Native. No sync APIs or insecure fallback. */
export function createNativeProtectedStore(sdk: NativeSecureStore, options: {
  exclusive: ProtectedStore['exclusive']; assertWindow(): void; history: ProtectedStore['history'];
}): ProtectedStore {
  const policy: SecureStore.SecureStoreOptions = Object.freeze({
    keychainService: 'tkmoney.backup.candidate.v1',
    keychainAccessible: sdk.WHEN_PASSCODE_SET_THIS_DEVICE_ONLY,
    requireAuthentication: false, // No per-backup biometric prompt; Android does NOT enforce an unlocked-device Keystore policy.
  });
  async function call<T>(work: () => Promise<T>): Promise<T> {
    options.assertWindow();
    try {
      if (!await sdk.isAvailableAsync()) throw new CustodyError('unavailable');
      options.assertWindow(); const value = await work(); options.assertWindow(); return value;
    } catch (error) {
      if (error instanceof CustodyError) throw error;
      // Do not inspect/localize error messages or forward native errors containing key names/data.
      const code = error && typeof error === 'object' && 'code' in error ? error.code : null;
      if (code === 'ERR_SECURESTORE_LOCKED') throw new CustodyError('locked');
      if (code === 'ERR_SECURESTORE_INVALIDATED') throw new CustodyError('invalidated');
      // SDK 58 may return null for invalidated entries; callers treat a missing required key as recovery-required.
      throw new CustodyError('unavailable');
    }
  }
  return Object.freeze({ history: options.history, exclusive: options.exclusive, assertWindow: options.assertWindow,
    read: name => call(() => sdk.getItemAsync(name, policy)),
    write: (name, value) => call(() => sdk.setItemAsync(name, value, policy)),
  });
}
