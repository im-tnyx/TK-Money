import { useCallback, useRef } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { createSettingsNavigationGate } from '../settings/settings-navigation';

export function useAccountTab() {
  const router = useRouter();
  const gate = useRef(createSettingsNavigationGate());
  useFocusEffect(useCallback(() => { gate.current.reset(); }, []));
  return {
    onAdd: () => { gate.current.open(() => router.push('/add-account'), () => {}); },
  };
}
