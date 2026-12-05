import { createContext, useCallback, useContext, useState, type ComponentRef, type PropsWithChildren, type RefObject } from 'react';
import { View } from 'react-native';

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
