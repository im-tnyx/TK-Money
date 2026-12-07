import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { Platform, type LayoutChangeEvent } from 'react-native';
import { scheduleAfterSceneLayout } from './scene-presentation-policy';

/** One-time Android scene entry gate for an automatically requested native overlay.
 * The route uses animation:none. Layout plus two frame callbacks gives its first
 * render a chance to settle; it is not a native transition-completion guarantee.
 * Other platforms and subsequent presentations keep their existing timing.
 */
export function useScenePresentationReady() {
  const [laidOut, setLaidOut] = useState(false);
  const [ready, setReady] = useState(Platform.OS !== 'android');
  const onSceneLayout = useCallback(({ nativeEvent: { layout } }: LayoutChangeEvent) => {
    if (Platform.OS === 'android' && layout.width > 0 && layout.height > 0) setLaidOut(true);
  }, []);

  useFocusEffect(useCallback(() => {
    if (!laidOut || ready) return;
    return scheduleAfterSceneLayout(requestAnimationFrame, cancelAnimationFrame, () => setReady(true));
  }, [laidOut, ready]));

  return { ready, onSceneLayout };
}
