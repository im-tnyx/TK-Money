import AsyncStorage from '@react-native-async-storage/async-storage';
import { preferenceAdmission } from '../preferences/preference-admission';
import { BACKUP_PREFERENCE_KEYS, type PreferenceSnapshot } from './preference-keys';
export function withBackupPreferences<T>(work: (preferences: PreferenceSnapshot) => Promise<T>): Promise<T> {
  return preferenceAdmission.snapshot(async () => {
    const preferences = await AsyncStorage.multiGet([...BACKUP_PREFERENCE_KEYS]);
    return work(preferences);
  });
}
