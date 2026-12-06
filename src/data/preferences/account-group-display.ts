import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AccountGroupDisplayStore } from '../../shared/account-groups/account-group-display';
import type { CustomGroupStore } from '../../shared/account-groups/custom-account-groups';

/** Display-only preference, unrelated to financial account persistence. */
export const ACCOUNT_GROUP_DESCRIPTIONS_KEY = 'account-group-descriptions-v1';

export const accountGroupDisplayStore: AccountGroupDisplayStore = {
  read: () => AsyncStorage.getItem(ACCOUNT_GROUP_DESCRIPTIONS_KEY),
  write: (showDescriptions) => AsyncStorage.setItem(ACCOUNT_GROUP_DESCRIPTIONS_KEY, showDescriptions ? 'on' : 'off'),
};

/** Separate versioned display record; existing description preference is not migrated. */
export const CUSTOM_ACCOUNT_GROUPS_KEY = 'account-group-custom-labels-v1';
export const customAccountGroupStore: CustomGroupStore = {
  read: () => AsyncStorage.getItem(CUSTOM_ACCOUNT_GROUPS_KEY),
  write: (preferences) => AsyncStorage.setItem(CUSTOM_ACCOUNT_GROUPS_KEY, JSON.stringify(preferences)),
};
