import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';

import { accountGroupDisplayStore } from '../../data/preferences/account-group-display';
import { useHapticFeedback } from '../../platform/haptic-feedback';
import { createAccountGroupDisplayController } from '../../shared/account-groups/account-group-display';
import { createSettingsNavigationGate } from '../settings/settings-navigation';
import { ACCOUNT_GROUPS } from './account-setup-session';

// Shared across route remounts; no reads or writes until the catalogue is opened.
const controller = createAccountGroupDisplayController(accountGroupDisplayStore);

export function useAccountGroups() {
  const router = useRouter();
  const { tap } = useHapticFeedback();
  const backGate = useRef(createSettingsNavigationGate());
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  useEffect(() => { void controller.hydrate(); }, []);
  useFocusEffect(useCallback(() => { backGate.current.reset(); }, []));

  const disabled = !state.isReady || state.isSaving;
  const message = state.hasReadError ? 'Could not load account group settings. Saved settings have not been changed.'
    : !state.isReady ? 'Loading account group settings…'
    : state.isSaving ? 'Saving account group settings…'
    : state.hasSaveError ? 'Could not save account group settings. Your previous setting is unchanged. Try again.'
    : null;

  return {
    rows: ACCOUNT_GROUPS.map(({ id, label, detail }) => ({ id, label, detail: state.showDescriptions ? detail : undefined })),
    showDescriptions: state.showDescriptions,
    disabled,
    message,
    onRetry: state.hasReadError ? () => { void controller.hydrate(); } : undefined,
    onToggleDescriptions: (value: boolean) => {
      if (disabled || value === state.showDescriptions || controller.getSnapshot() !== state) return;
      tap();
      void controller.commit(value, state);
    },
    onBack: () => {
      backGate.current.open(() => {
        if (router.canGoBack()) router.back();
        else router.replace('/(tabs)/more');
      }, () => {});
    },
  };
}
