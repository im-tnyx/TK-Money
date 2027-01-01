import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type PropsWithChildren } from 'react';
import * as Haptics from 'expo-haptics';
import { Platform, Vibration } from 'react-native';

import { hapticFeedbackPreference } from '../data/preferences/haptic-feedback-preference';
import { playHapticTap, playHapticSoft } from './haptic-feedback-adapter';
import { createHapticFeedbackController } from './haptic-feedback-controller';

type HapticFeedbackContextValue = {
  enabled: boolean;
  isReady: boolean;
  isSaving: boolean;
  hasReadError: boolean;
  tap: () => void;
  soft: () => void;
  retryRead: () => Promise<void>;
  reloadAfterMaintenance: () => Promise<void>;
  setEnabled: (enabled: boolean) => Promise<void>;
};

const HapticFeedbackContext = createContext<HapticFeedbackContextValue | null>(null);

export function HapticFeedbackProvider({ children }: PropsWithChildren) {
  const controller = useMemo(() => createHapticFeedbackController({
    read: hapticFeedbackPreference.read,
    write: hapticFeedbackPreference.write,
    playTap: () => playHapticTap(Platform.OS, Vibration.vibrate, Haptics.selectionAsync),
    playSoft: () => playHapticSoft(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft)),
  }), []);
  const { enabled, isReady, isSaving, hasReadError } = useSyncExternalStore(
    controller.subscribe, controller.getSnapshot, controller.getSnapshot,
  );

  useEffect(() => {
    void controller.hydrate();
  }, [controller]);

  const value = useMemo(() => ({
    enabled, isReady, isSaving, hasReadError,
    reloadAfterMaintenance: async () => {
      await controller.hydrate();
      const current = controller.getSnapshot();
      if (!current.isReady || current.hasReadError || current.isSaving) throw new Error('Haptics synchronization incomplete');
    },
    tap: controller.tap, soft: controller.soft, retryRead: controller.hydrate, setEnabled: controller.setEnabled,
  }), [enabled, isReady, isSaving, hasReadError, controller]);
  return <HapticFeedbackContext.Provider value={value}>{children}</HapticFeedbackContext.Provider>;
}

export function useHapticFeedback(): HapticFeedbackContextValue {
  const context = useContext(HapticFeedbackContext);
  if (!context) throw Error('useHapticFeedback must be used inside HapticFeedbackProvider');
  return context;
}
