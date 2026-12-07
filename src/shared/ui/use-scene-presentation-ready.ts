import { createContext, useCallback, useContext, useState } from 'react';
import { useFocusEffect, useRootNavigationState, useRoute } from 'expo-router';
import { Platform, type LayoutChangeEvent } from 'react-native';
import { isSceneOpeningReady, scheduleAfterSceneLayout } from './scene-presentation-policy';

/** Root stack owns the actual animation choice and records native opening events by route key. */
export const SceneOpeningContext = createContext<{ animation: 'fade' | 'none'; completedKey: string | null }>({ animation: 'none', completedKey: null });

/** One-time Android overlay admission: native opening completion, focused positive
 * layout, then two cancellable frames. Reduced-motion and direct entries do not
 * require an animation event. Other platforms and subsequent sheets are unchanged.
 */
export function useScenePresentationReady() {
  const { animation, completedKey } = useContext(SceneOpeningContext);
  const route = useRoute();
  const rootState = useRootNavigationState();
  const initialRoute = rootState?.routes[0]?.key === route.key;
  const openingReady = isSceneOpeningReady(animation, route.key, completedKey, initialRoute);
  const [laidOut, setLaidOut] = useState(false);
  const [ready, setReady] = useState(Platform.OS !== 'android');
  const onSceneLayout = useCallback(({ nativeEvent: { layout } }: LayoutChangeEvent) => {
    if (Platform.OS === 'android' && layout.width > 0 && layout.height > 0) setLaidOut(true);
  }, []);

  useFocusEffect(useCallback(() => {
    if (!laidOut || ready || !openingReady) return;
    return scheduleAfterSceneLayout(requestAnimationFrame, cancelAnimationFrame, () => setReady(true));
  }, [laidOut, ready, openingReady]));

  return { ready, onSceneLayout };
}
