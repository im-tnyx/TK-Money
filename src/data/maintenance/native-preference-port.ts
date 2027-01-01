import { BACKUP_PREFERENCE_KEYS, type PreferenceSnapshot } from '../backup/preference-keys';
import { preferenceAdmission } from '../preferences/preference-admission';
import { verifyPreferenceSnapshot, type PreferencePort } from './preference-policy';

type Storage = Readonly<{
  multiGet(keys: readonly string[]): Promise<readonly (readonly [string, string | null])[]>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}>;

/** Claims the existing process-wide preference barrier. Caller retains it
 * through recovery; no release is issued without independent completion. */
export async function claimNativeMaintenancePreferences(storage?: Storage) {
  const selected = storage ?? (await import('@react-native-async-storage/async-storage')).default;
  const claim = await preferenceAdmission.claimMaintenance();
  const allowed = (key: string) => {
    if (!BACKUP_PREFERENCE_KEYS.includes(key as typeof BACKUP_PREFERENCE_KEYS[number])) {
      throw new Error('Preference key outside maintenance scope');
    }
  };
  const read = async (): Promise<PreferenceSnapshot> => claim.run(async () => {
    const value = await selected.multiGet([...BACKUP_PREFERENCE_KEYS]);
    verifyPreferenceSnapshot(value);
    return value;
  });
  const port: PreferencePort = Object.freeze({
    read,
    async set(key, value) { allowed(key); await claim.run(() => selected.setItem(key, value)); },
    async remove(key) { allowed(key); await claim.run(() => selected.removeItem(key)); },
  });
  return Object.freeze({ ...port, isCurrent: claim.isCurrent, releaseVerified: claim.releaseVerified });
}
