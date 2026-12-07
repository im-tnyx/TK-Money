import { createContext, useCallback, useContext, useRef, useState, type ComponentRef, type PropsWithChildren, type RefObject } from 'react';
import { useFocusEffect } from 'expo-router';
import { Platform, View } from 'react-native';
import { useAppTheme } from '../theme/theme-provider';

import { clearOwnedTarget } from './backdrop-target-state';

type BackdropTarget = RefObject<ComponentRef<typeof View> | null>;

const BackdropContext = createContext<{
  target: BackdropTarget | null;
  setTarget: (target: BackdropTarget | null) => void;
  clearTarget: (target: BackdropTarget) => void;
}>({ target: null, setTarget: () => {}, clearTarget: () => {} });

export function BackdropTargetProvider({ children }: PropsWithChildren) {
  const [target, setTarget] = useState<BackdropTarget | null>(null);
  const clearTarget = useCallback((previous: BackdropTarget) => {
    setTarget((current) => clearOwnedTarget(current, previous));
  }, []);
  return <BackdropContext.Provider value={{ target, setTarget, clearTarget }}>{children}</BackdropContext.Provider>;
}

export function useBackdropTarget() {
  return useContext(BackdropContext);
}

/** Only the focused scene owns its real Android backdrop; never register the chrome itself. */
export function useFocusedBackdrop() {
  const { glassEffect } = useAppTheme();
  const backdropRef = useRef<ComponentRef<typeof View>>(null);
  const nativeTarget = Platform.OS === 'android' && glassEffect === 'native';
  const { setTarget, clearTarget } = useBackdropTarget();
  useFocusEffect(useCallback(() => {
    if (nativeTarget) setTarget(backdropRef);
    return () => { if (nativeTarget) clearTarget(backdropRef); };
  }, [nativeTarget, setTarget, clearTarget]));
  return { backdropRef, nativeTarget };
}
