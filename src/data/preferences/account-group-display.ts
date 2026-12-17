import { preferenceAdmission } from './preference-admission';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { CustomGroupStore } from '../../shared/account-groups/custom-account-groups';

/** Custom labels retain their original versioned record. Retired description preferences are never read or written. */
export const CUSTOM_ACCOUNT_GROUPS_KEY = 'account-group-custom-labels-v1';
export const customAccountGroupStore: CustomGroupStore = {
  read: () => AsyncStorage.getItem(CUSTOM_ACCOUNT_GROUPS_KEY),
  write: (preferences) => preferenceAdmission.write(() => AsyncStorage.setItem(CUSTOM_ACCOUNT_GROUPS_KEY, JSON.stringify(preferences))),
};
