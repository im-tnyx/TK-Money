import { useCallback, useRef } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { createAccountEntryNavigation } from './account-entry-navigation';

export function useAccountEntryNavigation() {
  const router = useRouter();
  const entry = useRef(createAccountEntryNavigation());
  useFocusEffect(useCallback(() => { entry.current.reset(); }, []));
  // TopBar already owns the preference-controlled haptic tap.
  return {
    onAdd: () => { entry.current.add(router); },
    onBack: () => { entry.current.backFromManage(router); },
  };
}
