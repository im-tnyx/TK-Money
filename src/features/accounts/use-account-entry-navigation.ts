import { useCallback, useRef } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { useHapticFeedback } from '../../platform/haptic-feedback';
import { createAccountEntryNavigation } from './account-entry-navigation';
import type { AccountDetailTarget } from './application/account-history';

export function useAccountEntryNavigation() {
  const router = useRouter();
  const { tap } = useHapticFeedback();
  const entry = useRef(createAccountEntryNavigation());
  useFocusEffect(useCallback(() => { entry.current.reset(); }, []));
  // TopBar already owns the preference-controlled haptic tap.
  return {
    onAdd: () => { entry.current.add(router); },
    onBack: () => { entry.current.backFromManage(router); },
    onOpenAccount: (target: AccountDetailTarget) => { entry.current.openDetail(router, target, tap); },
  };
}
