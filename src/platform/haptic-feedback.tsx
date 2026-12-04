import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react';
import * as Haptics from 'expo-haptics';
import { Platform, Vibration } from 'react-native';

import { hapticFeedbackPreference } from '../data/preferences/haptic-feedback-preference';

type HapticFeedbackContextValue = {
  enabled: boolean;
  isReady: boolean;
  isSaving: boolean;
  tap: () => void;
  setEnabled: (enabled: boolean) => Promise<void>;
};

const HapticFeedbackContext = createContext<HapticFeedbackContextValue | null>(null);

function playTap() {
  if (Platform.OS === 'web') return;
  try {
    if (Platform.OS === 'android') {
      // Use the motor's default amplitude rather than Expo's very low Light amplitude.
      Vibration.vibrate(20);
      return;
    }
    void Haptics.selectionAsync().catch(() => {});
  } catch {
    // A missing or unavailable device haptics engine must not block a tap.
  }
}

export function HapticFeedbackProvider({ children }: PropsWithChildren) {
  const [enabled, updateEnabled] = useState(true);
  const [isReady, setReady] = useState(false);
  const [isSaving, setSaving] = useState(false);
  const writePending = useRef(false);

  useEffect(() => {
    let mounted = true;
    void hapticFeedbackPreference.read()
      .then((saved) => { if (mounted) updateEnabled(saved); })
      .catch(() => {})
      .finally(() => { if (mounted) setReady(true); });
    return () => { mounted = false; };
  }, []);

  const tap = useCallback(() => {
    if (isReady && enabled) playTap();
  }, [enabled, isReady]);

  const setEnabled = useCallback(async (next: boolean) => {
    if (!isReady || writePending.current || next === enabled) return;
    writePending.current = true;
    setSaving(true);
    if (enabled) playTap();
    try {
      await hapticFeedbackPreference.write(next);
      updateEnabled(next);
      if (next && !enabled) playTap();
    } finally {
      writePending.current = false;
      setSaving(false);
    }
  }, [enabled, isReady]);

  const value = useMemo(() => ({ enabled, isReady, isSaving, tap, setEnabled }),
    [enabled, isReady, isSaving, tap, setEnabled]);
  return <HapticFeedbackContext.Provider value={value}>{children}</HapticFeedbackContext.Provider>;
}

export function useHapticFeedback(): HapticFeedbackContextValue {
  const context = useContext(HapticFeedbackContext);
  if (!context) throw Error('useHapticFeedback must be used inside HapticFeedbackProvider');
  return context;
}
