import { useCallback, useRef } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';

import { createSettingsNavigationGate } from '../settings/settings-navigation';

export function useManageAccounts() {
  const router = useRouter();
  const backGate = useRef(createSettingsNavigationGate());

  useFocusEffect(useCallback(() => { backGate.current.reset(); }, []));

  return {
    onBack: () => {
      backGate.current.open(() => {
        if (router.canGoBack()) router.back();
        else router.replace('/(tabs)/more');
      }, () => {});
    },
  };
}
