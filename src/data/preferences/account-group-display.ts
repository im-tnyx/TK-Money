import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AccountGroupDisplayStore } from '../../shared/account-groups/account-group-display';

/** Display-only preference, unrelated to financial account persistence. */
export const ACCOUNT_GROUP_DESCRIPTIONS_KEY = 'account-group-descriptions-v1';

export const accountGroupDisplayStore: AccountGroupDisplayStore = {
  read: () => AsyncStorage.getItem(ACCOUNT_GROUP_DESCRIPTIONS_KEY),
  write: (showDescriptions) => AsyncStorage.setItem(ACCOUNT_GROUP_DESCRIPTIONS_KEY, showDescriptions ? 'on' : 'off'),
};
