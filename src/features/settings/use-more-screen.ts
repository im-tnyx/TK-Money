import { useCallback, useRef } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';

import { useHapticFeedback } from '../../platform/haptic-feedback';
import { createSettingsNavigationGate } from './settings-navigation';

export function useMoreScreen() {
  const router = useRouter();
  const { tap } = useHapticFeedback();
  const navigationGate = useRef(createSettingsNavigationGate());

  useFocusEffect(useCallback(() => { navigationGate.current.reset(); }, []));

  return {
    onOpenSettings: () => { navigationGate.current.open(() => router.push('/(tabs)/more/settings'), tap); },
  };
}
