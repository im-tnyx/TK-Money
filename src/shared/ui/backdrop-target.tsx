import { createContext, useContext, useState, type ComponentRef, type PropsWithChildren, type RefObject } from 'react';
import { View } from 'react-native';

type BackdropTarget = RefObject<ComponentRef<typeof View> | null>;

const BackdropContext = createContext<{
  target: BackdropTarget | null;
  setTarget: (target: BackdropTarget | null) => void;
}>({ target: null, setTarget: () => {} });

export function BackdropTargetProvider({ children }: PropsWithChildren) {
  const [target, setTarget] = useState<BackdropTarget | null>(null);
  return <BackdropContext.Provider value={{ target, setTarget }}>{children}</BackdropContext.Provider>;
}

export function useBackdropTarget() {
  return useContext(BackdropContext);
}
